/** Seeded random numbers and noise. Everything procedural uses these, so the world is always the same. */

/** Random numbers from 0 to 1 that repeat for the same seed (mulberry32). */
export function createRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A fixed random number from 0 to 1 for a pair of whole numbers. */
export function hash2(x: number, y: number, seed = 0) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))

export const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function smoothstep(from: number, to: number, value: number) {
  const t = clamp((value - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}

const DIRECTIONS = 64
const GRADIENT_X = Float32Array.from({ length: DIRECTIONS }, (_, i) => Math.cos((i / DIRECTIONS) * Math.PI * 2))
const GRADIENT_Y = Float32Array.from({ length: DIRECTIONS }, (_, i) => Math.sin((i / DIRECTIONS) * Math.PI * 2))

/**
 * Gradient noise, about -1 to 1 with features one unit across. With a `period`
 * (a whole number) it repeats after that many units, which textures need.
 */
export function gradientNoise(x: number, y: number, seed = 0, period = 0) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const corner = (cx: number, cy: number) => {
    const wx = period ? ((cx % period) + period) % period : cx
    const wy = period ? ((cy % period) + period) % period : cy
    const g = (hash2(wx, wy, seed) * DIRECTIONS) | 0
    return GRADIENT_X[g] * (x - cx) + GRADIENT_Y[g] * (y - cy)
  }
  const top = mix(corner(x0, y0), corner(x0 + 1, y0), u)
  const bottom = mix(corner(x0, y0 + 1), corner(x0 + 1, y0 + 1), u)
  return mix(top, bottom, v) * 1.5
}

/** Several sizes of noise added together, about -1 to 1. */
export function fbm(x: number, y: number, octaves: number, seed = 0, period = 0) {
  let sum = 0
  let amplitude = 0.5
  let scale = 1
  for (let i = 0; i < octaves; i++) {
    sum += amplitude * gradientNoise(x * scale, y * scale, seed + i, period * scale)
    amplitude *= 0.5
    scale *= 2
  }
  return sum
}

/** Noise folded into sharp crests, from 0 to about 1. Each crest carries finer detail than the valleys. */
export function ridgedNoise(x: number, y: number, octaves: number, seed = 0) {
  let sum = 0
  let amplitude = 0.55
  let scale = 1
  let weight = 1
  for (let i = 0; i < octaves; i++) {
    const crest = 1 - Math.min(1, Math.abs(gradientNoise(x * scale, y * scale, seed + i)))
    const value = crest * crest * weight
    sum += value * amplitude
    weight = clamp(value * 1.7, 0, 1)
    amplitude *= 0.5
    scale *= 2.03
  }
  return sum
}

/** Distances to the nearest two random points, one per unit cell, and the nearest cell's random value. */
export function cellNoise(x: number, y: number, seed: number, period: number, periodY = period) {
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  let first = 9
  let second = 9
  let id = 0
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const wx = (((cx + i) % period) + period) % period
      const wy = (((cy + j) % periodY) + periodY) % periodY
      const dx = cx + i + hash2(wx, wy, seed) - x
      const dy = cy + j + hash2(wx, wy, seed + 1) - y
      const d = dx * dx + dy * dy
      if (d < first) {
        second = first
        first = d
        id = hash2(wx, wy, seed + 2)
      } else if (d < second) second = d
    }
  }
  return { first: Math.sqrt(first), second: Math.sqrt(second), id }
}
