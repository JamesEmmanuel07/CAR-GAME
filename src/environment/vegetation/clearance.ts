import { ROUTE, wrapIndex } from '../../track/route.ts'
import { WORLD } from '../environmentConfig.ts'

/** Size of one square of the map below, in metres. */
const CELL = 4
/** How far ahead drivers must be able to see the road, and the width of that line of sight. */
const SIGHT_DISTANCE = 130
const SIGHT_WIDTH = 5

const columns = WORLD.sizeX / CELL
const rows = WORLD.sizeZ / CELL

/**
 * A map of places that must stay open so that drivers can see the road ahead:
 * the straight lines from each part of the road to the parts that follow it.
 * In corners these cut across the inside of the bend.
 */
export function createSightLines() {
  const map = new Uint8Array(columns * rows)
  const ahead = Math.round(SIGHT_DISTANCE / ROUTE.spacing)
  const reach = Math.ceil(SIGHT_WIDTH / CELL)
  for (let i = 0; i < ROUTE.samples; i++) {
    for (const k of [ahead, Math.round(ahead * 0.7), Math.round(ahead * 0.45)]) {
      const j = wrapIndex(i + k)
      const length = Math.hypot(ROUTE.x[j] - ROUTE.x[i], ROUTE.z[j] - ROUTE.z[i])
      const steps = Math.ceil(length / CELL)
      for (let s = 0; s <= steps; s++) {
        const t = s / steps
        const column = Math.floor((ROUTE.x[i] + (ROUTE.x[j] - ROUTE.x[i]) * t - WORLD.minX) / CELL)
        const row = Math.floor((ROUTE.z[i] + (ROUTE.z[j] - ROUTE.z[i]) * t - WORLD.minZ) / CELL)
        for (let dr = -reach; dr <= reach; dr++) {
          for (let dc = -reach; dc <= reach; dc++) map[(row + dr) * columns + column + dc] = 1
        }
      }
    }
  }
  return {
    /** Whether something tall at this point would hide the road. */
    blocks(x: number, z: number) {
      const column = Math.floor((x - WORLD.minX) / CELL)
      const row = Math.floor((z - WORLD.minZ) / CELL)
      return map[row * columns + column] === 1
    },
  }
}

export type SightLines = ReturnType<typeof createSightLines>
