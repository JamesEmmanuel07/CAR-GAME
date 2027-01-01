import { inSpan, ROUTE } from '../../track/route.ts'
import { LAKE, WORLD } from '../environmentConfig.ts'
import { createRandom, fbm, hash2, mix, smoothstep } from '../noise.ts'
import { forestDensity } from '../terrain/groundCover.ts'
import { nearestRoad, terrainHeight, type RoadPoint } from '../terrain/heightField.ts'
import type { TerrainGrid } from '../terrain/terrainGrid.ts'
import type { SightLines } from './clearance.ts'
import { ScatterList } from './ScatterList.ts'

/** The kinds of plant and rock. Each has its own models in `plantModels.ts`. */
export const TREE_KINDS = ['spruce', 'fir', 'pine', 'larch'] as const
export const SMALL_KINDS = ['bush', 'heath', 'fern', 'boulder', 'stone', 'log', 'stump'] as const
export type TreeKind = (typeof TREE_KINDS)[number]
export type SmallKind = (typeof SMALL_KINDS)[number]

/** Metres kept clear behind the barrier. */
const TREE_CLEARANCE = 5
const TREE_GRID = 6.5
const SMALL_GRID = 5

/** Ground height exactly as drawn: the roadside near the barrier, the terrain grid elsewhere. */
function groundHeight(grid: TerrainGrid, x: number, z: number, road: RoadPoint | null) {
  return road && road.beyond < 14 ? terrainHeight(x, z, road) : grid.heightAt(x, z)
}

/** Whether a point is close to the bridge deck or a tunnel mouth. */
function nearStructure(road: RoadPoint | null) {
  if (!road) return false
  if (inSpan(road.distance, ROUTE.bridge, 12)) return road.beyond < 11
  const toMouth = Math.min(
    Math.abs(road.distance - ROUTE.tunnel.from),
    Math.abs(road.distance - ROUTE.tunnel.to),
  )
  return toMouth < 7 && road.beyond < 22
}

export type Forest = Record<TreeKind, ScatterList>

export const createForest = () =>
  Object.fromEntries(TREE_KINDS.map((kind) => [kind, new ScatterList()])) as Forest

export const TREE_ROWS = Math.floor(WORLD.sizeZ / TREE_GRID)

/**
 * Plants trees row by row. Every square of a fine grid gets one chance, at a
 * random spot inside it, so trees never line up and never stand on each other.
 */
export function plantTrees(
  forest: Forest,
  grid: TerrainGrid,
  sight: SightLines,
  fromRow: number,
  toRow: number,
) {
  const columns = Math.floor(WORLD.sizeX / TREE_GRID)
  for (let row = fromRow; row < Math.min(toRow, TREE_ROWS); row++) {
    for (let column = 0; column < columns; column++) {
      const x = WORLD.minX + (column + hash2(column, row, 1)) * TREE_GRID
      const z = WORLD.minZ + (row + hash2(column, row, 2)) * TREE_GRID
      const chance = hash2(column, row, 3)
      if (chance > 0.72) continue
      const road = nearestRoad(x, z)
      const roughHeight = grid.heightAt(x, z)
      if (roughHeight < LAKE.level + 0.8) continue
      const [sx, sz] = grid.slopeAt(x, z)
      const slope = Math.hypot(sx, sz)
      let density = forestDensity(x, z, roughHeight, slope)
      // Forest thins far from the road, where only its outline is seen.
      const away = road ? road.beyond : 200
      density *= mix(0.66, 0.24, smoothstep(90, 260, away))
      // A scattered edge, instead of a wall of trees along the barrier.
      density *= 0.28 + 0.72 * smoothstep(TREE_CLEARANCE, 24, away)
      // Lone trees in the meadows.
      density = Math.max(density, slope < 0.6 && roughHeight < 300 ? 0.012 : 0)
      if (chance > density) continue
      if (road && road.beyond < TREE_CLEARANCE && !inSpan(road.distance, ROUTE.tunnel, -8)) continue
      if (nearStructure(road) || sight.blocks(x, z)) continue

      // Stands of one species, with others mixed in.
      const stand = fbm(x / 190, z / 190, 2, 131) + (hash2(column, row, 4) - 0.5) * 0.55
      const high = smoothstep(120, 260, roughHeight)
      const kind: TreeKind =
        stand < -0.2 ? 'pine' : stand < 0.1 - high * 0.3 ? 'fir' : stand > 0.34 ? 'larch' : 'spruce'
      const age = hash2(column, row, 5)
      const young = hash2(column, row, 6) < 0.2 ? 0.45 : 1
      const size = { spruce: 19, fir: 16.5, pine: 17, larch: 16 }[kind]
      const height = size * mix(0.62, 1.3, age ** 1.3) * young * mix(1, 0.6, high)
      const girth = height * mix(0.8, 1.2, hash2(column, row, 7))
      const y = groundHeight(grid, x, z, road)
      forest[kind].add({
        x,
        y: y - 0.25 - slope * 0.4,
        z,
        turn: hash2(column, row, 8) * Math.PI * 2,
        width: girth,
        height,
        tint: [
          mix(0.78, 1.16, hash2(column, row, 9)),
          mix(0.82, 1.12, hash2(column, row, 10)),
          mix(0.8, 1.1, hash2(column, row, 11)),
        ],
      })
    }
  }
}

export type Undergrowth = Record<SmallKind, ScatterList>

export const createUndergrowth = () =>
  Object.fromEntries(SMALL_KINDS.map((kind) => [kind, new ScatterList()])) as Undergrowth

/** Shrubs, ferns, rocks and fallen wood. They are only drawn near the road, so only placed there. */
export function plantUndergrowth(
  plants: Undergrowth,
  grid: TerrainGrid,
  sight: SightLines,
  fromSample: number,
  toSample: number,
) {
  const perSample = Math.round((ROUTE.spacing * 150) / (SMALL_GRID * SMALL_GRID))
  for (let i = fromSample; i < Math.min(toSample, ROUTE.samples); i++) {
    const random = createRandom(i * 7919 + 17)
    for (let n = 0; n < perSample; n++) {
      const side = random() < 0.5 ? -1 : 1
      const barrier = side < 0 ? ROUTE.barrierLeft[i] : ROUTE.barrierRight[i]
      const past = 1.1 + random() ** 1.5 * 74
      const offset = side * (barrier + past)
      const along = (random() - 0.5) * ROUTE.spacing
      const x = ROUTE.x[i] - ROUTE.tangentZ[i] * offset + ROUTE.tangentX[i] * along
      const z = ROUTE.z[i] + ROUTE.tangentX[i] * offset + ROUTE.tangentZ[i] * along
      const pick = random()
      const size = random()
      const turn = random() * Math.PI * 2
      const keep = random()
      const tone = random()
      const road = nearestRoad(x, z)
      // On the inside of a tight bend this point may belong to another stretch of road.
      if (!road || road.beyond < 1 || Math.abs(road.beyond - past) > 3) continue
      if (nearStructure(road) || inSpan(road.distance, ROUTE.tunnel)) continue
      const y = groundHeight(grid, x, z, road)
      if (y < LAKE.level + 0.3) continue
      const [sx, sz] = grid.slopeAt(x, z)
      const slope = Math.hypot(sx, sz)
      const forest = forestDensity(x, z, y, slope)
      const rocky = smoothstep(0.35, 0.8, slope) + smoothstep(0.1, 0.35, fbm(x / 90, z / 90, 4, 67))
      const low = sight.blocks(x, z) || past < 3

      let kind: SmallKind | null = null
      let width = 1
      let height = 1
      if (keep < rocky * 0.3) {
        kind = pick < 0.4 && !low && past > 4 ? 'boulder' : 'stone'
        width = kind === 'boulder' ? mix(1.1, 3.6, size ** 2) : mix(0.25, 0.95, size ** 2)
        height = width * mix(0.55, 0.95, tone)
      } else if (keep < 0.3 + forest * 0.3) {
        if (pick < 0.44) {
          kind = 'fern'
          width = mix(0.7, 1.5, size)
          height = width * mix(0.55, 0.85, tone)
        } else if (pick < 0.72) {
          kind = 'heath'
          width = mix(0.8, 1.9, size)
          height = width * mix(0.38, 0.6, tone)
        } else if (pick < 0.94 && !low && past > 3) {
          kind = 'bush'
          width = mix(1.1, 3, size)
          height = width * mix(0.65, 1, tone)
        } else if (forest > 0.5 && past > 7 && slope < 0.45) {
          kind = pick < 0.97 ? 'log' : 'stump'
          width = mix(0.7, 1.25, size)
          height = width
        }
      }
      if (!kind) continue
      plants[kind].add({
        x,
        y: y - (kind === 'boulder' ? height * 0.3 : kind === 'stone' ? height * 0.25 : 0.06),
        z,
        turn,
        width,
        height,
        tint: [mix(0.8, 1.15, tone), mix(0.85, 1.12, size), mix(0.8, 1.1, random())],
      })
    }
  }
}
