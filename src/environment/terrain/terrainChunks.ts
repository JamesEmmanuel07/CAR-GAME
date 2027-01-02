import { poseAt, ROUTE } from '../../track/route.ts'
import { WORLD } from '../environmentConfig.ts'
import { hash2, smoothstep } from '../noise.ts'
import { groundCover } from './groundCover.ts'
import { GroundBuilder } from './groundGeometry.ts'
import { nearestRoad, terrainHeight } from './heightField.ts'
import type { TerrainGrid } from './terrainGrid.ts'

/** Grid cells per vertex at each level of detail: 8 m, 16 m, 32 m and 64 m. */
export const TERRAIN_LEVELS = [1, 2, 4, 8] as const

const CELLS = WORLD.chunk / WORLD.cell

/** Terrain is cut away around each tunnel mouth and replaced by finer patches. */
export const PORTAL_CUT = { along: 14, sideways: 32 }

const portals = [ROUTE.tunnel.from, ROUTE.tunnel.to].map((distance) => {
  const pose = poseAt(distance)
  return { x: pose.x, z: pose.z, fx: -Math.sin(pose.heading), fz: -Math.cos(pose.heading) }
})

const inPortalCut = (x: number, z: number) =>
  portals.some((portal) => {
    const dx = x - portal.x
    const dz = z - portal.z
    return (
      Math.abs(dx * portal.fx + dz * portal.fz) < PORTAL_CUT.along &&
      Math.abs(-dx * portal.fz + dz * portal.fx) < PORTAL_CUT.sideways
    )
  })

/** Per grid point: normal, materials, and how far to lower it where the roadside covers it. */
export interface TerrainSurface {
  normals: Float32Array
  covers: Float32Array
  /** Metres outwards from the barrier, or a large number away from the road and on structures. */
  beyond: Float32Array
}

export function createTerrainSurface(grid: TerrainGrid): TerrainSurface {
  const size = grid.columns * grid.rows
  return {
    normals: new Float32Array(size * 3),
    covers: new Float32Array(size * 3),
    beyond: new Float32Array(size),
  }
}

export function bakeSurfaceRows(
  grid: TerrainGrid,
  surface: TerrainSurface,
  lake: Set<number>,
  from: number,
  to: number,
) {
  for (let row = from; row < Math.min(to, grid.rows); row++) {
    for (let column = 0; column < grid.columns; column++) {
      const i = row * grid.columns + column
      const x = WORLD.minX + column * WORLD.cell
      const z = WORLD.minZ + row * WORLD.cell
      const sx = (grid.at(column + 1, row) - grid.at(column - 1, row)) / (2 * WORLD.cell)
      const sz = (grid.at(column, row + 1) - grid.at(column, row - 1)) / (2 * WORLD.cell)
      const slope = Math.hypot(sx, sz)
      const length = Math.hypot(1, slope)
      surface.normals.set([-sx / length, 1 / length, -sz / length], i * 3)
      const road = nearestRoad(x, z)
      const onStructure =
        road !== null &&
        ((road.distance > ROUTE.tunnel.from && road.distance < ROUTE.tunnel.to) ||
          (road.distance > ROUTE.bridge.from && road.distance < ROUTE.bridge.to))
      // At each end of the bridge the ground comes up to just below its deck.
      const atBridgeEnd =
        road !== null &&
        grid.heights[i] > road.height - 5 &&
        road.distance > ROUTE.bridge.from &&
        road.distance < ROUTE.bridge.to
      surface.beyond[i] = road && (!onStructure || atBridgeEnd) ? road.beyond : 1e6
      const nearLake = [-3, 0, 3].some((a) =>
        [-3, 0, 3].some((b) => lake.has(i + a + b * grid.columns)),
      )
      const cover = groundCover(x, z, grid.heights[i], slope, onStructure ? null : road, nearLake)
      surface.covers.set([cover.litter, cover.rock, cover.gravel], i * 3)
    }
  }
}

export const TERRAIN_CHUNKS = Array.from(
  { length: (WORLD.sizeX / WORLD.chunk) * (WORLD.sizeZ / WORLD.chunk) },
  (_, index) => {
    const columns = WORLD.sizeX / WORLD.chunk
    const column = index % columns
    const row = Math.floor(index / columns)
    const x = WORLD.minX + column * WORLD.chunk
    const z = WORLD.minZ + row * WORLD.chunk
    return {
      column,
      row,
      x: x + WORLD.chunk / 2,
      z: z + WORLD.chunk / 2,
      /** Chunks with a tunnel mouth always keep full detail, so the opening fits. */
      hasPortal: portals.some(
        (p) =>
          p.x > x - 40 && p.x < x + WORLD.chunk + 40 && p.z > z - 40 && p.z < z + WORLD.chunk + 40,
      ),
    }
  },
)

/** One square of terrain at one level of detail, with a skirt that hides cracks at its edges. */
export function buildTerrainChunk(
  grid: TerrainGrid,
  surface: TerrainSurface,
  chunk: { column: number; row: number },
  level: number,
) {
  const builder = new GroundBuilder()
  const step = TERRAIN_LEVELS[level]
  const cell = step * WORLD.cell
  const count = CELLS / step
  const vertexAt = (i: number, j: number, drop: number) => {
    const column = chunk.column * CELLS + i * step
    const row = chunk.row * CELLS + j * step
    const g = row * grid.columns + column
    const sink =
      (0.7 + cell * 0.07) * (1 - smoothstep(cell * 0.55, cell * 1.3, surface.beyond[g]))
    const n = surface.normals
    return builder.vertex(
      WORLD.minX + column * WORLD.cell,
      grid.heights[g] - sink - drop,
      WORLD.minZ + row * WORLD.cell,
      [n[g * 3], n[g * 3 + 1], n[g * 3 + 2]],
      {
        litter: surface.covers[g * 3],
        rock: surface.covers[g * 3 + 1],
        gravel: surface.covers[g * 3 + 2],
      },
    )
  }
  const size = count + 1
  for (let j = 0; j <= count; j++) for (let i = 0; i <= count; i++) vertexAt(i, j, 0)
  const cut = (i: number, j: number) =>
    inPortalCut(
      WORLD.minX + (chunk.column * CELLS + i * step) * WORLD.cell,
      WORLD.minZ + (chunk.row * CELLS + j * step) * WORLD.cell,
    )
  for (let j = 0; j < count; j++) {
    for (let i = 0; i < count; i++) {
      if (cut(i, j) || cut(i + 1, j) || cut(i, j + 1) || cut(i + 1, j + 1)) continue
      const a = j * size + i
      builder.triangle(a, a + size, a + 1)
      builder.triangle(a + 1, a + size, a + size + 1)
    }
  }
  const skirt = 2 + cell * 0.25
  const edge = (from: [number, number], di: number, dj: number, flip: boolean) => {
    let previous = -1
    for (let k = 0; k <= count; k++) {
      const i = from[0] + di * k
      const j = from[1] + dj * k
      const top = j * size + i
      const bottom = vertexAt(i, j, skirt)
      if (previous >= 0 && !cut(i, j) && !cut(i - di, j - dj)) {
        const topBefore = top - (di + dj * size)
        if (flip) {
          builder.rawTriangle(topBefore, top, previous)
          builder.rawTriangle(top, bottom, previous)
        } else {
          builder.rawTriangle(topBefore, previous, top)
          builder.rawTriangle(top, previous, bottom)
        }
      }
      previous = bottom
    }
  }
  edge([0, 0], 1, 0, true)
  edge([0, count], 1, 0, false)
  edge([0, 0], 0, 1, false)
  edge([count, 0], 0, 1, true)
  return builder.build()
}

/** The mountains around the detailed landscape, as a ring of large pieces. */
export function buildMountains() {
  const { mountainRange: range, mountainCell: cell } = WORLD
  const pieces = 6
  const perPiece = Math.ceil((range * 2) / pieces / cell)
  const size = pieces * perPiece + 1
  const origin = -range
  const spacing = (range * 2) / (size - 1)
  const heights = new Float32Array(size * size)
  const inside = (x: number, z: number, margin: number) =>
    x > WORLD.minX + margin &&
    x < WORLD.minX + WORLD.sizeX - margin &&
    z > WORLD.minZ + margin &&
    z < WORLD.minZ + WORLD.sizeZ - margin
  // Uneven spacing hides the grid in silhouettes.
  const px = (i: number, j: number) => origin + (i + (hash2(i, j, 5) - 0.5) * 0.55) * spacing
  const pz = (i: number, j: number) => origin + (j + (hash2(i, j, 6) - 0.5) * 0.55) * spacing
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = px(i, j)
      const z = pz(i, j)
      if (inside(x, z, spacing * 2.5)) continue
      // Tuck the inner edge under the detailed terrain.
      heights[j * size + i] = terrainHeight(x, z, null) - (inside(x, z, 0) ? 30 : 0)
    }
  }
  const at = (i: number, j: number) =>
    heights[Math.min(Math.max(j, 0), size - 1) * size + Math.min(Math.max(i, 0), size - 1)]

  const geometries = []
  for (let pj = 0; pj < pieces; pj++) {
    for (let pi = 0; pi < pieces; pi++) {
      const builder = new GroundBuilder()
      for (let j = 0; j <= perPiece; j++) {
        for (let i = 0; i <= perPiece; i++) {
          const gi = pi * perPiece + i
          const gj = pj * perPiece + j
          const x = px(gi, gj)
          const z = pz(gi, gj)
          const y = at(gi, gj)
          const sx = (at(gi + 1, gj) - at(gi - 1, gj)) / (2 * spacing)
          const sz = (at(gi, gj + 1) - at(gi, gj - 1)) / (2 * spacing)
          const slope = Math.hypot(sx, sz)
          const length = Math.hypot(1, slope)
          builder.vertex(
            x,
            y,
            z,
            [-sx / length, 1 / length, -sz / length],
            groundCover(x, z, y, slope * 1.25, null, false),
          )
        }
      }
      const row = perPiece + 1
      for (let j = 0; j < perPiece; j++) {
        for (let i = 0; i < perPiece; i++) {
          const gi = pi * perPiece + i
          const gj = pj * perPiece + j
          const hidden = [0, 1].every((a) =>
            [0, 1].every((b) => inside(px(gi + a, gj + b), pz(gi + a, gj + b), spacing * 1.3)),
          )
          if (hidden) continue
          const a = j * row + i
          builder.triangle(a, a + row, a + 1)
          builder.triangle(a + 1, a + row, a + row + 1)
        }
      }
      const geometry = builder.build()
      if (geometry.index!.count > 0) geometries.push(geometry)
    }
  }
  return geometries
}
