// Three backgrounds, each with a full day and night palette.
//
// All three are rendered and CSS shows the active one, keyed off `data-scene`
// on <html>. That keeps this a server component and lets the pre-paint script
// pick the scene before first paint — swapping in JS would mean a flash of the
// wrong skyline on every load.
//
// The art never names a colour. Every shape uses fill-far / fill-near / fill-win,
// so a scene's two palettes are the only thing that differs between day and
// night, and adding a scene is art plus tokens, never new CSS rules.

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

/** Rooftops and minarets — the original scene. */
function Tunis() {
  return (
    <div className="scene-art" data-scene-art="tunis">
      <svg className="layer-far" viewBox="0 0 1440 420" preserveAspectRatio="none">
        <g className="fill-far">
          <rect x="0" y="240" width="1440" height="180" />
          <rect x="60" y="190" width="120" height="60" />
          <rect x="240" y="205" width="90" height="45" />
          <rect x="700" y="185" width="140" height="70" />
          <rect x="980" y="200" width="110" height="55" />
          <rect x="1250" y="180" width="120" height="75" />
          <rect x="404" y="70" width="34" height="180" />
          <rect x="396" y="112" width="50" height="8" />
          <path d="M404 70 h34 v-14 h-34 z" />
          <circle cx="421" cy="46" r="9" />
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
  )
}

/** The old town: stacked rooftops climbing to two minarets. */
function Medina() {
  return (
    <div className="scene-art" data-scene-art="medina">
      <svg className="layer-far" viewBox="0 0 1440 420" preserveAspectRatio="none">
        <g className="fill-far">
          <path d="M-20 420V245H120V225H260V205H410V220H560V235H710V245H860V230H1010V215H1160V235H1300V250H1460V420Z" />
          <path d="M70 420V250H105V220H140V250H175V420Z" />
          <path d="M175 420V250H210V220H245V250H280V420Z" />
          <path d="M280 420V250H315V220H350V250H385V420Z" />
          <path d="M385 420V250H420V220H455V250H490V420Z" />
          <path d="M490 420V250H525V225H560V250H595V420Z" />
          <path d="M595 420V420H760V250H800V220H840V250H880V420Z" />
          <path d="M900 420V245H1030V220H1160V235H1290V250H1460V420Z" />
          <path d="M0 250V215H45V190H95V210H145V230H195V250Z" />
          <path d="M1120 235V200H1160V175H1200V200H1240V235Z" />
          <path d="M1210 235V205H1250V180H1290V205H1330V235Z" />
          <path d="M1270 420V275H1320V245H1370V275H1420V420Z" />
          <path d="M40 420V310H95V285H150V310H205V420Z" />
          <path d="M300 420V300H360V270H420V300H480V420Z" />
          <path d="M1000 420V300H1060V270H1120V300H1180V420Z" />
          <path d="M1360 420V285H1410V260H1460V420Z" />
          <path d="M510 420V215H540V170H570V215H600V420Z" />
          <path d="M530 170H580L555 140Z" />
        </g>
      </svg>

      <svg className="layer-near" viewBox="0 0 1440 420" preserveAspectRatio="none">
        <g className="fill-near">
          <path d="M-20 420V290H35V270H85V250H135V225H185V205H235V225H285V250H335V275H385V300H435V420Z" />
          <path d="M1000 420V285H1050V260H1100V235H1150V210H1200V190H1250V215H1300V240H1350V265H1400V290H1460V420Z" />

          <path d="M-20 420V255H35V235H80V210H125V185H170V210H215V235H260V255H305V420Z" />
          <path d="M1135 420V245H1180V220H1225V195H1270V170H1315V195H1360V220H1405V245H1460V420Z" />

          <path d="M0 420V330H70V295H140V270H210V245H280V270H350V300H420V330H500V420Z" />
          <path d="M940 420V330H1010V300H1080V270H1150V245H1220V270H1290V295H1360V330H1460V420Z" />

          <path d="M145 420V215H185V185H225V160H265V185H305V215H345V420Z" />
          <path d="M155 215V180H190V145H225V125H260V145H295V180H330V215Z" />

          <path d="M1090 420V205H1130V175H1170V150H1210V175H1250V205H1290V420Z" />
          <path d="M1100 205V170H1135V135H1170V115H1205V135H1240V170H1280V205Z" />

          <path d="M-20 420V300H40V275H100V250H160V275H220V300H280V420Z" />
          <path d="M1160 420V300H1220V275H1280V250H1340V275H1400V300H1460V420Z" />

          <path d="M330 420V285H360V250H390V220H420V250H450V285H480V420Z" />
          <path d="M960 420V285H990V250H1020V220H1050V250H1080V285H1110V420Z" />

          <path d="M500 420V350H545V330H590V350H635V420Z" />
          <path d="M635 420V350H680V330H725V350H770V420Z" />
          <path d="M770 420V350H815V330H860V350H905V420Z" />
          <path d="M905 420V350H950V330H995V350H1040V420Z" />

          <path d="M535 420V255H625V235H715V255H805V420Z" />
          <path d="M545 255V205H575V175H605V205H635V255Z" />
          <path d="M635 255V205H665V175H695V205H725V255Z" />
          <path d="M725 255V205H755V175H785V205H815V255Z" />

          <path d="M60 420V315H105V285H150V315H195V420Z" />
          <path d="M1245 420V315H1290V285H1335V315H1380V420Z" />

          <path d="M215 420V330H250V300H285V270H320V300H355V330H390V420Z" />
          <path d="M1050 420V330H1085V300H1120V270H1155V300H1190V330H1225V420Z" />

          <path d="M25 420V345H75V325H125V345H175V420Z" />
          <path d="M1265 420V345H1315V325H1365V345H1415V420Z" />

          <path d="M375 420V310H400V270H425V235H450V270H475V310H500V420Z" />
          <path d="M940 420V310H965V270H990V235H1015V270H1040V310H1065V420Z" />

          <path d="M515 420V305H545V275H575V250H605V275H635V305H665V420Z" />
          <path d="M815 420V305H845V275H875V250H905V275H935V305H965V420Z" />

          <path d="M55 420V350H90V325H125V350H160V420Z" />
          <path d="M1280 420V350H1315V325H1350V350H1385V420Z" />

          <path d="M90 420V190H120V150H150V190H180V420Z" />
          <path d="M76 150H164L120 112Z" />
          <path d="M95 150H145V130H95Z" />

          <path d="M1270 420V205H1300V165H1330V205H1360V420Z" />
          <path d="M1256 165H1344L1300 127Z" />
          <path d="M1275 165H1325V145H1275Z" />

          <path d="M255 420V330H285V295H315V270H345V295H375V330H405V420Z" />
          <path d="M1035 420V330H1065V295H1095V270H1125V295H1155V330H1185V420Z" />

          <path d="M430 420V290H470V255H510V290H550V420Z" />
          <path d="M890 420V290H930V255H970V290H1010V420Z" />

          <path d="M0 420V385H60V365H120V385H180V420Z" />
          <path d="M1260 420V385H1320V365H1380V385H1460V420Z" />
        </g>

        <g className="fill-win win-group">
          <rect x="112" y="210" width="12" height="18" rx="2" />
          <rect x="203" y="245" width="12" height="18" rx="2" />
          <rect x="288" y="300" width="12" height="18" rx="2" />
          <rect x="1187" y="215" width="12" height="18" rx="2" />
          <rect x="1278" y="265" width="12" height="18" rx="2" />
          <rect x="1360" y="305" width="12" height="18" rx="2" />
          <rect x="590" y="280" width="12" height="18" rx="2" />
          <rect x="850" y="280" width="12" height="18" rx="2" />
        </g>
      </svg>
    </div>
  )
}

/** A coastal town: minarets, a dome, stepped houses and lateen-sail boats. */
function Sea() {
  return (
    <div className="scene-art" data-scene-art="sea">
      <svg className="layer-far" viewBox="0 0 1440 420" preserveAspectRatio="none">
        <g className="fill-far">
          <path d="M-20 420V245L90 230L160 190L240 205L320 155L410 175L500 205L580 220L680 215L760 225L850 215L940 230L1030 195L1110 210L1200 175L1280 195L1370 180L1460 205V420Z" />
          <path d="M60 245V215H135V190H205V165H275V140H350V170H430V205H500V245Z" />
          <path d="M930 420V230H1000V210H1065V185H1130V165H1200V190H1260V210H1330V185H1400V220H1460V420Z" />
          <path d="M520 420V270H610V250H680V230H745V250H820V275H900V420Z" />
          <path d="M190 420V255H245V220H300V190H350V210H400V245H450V420Z" />
          <circle cx="1080" cy="210" r="42" />
          <path d="M1038 210Q1080 155 1122 210V250H1038Z" />
          <path d="M350 180V105H375V180Z" />
          <path d="M340 105H385L362 82Z" />
          <path d="M342 112H383V126H342Z" />
          <path d="M720 420V300L770 275L820 300V420Z" />
          <path d="M770 275V210H775V275Z" />
          <path d="M772 215L820 245H772Z" />
        </g>
      </svg>

      <svg className="layer-near" viewBox="0 0 1440 420" preserveAspectRatio="none">
        <g className="fill-near">
          <path d="M-20 420V335L45 320L95 285L155 270L210 235L275 220L330 185L390 205L450 175L505 195L555 225L610 245L665 260L720 270L775 268L830 270L885 255L940 250L990 235L1045 220L1100 240L1150 210L1210 225L1265 255L1325 240L1380 270L1460 250V420Z" />
          <path d="M-20 420V350L35 340V315H90V285H145V300H195V260H245V235H300V250H350V215H405V245H455V280H505V420Z" />
          <path d="M1050 420V300H1100V275H1150V250H1200V220H1250V245H1305V270H1360V245H1410V220H1460V420Z" />
          <path d="M112 285V235H145V175H178V235H210V285Z" />
          <path d="M130 175H195L163 140Z" />
          <path d="M148 170H178V125H148Z" />
          <path d="M140 125H186L163 98Z" />
          <path d="M1175 275V190H1205V275Z" />
          <path d="M1160 190H1220L1190 158Z" />
          <path d="M1180 188H1200V140H1180Z" />
          <path d="M1172 140H1208L1190 118Z" />
          <path d="M245 420V305H285V270H330V245H375V220H425V245H470V275H515V315H555V420Z" />
          <path d="M275 270V225H315V190H355V155H395V190H435V225H475V270Z" />
          <path d="M285 225H325V195H365V165H405V195H445V225Z" />
          <path d="M330 190V150H365V190Z" />
          <path d="M320 150H375L347 120Z" />
          <path d="M1290 420V305H1335V275H1380V245H1420V285H1460V420Z" />
          <path d="M0 420V375H70V340H125V420Z" />
          <path d="M590 420V375H635V355H680V420Z" />
          <path d="M805 420V365H850V345H895V420Z" />
          <path d="M940 420V375H985V350H1030V420Z" />
          <path d="M445 420V390L470 370L495 390V420Z" />
          <path d="M1020 420V390L1045 370L1070 390V420Z" />

          <path d="M570 420V355L620 330L670 355V420Z" />
          <path d="M620 330V230H626V330Z" />
          <path d="M623 235L675 270H623Z" />
          <path d="M623 250L570 280H623Z" />
          <path d="M675 420V365L725 340L775 365V420Z" />
          <path d="M725 340V255H731V340Z" />
          <path d="M728 260L780 292H728Z" />
          <path d="M728 275L680 300H728Z" />
          <path d="M775 420V380L825 355L875 380V420Z" />
          <path d="M825 355V285H831V355Z" />
          <path d="M828 290L875 320H828Z" />

          <path d="M-20 420V390L30 375L80 390V420Z" />
          <path d="M1380 420V370L1420 350L1460 370V420Z" />
        </g>

        <g className="fill-win win-group">
          <rect x="300" y="205" width="13" height="18" rx="2" />
          <rect x="370" y="175" width="13" height="18" rx="2" />
          <rect x="425" y="235" width="13" height="18" rx="2" />
          <rect x="1178" y="230" width="13" height="18" rx="2" />
          <rect x="1268" y="275" width="13" height="18" rx="2" />
          <rect x="1350" y="285" width="13" height="18" rx="2" />
          <rect x="612" y="350" width="13" height="18" rx="2" />
          <rect x="716" y="360" width="13" height="18" rx="2" />
        </g>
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
        <Tunis />
        <Medina />
        <Sea />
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
