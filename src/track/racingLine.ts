import { ROUTE, wrapIndex } from './route.ts'
import { ROAD } from './routeDefinition.ts'

/** Average of a route value around each sample. */
function spread(values: Float64Array, halfWindow: number) {
  const n = values.length
  const result = new Float64Array(n)
  let sum = 0
  for (let k = -halfWindow; k <= halfWindow; k++) sum += values[wrapIndex(k)]
  for (let i = 0; i < n; i++) {
    result[i] = sum / (2 * halfWindow + 1)
    sum += values[wrapIndex(i + halfWindow + 1)] - values[wrapIndex(i - halfWindow)]
  }
  return result
}

function build() {
  const tight = (c: number) => Math.max(-1, Math.min(1, c * 110))
  const corner = spread(ROUTE.curvature.map(tight), 7)
  const around = spread(corner, 26)
  const reach = ROAD.halfWidth - 2.1
  // Cars swing wide before and after a corner, and touch the inside at its middle.
  const line = spread(corner.map((c, i) => -reach * 1.5 * c + reach * 1.25 * around[i]), 9)
  return line.map((offset) => Math.max(-reach, Math.min(reach, offset)))
}

/** Metres to the right of the centre line where cars drive. Rubber darkens the road there. */
export const RACING_LINE = build()
