// Three backgrounds, each with a full day and night palette.
//
// All three are rendered and CSS shows the active one, keyed off `data-scene`
// on <html>. That keeps this a server component and lets the pre-paint script
// pick the scene before first paint — swapping in JS would mean a flash of the
// wrong skyline on every load.
//
// The art never names a colour. Every path belongs to a layer kind (far, mid,
// near, shade, win…) painted from palette tokens, so a scene's two palettes are
// the only thing that differs between day and night, and adding a scene is art
// plus tokens, never new CSS rules. The shapes themselves live in lib/scene-art.

import { SCENES, type SceneId } from '@/lib/scenes'
import { ART_H, ART_W, SCENE_ART } from '@/lib/scene-art'

/** Seeded PRNG so server and client lay out identical stars — Math.random() here is a hydration mismatch. */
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

// --- ambience particles ---------------------------------------------------
// Repeating gradients read as a moving grid, never as weather. What sells rain
// is variety: every drop at its own depth, length, speed and angle. So these
// are individual elements, generated from the same seeded PRNG as the stars so
// server and client agree.
const n2 = (v: number) => v.toFixed(2)

/** Falling drops. Near ones are longer, faster and more opaque than far ones. */
const RAIN = (() => {
  const rand = mulberry32(0x7261696e) // "rain"
  return Array.from({ length: 150 }, () => {
    const depth = rand() // 0 = far, 1 = near
    const duration = 1.5 - depth * 0.85
    return {
      left: n2(rand() * 104 - 2),
      len: n2(9 + depth * 20),
      width: depth > 0.72 ? 1.6 : 1,
      opacity: n2(0.16 + depth * 0.5),
      drift: n2(-26 - depth * 62),
      duration: n2(duration),
      // Negative delay starts each drop mid-fall, so there's no empty first second.
      delay: n2(-rand() * duration),
    }
  })
})()

/** Embers off the brazier: rise, wobble, burn out. */
const EMBERS = (() => {
  const rand = mulberry32(0x66697265) // "fire"
  return Array.from({ length: 22 }, () => {
    const duration = 2.6 + rand() * 3.4
    return {
      left: n2(26 + rand() * 48),
      size: n2(1.6 + rand() * 2.4),
      drift: n2(rand() * 90 - 45),
      rise: n2(28 + rand() * 34),
      duration: n2(duration),
      delay: n2(-rand() * duration),
    }
  })
})()

/** Dust carried sideways on the gust. */
const MOTES = (() => {
  const rand = mulberry32(0x77696e64) // "wind"
  return Array.from({ length: 34 }, () => {
    const duration = 7 + rand() * 9
    return {
      top: n2(rand() * 88),
      size: n2(1.4 + rand() * 2.6),
      sway: n2(10 + rand() * 26),
      opacity: n2(0.12 + rand() * 0.3),
      duration: n2(duration),
      delay: n2(-rand() * duration),
    }
  })
})()

/** Light breaking on water — short dashes low in the frame, twinkling. */
const SPARKS = (() => {
  const rand = mulberry32(0x73656100) // "sea"
  return Array.from({ length: 54 }, () => {
    const duration = 2.2 + rand() * 3.6
    return {
      left: n2(rand() * 100),
      // Clustered toward the waterline rather than spread evenly.
      bottom: n2(2 + rand() * rand() * 34),
      width: n2(6 + rand() * 20),
      opacity: n2(0.2 + rand() * 0.5),
      duration: n2(duration),
      delay: n2(-rand() * duration),
    }
  })
})()

/** One scene's skyline. Paths come pre-sorted back to front from lib/scene-art. */
function SceneArt({ id }: { id: SceneId }) {
  return (
    <div className="scene-art" data-scene-art={id}>
      <svg viewBox={`0 0 ${ART_W} ${ART_H}`} preserveAspectRatio="xMidYMax slice">
        {SCENE_ART[id].map((layer, i) => (
          <path key={i} className={`art-${layer.kind}`} d={layer.d} fillRule={layer.evenodd ? 'evenodd' : undefined} />
        ))}
      </svg>
    </div>
  )
}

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
        {SCENES.map((s) => (
          <SceneArt key={s.id} id={s.id} />
        ))}
      </div>

      <div className="haze" />
      <div className="grain" />

      {/* One overlay per ambience layer. All are mounted and idle; CSS fades in
          and un-pauses whichever are playing, keyed off `data-amb` on <html>.
          Mounting them up front means the effect crossfades with the sound
          instead of popping in a frame late. */}
      <div className="fx fx-rain">
        {RAIN.map((d, i) => (
          <span
            key={i}
            className="drop"
            style={
              {
                left: `${d.left}%`,
                height: `${d.len}px`,
                width: `${d.width}px`,
                opacity: d.opacity,
                animationDuration: `${d.duration}s`,
                animationDelay: `${d.delay}s`,
                '--drift': `${d.drift}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="fx fx-wind">
        {MOTES.map((m, i) => (
          <span
            key={i}
            className="mote"
            style={
              {
                top: `${m.top}%`,
                width: `${m.size}px`,
                height: `${m.size}px`,
                opacity: m.opacity,
                animationDuration: `${m.duration}s`,
                animationDelay: `${m.delay}s`,
                '--sway': `${m.sway}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="fx fx-sea">
        {SPARKS.map((s, i) => (
          <span
            key={i}
            className="spark"
            style={
              {
                left: `${s.left}%`,
                bottom: `${s.bottom}%`,
                width: `${s.width}px`,
                '--op': s.opacity,
                animationDuration: `${s.duration}s`,
                animationDelay: `${s.delay}s`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="fx fx-fire">
        {EMBERS.map((e, i) => (
          <span
            key={i}
            className="ember"
            style={
              {
                left: `${e.left}%`,
                width: `${e.size}px`,
                height: `${e.size}px`,
                animationDuration: `${e.duration}s`,
                animationDelay: `${e.delay}s`,
                '--drift': `${e.drift}px`,
                '--rise': `${e.rise}vh`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="vignette" />
    </div>
  )
}
