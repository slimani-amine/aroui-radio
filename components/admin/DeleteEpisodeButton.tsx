'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { deleteEpisode } from '@/app/admin/actions'

/** Deleting drops the R2 object too, so it asks first. */
export function DeleteEpisodeButton({ id, title }: { id: string; title: string }) {
  const [confirming, setConfirming] = useState(false)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  if (!confirming) {
    return (
      <button onClick={() => setConfirming(true)} className="tb-link text-sm" style={{ color: '#D98480' }}>
        امسح الحكاية
      </button>
    )
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <span style={{ color: 'var(--ink-soft)' }}>تمسح «{title}» والتسجيل متاعها؟</span>
      <button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            await deleteEpisode(id)
            router.push('/admin')
          })
        }
        className="rounded px-3 py-1 disabled:opacity-50"
        style={{ background: 'rgba(154,43,39,.2)', color: '#D98480' }}
      >
        {pending ? 'يمسح…' : 'إيه، امسح'}
      </button>
      <button onClick={() => setConfirming(false)} className="tb-link">
        لا
      </button>
    </div>
  )
}
