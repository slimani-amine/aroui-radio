'use client'

import { useActionState, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { probeAudio, type ActionState } from '@/app/admin/actions'
import { formatBytes, formatTime } from '@/lib/format'

export type EpisodeFormValues = {
  id?: string
  slug: string
  titleAr: string
  titleFr: string
  descriptionAr: string
  frequency: string
  collectionId: string
  airedOn: string
  published: boolean
  audioKey: string
  durationSec: number
  sizeBytes: number
}

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>
  collections: { id: string; titleAr: string }[]
  initial: EpisodeFormValues
  submitLabel: string
  r2Configured: boolean
}

type Upload =
  | { state: 'idle' }
  | { state: 'uploading'; pct: number }
  | { state: 'probing' }
  | { state: 'done'; name: string }
  | { state: 'error'; message: string }

const field = {
  borderColor: 'var(--hair)',
  background: 'var(--bg-2)',
  color: 'var(--ink)',
}

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg px-5 py-2.5 font-medium disabled:opacity-50"
      style={{ background: 'var(--play-bg)', color: 'var(--play-fg)' }}
    >
      {pending ? 'يسجّل…' : label}
    </button>
  )
}

export function EpisodeForm({ action, collections, initial, submitLabel, r2Configured }: Props) {
  const [state, formAction] = useActionState(action, {} as ActionState)

  const [audioKey, setAudioKey] = useState(initial.audioKey)
  const [durationSec, setDurationSec] = useState(initial.durationSec)
  const [sizeBytes, setSizeBytes] = useState(initial.sizeBytes)
  const [slug, setSlug] = useState(initial.slug)
  const [upload, setUpload] = useState<Upload>({ state: 'idle' })
  const fileRef = useRef<HTMLInputElement>(null)

  /**
   * Presign → PUT straight to R2 → probe duration server-side.
   * The file never passes through Next, so a 40-minute حكاية doesn't sit in the
   * app's memory on its way to storage.
   */
  async function handleFile(file: File) {
    if (!slug) {
      setUpload({ state: 'error', message: 'عمّر الـ slug قبل ما ترفع التسجيل' })
      return
    }

    try {
      setUpload({ state: 'uploading', pct: 0 })

      const presign = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          filename: file.name,
          contentType: file.type || 'audio/mpeg',
          sizeBytes: file.size,
        }),
      })

      if (!presign.ok) {
        const { error } = await presign.json().catch(() => ({ error: 'presign failed' }))
        setUpload({ state: 'error', message: String(error) })
        return
      }

      const { url, key, contentType } = await presign.json()

      // XHR, not fetch: upload progress on a 19MB file is worth the older API.
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', url)
        xhr.setRequestHeader('Content-Type', contentType)
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            setUpload({ state: 'uploading', pct: Math.round((e.loaded / e.total) * 100) })
          }
        }
        xhr.onload = () =>
          xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`R2 answered ${xhr.status}`))
        xhr.onerror = () => reject(new Error('انقطع الرفع'))
        xhr.send(file)
      })

      setUpload({ state: 'probing' })

      // Read duration from the stored object rather than trusting the browser —
      // the dial needs it before any <audio> element loads.
      const probe = await probeAudio(key)
      setAudioKey(key)
      setSizeBytes(probe.sizeBytes || file.size)
      if (probe.durationSec) setDurationSec(probe.durationSec)

      setUpload(
        probe.error
          ? { state: 'error', message: probe.error }
          : { state: 'done', name: file.name },
      )
    } catch (err) {
      setUpload({ state: 'error', message: err instanceof Error ? err.message : 'فشل الرفع' })
    }
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {state.error && (
        <p
          className="rounded-lg px-4 py-3 text-sm"
          style={{ background: 'rgba(154,43,39,.14)', color: '#D98480' }}
          role="alert"
        >
          {state.error}
        </p>
      )}
      {state.ok && (
        <p
          className="rounded-lg px-4 py-3 text-sm"
          style={{ background: 'rgba(95,191,126,.14)', color: '#5FBF7E' }}
          role="status"
        >
          تسجّلت.
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm">
          العنوان بالعربي *
          <input
            name="titleAr"
            required
            defaultValue={initial.titleAr}
            className="rounded-lg border px-3 py-2"
            style={field}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm">
          العنوان بالفرنسية
          <input
            name="titleFr"
            dir="ltr"
            defaultValue={initial.titleFr}
            className="rounded-lg border px-3 py-2"
            style={field}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm">
          Slug * <span className="text-xs" style={{ color: 'var(--ink-soft)' }}>يمشي في الرابط: /h/…</span>
          <input
            name="slug"
            required
            dir="ltr"
            pattern="[a-z0-9\-]+"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="rounded-lg border px-3 py-2"
            style={field}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm">
          الموجة * <span className="text-xs" style={{ color: 'var(--ink-soft)' }}>ديكور برك، مثلاً 88.2</span>
          <input
            name="frequency"
            required
            dir="ltr"
            defaultValue={initial.frequency}
            className="rounded-lg border px-3 py-2"
            style={field}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm">
          المجموعة *
          <select
            name="collectionId"
            required
            defaultValue={initial.collectionId}
            className="rounded-lg border px-3 py-2"
            style={field}
          >
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.titleAr}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-2 text-sm">
          تاريخ البثّ الأصلي
          <input
            name="airedOn"
            type="date"
            dir="ltr"
            defaultValue={initial.airedOn}
            className="rounded-lg border px-3 py-2"
            style={field}
          />
        </label>
      </div>

      <label className="flex flex-col gap-2 text-sm">
        الوصف
        <textarea
          name="descriptionAr"
          rows={3}
          defaultValue={initial.descriptionAr}
          className="rounded-lg border px-3 py-2"
          style={field}
        />
      </label>

      {/* ---------- audio ---------- */}
      <fieldset className="rounded-lg border p-4" style={{ borderColor: 'var(--hair)' }}>
        <legend className="px-2 text-sm">التسجيل</legend>

        <input
          ref={fileRef}
          type="file"
          accept="audio/*,.opus,.ogg,.mp3,.m4a"
          disabled={!r2Configured}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleFile(file)
          }}
          className="block w-full text-sm"
        />

        <p className="mt-3 text-xs" style={{ color: 'var(--ink-soft)' }}>
          رمّز على 64kbps mono Opus (وMP3 احتياطي للـ iOS القديم). خرافة 40 دقيقة تنزل من ~38MB لـ~19MB،
          وهذا يفرق برشا على الإنترنت الموبايل.
        </p>

        {upload.state === 'uploading' && (
          <div className="mt-3">
            <div className="h-1.5 overflow-hidden rounded" style={{ background: 'var(--hair)' }}>
              <div className="h-full transition-all" style={{ width: `${upload.pct}%`, background: 'var(--accent)' }} />
            </div>
            <p className="mt-1.5 text-xs" style={{ color: 'var(--ink-soft)' }}>
              يرفع… {upload.pct}%
            </p>
          </div>
        )}
        {upload.state === 'probing' && (
          <p className="mt-3 text-xs" style={{ color: 'var(--ink-soft)' }}>
            يقرا مدّة التسجيل…
          </p>
        )}
        {upload.state === 'done' && (
          <p className="mt-3 text-xs" style={{ color: '#5FBF7E' }}>
            ✔ {upload.name}
          </p>
        )}
        {upload.state === 'error' && (
          <p className="mt-3 text-xs" style={{ color: '#D98480' }}>
            {upload.message}
          </p>
        )}

        {audioKey && (
          <dl className="mt-4 grid grid-cols-3 gap-3 text-xs" style={{ color: 'var(--ink-soft)' }}>
            <div>
              <dt>المفتاح</dt>
              <dd dir="ltr" className="mt-1 truncate" style={{ color: 'var(--ink)' }} title={audioKey}>
                {audioKey}
              </dd>
            </div>
            <div>
              <dt>المدّة</dt>
              <dd dir="ltr" className="mt-1" style={{ color: 'var(--ink)' }}>
                {durationSec ? formatTime(durationSec) : '—'}
              </dd>
            </div>
            <div>
              <dt>الحجم</dt>
              <dd dir="ltr" className="mt-1" style={{ color: 'var(--ink)' }}>
                {formatBytes(sizeBytes)}
              </dd>
            </div>
          </dl>
        )}

        {/* Duration stays editable: music-metadata can't read every container,
            and a wrong number on the dial is worse than a typed one. */}
        <label className="mt-4 flex max-w-48 flex-col gap-2 text-sm">
          المدّة بالثواني
          <input
            name="durationSec"
            type="number"
            min={0}
            dir="ltr"
            value={durationSec}
            onChange={(e) => setDurationSec(Number(e.target.value) || 0)}
            className="rounded-lg border px-3 py-2"
            style={field}
          />
        </label>

        <input type="hidden" name="audioKey" value={audioKey} />
        <input type="hidden" name="sizeBytes" value={sizeBytes} />
      </fieldset>

      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="published" defaultChecked={initial.published} className="size-4" />
        منشورة على الموجة
      </label>

      <div className="flex gap-3">
        <Submit label={submitLabel} />
      </div>
    </form>
  )
}
