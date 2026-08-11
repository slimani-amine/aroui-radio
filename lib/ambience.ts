/**
 * Ambient soundscapes, synthesised in the Web Audio graph.
 *
 * No files: every layer is filtered noise, so the whole feature costs zero
 * bytes over the network — which matters on the mobile plans this site is
 * aimed at. The prototype's radio hiss is the `hiss` layer here.
 *
 * Layers mix, so you can put rain behind the radio the way it actually sounded.
 */

export type AmbienceId = 'hiss' | 'rain' | 'wind' | 'sea' | 'fire'

export const AMBIENCES: { id: AmbienceId; labelAr: string }[] = [
  { id: 'hiss', labelAr: 'طنين الراديو' },
  { id: 'rain', labelAr: 'مطر' },
  { id: 'wind', labelAr: 'ريح' },
  { id: 'sea', labelAr: 'بحر' },
  { id: 'fire', labelAr: 'كانون' },
]

type Layer = {
  gain: GainNode
  stop: () => void
}

/** Per-layer trim, because filtered noise types are nowhere near equally loud. */
const BASE_GAIN: Record<AmbienceId, number> = {
  hiss: 0.16,
  // Higher than the rest because the signal is mostly silence between drops —
  // this trims to the same perceived level, not the same number.
  rain: 0.85,
  wind: 0.42,
  sea: 0.5,
  fire: 0.34,
}

const FADE = 0.5

export class Ambience {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private white: AudioBuffer | null = null
  private brown: AudioBuffer | null = null
  private layers = new Map<AmbienceId, Layer>()
  private level = 0.5

  /** Four seconds, so the loop point isn't audible as a pulse. */
  private noise(kind: 'white' | 'brown'): AudioBuffer {
    const ctx = this.ctx!
    const cached = kind === 'white' ? this.white : this.brown
    if (cached) return cached

    const length = ctx.sampleRate * 4
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)

    if (kind === 'white') {
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
      this.white = buffer
    } else {
      // Leaky integration of white noise — the 1/f² tilt that reads as "deep".
      let last = 0
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1
        last = (last + 0.02 * w) / 1.02
        data[i] = last * 3.5
      }
      this.brown = buffer
    }
    return buffer
  }

  private source(kind: 'white' | 'brown'): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource()
    src.buffer = this.noise(kind)
    src.loop = true
    src.start()
    return src
  }

  /** A slow oscillator wired into an AudioParam, for drift that isn't a loop. */
  private lfo(rate: number, depth: number, target: AudioParam): () => void {
    const osc = this.ctx!.createOscillator()
    const amount = this.ctx!.createGain()
    osc.frequency.value = rate
    amount.gain.value = depth
    osc.connect(amount).connect(target)
    osc.start()
    return () => {
      osc.stop()
      osc.disconnect()
      amount.disconnect()
    }
  }

  private build(id: AmbienceId): Layer {
    const ctx = this.ctx!
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(this.master!)

    const cleanups: (() => void)[] = []
    const sources: AudioBufferSourceNode[] = []

    switch (id) {
      case 'hiss': {
        const src = this.source('white')
        const bp = ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.value = 1600
        bp.Q.value = 0.7
        src.connect(bp).connect(gain)
        sources.push(src)
        break
      }

      case 'rain': {
        // Rain is patter, not hiss. Filtered noise alone always reads as static
        // however you shape it, so this is a quiet wash with actual droplets
        // scheduled on top — that transient texture is what the ear recognises.

        // 1. The wash: distant sheet of rain, rolled off well below the hiss
        //    region so it sits behind the drops rather than masking them.
        const src = this.source('white')
        const hp = ctx.createBiquadFilter()
        hp.type = 'highpass'
        hp.frequency.value = 450
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = 2100
        // Kept well back — if the bed is loud enough to mask the drops, the
        // whole thing collapses back into hiss.
        const wash = ctx.createGain()
        wash.gain.value = 0.16
        src.connect(hp).connect(lp).connect(wash).connect(gain)
        cleanups.push(this.lfo(0.04, 280, lp.frequency))
        sources.push(src)

        // 2. The drops: short resonant noise bursts at irregular intervals,
        //    each at its own pitch, so no two land alike.
        const drops = ctx.createGain()
        drops.gain.value = 0.9
        drops.connect(gain)

        const buffer = this.noise('white')
        let next = ctx.currentTime

        // Lookahead scheduler rather than a setTimeout per drop: browsers
        // throttle timers in background tabs, which would turn steady rain into
        // an intermittent drip while the audio kept playing.
        const schedule = () => {
          const horizon = ctx.currentTime + 0.4
          while (next < horizon) {
            const t = Math.max(next, ctx.currentTime + 0.005)

            const drop = ctx.createBufferSource()
            drop.buffer = buffer
            drop.loop = true

            const bp = ctx.createBiquadFilter()
            bp.type = 'bandpass'
            bp.frequency.value = 900 + Math.random() * 3400
            // High Q gives each drop a pitch, which is what turns a click into
            // a plink.
            bp.Q.value = 4 + Math.random() * 8

            const env = ctx.createGain()
            // Short and sharp: long decays overlap into a continuous wash and
            // the patter disappears.
            const peak = 0.25 + Math.random() * 0.5
            const decay = 0.012 + Math.random() * 0.023
            env.gain.setValueAtTime(0, t)
            env.gain.linearRampToValueAtTime(peak, t + 0.0015)
            env.gain.exponentialRampToValueAtTime(0.0001, t + decay)

            drop.connect(bp).connect(env).connect(drops)
            // Random offset so drops don't all sample the same noise.
            drop.start(t, Math.random() * 3)
            drop.stop(t + decay + 0.02)

            next += 0.018 + Math.random() * 0.05
          }
        }
        schedule()
        const timer = setInterval(schedule, 200)
        cleanups.push(() => {
          clearInterval(timer)
          drops.disconnect()
        })
        break
      }

      case 'wind': {
        const src = this.source('brown')
        const bp = ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.value = 500
        bp.Q.value = 1.1
        src.connect(bp).connect(gain)
        // Two LFOs at unrelated rates so the gusts never settle into a pattern.
        cleanups.push(this.lfo(0.05, 320, bp.frequency))
        cleanups.push(this.lfo(0.013, 180, bp.frequency))
        sources.push(src)
        break
      }

      case 'sea': {
        const src = this.source('white')
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = 1100
        // Swell: amplitude riding a ~12s cycle.
        const swell = ctx.createGain()
        swell.gain.value = 0.5
        src.connect(lp).connect(swell).connect(gain)
        cleanups.push(this.lfo(0.085, 0.42, swell.gain))
        sources.push(src)
        break
      }

      case 'fire': {
        const src = this.source('brown')
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = 780
        src.connect(lp).connect(gain)
        sources.push(src)

        // Crackle: short bright bursts at irregular intervals. Without these it
        // is just a low rumble.
        const crackleSrc = this.source('white')
        const crackleHp = ctx.createBiquadFilter()
        crackleHp.type = 'highpass'
        crackleHp.frequency.value = 2600
        const crackleGain = ctx.createGain()
        crackleGain.gain.value = 0
        crackleSrc.connect(crackleHp).connect(crackleGain).connect(gain)
        sources.push(crackleSrc)

        let timer: ReturnType<typeof setTimeout>
        const pop = () => {
          const t = ctx.currentTime
          const peak = 0.4 + Math.random() * 0.9
          crackleGain.gain.cancelScheduledValues(t)
          crackleGain.gain.setValueAtTime(0, t)
          crackleGain.gain.linearRampToValueAtTime(peak, t + 0.006)
          crackleGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + Math.random() * 0.07)
          timer = setTimeout(pop, 90 + Math.random() * 700)
        }
        pop()
        cleanups.push(() => {
          clearTimeout(timer)
          crackleHp.disconnect()
          crackleGain.disconnect()
        })
        break
      }
    }

    return {
      gain,
      stop: () => {
        for (const c of cleanups) c()
        for (const s of sources) {
          try {
            s.stop()
          } catch {
            // Already stopped.
          }
          s.disconnect()
        }
        gain.disconnect()
      },
    }
  }

  /** Must be called from a user gesture — browsers won't start audio otherwise. */
  private ensure(): boolean {
    if (this.ctx) {
      void this.ctx.resume()
      return true
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return false

    this.ctx = new Ctor()
    this.master = this.ctx.createGain()
    this.master.gain.value = this.level
    this.master.connect(this.ctx.destination)
    return true
  }

  toggle(id: AmbienceId, on: boolean): void {
    if (on && !this.ensure()) return
    if (!this.ctx) return

    const now = this.ctx.currentTime

    if (on) {
      if (this.layers.has(id)) return
      const layer = this.build(id)
      layer.gain.gain.setValueAtTime(0, now)
      layer.gain.gain.linearRampToValueAtTime(BASE_GAIN[id], now + FADE)
      this.layers.set(id, layer)
      return
    }

    const layer = this.layers.get(id)
    if (!layer) return
    this.layers.delete(id)
    layer.gain.gain.cancelScheduledValues(now)
    layer.gain.gain.setValueAtTime(layer.gain.gain.value, now)
    layer.gain.gain.linearRampToValueAtTime(0, now + FADE)
    // Let the fade finish before tearing the graph down.
    setTimeout(() => layer.stop(), FADE * 1000 + 120)
  }

  setLevel(value: number): void {
    this.level = Math.min(1, Math.max(0, value))
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.linearRampToValueAtTime(this.level, now + 0.15)
  }

  stopAll(): void {
    for (const [id] of this.layers) this.toggle(id, false)
  }

  dispose(): void {
    for (const layer of this.layers.values()) layer.stop()
    this.layers.clear()
    void this.ctx?.close()
    this.ctx = null
    this.master = null
    this.white = null
    this.brown = null
  }
}
