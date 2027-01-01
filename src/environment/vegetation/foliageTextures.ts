import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  SRGBColorSpace,
} from 'three'
import { createRandom } from '../noise.ts'

/** Tiles of the foliage texture, as [column, row] in a 4 by 2 grid. */
export const FOLIAGE_TILE = {
  spruce: [0, 0],
  fir: [1, 0],
  pine: [2, 0],
  larch: [3, 0],
  leaves: [0, 1],
  heath: [1, 1],
  fern: [2, 1],
} as const
export const FOLIAGE_GRID = [4, 2] as const

const TILE = 256
type Random = () => number
type Draw = (context: CanvasRenderingContext2D, random: Random) => void

const tone = (random: Random, hue: number, saturation: number, light: number, spread: number) =>
  `hsl(${hue + (random() - 0.5) * 16} ${saturation + (random() - 0.5) * 12}% ${light + (random() - 0.5) * spread}%)`

function stroke(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  style: string,
) {
  context.strokeStyle = style
  context.lineWidth = width
  context.beginPath()
  context.moveTo(x, y)
  context.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length)
  context.stroke()
}

/** A branch that grows from the left edge, with side twigs covered in needles. */
function conifer(options: {
  hue: number
  saturation: number
  light: number
  twigs: number
  needle: number
  spread: number
  droop: number
}): Draw {
  return (context, random) => {
    const middle = TILE / 2
    const needles = (x0: number, y0: number, x1: number, y1: number, reach: number) => {
      const angle = Math.atan2(y1 - y0, x1 - x0)
      const count = Math.hypot(x1 - x0, y1 - y0) * 1.5
      for (let n = 0; n < count; n++) {
        const t = n / count
        const side = n % 2 ? 1 : -1
        // Needles near the tip are young and lighter.
        const light = options.light * (0.72 + t * 0.55)
        stroke(
          context,
          x0 + (x1 - x0) * t,
          y0 + (y1 - y0) * t,
          angle + side * (0.55 + random() * 0.55),
          reach * (0.6 + random() * 0.6) * (1 - t * 0.35),
          1.5 + random() * 0.9,
          tone(random, options.hue, options.saturation, light, 9),
        )
      }
    }
    for (let n = 0; n < options.twigs; n++) {
      const t = (n + random() * 0.8) / options.twigs
      const side = n % 2 ? 1 : -1
      const x = 4 + t * 205
      const length = options.spread * (Math.sin(Math.min(1, t * 1.5 + 0.22) * Math.PI * 0.62) * 1.05 - t * 0.55) * (0.8 + random() * 0.35)
      const angle = side * (0.72 + random() * 0.3) * (1 - t * 0.35)
      const x1 = Math.min(x + Math.cos(angle) * length, TILE - 12)
      const y1 = middle + Math.sin(angle) * length + options.droop * t
      stroke(context, x, middle, Math.atan2(y1 - middle, x1 - x), Math.hypot(x1 - x, y1 - middle), 2.4, '#4a3b2a')
      needles(x, middle, x1, y1, options.needle)
      // Smaller shoots fill the gaps between the twigs.
      for (let s = 0; s < 2; s++) {
        const u = 0.35 + s * 0.3
        const sx = x + (x1 - x) * u
        const sy = middle + (y1 - middle) * u
        const turn = angle - side * 0.75
        const reach = length * 0.38
        needles(sx, sy, Math.min(sx + Math.cos(turn) * reach, TILE - 10), sy + Math.sin(turn) * reach, options.needle * 0.8)
      }
    }
    stroke(context, 0, middle, 0, 205, 4, '#46382a')
    needles(20, middle, TILE - 16, middle, options.needle)
  }
}

/** Rounded clumps of small leaves. */
const leaves: Draw = (context, random) => {
  const clumps = [[92, 168, 62], [170, 176, 58], [128, 104, 60], [66, 112, 36], [186, 108, 40], [112, 52, 30], [152, 62, 32]]
  for (let n = 0; n < 24; n++) {
    stroke(context, 128, 250, -Math.PI / 2 + (random() - 0.5) * 1.9, 100 + random() * 90, 2, '#4d3e2c')
  }
  for (let n = 0; n < 1150; n++) {
    const angle = random() * Math.PI * 2
    const [cx, cy, size] = clumps[n % clumps.length]
    const radius = Math.sqrt(random()) * size
    const x = cx + Math.cos(angle) * radius
    const y = cy + Math.sin(angle) * radius * 0.85
    const lit = 1 - (y - 24) / 260
    context.fillStyle = tone(random, 74 + random() * 12, 26, 12 + lit * 15, 9)
    context.beginPath()
    context.ellipse(x, y, 4 + random() * 4, 2.2 + random() * 2, random() * Math.PI, 0, Math.PI * 2)
    context.fill()
  }
}

/** Heather and bilberry: upright wiry stems with muted flowers. */
const heath: Draw = (context, random) => {
  for (let n = 0; n < 210; n++) {
    const x = 128 + (random() - 0.5) * 120
    const angle = -Math.PI / 2 + ((x - 128) / 128) * 0.9 + (random() - 0.5) * 0.5
    const length = 110 + random() * 110
    stroke(context, x, 254, angle, length, 1.8, tone(random, 70, 24, 20, 8))
    for (let s = 0; s < 15; s++) {
      const t = 0.3 + (s / 15) * 0.7
      const flower = t > 0.62 && random() < 0.5
      stroke(
        context,
        x + Math.cos(angle) * length * t,
        254 + Math.sin(angle) * length * t,
        angle + (random() - 0.5) * 2.4,
        7 + random() * 6,
        2.3,
        flower ? tone(random, 335, 24, 38, 12) : tone(random, 76, 27, 25, 9),
      )
    }
  }
}

/** One fern frond, growing from the left edge. */
const fern: Draw = (context, random) => {
  stroke(context, 0, 128, 0, 240, 3, '#6b6a33')
  for (let n = 0; n < 62; n++) {
    const t = n / 62
    const x = 10 + t * 226
    const reach = 82 * Math.sin(Math.min(1, t * 2.4 + 0.18) * Math.PI * 0.5) * (1 - t) ** 0.72 + 3
    for (const side of [-1, 1]) {
      const angle = side * (1.2 - t * 0.35)
      for (let s = 0; s < reach; s += 3.4) {
        const px = x + Math.cos(angle) * s
        const py = 128 + Math.sin(angle) * s
        const leaf = 5 * (1 - s / reach) + 1.6
        stroke(context, px, py, angle + side * 0.5, leaf, 2.2, tone(random, 74, 40, 30, 11))
        stroke(context, px, py, angle - side * 0.9, leaf, 2.2, tone(random, 74, 40, 27, 11))
      }
    }
  }
}

const TILES: [keyof typeof FOLIAGE_TILE, Draw][] = [
  ['spruce', conifer({ hue: 112, saturation: 27, light: 21, twigs: 26, needle: 10, spread: 104, droop: 12 })],
  ['fir', conifer({ hue: 132, saturation: 24, light: 23, twigs: 30, needle: 12, spread: 108, droop: 2 })],
  ['pine', conifer({ hue: 92, saturation: 26, light: 27, twigs: 17, needle: 25, spread: 92, droop: -4 })],
  ['larch', conifer({ hue: 52, saturation: 46, light: 36, twigs: 24, needle: 9, spread: 98, droop: 16 })],
  ['leaves', leaves],
  ['heath', heath],
  ['fern', fern],
]

/**
 * Gives transparent texels the colour of the leaves around them. Without this,
 * smaller versions of the texture would get dark edges.
 */
function fillTransparent(context: CanvasRenderingContext2D, tiles: readonly [number, number]) {
  const { width, height } = context.canvas
  const image = context.getImageData(0, 0, width, height)
  const { data } = image
  const tileWidth = width / tiles[0]
  const tileHeight = height / tiles[1]
  for (let ty = 0; ty < tiles[1]; ty++) {
    for (let tx = 0; tx < tiles[0]; tx++) {
      const sum = [0, 0, 0]
      let count = 0
      const each = (visit: (i: number) => void) => {
        for (let y = ty * tileHeight; y < (ty + 1) * tileHeight; y++) {
          for (let x = tx * tileWidth; x < (tx + 1) * tileWidth; x++) visit((y * width + x) * 4)
        }
      }
      each((i) => {
        if (data[i + 3] < 200) return
        for (let c = 0; c < 3; c++) sum[c] += data[i + c]
        count++
      })
      if (count === 0) continue
      each((i) => {
        if (data[i + 3] >= 100) return
        for (let c = 0; c < 3; c++) data[i + c] = sum[c] / count
      })
    }
  }
  // A canvas would discard colours that are fully transparent, so the texture uses the raw data.
  const flipped = new Uint8Array(data.length)
  const row = width * 4
  for (let y = 0; y < height; y++) {
    flipped.set(data.subarray(y * row, (y + 1) * row), (height - 1 - y) * row)
  }
  const texture = new DataTexture(flipped, width, height, RGBAFormat)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

const createContext = (width: number, height: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.lineCap = 'round'
  return context
}

/** Branches, leaves and fronds for every tree and shrub, in one texture. */
export function createFoliageTexture() {
  const context = createContext(TILE * FOLIAGE_GRID[0], TILE * FOLIAGE_GRID[1])
  TILES.forEach(([name, draw], index) => {
    const [column, row] = FOLIAGE_TILE[name]
    context.save()
    context.beginPath()
    context.rect(column * TILE + 1, row * TILE + 1, TILE - 2, TILE - 2)
    context.clip()
    context.translate(column * TILE, row * TILE)
    draw(context, createRandom(400 + index))
    context.restore()
  })
  return fillTransparent(context, FOLIAGE_GRID)
}

/** Kinds of roadside tuft in the grass texture. */
export const GRASS_TILES = 4

/** Tufts of green grass, dry grass, seed heads and small flowers. */
export function createGrassTexture() {
  const context = createContext(TILE * GRASS_TILES, TILE)
  for (let tile = 0; tile < GRASS_TILES; tile++) {
    const random = createRandom(700 + tile)
    context.save()
    context.beginPath()
    context.rect(tile * TILE + 2, 2, TILE - 4, TILE)
    context.clip()
    context.translate(tile * TILE, 0)
    const dry = [0.15, 0.6, 0.45, 0.2][tile]
    for (let n = 0; n < 120; n++) {
      const x = 128 + (random() - 0.5) * 170
      const lean = ((x - 128) / 128) * 0.7 + (random() - 0.5) * 0.7
      const length = (110 + random() * 125) * (1 - Math.abs(x - 128) / 260)
      const isDry = random() < dry
      const light = isDry ? 37 : 23
      const gradient = context.createLinearGradient(0, TILE, 0, TILE - length)
      gradient.addColorStop(0, tone(random, isDry ? 48 : 74, 24, light * 0.5, 6))
      gradient.addColorStop(1, tone(random, isDry ? 47 : 70, isDry ? 27 : 32, light * 1.15, 10))
      context.fillStyle = gradient
      const width = 2.6 + random() * 3
      const tipX = x + Math.sin(lean) * length
      const tipY = TILE - Math.cos(lean) * length
      const bendX = x + Math.sin(lean * 0.3) * length * 0.55
      const bendY = TILE - length * 0.55
      context.beginPath()
      context.moveTo(x - width, TILE)
      context.quadraticCurveTo(bendX - width * 0.7, bendY, tipX, tipY)
      context.quadraticCurveTo(bendX + width * 0.7, bendY, x + width, TILE)
      context.fill()
      if (tile === 2 && n % 4 === 0) {
        for (let s = 0; s < 9; s++) {
          stroke(context, tipX - Math.sin(lean) * s * 4, tipY + Math.cos(lean) * s * 4, lean - 1.57 + (s % 2 ? 0.5 : -0.5), 8, 2.5, tone(random, 40, 34, 52, 10))
        }
      }
      if (tile === 3 && n % 7 === 0) {
        context.fillStyle = random() < 0.6 ? tone(random, 48, 45, 78, 8) : tone(random, 300, 22, 58, 10)
        for (let p = 0; p < 6; p++) {
          context.beginPath()
          context.arc(tipX + Math.cos(p) * 4.5, tipY + Math.sin(p) * 4.5, 3.4, 0, 7)
          context.fill()
        }
      }
    }
    context.restore()
  }
  return fillTransparent(context, [GRASS_TILES, 1])
}

