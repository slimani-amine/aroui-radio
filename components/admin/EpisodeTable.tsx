'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { reorderEpisodes, togglePublished } from '@/app/admin/actions'
import { formatTime } from '@/lib/format'

export type AdminEpisode = {
  id: string
  slug: string
  titleAr: string
  frequency: string
  durationSec: number
  published: boolean
  playCount: number
  listeners: number
  collectionAr: string
}

export function EpisodeTable({ episodes }: { episodes: AdminEpisode[] }) {
  const [rows, setRows] = useState(episodes)
  const [dragId, setDragId] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  /** Optimistic: reorder locally, then persist the whole new order. */
  function commit(next: AdminEpisode[]) {
    setRows(next)
    startTransition(async () => {
      await reorderEpisodes(next.map((r) => r.id))
    })
  }

  function move(fromId: string, toId: string) {
    if (fromId === toId) return
    const from = rows.findIndex((r) => r.id === fromId)
    const to = rows.findIndex((r) => r.id === toId)
    if (from < 0 || to < 0) return
    const next = [...rows]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    commit(next)
  }

  /** Keyboard equivalent of the drag — reordering must not need a mouse. */
  function nudge(id: string, delta: number) {
    const from = rows.findIndex((r) => r.id === id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= rows.length) return
    const next = [...rows]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    commit(next)
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border p-8 text-center text-sm" style={{ borderColor: 'var(--hair)', color: 'var(--ink-soft)' }}>
        ما فمّاش حكايات بعد.
      </p>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--hair)', opacity: pending ? 0.7 : 1 }}>
      <table className="w-full text-sm">
        <thead>
          <tr style={{ color: 'var(--ink-soft)' }} className="text-right">
            <th className="w-10 px-3 py-3 font-medium"></th>
            <th className="px-3 py-3 font-medium">الحكاية</th>
            <th className="px-3 py-3 font-medium">الموجة</th>
            <th className="px-3 py-3 font-medium">المدّة</th>
            <th className="px-3 py-3 font-medium">سمعوها</th>
            <th className="px-3 py-3 font-medium">منشورة</th>
            <th className="px-3 py-3 font-medium">الترتيب</th>
          </tr>
        </thead>

        <tbody>
          {rows.map((e, i) => (
            <tr
              key={e.id}
              draggable
              onDragStart={() => setDragId(e.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(ev) => ev.preventDefault()}
              onDrop={() => {
                if (dragId) move(dragId, e.id)
                setDragId(null)
              }}
              className="border-t"
              style={{
                borderColor: 'var(--hair)',
                opacity: dragId === e.id ? 0.4 : 1,
                cursor: 'grab',
              }}
            >
              <td className="px-3 py-3 text-center" style={{ color: 'var(--ink-soft)' }} aria-hidden="true">
                ⠿
              </td>

              <td className="px-3 py-3">
                <Link href={`/admin/${e.id}`} className="font-medium hover:underline">
                  {e.titleAr}
                </Link>
                <div className="text-xs" style={{ color: 'var(--ink-soft)' }}>
                  <span dir="ltr">{e.slug}</span> · {e.collectionAr}
                </div>
              </td>

              <td className="px-3 py-3" dir="ltr" style={{ fontFamily: 'var(--font-mono)' }}>
                {e.frequency}
              </td>

              <td className="px-3 py-3" dir="ltr" style={{ fontFamily: 'var(--font-mono)' }}>
                {e.durationSec ? formatTime(e.durationSec) : '—'}
              </td>

              <td className="px-3 py-3" dir="ltr" style={{ fontFamily: 'var(--font-mono)' }}>
                {e.playCount}
              </td>

              <td className="px-3 py-3">
                <button
                  onClick={() => {
                    const next = rows.map((r) => (r.id === e.id ? { ...r, published: !r.published } : r))
                    setRows(next)
                    startTransition(async () => {
                      await togglePublished(e.id, !e.published)
                    })
                  }}
                  className="rounded-full px-3 py-1 text-xs"
                  style={
                    e.published
                      ? { background: 'rgba(95,191,126,.16)', color: '#5FBF7E' }
                      : { background: 'var(--hair)', color: 'var(--ink-soft)' }
                  }
                >
                  {e.published ? 'منشورة' : 'مخبّية'}
                </button>
              </td>

              <td className="px-3 py-3">
                <div className="flex gap-1">
                  <button
                    onClick={() => nudge(e.id, -1)}
                    disabled={i === 0}
                    className="rounded px-2 py-1 disabled:opacity-30"
                    style={{ background: 'var(--hair)' }}
                    aria-label={`حرّك ${e.titleAr} للقدّام`}
                  >
                    ↑
                  </button>
                  <button
                    onClick={() => nudge(e.id, 1)}
                    disabled={i === rows.length - 1}
                    className="rounded px-2 py-1 disabled:opacity-30"
                    style={{ background: 'var(--hair)' }}
                    aria-label={`حرّك ${e.titleAr} للور`}
                  >
                    ↓
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
