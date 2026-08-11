'use client'

import { useEffect, useRef, useState } from 'react'
import { AMBIENCES, Ambience, type AmbienceId } from '@/lib/ambience'

const STORAGE_KEY = 'aroui-ambience'

export function AmbienceMenu() {
  const engineRef = useRef<Ambience | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<AmbienceId[]>([])
  const [level, setLevel] = useState(0.5)

  // The engine is created lazily inside toggle(), which always runs from a
  // click — browsers refuse to start an AudioContext any other way.
  const engine = () => (engineRef.current ??= new Ambience())

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}-level`)
      if (saved !== null) {
        const v = Number(saved)
        if (Number.isFinite(v) && v >= 0 && v <= 1) setLevel(v)
      }
    } catch {
      // Safari private mode.
    }
    return () => engineRef.current?.dispose()
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onClick)
    }
  }, [open])

  function toggle(id: AmbienceId) {
    const on = !active.includes(id)
    engine().toggle(id, on)
    const next = on ? [...active, id] : active.filter((a) => a !== id)
    setActive(next)

    // Drives the matching visual overlays in the scene. Space-separated so CSS
    // can match a single layer with [data-amb~="rain"].
    document.documentElement.dataset.amb = next.join(' ')

    try {
      localStorage.setItem(STORAGE_KEY, next.join(','))
    } catch {
      // Non-fatal.
    }
  }

  function changeLevel(value: number) {
    setLevel(value)
    engine().setLevel(value)
    try {
      localStorage.setItem(`${STORAGE_KEY}-level`, String(value))
    } catch {
      // Non-fatal.
    }
  }

  return (
    <div className="ambience" ref={rootRef}>
      {/* A bare dimmed icon gave no sign the feature existed. The label says what
          it is, and the badge says how many layers are playing. */}
      <button
        className={`amb-btn${active.length ? ' on' : ''}`}
        onClick={() => setOpen((o) => !o)}
        title="أصوات الخلفية"
        aria-label={
          active.length ? `أصوات الخلفية — ${active.length} شغّالة` : 'أصوات الخلفية'
        }
        aria-expanded={open}
        aria-haspopup="true"
      >
        <span className="amb-icon">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 12h2l2-5 3 12 3-9 2 4h4" />
          </svg>
          {active.length > 0 && <span className="amb-badge">{active.length}</span>}
        </span>
      </button>

      {open && (
        <div className="amb-panel" role="group" aria-label="أصوات الخلفية">
          <p className="amb-title">أصوات الخلفية</p>

          {AMBIENCES.map((a) => {
            const on = active.includes(a.id)
            return (
              <button
                key={a.id}
                className={`amb-row${on ? ' on' : ''}`}
                onClick={() => toggle(a.id)}
                aria-pressed={on}
              >
                <span>{a.labelAr}</span>
                <span className="amb-dot" aria-hidden="true" />
              </button>
            )
          })}

          <label className="amb-level">
            <span>القوّة</span>
            <input
              className="vol-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={level}
              onChange={(e) => changeLevel(Number(e.target.value))}
              aria-label="قوّة أصوات الخلفية"
              style={{ '--vol': `${level * 100}%` } as React.CSSProperties}
            />
          </label>
        </div>
      )}
    </div>
  )
}
