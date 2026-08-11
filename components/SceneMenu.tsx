'use client'

import { useEffect, useRef, useState } from 'react'
import { DEFAULT_SCENE, SCENES, isSceneId, type SceneId } from '@/lib/scenes'

const STORAGE_KEY = 'aroui-scene'

/** Picks the background. The day/night toggle stays independent — each scene has both. */
export function SceneMenu() {
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [scene, setScene] = useState<SceneId>(DEFAULT_SCENE)

  // The pre-paint script already applied the stored scene; read it back so the
  // menu opens on what's actually on screen rather than deciding again.
  useEffect(() => {
    const current = document.documentElement.dataset.scene
    if (isSceneId(current)) setScene(current)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  function choose(id: SceneId) {
    document.documentElement.dataset.scene = id
    setScene(id)
    setOpen(false)
    try {
      localStorage.setItem(STORAGE_KEY, id)
    } catch {
      // Safari private mode — the scene still applies for this page view.
    }
  }

  const current = SCENES.find((s) => s.id === scene) ?? SCENES[0]

  return (
    <div className="ambience" ref={rootRef}>
      <button
        className="amb-btn"
        onClick={() => setOpen((o) => !o)}
        title="المنظر"
        aria-label={`المنظر — ${current.labelAr}`}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <span className="amb-icon">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 18l5.5-7 4 5 3-3.5L21 18z" />
            <circle cx="17" cy="7" r="2.2" />
          </svg>
        </span>
      </button>

      {open && (
        <div className="amb-panel" role="radiogroup" aria-label="المنظر">
          <p className="amb-title">المنظر</p>
          {SCENES.map((s) => {
            const on = s.id === scene
            return (
              <button
                key={s.id}
                className={`amb-row${on ? ' on' : ''}`}
                onClick={() => choose(s.id)}
                role="radio"
                aria-checked={on}
              >
                <span>
                  {s.labelAr}
                  <span className="scene-hint">{s.hintAr}</span>
                </span>
                <span className="amb-dot" aria-hidden="true" />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
