import { ROUTE, wrapIndex } from '../track/route.ts'

/** Samples searched on each side of the last position. */
const WINDOW = 6

/**
 * Follows the car along the route. It only looks near the last known position,
 * so driving close to another part of the track cannot skip ahead.
 */
export class RouteTracker {
  /** Metres from the start line. Keeps counting past a lap and goes negative behind the line. */
  distance: number
  /** Metres to the right of the centre line. */
  offset = 0

  constructor(distance: number) {
    this.distance = distance
  }

  placeAt(distance: number) {
    this.distance = distance
    this.offset = 0
  }

  update(x: number, z: number) {
    const { distance, offset } = this.find(x, z)
    this.distance = distance
    this.offset = offset
  }

  /** Where another point near the car lies on the route, as metres from the start line within one lap. */
  locate(x: number, z: number) {
    const { distance, offset } = this.find(x, z)
    return { distance: ((distance % ROUTE.length) + ROUTE.length) % ROUTE.length, offset }
  }

  private find(x: number, z: number) {
    const around = Math.round(this.distance / ROUTE.spacing)
    let best = around
    let bestDistance = Infinity
    for (let i = around - WINDOW; i <= around + WINDOW; i++) {
      const s = wrapIndex(i)
      const d = (ROUTE.x[s] - x) ** 2 + (ROUTE.z[s] - z) ** 2
      if (d < bestDistance) {
        best = i
        bestDistance = d
      }
    }
    const s = wrapIndex(best)
    const dx = x - ROUTE.x[s]
    const dz = z - ROUTE.z[s]
    // A car far from the route must not gain distance from being level with a later part of it.
    const along = dx * ROUTE.tangentX[s] + dz * ROUTE.tangentZ[s]
    return {
      distance: best * ROUTE.spacing + Math.min(Math.max(along, -ROUTE.spacing), ROUTE.spacing),
      offset: -dx * ROUTE.tangentZ[s] + dz * ROUTE.tangentX[s],
    }
  }
}
