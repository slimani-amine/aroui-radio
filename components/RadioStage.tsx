'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Dial } from './Dial'
import { Player } from './Player'
import { TopBar } from './TopBar'
import { AboutSheet } from './AboutSheet'
import type { Station } from '@/lib/episodes'

type Props = {
  stations: Station[]
  /** Deep link: /h/[slug] mounts with the dial already tuned to that station. */
  initialSlug?: string
}

const HEARTBEAT_MS = 15_000
/** A timeupdate gap larger than this is a seek, not listening. */
const MAX_CREDITED_STEP = 2

// Where you were, per حكاية, so a refresh or a trip round the dial picks up
// where you left off instead of starting over.
const POSITIONS_KEY = 'aroui-positions'
const LAST_KEY = 'aroui-last'
/** Don't bother remembering the first few seconds, or a finished episode. */
const MIN_SAVED_POSITION = 5
const RESUME_MARGIN = 8
const SAVE_EVERY_MS = 5_000

export function RadioStage({ stations, initialSlug }: Props) {
  const initialIndex = Math.max(
    0,
    stations.findIndex((s) => s.slug === initialSlug),
  )

  const [index, setIndex] = useState(initialIndex)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)

  const audioRef = useRef<HTMLAudioElement>(null)
  const station = stations[index]

  // --- resume where you left off ------------------------------------------
  const positionsRef = useRef<Record<string, number>>({})
  const pendingSeekRef = useRef<number | null>(null)
  const lastSaveRef = useRef(0)

  const savePosition = useCallback(() => {
    const slug = stations[index]?.slug
    const audio = audioRef.current
    if (!slug || !audio) return

    const t = audio.currentTime
    const d = audio.duration
    // Drop the mark once it's effectively finished, so it starts clean next time.
    const nearEnd = Number.isFinite(d) && d > 0 && t > d - RESUME_MARGIN
    if (t > MIN_SAVED_POSITION && !nearEnd) positionsRef.current[slug] = t
    else delete positionsRef.current[slug]

    try {
      localStorage.setItem(POSITIONS_KEY, JSON.stringify(positionsRef.current))
      localStorage.setItem(LAST_KEY, slug)
    } catch {
      // Safari private mode — playback is unaffected.
    }
  }, [index, stations])

  // Restore on mount. A deep link always wins: /h/<slug> means "this one".
  useEffect(() => {
    try {
      positionsRef.current = JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? '{}') ?? {}
    } catch {
      positionsRef.current = {}
    }

    let target = initialIndex
    if (!initialSlug) {
      let last: string | null = null
      try {
        last = localStorage.getItem(LAST_KEY)
      } catch {
        last = null
      }
      const i = stations.findIndex((s) => s.slug === last)
      if (i >= 0) target = i
    }

    const slug = stations[target]?.slug
    pendingSeekRef.current = slug ? (positionsRef.current[slug] ?? null) : null
    if (target !== index) setIndex(target)
    // Mount only: this is the restore, not an ongoing sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // --- listening time, credited honestly -------------------------------------
  // Accumulated from timeupdate deltas rather than currentTime, so scrubbing to
  // the end doesn't report a full listen. Refs, not state: this changes ~4×/sec
  // and nothing renders from it.
  const heardRef = useRef(0)
  const lastTimeRef = useRef(0)
  const sentRef = useRef(0)
  const episodeIdRef = useRef<string | undefined>(station?.id)
  episodeIdRef.current = station?.id

  const report = useCallback((useBeacon = false) => {
    const episodeId = episodeIdRef.current
    const secondsHeard = Math.round(heardRef.current)
    if (!episodeId || secondsHeard <= 0 || secondsHeard === sentRef.current) return
    sentRef.current = secondsHeard

    const body = JSON.stringify({ episodeId, secondsHeard })
    if (useBeacon && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon('/api/play', new Blob([body], { type: 'application/json' }))
      return
    }
    void fetch('/api/play', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {
      // Analytics must never break playback.
    })
  }, [])

  useEffect(() => {
    const id = setInterval(() => report(), HEARTBEAT_MS)
    const flush = () => report(true)
    window.addEventListener('pagehide', flush)
    return () => {
      clearInterval(id)
      window.removeEventListener('pagehide', flush)
      report(true)
    }
  }, [report])

  // Closing the tab is the most likely way to leave mid-حكاية, so mark the spot
  // on the way out as well as on the timer.
  useEffect(() => {
    window.addEventListener('pagehide', savePosition)
    return () => {
      window.removeEventListener('pagehide', savePosition)
      savePosition()
    }
  }, [savePosition])

  // --- tuning ----------------------------------------------------------------
  const tune = useCallback(
    (next: number) => {
      if (next === index || !stations[next]) return

      // Mark where we got to before the station changes, and pick up the new
      // one wherever it was left.
      savePosition()
      pendingSeekRef.current = positionsRef.current[stations[next].slug] ?? null

      // Flush what was heard of the outgoing episode before the id changes.
      report()
      heardRef.current = 0
      sentRef.current = 0
      lastTimeRef.current = 0

      setIndex(next)
      setCurrentTime(0)
      setDuration(0)
      setNotice(null)

      // Keep the address bar on the tuned station so any share is a deep link,
      // without a router navigation that would re-render the whole scene.
      window.history.replaceState(null, '', `/h/${stations[next].slug}`)
    },
    [index, stations, report, savePosition],
  )

  const step = useCallback(
    (delta: number) => {
      if (stations.length === 0) return
      tune((index + delta + stations.length) % stations.length)
    },
    [index, stations.length, tune],
  )

  // When the station changes mid-playback, load the new source and keep going.
  const wasPlayingRef = useRef(false)
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const shouldResume = wasPlayingRef.current
    if (!station?.src) {
      audio.removeAttribute('src')
      audio.load()
      setPlaying(false)
      return
    }
    audio.src = station.src
    audio.load()
    if (shouldResume) {
      audio.play().catch(() => setPlaying(false))
    }
  }, [station?.src, station?.id])

  useEffect(() => {
    wasPlayingRef.current = playing
  }, [playing])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (!station?.src) {
      setNotice('ما فمّاش تسجيل مربوط للحكاية هذي بعد.')
      return
    }
    if (audio.paused) {
      audio.play().catch(() => setNotice('ما نجّمناش نشغّلو التسجيل. عاود جرّب.'))
    } else {
      audio.pause()
    }
  }, [station?.src])

  // --- volume ----------------------------------------------------------------
  // Restored from the last visit. Note that iOS ignores programmatic volume
  // entirely — there the hardware buttons are the control, and mute still works.
  useEffect(() => {
    try {
      const savedVolume = localStorage.getItem('aroui-volume')
      if (savedVolume !== null) {
        const v = Number(savedVolume)
        if (Number.isFinite(v) && v >= 0 && v <= 1) setVolume(v)
      }
      setMuted(localStorage.getItem('aroui-muted') === '1')
    } catch {
      // Safari private mode — defaults are fine.
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = volume
    audio.muted = muted
  }, [volume, muted, station?.id])

  const persist = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Non-fatal: the setting just won't survive a reload.
    }
  }

  const changeVolume = useCallback((value: number) => {
    const v = Math.min(1, Math.max(0, value))
    setVolume(v)
    persist('aroui-volume', String(v))
    // Dragging off zero is an unmute — nobody expects to have to click twice.
    if (v > 0) {
      setMuted(false)
      persist('aroui-muted', '0')
    }
  }, [])

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m
      persist('aroui-muted', next ? '1' : '0')
      return next
    })
  }, [])

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current
    if (!audio || !Number.isFinite(audio.duration)) return
    audio.currentTime = Math.min(Math.max(0, seconds), audio.duration)
  }, [])

  // Space plays/pauses, unless the user is typing or on a real control.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.code !== 'Space') return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON')) return
      e.preventDefault()
      toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle])

  return (
    <div className="radio-root">
      <TopBar
        onAbout={() => setAboutOpen(true)}
        volume={volume}
        muted={muted}
        onVolume={changeVolume}
        onToggleMute={toggleMute}
      />

      <main className="stage">
        <p className="eyebrow">Radio Tunis · 1938–1971</p>
        <h1 className="wordmark">
          خرافات
          <span className="sub">عبد العزيز العروي</span>
        </h1>
        <p className="kicker">
          كل يوم أحد، كان صوته يجمع العايلة حوالي الراديو. دوّر على الموجة واسمع الحكاية.
        </p>

        <section className="radio">
          <Dial stations={stations} index={index} onTune={tune} />

          {/* Keyed on the station so remounting replays the fade. */}
          <div className="tuned fade-in" key={station?.id ?? 'empty'}>
            <h2>{station?.titleAr ?? 'حكاية الأحد'}</h2>
            <p aria-live="polite">{notice ?? station?.descriptionAr ?? 'دوّر الموجة باش تبدا'}</p>
          </div>
        </section>
      </main>

      <Player
        station={station}
        playing={playing}
        currentTime={currentTime}
        duration={duration}
        onToggle={toggle}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        onSeek={seek}
      />

      <audio
        ref={audioRef}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false)
          savePosition()
        }}
        onEnded={() => {
          report()
          // Clears the mark: savePosition drops anything within RESUME_MARGIN
          // of the end, so a finished حكاية starts from the top next time.
          savePosition()
          step(1)
        }}
        onLoadedMetadata={(e) => {
          const audio = e.currentTarget
          const d = audio.duration
          setDuration(Number.isFinite(d) ? d : 0)

          // Resume point, applied once the duration is known so we can tell a
          // stale mark near the end from a real one.
          const resume = pendingSeekRef.current
          pendingSeekRef.current = null
          if (resume && Number.isFinite(d) && resume < d - RESUME_MARGIN) {
            audio.currentTime = resume
            setCurrentTime(resume)
            lastTimeRef.current = resume
            return
          }
          lastTimeRef.current = 0
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime
          const delta = t - lastTimeRef.current
          if (delta > 0 && delta <= MAX_CREDITED_STEP) heardRef.current += delta
          lastTimeRef.current = t
          setCurrentTime(t)

          // Throttled: timeupdate fires ~4×/sec and this touches localStorage.
          const now = Date.now()
          if (now - lastSaveRef.current > SAVE_EVERY_MS) {
            lastSaveRef.current = now
            savePosition()
          }
        }}
        onError={() => {
          if (station?.src) setNotice('التسجيل ما تحمّلش. عاود جرّب.')
          setPlaying(false)
        }}
      />

      {aboutOpen && <AboutSheet onClose={() => setAboutOpen(false)} />}
    </div>
  )
}
