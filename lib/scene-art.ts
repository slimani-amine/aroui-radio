// The skyline art, as path data.
//
// Scenes are composed from a small vocabulary — cube house, dome, the two kinds
// of Tunisian minaret, palm, horseshoe arch — rather than typed out point by
// point, so a building can be moved or resized by changing one number and the
// three scenes stay in one hand.
//
// Everything here is deterministic (seeded PRNG, rounded output), so the
// server-rendered markup is stable. Nothing names a colour: each path belongs
// to a layer kind, and CSS paints the kind from the scene's palette tokens.

import type { SceneId } from './scenes'

export type LayerKind = 'far' | 'mid' | 'near' | 'shade' | 'tree' | 'win' | 'water' | 'glint' | 'line'
export type Layer = { kind: LayerKind; d: string; evenodd?: boolean }

export const ART_W = 1440
export const ART_H = 420
/** Shapes run past the bottom edge so sub-pixel rounding never opens a gap. */
const G = ART_H + 10

const f = (n: number) => String(Math.round(n * 10) / 10)

function prng(seed: number) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// --- primitives -------------------------------------------------------------

const rect = (x: number, y: number, w: number, h: number) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`
/** A rect from `top` down to the ground. */
const block = (x: number, top: number, w: number) => rect(x, top, w, G - top)
const circle = (cx: number, cy: number, r: number) =>
  `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`
const poly = (...p: number[]) => {
  let d = ''
  for (let i = 0; i < p.length; i += 2) d += `${i ? 'L' : 'M'}${f(p[i])} ${f(p[i + 1])}`
  return d + 'Z'
}

/** Round-headed opening: a window or a plain door. */
const arch = (x: number, base: number, w: number, h: number) =>
  `M${f(x)} ${f(base)}V${f(base - h + w / 2)}a${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(w)} 0V${f(base)}Z`

/** Horseshoe arch — the curve carries on past the half circle before it meets the jambs. */
function horseshoe(x: number, base: number, w: number, h: number) {
  const r = w * 0.56
  const cy = base - h + r
  const spring = cy + Math.sqrt(r * r - (w * w) / 4)
  return `M${f(x)} ${f(base)}V${f(spring)}A${f(r)} ${f(r)} 0 1 1 ${f(x + w)} ${f(spring)}V${f(base)}Z`
}

const finial = (cx: number, top: number, h: number) =>
  rect(cx - 0.7, top - h, 1.4, h + 1) + circle(cx, top - h * 0.45, 1.5) + circle(cx, top - h, 1.9)

/** Slightly pointed dome on a low drum. `base` is the top of whatever it sits on. */
function dome(cx: number, base: number, rx: number, ry = rx, drum = rx * 0.22) {
  const b = base - drum
  return (
    rect(cx - rx * 1.06, b, rx * 2.12, drum + 1) +
    `M${f(cx - rx)} ${f(b)}C${f(cx - rx)} ${f(b - ry * 0.72)} ${f(cx - rx * 0.5)} ${f(b - ry * 1.02)} ${f(cx)} ${f(b - ry * 1.1)}` +
    `C${f(cx + rx * 0.5)} ${f(b - ry * 1.02)} ${f(cx + rx)} ${f(b - ry * 0.72)} ${f(cx + rx)} ${f(b)}Z` +
    finial(cx, b - ry * 1.08, Math.max(5, rx * 0.3))
  )
}

/** A row of pointed merlons along a parapet. */
function merlons(x: number, y: number, w: number, n: number, mh = 5) {
  const mw = w / (2 * n - 1)
  let d = ''
  for (let i = 0; i < n; i++) {
    const a = x + i * 2 * mw
    d += poly(a, y + 0.5, a, y - mh * 0.55, a + mw / 2, y - mh, a + mw, y - mh * 0.55, a + mw, y + 0.5)
  }
  return d
}

/** Square Maghrebi minaret (Zitouna, Kairouan): shaft, crenellated gallery, lantern, small dome. */
function minaretSquare(cx: number, base: number, w: number, h: number) {
  const top = base - h
  const lw = w * 0.52
  const lh = w * 0.95
  const lt = top - 3 - lh
  const body =
    rect(cx - w / 2, top, w, G - top) +
    rect(cx - w / 2 - 2.5, top - 3, w + 5, 3.5) +
    merlons(cx - w / 2 - 2.5, top - 3, w + 5, 5, w * 0.2) +
    rect(cx - lw / 2, lt, lw, lh + 1) +
    rect(cx - lw / 2 - 1.5, lt - 2, lw + 3, 2.5) +
    dome(cx, lt - 2, lw * 0.42, lw * 0.5, 1)
  const ww = w * 0.2
  const win =
    arch(cx - ww * 1.35, top + w * 1.05, ww, w * 0.55) +
    arch(cx + ww * 0.35, top + w * 1.05, ww, w * 0.55) +
    arch(cx - ww * 0.5, top + w * 2.3, ww, w * 0.5) +
    arch(cx - lw * 0.2, lt + lh * 0.8, lw * 0.4, lh * 0.55)
  return { body, win }
}

/** Slender Ottoman minaret (Hammouda Pacha): pencil shaft, covered balcony, pointed cap. */
function minaretOttoman(cx: number, base: number, w: number, h: number) {
  const top = base - h
  const uw = w * 0.62
  const uh = h * 0.16
  return (
    rect(cx - w / 2, top, w, G - top) +
    poly(cx - w / 2, top + 6, cx - w / 2 - 4, top, cx + w / 2 + 4, top, cx + w / 2, top + 6) +
    rect(cx - w / 2 - 4.5, top - 4.5, w + 9, 1.4) +
    rect(cx - w / 2 - 4, top - 4, 1, 4) +
    rect(cx + w / 2 + 3, top - 4, 1, 4) +
    rect(cx - uw / 2, top - uh, uw, uh + 1) +
    poly(cx - w / 2 - 5, top - uh * 0.55, cx, top - uh * 0.8, cx + w / 2 + 5, top - uh * 0.55, cx + w / 2 + 5, top - uh * 0.48, cx - w / 2 - 5, top - uh * 0.48) +
    poly(cx - uw / 2 - 1.5, top - uh, cx, top - uh - w * 1.5, cx + uw / 2 + 1.5, top - uh) +
    finial(cx, top - uh - w * 1.42, 6)
  )
}

/** Date palm: tapering trunk and arcing fronds. `lean` shifts the crown sideways. */
function palm(x: number, base: number, h: number, s = h * 0.42, lean = 0) {
  const tx = x + lean
  const ty = base - h
  let d = `M${f(x - 1.9)} ${f(base)}Q${f(x + lean * 0.2 - 1.4)} ${f(base - h * 0.5)} ${f(tx - 1)} ${f(ty)}h2Q${f(x + lean * 0.2 + 1.6)} ${f(base - h * 0.5)} ${f(x + 2.1)} ${f(base)}Z`
  for (const [deg, k] of [[8, 0.95], [38, 1], [68, 0.85], [100, 0.8], [128, 0.9], [156, 1], [186, 0.92], [-20, 0.75], [212, 0.72]] as const) {
    const a = (deg * Math.PI) / 180
    const L = s * k
    const ex = tx + L * Math.cos(a)
    const ey = ty - L * Math.sin(a) + L * 0.5
    const qx = tx + L * 0.55 * Math.cos(a)
    const qy = ty - L * 0.55 * Math.sin(a) - L * 0.22
    d += `M${f(tx)} ${f(ty)}Q${f(qx)} ${f(qy)} ${f(ex)} ${f(ey)}Q${f(qx)} ${f(qy + L * 0.26)} ${f(tx)} ${f(ty + 1.5)}Z`
  }
  return d + circle(tx, ty + 1, 2.4)
}

const cypress = (x: number, base: number, h: number, w = h * 0.11) =>
  `M${f(x - w)} ${f(base)}Q${f(x - w * 1.5)} ${f(base - h * 0.45)} ${f(x)} ${f(base - h)}Q${f(x + w * 1.5)} ${f(base - h * 0.45)} ${f(x + w)} ${f(base)}Z`

/** A cat on the parapet, looking left. */
function cat(x: number, base: number, s = 13) {
  return (
    `M${f(x)} ${f(base)}C${f(x - 0.42 * s)} ${f(base)} ${f(x - 0.32 * s)} ${f(base - 0.62 * s)} ${f(x - 0.05 * s)} ${f(base - 0.64 * s)}C${f(x + 0.34 * s)} ${f(base - 0.6 * s)} ${f(x + 0.4 * s)} ${f(base)} ${f(x)} ${f(base)}Z` +
    circle(x - 0.14 * s, base - 0.74 * s, 0.17 * s) +
    poly(x - 0.3 * s, base - 0.8 * s, x - 0.27 * s, base - 1.02 * s, x - 0.15 * s, base - 0.86 * s) +
    poly(x - 0.12 * s, base - 0.87 * s, x - 0.01 * s, base - 1.02 * s, x + 0.03 * s, base - 0.8 * s) +
    `M${f(x + 0.2 * s)} ${f(base)}Q${f(x + 0.72 * s)} ${f(base + 0.02 * s)} ${f(x + 0.6 * s)} ${f(base - 0.42 * s)}L${f(x + 0.52 * s)} ${f(base - 0.4 * s)}Q${f(x + 0.58 * s)} ${f(base - 0.1 * s)} ${f(x + 0.2 * s)} ${f(base - 0.09 * s)}Z`
  )
}

/** Lateen-rigged fishing boat. Returns hull and sail separately so they can take different tones. */
function boat(x: number, y: number, s: number, flip = 1) {
  const k = flip
  const hull =
    `M${f(x - s * k)} ${f(y - s * 0.16)}L${f(x + s * 1.05 * k)} ${f(y - s * 0.2)}Q${f(x + s * 0.8 * k)} ${f(y + s * 0.16)} ${f(x + s * 0.55 * k)} ${f(y + s * 0.16)}L${f(x - s * 0.6 * k)} ${f(y + s * 0.16)}Q${f(x - s * 0.92 * k)} ${f(y + s * 0.12)} ${f(x - s * k)} ${f(y - s * 0.16)}Z` +
    rect(x - 0.5, y - s * 1.25, 1, s * 1.15)
  const sail = `M${f(x - s * 0.72 * k)} ${f(y - s * 0.3)}Q${f(x - s * 0.1 * k)} ${f(y - s * 0.95)} ${f(x + s * 0.3 * k)} ${f(y - s * 1.7)}Q${f(x + s * 0.5 * k)} ${f(y - s * 0.9)} ${f(x + s * 0.5 * k)} ${f(y - s * 0.34)}Z`
  return { hull, sail }
}

/** A run of flat-roofed blocks at varying heights, with the odd dome, parapet or stair hut. */
function skyline(seed: number, x0: number, x1: number, topMin: number, topMax: number, wMin: number, wMax: number) {
  const rand = prng(seed)
  let d = ''
  let x = x0
  while (x < x1) {
    const w = wMin + rand() * (wMax - wMin)
    const top = topMin + rand() * (topMax - topMin)
    d += block(x, top, w + 1)
    const k = rand()
    if (k < 0.16) d += dome(x + w / 2, top, w * 0.2)
    else if (k < 0.3) d += merlons(x + 2, top, w - 4, Math.max(3, Math.round(w / 9)), 3.5)
    else if (k < 0.48) d += rect(x + w * (0.15 + rand() * 0.4), top - 7, w * 0.3, 8)
    else if (k < 0.56) d += rect(x + w * 0.3, top - 11, 4, 12) + rect(x + w * 0.3 - 1, top - 12, 6, 1.5)
    x += w
  }
  return d
}

/** Collects paths per layer kind, so a helper can contribute to several at once. */
class Canvas {
  private parts: Layer[] = []
  add(kind: LayerKind, d: string, evenodd = false) {
    const last = this.parts[this.parts.length - 1]
    if (last && last.kind === kind && !evenodd && !last.evenodd) last.d += d
    else this.parts.push({ kind, d, evenodd: evenodd || undefined })
    return this
  }
  /**
   * Whitewashed cube house: lit face plus a shadowed return on the left, which
   * is what stops the day palette reading as a flat cut-out. `wins` are window
   * positions relative to the top-left corner.
   */
  cube(x: number, top: number, w: number, wins: [number, number][] = [], side = 0.24) {
    this.add('near', block(x, top, w))
    this.add('shade', block(x, top, w * side) + rect(x, top, w, 2.2))
    if (wins.length) this.add('win', wins.map(([dx, dy]) => arch(x + dx, top + dy + 13, 7.5, 13)).join(''))
    return this
  }
  done() {
    return this.parts
  }
}

// --- scenes -----------------------------------------------------------------

/** تونس العاصمة — rooftops stepping down to the lake, Boukornine behind. */
function tunis() {
  const c = new Canvas()

  // Jebel Boukornine: the twin-horned mountain across the gulf.
  c.add(
    'far',
    'M-10 430V238C80 226 150 206 240 210C330 214 400 234 480 236C570 238 650 218 720 200C765 188 790 162 828 152C848 147 860 160 878 158C900 155 914 139 940 141C984 145 1010 196 1084 216C1180 240 1300 226 1450 234V430Z',
  )

  const zitouna = minaretSquare(452, 290, 30, 172)
  c.add(
    'mid',
    skyline(0x74756e, -10, 1450, 262, 296, 34, 78) +
      zitouna.body +
      block(398, 268, 120) +
      merlons(400, 268, 116, 9, 4) +
      dome(560, 280, 20) +
      minaretOttoman(902, 300, 14, 146) +
      block(950, 258, 124) +
      dome(1012, 258, 42, 40, 9) +
      dome(960, 258, 11) +
      dome(1064, 258, 11) +
      palm(318, 284, 62, 26, -4) +
      palm(706, 292, 50, 22, 5) +
      palm(1136, 282, 70, 28, 6) +
      palm(1158, 286, 48, 20, -3),
  )
  c.add('win', zitouna.win)

  // Near rooftops: tall at the edges, low through the middle where the radio sits.
  c.cube(-10, 236, 176, [[40, 30], [96, 30], [96, 78]])
    .cube(148, 268, 132, [[58, 26]])
    .cube(262, 304, 150, [[52, 22], [104, 22]])
    .cube(396, 340, 196, [[70, 20]])
    .cube(578, 354, 214)
    .cube(776, 338, 178, [[62, 20], [120, 20]])
    .cube(938, 306, 148, [[50, 24]])
    .cube(1070, 270, 156, [[56, 28], [104, 28], [56, 74]])
    .cube(1212, 238, 240, [[70, 32], [132, 32], [132, 84]])

  c.add(
    'near',
    // pergola on the left roof
    rect(18, 204, 2.4, 33) + rect(70, 204, 2.4, 33) + rect(122, 204, 2.4, 33) + rect(10, 200, 124, 3.4) +
      [22, 38, 54, 86, 102, 118].map((x) => rect(x, 196.5, 1.6, 4)).join('') +
      // stair huts, parapets, a zaouia dome
      rect(196, 252, 44, 17) + merlons(264, 304, 146, 12, 4) +
      rect(470, 326, 38, 15) + rect(700, 344, 30, 11) +
      merlons(778, 338, 174, 14, 4) +
      rect(1088, 254, 40, 17) +
      dome(1340, 238, 30, 28, 6) + merlons(1214, 238, 86, 7, 4.5) +
      // washing-line posts and the washing
      rect(284, 276, 2, 29) + rect(402, 314, 2, 27) +
      poly(306, 285.5, 318, 289, 317, 302, 305, 299) + poly(326, 291.5, 334, 294, 333.4, 310, 325.4, 307.6) +
      poly(346, 298, 360, 302.5, 359.4, 313, 345.4, 309) + poly(372, 306.5, 382, 309.5, 381.6, 321, 371.6, 318) +
      // water jars, and the cat
      circle(606, 349, 5) + rect(603.4, 341, 5.2, 4) + circle(620, 350.4, 3.8) + rect(618, 344.4, 4, 3) +
      cat(668, 354.4, 14),
  )
  c.add('tree', palm(1000, 308, 58, 25, -5) + palm(236, 270, 46, 21, 4))
  c.add('line', 'M285 277Q340 300 403 315')
  return c.done()
}

/** المدينة — a vaulted passage, a courtyard arcade, and the many-domed mosque between them. */
function medina() {
  const c = new Canvas()

  c.add(
    'far',
    'M-10 430V250C120 236 260 244 400 238C560 230 700 246 860 240C1040 232 1220 246 1450 236V430Z' +
      skyline(0x6d6564, -10, 1450, 236, 262, 30, 64),
  )

  // Sidi Mahrez: one great dome ringed by smaller ones.
  const minaret = minaretSquare(596, 300, 26, 158)
  c.add(
    'mid',
    skyline(0x646172, -10, 1450, 270, 300, 36, 80) +
      block(668, 252, 196) +
      merlons(670, 252, 192, 15, 4) +
      dome(766, 252, 50, 48, 12) +
      dome(690, 252, 17) + dome(842, 252, 17) +
      dome(724, 252, 12, 12, 2) + dome(808, 252, 12, 12, 2) +
      minaret.body +
      minaretOttoman(900, 300, 13, 128) +
      palm(520, 296, 64, 26, -5) +
      palm(880, 300, 44, 19, -4),
  )
  c.add('win', minaret.win + arch(700, 290, 8, 16) + arch(762, 292, 9, 20) + arch(826, 290, 8, 16))

  // Left: the dar, with its boxed balcony, and a sabat bridging the lane beside it.
  c.cube(-10, 208, 232, [[44, 34], [118, 34]])
  c.add('near', merlons(-8, 208, 228, 17, 5) + dome(64, 208, 26, 24, 5))
  c.add('win', horseshoe(96, G, 46, 96))
  c.add('shade', horseshoe(104, G, 30, 82))
  // ganaria: the screened box window
  c.add('near', rect(212, 268, 30, 46) + poly(212, 314, 242, 314, 222, 328) + poly(208, 268, 246, 268, 242, 260, 212, 260))
  c.add('win', rect(218, 276, 18, 24))
  c.add('near', [222.5, 227, 231.5].map((x) => rect(x, 276, 1, 24)).join('') + rect(218, 283.5, 18, 1) + rect(218, 291.5, 18, 1))

  c.add('near', block(222, 248, 190) + horseshoe(256, G, 122, 150) + merlons(244, 248, 166, 13, 4.5), true)
  c.add('shade', rect(222, 248, 190, 2.4) + rect(244, 262, 146, 1.6))
  c.add('line', 'M317 286V312')
  c.add('win', poly(312, 313, 322, 313, 324, 326, 317, 331, 310, 326) + rect(314.5, 310, 5, 3))

  // Centre: low courtyard walls, a well-head, jasmine in pots.
  c.cube(410, 344, 190).cube(598, 358, 240).cube(836, 342, 110)
  c.add(
    'near',
    merlons(412, 344, 186, 15, 4) + merlons(838, 342, 100, 8, 4) +
      rect(676, 345, 4, 14) + rect(716, 345, 4, 14) + rect(672, 342, 52, 3.4) + rect(696.8, 345, 2, 8) + rect(693, 352, 9.6, 6.4) +
      circle(632, 350, 6.4) + rect(627, 352, 10, 7) + circle(790, 351, 5.4) + rect(786, 352, 8, 7),
  )

  // Right: the riwaq — an arcade on slim columns.
  c.add(
    'near',
    block(940, 252, 520) +
      [964, 1066, 1168, 1270, 1372].map((x) => horseshoe(x, G, 78, 128)).join('') +
      merlons(942, 252, 512, 36, 5),
    true,
  )
  c.add('shade', rect(940, 252, 520, 2.4) + rect(940, 268, 520, 1.6))
  c.add('near', dome(1322, 252, 30, 28, 6))
  c.add('tree', palm(1040, 252, 52, 23, 5) + palm(432, 346, 60, 25, -5))
  c.add('line', 'M1105 300V322M1207 300V322')
  c.add(
    'win',
    [1105, 1207].map((x) => poly(x - 4.6, 323, x + 4.6, 323, x + 6, 334, x, 338.6, x - 6, 334) + rect(x - 2.4, 320, 4.8, 3)).join(''),
  )
  return c.done()
}

/** البحر — Sidi Bou Saïd on its cliff, the gulf, and Boukornine on the far shore. */
function sea() {
  const c = new Canvas()
  const H = 272 // horizon

  c.add(
    'far',
    `M330 ${H}C450 ${H - 6} 540 ${H - 30} 604 ${H - 58}C628 ${H - 69} 642 ${H - 84} 664 ${H - 88}C682 ${H - 91} 692 ${H - 78} 707 ${H - 77}C724 ${H - 76} 737 ${H - 97} 762 ${H - 95}C802 ${H - 91} 842 ${H - 40} 902 ${H - 22}C962 ${H - 8} 1040 ${H - 3} 1140 ${H}Z` +
      `M-10 ${H}V${H - 10}C80 ${H - 16} 200 ${H - 8} 330 ${H}Z`,
  )
  c.add('water', rect(-10, H, 1460, G - H))

  // Light on the swell: dashes that thin out and lengthen toward the viewer.
  const rand = prng(0x626168)
  let glint = ''
  for (let i = 0; i < 90; i++) {
    const t = rand() * rand()
    const y = H + 3 + t * 130
    const w = 8 + t * 46 + rand() * 14
    glint += rect(rand() * 1440 - 10, y, w, 0.8 + t * 1.4)
  }
  c.add('glint', glint)

  for (const [x, y, s, k] of [[566, 300, 15, 1], [742, 338, 25, -1], [884, 290, 11, 1], [468, 286, 8, -1]] as const) {
    const b = boat(x, y, s, k)
    c.add('mid', b.hull).add('near', b.sail)
  }

  // Left headland, lower and further off. L and R slide each headland as a
  // unit: the art is cropped at the sides on anything narrower than 3.4:1, so
  // both have to sit well inside the frame.
  const L = 96
  c.add('mid', `M-10 430V286H${L - 10}C${L + 40} 286 ${L + 90} 300 ${L + 140} 318C${L + 200} 340 ${L + 260} 356 ${L + 330} 384C${L + 360} 396 ${L + 390} 412 ${L + 420} 430Z`)
  c.cube(-10, 236, L + 8, [[L - 44, 30]])
    .cube(L - 10, 262, 118, [[36, 26], [80, 26]])
    .cube(L + 104, 296, 92, [[40, 22]])
    .cube(L + 190, 334, 84, [[34, 20]])
  c.add(
    'near',
    dome(L + 44, 262, 26, 24, 5) + rect(L + 112, 284, 30, 13) + merlons(L + 192, 334, 80, 7, 4) + merlons(-8, 236, L + 2, 6, 4.5),
  )
  c.add('tree', cypress(L + 292, 372, 58) + cypress(L + 308, 378, 42) + palm(L + 176, 300, 54, 23, 4))

  // Right: the village climbing the cliff.
  const R = -128
  c.add('mid', `M${R + 900} 430C${R + 930} 410 ${R + 950} 392 ${R + 972} 370C${R + 1000} 344 ${R + 1020} 326 ${R + 1050} 312C${R + 1120} 284 ${R + 1200} 262 ${R + 1280} 250L1450 228V430Z`)
  const mosque = minaretSquare(R + 1258, 240, 22, 96)
  c.add('near', mosque.body)
  c.add('win', mosque.win)
  c.cube(R + 1010, 330, 92, [[36, 22]])
    .cube(R + 1094, 294, 104, [[30, 24], [68, 24]])
    .cube(R + 1056, 362, 120, [[70, 20]])
    .cube(R + 1186, 258, 108, [[40, 28], [40, 76]])
    .cube(R + 1164, 326, 110, [[56, 24]])
    .cube(R + 1284, 222, 170, [[46, 30], [104, 30], [104, 80]])
    .cube(R + 1262, 300, 190, [[60, 26], [128, 26]])
    .cube(R + 1440, 196, 150, [[40, 34], [96, 34], [40, 90]])
    .cube(R + 1420, 286, 170, [[70, 28]])
  c.add(
    'near',
    dome(R + 1150, 294, 28, 26, 5) + dome(R + 1376, 222, 34, 32, 7) + merlons(R + 1286, 222, 52, 5, 4.5) +
      merlons(R + 1442, 196, 146, 11, 4.5) +
      rect(R + 1022, 318, 30, 13) + merlons(R + 1058, 362, 116, 10, 4) +
      // café terrace awning posts
      rect(R + 1196, 306, 2, 21) + rect(R + 1262, 306, 2, 21) + rect(R + 1190, 303, 80, 3),
  )
  c.add('tree', cypress(R + 990, 352, 64) + cypress(R + 974, 366, 44) + palm(R + 1218, 260, 52, 23, -5))
  // The blue doors.
  c.add(
    'win',
    horseshoe(R + 1108, 406, 20, 34) + horseshoe(R + 1206, 398, 20, 34) + horseshoe(R + 1340, 392, 24, 40) + horseshoe(L + 30, 344, 18, 30),
  )
  return c.done()
}

export const SCENE_ART: Record<SceneId, Layer[]> = {
  tunis: tunis(),
  medina: medina(),
  sea: sea(),
}
