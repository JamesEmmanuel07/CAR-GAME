import {
  DataArrayTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three'
import { cellNoise, clamp, createRandom, fbm, gradientNoise, mix, smoothstep } from '../noise.ts'

/** Layers of the surface textures. Shaders and geometry refer to them by number. */
export const SURFACE = {
  grass: 0,
  litter: 1,
  rock: 2,
  gravel: 3,
  concrete: 4,
  asphalt: 5,
  bark: 6,
} as const

const LAYER_COUNT = 7
const SIZE = 512

type Rgb = readonly [number, number, number]

/** What one texel looks like. Colours are sRGB from 0 to 255, height and roughness 0 to 1. */
interface Texel {
  color: Rgb
  height: number
  roughness: number
}

const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]
const shade = (color: Rgb, amount: number): Rgb => [
  color[0] * amount,
  color[1] * amount,
  color[2] * amount,
]

/**
 * Draws many short curved strokes that wrap around the edges: blades of grass
 * or fallen needles. Each keeps the highest stroke at every texel.
 */
function drawStrokes(seed: number, count: number, length: number, spread: number) {
  const height = new Float32Array(SIZE * SIZE)
  const tone = new Float32Array(SIZE * SIZE)
  const random = createRandom(seed)
  for (let n = 0; n < count; n++) {
    let x = random() * SIZE
    let y = random() * SIZE
    let angle = (random() - 0.5) * spread
    const bend = (random() - 0.5) * 0.06
    const steps = length * (0.5 + random())
    const layer = (n / count) * 0.6 + random() * 0.4
    const color = random()
    for (let s = 0; s < steps; s++) {
      x += Math.sin(angle)
      y += Math.cos(angle)
      angle += bend
      const lift = layer * (0.45 + 0.55 * Math.sin(((s + 1) / steps) * Math.PI))
      for (let w = 0; w < 2; w++) {
        const i = ((y | 0) & (SIZE - 1)) * SIZE + (((x | 0) + w) & (SIZE - 1))
        if (lift < height[i]) continue
        height[i] = lift
        tone[i] = color
      }
    }
  }
  return { height, tone }
}

/** Returns a function that gives the texel at (x, y), for one layer. */
const LAYERS: (() => (x: number, y: number) => Texel)[] = [
  function grass() {
    const blades = drawStrokes(3, 15000, 26, 2.6)
    return (x, y) => {
      const i = y * SIZE + x
      const dry = smoothstep(0.55, 0.95, blades.tone[i] + fbm(x / 64, y / 64, 3, 12, 8) * 0.5)
      const green = blend([58, 70, 30], [92, 102, 44], blades.tone[i])
      const color = blend(green, [150, 134, 78], dry * 0.7)
      const h = blades.height[i]
      return { color: shade(color, 0.42 + h * 0.75), height: h, roughness: 0.86 }
    }
  },
  function litter() {
    const needles = drawStrokes(9, 7000, 13, 6.3)
    return (x, y) => {
      const i = y * SIZE + x
      const base = fbm(x / 32, y / 32, 4, 21, 16) * 0.5 + 0.5
      const clod = cellNoise(x / 16, y / 16, 27, 32)
      const soil = blend([52, 43, 32], [92, 77, 57], base)
      const needle = needles.height[i] * smoothstep(0.35, 0.6, base + 0.15)
      const color = blend(soil, blend([110, 86, 56], [82, 75, 48], needles.tone[i]), needle * 0.75)
      const h = clamp(base * 0.5 + (1 - clod.first) * 0.15 + needle * 0.4, 0, 1)
      return { color: shade(color, 0.6 + h * 0.6), height: h, roughness: 0.93 }
    }
  },
  function rock() {
    return (x, y) => {
      const u = x / 128
      const v = y / 128
      const warp = fbm(u, v, 4, 33, 4)
      const bedding = gradientNoise(u + warp * 1.4, v * 3 + warp * 2.2, 35, 12) * 0.5 + 0.5
      const folds = 1 - Math.abs(fbm(u * 2 + warp, v * 2 - warp, 5, 36, 8)) * 2.2
      const facets = cellNoise(x / 64 + warp * 2.1, y / 64 + warp * 1.6, 37, 8)
      const split = smoothstep(0.1, 0.45, fbm(u * 2, v * 2, 3, 38, 8) + 0.25)
      const crack = 1 - (1 - smoothstep(0, 0.07, facets.second - facets.first)) * split
      const fine = fbm(x / 16, y / 16, 4, 39, 32) * 0.5 + 0.5
      const h =
        clamp(folds * 0.34 + facets.id * 0.14 + bedding * 0.2 + fine * 0.36, 0, 1) *
        (0.55 + 0.45 * crack)
      const tone = blend([104, 98, 90], [142, 132, 118], facets.id * 0.5 + fine * 0.5)
      const lichen = smoothstep(0.16, 0.4, fbm(u * 2, v * 2, 4, 41, 8))
      const color = blend(tone, [112, 112, 78], lichen * 0.45)
      return { color: shade(color, 0.5 + h * 0.75), height: h, roughness: 0.88 - fine * 0.12 }
    }
  },
  function gravel() {
    return (x, y) => {
      const big = cellNoise(x / 16, y / 16, 51, 32)
      const small = cellNoise(x / 8, y / 8, 57, 64)
      const bigTop = clamp(1.15 - big.first * 1.5, 0, 1) * (big.id > 0.45 ? 1 : 0)
      const smallTop = clamp(0.8 - small.first * 1.1, 0, 1) * 0.75
      const h = Math.max(bigTop, smallTop)
      const id = bigTop > smallTop ? big.id : small.id
      const color = blend([126, 112, 92], [188, 176, 156], (id * 7.3) % 1)
      return { color: shade(color, 0.42 + h * 0.65), height: h, roughness: 0.9 }
    }
  },
  function concrete() {
    return (x, y) => {
      const cloud = fbm(x / 128, y / 128, 5, 63, 4) * 0.5 + 0.5
      const streak = fbm(x / 32, y / 32, 3, 67, 16) * 0.5 + 0.5
      const pore = cellNoise(x / 16, y / 16, 71, 32)
      const hole = (1 - smoothstep(0.05, 0.13, pore.first)) * (pore.id > 0.6 ? 1 : 0)
      const grain = gradientNoise(x / 2, y / 2, 73, 256) * 0.5 + 0.5
      const h = clamp(0.6 + cloud * 0.15 + grain * 0.16 - hole * 0.6, 0, 1)
      const color = blend([146, 142, 134], [186, 182, 172], cloud * 0.6 + streak * 0.4)
      return { color: shade(color, 0.86 + grain * 0.1 - hole * 0.35), height: h, roughness: 0.84 }
    }
  },
  function asphalt() {
    return (x, y) => {
      const stone = cellNoise(x / 8, y / 8, 81, 64)
      const fine = cellNoise(x / 4, y / 4, 83, 128)
      const top = clamp(1 - stone.first * 1.25, 0, 1)
      const grit = clamp(1 - fine.first, 0, 1)
      const h = clamp(Math.max(top * (0.6 + stone.id * 0.4), grit * 0.55), 0, 1)
      const tar: Rgb = [44, 44, 46]
      const chip = blend([70, 70, 71], [118, 114, 108], stone.id ** 3)
      const color = blend(tar, chip, smoothstep(0.25, 0.75, h))
      return { color, height: h, roughness: 0.94 - h * 0.14 }
    }
  },
  function bark() {
    return (x, y) => {
      const warp = fbm(x / 64, y / 64, 3, 91, 8) * 0.4
      const plates = cellNoise(x / 32 + warp, y / 128 + warp, 93, 16, 4)
      const gap = smoothstep(0.02, 0.22, plates.second - plates.first)
      const fiber = fbm(x / 8, y / 64, 3, 95, 64) * 0.5 + 0.5
      const h = clamp(gap * (0.55 + fiber * 0.45), 0, 1)
      const color = blend([54, 46, 40], [116, 103, 90], h * 0.7 + plates.id * 0.3)
      return { color, height: h, roughness: 0.94 }
    }
  },
]

/** How strongly each layer's height tilts its surface. */
const RELIEF = [5, 5, 9, 8, 2.2, 3, 8]

export interface SurfaceTextures {
  /** sRGB colour, with height in alpha. */
  color: DataArrayTexture
  /** Normal x and y, roughness, and occlusion. */
  detail: DataArrayTexture
  /** Four independent kinds of soft noise, for variation over large distances. */
  noise: DataTexture
}

/** Builds every surface texture. Yields after each layer, so the page can show progress. */
export async function createSurfaceTextures(pause: () => Promise<void>): Promise<SurfaceTextures> {
  const colors = new Uint8Array(SIZE * SIZE * 4 * LAYER_COUNT)
  const details = new Uint8Array(SIZE * SIZE * 4 * LAYER_COUNT)
  const heights = new Float32Array(SIZE * SIZE)
  for (let layer = 0; layer < LAYER_COUNT; layer++) {
    const texelAt = LAYERS[layer]()
    const start = layer * SIZE * SIZE * 4
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = y * SIZE + x
        const { color, height, roughness } = texelAt(x, y)
        heights[i] = height
        colors[start + i * 4] = clamp(color[0], 0, 255)
        colors[start + i * 4 + 1] = clamp(color[1], 0, 255)
        colors[start + i * 4 + 2] = clamp(color[2], 0, 255)
        colors[start + i * 4 + 3] = height * 255
        details[start + i * 4 + 2] = roughness * 255
      }
    }
    const at = (x: number, y: number) => heights[(y & (SIZE - 1)) * SIZE + (x & (SIZE - 1))]
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const dx = (at(x - 1, y) - at(x + 1, y)) * RELIEF[layer] * 0.5
        const dy = (at(x, y - 1) - at(x, y + 1)) * RELIEF[layer] * 0.5
        const length = Math.hypot(dx, dy, 1)
        const around = (at(x - 5, y) + at(x + 5, y) + at(x, y - 5) + at(x, y + 5)) / 4
        const i = start + (y * SIZE + x) * 4
        details[i] = ((dx / length) * 0.5 + 0.5) * 255
        details[i + 1] = ((dy / length) * 0.5 + 0.5) * 255
        details[i + 3] = clamp(1 - (around - at(x, y)) * 1.5, 0.25, 1) * 255
      }
    }
    await pause()
  }

  const setup = <T extends DataArrayTexture | DataTexture>(texture: T) => {
    texture.format = RGBAFormat
    texture.type = UnsignedByteType
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.needsUpdate = true
    return texture
  }
  const color = setup(new DataArrayTexture(colors, SIZE, SIZE, LAYER_COUNT))
  color.colorSpace = SRGBColorSpace
  // Keeps the road sharp ahead of the car. The other textures do without, because it is costly.
  color.anisotropy = 4
  const detail = setup(new DataArrayTexture(details, SIZE, SIZE, LAYER_COUNT))
  detail.colorSpace = NoColorSpace

  const noiseSize = 256
  const noise = new Uint8Array(noiseSize * noiseSize * 4)
  for (let y = 0; y < noiseSize; y++) {
    for (let x = 0; x < noiseSize; x++) {
      for (let c = 0; c < 4; c++) {
        const value = fbm(x / 32, y / 32, 5, 100 + c * 10, 8)
        noise[(y * noiseSize + x) * 4 + c] = clamp(value * 0.72 + 0.5, 0, 1) * 255
      }
    }
  }
  await pause()
  return { color, detail, noise: setup(new DataTexture(noise, noiseSize, noiseSize)) }
}
