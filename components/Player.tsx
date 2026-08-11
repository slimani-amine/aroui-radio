'use client'

import { formatTime } from '@/lib/format'
import type { Station } from '@/lib/episodes'

type Props = {
  station: Station | undefined
  playing: boolean
  currentTime: number
  duration: number
  onToggle: () => void
  onPrev: () => void
  onNext: () => void
  onSeek: (seconds: number) => void
}

export function Player({ station, playing, currentTime, duration, onToggle, onPrev, onNext, onSeek }: Props) {
  const pct = duration > 0 ? (currentTime / duration) * 100 : 0

  const seekFromClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (duration <= 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width === 0) return
    // The page is RTL, so the track starts at the RIGHT edge. Measuring from
    // the left would seek to the mirror image of wherever you clicked.
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const offset = rtl ? rect.right - e.clientX : e.clientX - rect.left
    onSeek((offset / rect.width) * duration)
  }

  return (
    <div className="player">
      <div className={`art${playing ? ' spin' : ''}`} aria-hidden="true" />

      <div className="meta">
        <strong>{station?.titleAr ?? '—'}</strong>
        <span className="byline">عبد العزيز العروي</span>

        {/* A 3px bar is an unfair click target, so the padded wrapper takes the
            pointer while the bar itself stays hairline-thin. */}
        <div
          className="bar-hit"
          onClick={seekFromClick}
          role="slider"
          tabIndex={0}
          aria-label="موضع القراءة"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${formatTime(currentTime)} من ${formatTime(duration)}`}
          onKeyDown={(e) => {
            // Mirrored like the transport glyphs: in RTL, left is forward.
            if (e.key === 'ArrowLeft') {
              e.preventDefault()
              onSeek(Math.min(duration, currentTime + 15))
            } else if (e.key === 'ArrowRight') {
              e.preventDefault()
              onSeek(Math.max(0, currentTime - 15))
            }
          }}
        >
          <div className="bar">
            <div className="fill" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="time">
          {formatTime(currentTime)} / {formatTime(duration || station?.durationSec || 0)}
        </div>
      </div>

      <div className="controls">
        {/* Glyphs are mirrored for RTL: the page reads right-to-left, so
            "previous" points right and "next" points left, matching the
            direction each button actually moves you along the dial. */}
        <button className="ctrl" onClick={onPrev} aria-label="الحكاية السابقة">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M16 6h2v12h-2zM6 6l9 6-9 6z" />
          </svg>
        </button>

        <button className="ctrl play" onClick={onToggle} aria-label={playing ? 'إيقاف' : 'تشغيل'}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            {playing ? <path d="M7 5h4v14H7zm6 0h4v14h-4z" /> : <path d="M8 5v14l11-7z" />}
          </svg>
        </button>

        <button className="ctrl" onClick={onNext} aria-label="الحكاية الموالية">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M6 6h2v12H6zm3 6l9-6v12z" />
          </svg>
        </button>

      </div>
    </div>
  )
}
