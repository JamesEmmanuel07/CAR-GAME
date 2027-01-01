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
    this.distance = best * ROUTE.spacing + dx * ROUTE.tangentX[s] + dz * ROUTE.tangentZ[s]
    this.offset = -dx * ROUTE.tangentZ[s] + dz * ROUTE.tangentX[s]
  }
}
