import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
} from 'three'
import { SUN, WORLD } from '../environmentConfig.ts'
import { clamp, smoothstep } from '../noise.ts'
import type { TerrainGrid } from '../terrain/terrainGrid.ts'
import type { Forest } from '../vegetation/placement.ts'

/** Metres covered by one texel. */
const TEXEL = 2
const WIDTH = WORLD.sizeX / TEXEL
const HEIGHT = WORLD.sizeZ / TEXEL

const [SUN_X, SUN_Y, SUN_Z] = SUN.direction
const FLAT = Math.hypot(SUN_X, SUN_Z)
/** Rise of the sun's rays per metre along the ground. */
const RISE = SUN_Y / FLAT

/** Share of the sun that reaches a point past the hills between it and the sun. */
function sunPastHills(grid: TerrainGrid, x: number, z: number, height: number) {
  let open = 1
  for (let d = 24; d < 2200; d *= 1.13) {
    const px = x + (SUN_X / FLAT) * d
    const pz = z + (SUN_Z / FLAT) * d
    if (!grid.contains(px, pz)) break
    // The sun is a disc, so shadows from far hills have soft edges.
    const clear = (height + 1 + d * RISE - grid.heightAt(px, pz)) / (d * 0.035 + 2)
    open = Math.min(open, clear)
    if (open <= 0) return 0
  }
  return clamp(open, 0, 1)
}

export class LightBake {
  private readonly grid: TerrainGrid
  private readonly hills: Float32Array
  private readonly sky: Float32Array

  constructor(grid: TerrainGrid) {
    this.grid = grid
    this.hills = new Float32Array(grid.columns * grid.rows)
    this.sky = new Float32Array(grid.columns * grid.rows)
  }

  /** Light past the hills, and the share of sky seen from valleys and hollows. */
  bakeRows(from: number, to: number) {
    const { grid } = this
    for (let row = from; row < Math.min(to, grid.rows); row++) {
      for (let column = 0; column < grid.columns; column++) {
        const i = row * grid.columns + column
        const height = grid.heights[i]
        this.hills[i] = sunPastHills(
          grid,
          WORLD.minX + column * WORLD.cell,
          WORLD.minZ + row * WORLD.cell,
          height,
        )
        let around = 0
        for (const r of [3, 9]) {
          for (const [dc, dr] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
            around += Math.max(-0.2, (grid.at(column + dc, row + dr) - height) / (r * WORLD.cell)) / 8
          }
        }
        this.sky[i] = clamp(1 - around * 1.3, 0.45, 1)
      }
    }
  }

  /** Draws the shadow of every tree and combines it with the light past the hills. */
  finish(forest: Forest) {
    const { grid } = this
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.fillStyle = '#000'
    context.fillRect(0, 0, WIDTH, HEIGHT)
    // Red collects shadow, green collects the shade right under the branches.
    context.globalCompositeOperation = 'lighter'
    const ux = SUN_X / FLAT
    const uz = SUN_Z / FLAT
    for (const list of Object.values(forest)) {
      list.forEach(({ x, y, z, width, height }) => {
        const radius = width * 0.17
        // Shadows are shorter on ground that rises away from the sun, and longer where it falls.
        let length = height / RISE
        const fall = (y - grid.heightAt(x - ux * length * 0.5, z - uz * length * 0.5)) / (length * 0.5)
        length = clamp(height / Math.max(RISE - fall, 0.09), height * 0.8, height * 7)
        const px = (x - WORLD.minX) / TEXEL
        const pz = (z - WORLD.minZ) / TEXEL
        const r = radius / TEXEL
        const l = length / TEXEL
        context.fillStyle = 'rgb(215 0 0)'
        context.beginPath()
        context.moveTo(px - uz * r, pz + ux * r)
        context.lineTo(px - ux * l, pz - uz * l)
        context.lineTo(px + uz * r, pz - ux * r)
        context.fill()
        context.fillStyle = 'rgb(0 105 0)'
        context.fillRect(px - r * 1.5, pz - r * 1.5, r * 3, r * 3)
      })
    }
    const { data } = context.getImageData(0, 0, WIDTH, HEIGHT)

    const ratio = TEXEL / WORLD.cell
    const sample = (values: Float32Array, column: number, row: number) => {
      const c = Math.min(Math.floor(column), grid.columns - 2)
      const r = Math.min(Math.floor(row), grid.rows - 2)
      const u = column - c
      const v = row - r
      const i = r * grid.columns + c
      return (
        (values[i] * (1 - u) + values[i + 1] * u) * (1 - v) +
        (values[i + grid.columns] * (1 - u) + values[i + grid.columns + 1] * u) * v
      )
    }
    const result = new Uint8Array(WIDTH * HEIGHT * 4)
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const i = (y * WIDTH + x) * 4
        const column = (x + 0.5) * ratio
        const row = (y + 0.5) * ratio
        // Some light always gets through the branches.
        result[i] = 255 * (1 - 0.86 * smoothstep(0, 1, data[i] / 255))
        result[i + 1] = 255 * sample(this.hills, column, row)
        result[i + 2] = 255 * sample(this.sky, column, row) * (1 - 0.55 * (data[i + 1] / 255))
        result[i + 3] = 255
      }
    }
    const texture = new DataTexture(result, WIDTH, HEIGHT, RGBAFormat)
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = 4
    texture.needsUpdate = true
    return texture
  }
}
