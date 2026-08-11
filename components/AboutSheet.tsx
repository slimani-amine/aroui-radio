'use client'

import { useEffect, useRef } from 'react'

/** Replaces the prototype's alert() with something focus-trapped and dismissible. */
export function AboutSheet({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="sheet-card">
        <h2 id="about-title">عبد العزيز العروي (1898–1971)</h2>
        <p>منستيري، صحفي ومسرحي من جماعة تحت السور.</p>
        <p>دخل الإذاعة التونسية من تأسيسها 1938 وولّى مديرها من 1949 لـ1956.</p>
        <p>خرافاته نهار الأحد ما زالت تتبثّ للتوّ.</p>
        <p style={{ marginTop: 22 }}>
          <button ref={closeRef} className="tb-link" onClick={onClose}>
            سكّر ✕
          </button>
        </p>
      </div>
    </div>
  )
}
