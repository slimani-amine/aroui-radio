// The night-time Tunis skyline: two parallax SVG layers, minaret silhouettes,
// brass-lit windows, turbulence grain and a vignette. Every fill is a CSS
// variable so the day/night swap is a palette change, not a re-render.

/** Seeded PRNG so the server and the client lay out identical stars — Math.random() here would be a hydration mismatch. */
function mulberry32(seed: number) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const STARS = (() => {
  const rand = mulberry32(0x41726f75) // "Arou"
  return Array.from({ length: 70 }, () => ({
    left: `${(rand() * 100).toFixed(3)}%`,
    top: `${(rand() * 55).toFixed(3)}%`,
    delay: `${(rand() * 4).toFixed(2)}s`,
  }))
})()

export function Scene() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="sky" />
      <div className="stars">
        {STARS.map((s, i) => (
          <div key={i} className="star" style={{ left: s.left, top: s.top, animationDelay: s.delay }} />
        ))}
      </div>
      <div className="orb" />

      <div className="city">
        <svg className="layer-far" viewBox="0 0 1440 420" preserveAspectRatio="none">
          <g className="fill-far">
            <rect x="0" y="240" width="1440" height="180" />
            <rect x="60" y="190" width="120" height="60" />
            <rect x="240" y="205" width="90" height="45" />
            <rect x="700" y="185" width="140" height="70" />
            <rect x="980" y="200" width="110" height="55" />
            <rect x="1250" y="180" width="120" height="75" />
            {/* minaret */}
            <rect x="404" y="70" width="34" height="180" />
            <rect x="396" y="112" width="50" height="8" />
            <path d="M404 70 h34 v-14 h-34 z" />
            <circle cx="421" cy="46" r="9" />
            {/* dome */}
            <path d="M1120 250 a56 56 0 0 1 112 0 z" />
          </g>
        </svg>

        <svg className="layer-near" viewBox="0 0 1440 420" preserveAspectRatio="none">
          <g className="fill-near">
            <rect x="0" y="300" width="1440" height="120" />
            <rect x="-20" y="235" width="260" height="80" />
            <rect x="300" y="255" width="180" height="60" />
            <rect x="560" y="220" width="150" height="95" />
            <rect x="820" y="262" width="210" height="55" />
            <rect x="1120" y="230" width="340" height="88" />
            {/* second minaret */}
            <rect x="870" y="120" width="28" height="145" />
            <rect x="864" y="156" width="40" height="7" />
            <path d="M870 120 h28 v-16 h-28 z" />
          </g>
          <g className="fill-win win-group">
            <rect x="40" y="258" width="12" height="16" rx="2" />
            <rect x="86" y="258" width="12" height="16" rx="2" />
            <rect x="600" y="248" width="12" height="18" rx="2" />
            <rect x="646" y="278" width="12" height="18" rx="2" />
            <rect x="1180" y="256" width="14" height="18" rx="2" />
            <rect x="1240" y="256" width="14" height="18" rx="2" />
            <rect x="1330" y="284" width="14" height="18" rx="2" />
            <rect x="352" y="282" width="12" height="16" rx="2" />
          </g>
        </svg>
      </div>

      <div className="haze" />
      <div className="grain" />
      <div className="vignette" />
    </div>
  )
}
