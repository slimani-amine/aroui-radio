/** 2412 → "40:12". Mirrors the prototype's `fmt`, but handles hour-long recordings. */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

/** Arabic dual/plural is not English plural: 1 → يسمع, otherwise يسمعو. */
export function listenersLabel(n: number): string {
  return `${n} ${n === 1 ? 'يسمع' : 'يسمعو'} توّا`
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '—'
  const mb = bytes / 1_048_576
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`
}
