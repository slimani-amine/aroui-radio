'use client'

type Props = {
  volume: number
  muted: boolean
  onVolume: (value: number) => void
  onToggleMute: () => void
}

/** Playback volume, in the top bar next to the clock and the theme toggle. */
export function VolumeControl({ volume, muted, onVolume, onToggleMute }: Props) {
  const shown = muted ? 0 : volume

  return (
    <div className="volume">
      <button
        className="icon-btn vol-btn"
        onClick={onToggleMute}
        title={muted ? 'رجّع الصوت' : 'اسكت الصوت'}
        aria-label={muted ? 'رجّع الصوت' : 'اسكت الصوت'}
        aria-pressed={muted}
      >
        {/* Mirrored — RTL convention points the cone the other way. */}
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          style={{ transform: 'scaleX(-1)' }}
        >
          <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z" fill="currentColor" stroke="none" />
          {muted ? (
            <>
              <path d="M16 9.5l4.5 5" />
              <path d="M20.5 9.5l-4.5 5" />
            </>
          ) : (
            <>
              <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
              <path d="M18.2 6.8a7.5 7.5 0 0 1 0 10.4" />
            </>
          )}
        </svg>
      </button>

      <input
        className="vol-slider"
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={shown}
        onChange={(e) => onVolume(Number(e.target.value))}
        aria-label="مستوى الصوت"
        aria-valuetext={`${Math.round(shown * 100)}٪`}
        style={{ '--vol': `${shown * 100}%` } as React.CSSProperties}
      />
    </div>
  )
}
