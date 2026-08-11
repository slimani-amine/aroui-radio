'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import type { Station } from '@/lib/episodes'

type Props = {
  stations: Station[]
  index: number
  onTune: (index: number) => void
}

const TICK_COUNT = 60

/**
 * Where each station sits along the band, as a percentage from the *start* of
 * the dial — and the dial reads right-to-left like the rest of the page, so
 * 88.2 sits at the right edge and the band climbs leftward.
 */
export function stationPositions(count: number): number[] {
  if (count <= 1) return count === 1 ? [50] : []
  return Array.from({ length: count }, (_, i) => 8 + i * (84 / (count - 1)))
}

/**
 * Band position → CSS `left`. Everything is stored in band space (0 = lowest
 * frequency) and mirrored only at the edges, so the tuning maths never has to
 * think about which way the page runs.
 */
const toScreen = (bandPct: number) => 100 - bandPct
const fromScreen = (screenPct: number) => 100 - screenPct

export function Dial({ stations, index, onTune }: Props) {
  const dialRef = useRef<HTMLDivElement>(null)
  const [dragPct, setDragPct] = useState<number | null>(null)

  const positions = useMemo(() => stationPositions(stations.length), [stations.length])
  const ticks = useMemo(() => Array.from({ length: TICK_COUNT + 1 }, (_, i) => i), [])

  const nearest = useCallback(
    (pct: number) =>
      positions.reduce((best, p, i) => (Math.abs(p - pct) < Math.abs(positions[best] - pct) ? i : best), 0),
    [positions],
  )

  // While dragging, the highlighted station tracks the needle so the dial feels
  // like it is tuning rather than snapping only at the end.
  const activeIndex = dragPct === null ? index : nearest(dragPct)
  const needleBandPct = dragPct ?? positions[index] ?? 50

  /** Pointer x → band position, mirrored because the band climbs leftward. */
  const pctFromEvent = (e: React.PointerEvent) => {
    const rect = dialRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return 0
    const screenPct = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100))
    return fromScreen(screenPct)
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stations.length === 0 || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dialRef.current?.focus()
    setDragPct(pctFromEvent(e))
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPct === null) return
    setDragPct(pctFromEvent(e))
  }

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPct === null) return
    const landed = nearest(dragPct)
    setDragPct(null)
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    onTune(landed)
  }

  const step = (delta: number) => {
    if (stations.length === 0) return
    onTune((index + delta + stations.length) % stations.length)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    // The band climbs leftward, so Left Arrow tunes up — same direction the
    // needle actually travels, and the same convention as the transport glyphs.
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowUp':
        e.preventDefault()
        step(1)
        break
      case 'ArrowRight':
      case 'ArrowDown':
        e.preventDefault()
        step(-1)
        break
      case 'Home':
        e.preventDefault()
        onTune(0)
        break
      case 'End':
        e.preventDefault()
        onTune(stations.length - 1)
        break
    }
  }

  const tuned = stations[activeIndex]

  return (
    <>
      <div
        ref={dialRef}
        className="dial"
        tabIndex={0}
        role="slider"
        aria-label="اختيار الحكاية"
        aria-valuemin={0}
        aria-valuemax={Math.max(0, stations.length - 1)}
        aria-valuenow={index}
        aria-valuetext={tuned ? `${tuned.frequency} — ${tuned.titleAr}` : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
      >
        <div className="ticks">
          {ticks.map((i) => (
            <div
              key={i}
              className={`tick ${i % 5 === 0 ? 'major' : 'minor'}`}
              style={{ left: `${(i / TICK_COUNT) * 100}%` }}
            />
          ))}

          {stations.map((s, i) => (
            <div
              key={s.id}
              className={`station${i === activeIndex ? ' on' : ''}`}
              style={{ left: `${toScreen(positions[i])}%` }}
            >
              {s.frequency}
            </div>
          ))}

          <div
            className={`needle${dragPct === null ? '' : ' dragging'}`}
            style={{ left: `${toScreen(needleBandPct)}%` }}
          />
        </div>
      </div>

      <p className="dial-hint">جرّ الإبرة ولا استعمل →← باش تبدّل الحكاية</p>
    </>
  )
}
