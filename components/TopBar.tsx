'use client'

import { useEffect, useState } from 'react'
import { listenersLabel } from '@/lib/format'
import { VolumeControl } from './VolumeControl'
import { AmbienceMenu } from './AmbienceMenu'
import { SceneMenu } from './SceneMenu'

function Clock() {
  // Renders empty on the server: the visitor's local time is not knowable there,
  // and guessing produces a hydration mismatch on every page load.
  const [time, setTime] = useState<string>('')

  useEffect(() => {
    const tick = () =>
      setTime(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))
    tick()
    const id = setInterval(tick, 10_000)
    return () => clearInterval(id)
  }, [])

  return (
    <span className="clock" suppressHydrationWarning>
      {time || '—'}
    </span>
  )
}

function ThemeToggle() {
  const [theme, setTheme] = useState<'day' | 'night'>('night')

  // The pre-paint script in the root layout already set data-theme; read it back
  // rather than deciding again, so the toggle starts in the state on screen.
  useEffect(() => {
    const current = document.documentElement.dataset.theme
    setTheme(current === 'day' ? 'day' : 'night')
  }, [])

  const toggle = () => {
    const next = theme === 'day' ? 'night' : 'day'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('aroui-theme', next)
    } catch {
      // Safari private mode. The theme still applies for this page view.
    }
    setTheme(next)
  }

  return (
    <button
      className="theme-toggle"
      onClick={toggle}
      aria-label="بدّل بين النهار والليل"
      aria-pressed={theme === 'day'}
    >
      <span className="knob" />
    </button>
  )
}

/** Live listener count. Shows a quiet offline dot rather than inventing a number. */
function Presence() {
  const [count, setCount] = useState<number | null>(null)
  const [online, setOnline] = useState(false)

  useEffect(() => {
    // One anonymous id per tab, not per person — it identifies nothing and dies
    // with the tab.
    const id = crypto.randomUUID()
    let timer: ReturnType<typeof setTimeout>
    let stopped = false

    const ping = async () => {
      try {
        const res = await fetch(`/api/presence?id=${id}`, { cache: 'no-store' })
        if (!res.ok) throw new Error(String(res.status))
        const { count, nextPingMs } = await res.json()
        if (stopped) return
        setCount(count)
        setOnline(true)
        timer = setTimeout(ping, nextPingMs ?? 20_000)
      } catch {
        if (stopped) return
        setOnline(false)
        // Back off a little on failure rather than hammering a down endpoint.
        timer = setTimeout(ping, 30_000)
      }
    }
    void ping()

    // Drop out of the count immediately on close instead of waiting to expire.
    // `keepalive` lets the request outlive the page; sendBeacon can't be used
    // here because it only ever issues a POST.
    const bye = () => {
      void fetch(`/api/presence?id=${id}`, { method: 'DELETE', keepalive: true }).catch(() => {})
    }
    window.addEventListener('pagehide', bye)

    return () => {
      stopped = true
      clearTimeout(timer)
      window.removeEventListener('pagehide', bye)
      bye()
    }
  }, [])

  return (
    <div className="tb-group live">
      <span className={`dot${online ? '' : ' offline'}`} />
      <span>{count === null ? 'تربط…' : listenersLabel(count)}</span>
    </div>
  )
}

type TopBarProps = {
  onAbout: () => void
  volume: number
  muted: boolean
  onVolume: (value: number) => void
  onToggleMute: () => void
}

export function TopBar({ onAbout, volume, muted, onVolume, onToggleMute }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="tb-group">
        <Clock />
        <ThemeToggle />
        <VolumeControl volume={volume} muted={muted} onVolume={onVolume} onToggleMute={onToggleMute} />
        <SceneMenu />
        <AmbienceMenu />
      </div>

      <Presence />

      <div className="tb-group hide-sm">
        <button className="tb-link" onClick={onAbout}>
         العروي ↗
        </button>
      </div>
    </header>
  )
}
