import { inSpan, ROUTE } from '../../track/route.ts'
import { ROAD } from '../../track/routeDefinition.ts'
import { LAKE } from '../environmentConfig.ts'
import { createRandom } from '../noise.ts'
import { nearestRoad, terrainHeight } from '../terrain/heightField.ts'
import type { TerrainGrid } from '../terrain/terrainGrid.ts'

/** Tufts per metre of road on each side. */
const TUFTS_PER_METRE = 13
const VERGE_EDGE = ROAD.halfWidth + ROAD.vergeWidth

/**
 * Grass tufts along the whole circuit, in order of distance. Grass is only seen
 * from close by, so the tufts to draw are always one continuous part of the list.
 */
export class GrassField {
  /** x, y, z, and height in centimetres plus a random fraction. */
  places = new Float32Array()
  /** Index of the first tuft of each route sample. */
  private readonly starts = new Uint32Array(ROUTE.samples + 1)
  private readonly values: number[] = []

  growSamples(grid: TerrainGrid, from: number, to: number) {
    const perSample = Math.round(TUFTS_PER_METRE * ROUTE.spacing * 2)
    for (let i = from; i < Math.min(to, ROUTE.samples); i++) {
      this.starts[i] = this.values.length / 4
      const distance = i * ROUTE.spacing
      if (inSpan(distance, ROUTE.tunnel, 2) || inSpan(distance, ROUTE.bridge, 2)) continue
      const random = createRandom(i * 104729 + 5)
      const curb = Math.abs(ROUTE.curvature[i]) > 1 / 270 ? 2.2 : 0.9
      for (let n = 0; n < perSample; n++) {
        const side = n % 2 ? 1 : -1
        const barrier = side < 0 ? ROUTE.barrierLeft[i] : ROUTE.barrierRight[i]
        const along = (random() - 0.5) * ROUTE.spacing
        const roll = random()
        const spot = random()
        const size = random()
        const seed = 0.001 + random() * 0.998
        // A third on the verge, thickest at the barrier, and the rest on the bank behind it.
        const inside = roll < 0.34
        const offset = inside
          ? ROAD.halfWidth + curb + (ROAD.vergeWidth - curb) * spot ** 0.6
          : barrier + 0.25 + spot ** 1.5 * 11
        if (inside && offset > VERGE_EDGE - 0.15 && barrier > VERGE_EDGE + 0.6) continue
        const x = ROUTE.x[i] - ROUTE.tangentZ[i] * offset * side + ROUTE.tangentX[i] * along
        const z = ROUTE.z[i] + ROUTE.tangentX[i] * offset * side + ROUTE.tangentZ[i] * along
        const road = nearestRoad(x, z)
        if (!road || (!inside && road.beyond < 0.2)) continue
        const y = inside ? road.height : terrainHeight(x, z, road)
        if (y < LAKE.level + 0.3) continue
        if (!inside) {
          const [sx, sz] = grid.slopeAt(x, z)
          if (Math.hypot(sx, sz) > 0.62 + size * 0.3) continue
        }
        const height = inside ? 12 + size * 20 : 24 + size ** 1.6 * 62
        this.values.push(x, y - 0.03, z, Math.floor(height) + seed)
      }
    }
  }

  finish() {
    this.starts[ROUTE.samples] = this.values.length / 4
    // Samples on structures have no grass and share the start of the next one.
    this.places = new Float32Array(this.values)
    this.values.length = 0
  }

  /**
   * Copies the tufts within `reach` metres of a place on the route into
   * `target`, and returns how many fitted.
   */
  copyAround(sample: number, reach: number, target: Float32Array) {
    const span = Math.ceil(reach / ROUTE.spacing)
    const n = ROUTE.samples
    const parts: [number, number][] = []
    const from = sample - span
    const to = sample + span
    if (from < 0) parts.push([from + n, n], [0, to])
    else if (to > n) parts.push([from, n], [0, to - n])
    else parts.push([from, to])
    let count = 0
    for (const [a, b] of parts) {
      const first = this.starts[a]
      const length = Math.min(this.starts[b] - first, target.length / 4 - count)
      if (length <= 0) continue
      target.set(this.places.subarray(first * 4, (first + length) * 4), count * 4)
      count += length
    }
    return count
  }
}
