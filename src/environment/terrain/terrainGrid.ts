import { LAKE, WORLD } from '../environmentConfig.ts'
import { LAKE_CENTER, terrainHeight } from './heightField.ts'

/** Terrain heights on a regular grid, worked out once and then read by everything else. */
export class TerrainGrid {
  readonly columns = WORLD.sizeX / WORLD.cell + 1
  readonly rows = WORLD.sizeZ / WORLD.cell + 1
  readonly heights = new Float32Array(this.columns * this.rows)

  /** Fills some rows, so that loading can be spread over several frames. */
  bakeRows(from: number, to: number) {
    for (let row = from; row < Math.min(to, this.rows); row++) {
      for (let column = 0; column < this.columns; column++) {
        this.heights[row * this.columns + column] = terrainHeight(
          WORLD.minX + column * WORLD.cell,
          WORLD.minZ + row * WORLD.cell,
        )
      }
    }
  }

  at(column: number, row: number) {
    const c = Math.min(Math.max(column, 0), this.columns - 1)
    const r = Math.min(Math.max(row, 0), this.rows - 1)
    return this.heights[r * this.columns + c]
  }

  contains(x: number, z: number) {
    return (
      x >= WORLD.minX &&
      z >= WORLD.minZ &&
      x <= WORLD.minX + WORLD.sizeX &&
      z <= WORLD.minZ + WORLD.sizeZ
    )
  }

  /** Height between grid points, on the same triangles that are drawn. */
  heightAt(x: number, z: number) {
    const gx = (x - WORLD.minX) / WORLD.cell
    const gz = (z - WORLD.minZ) / WORLD.cell
    const column = Math.floor(gx)
    const row = Math.floor(gz)
    const u = gx - column
    const v = gz - row
    const a = this.at(column, row)
    const b = this.at(column + 1, row)
    const c = this.at(column, row + 1)
    const d = this.at(column + 1, row + 1)
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)
  }

  /** Rise per metre along x and z. */
  slopeAt(x: number, z: number): [number, number] {
    const step = WORLD.cell
    return [
      (this.heightAt(x + step, z) - this.heightAt(x - step, z)) / (2 * step),
      (this.heightAt(x, z + step) - this.heightAt(x, z - step)) / (2 * step),
    ]
  }

  /** Grid cells covered by the lake, found by filling outwards from its middle. */
  findLake(): Set<number> {
    const start =
      Math.round((LAKE_CENTER.z - WORLD.minZ) / WORLD.cell) * this.columns +
      Math.round((LAKE_CENTER.x - WORLD.minX) / WORLD.cell)
    const found = new Set([start])
    const queue = [start]
    while (queue.length > 0) {
      const cell = queue.pop()!
      for (const next of [cell - 1, cell + 1, cell - this.columns, cell + this.columns]) {
        if (found.has(next) || !(this.heights[next] < LAKE.level + 0.4)) continue
        found.add(next)
        queue.push(next)
      }
    }
    return found
  }
}
