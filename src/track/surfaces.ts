import { fbm } from '../environment/noise.ts'
import { ASPHALT, type Surface } from '../vehicle/drivingModel.ts'
import type { SurfaceKind } from '../vehicle/telemetry.ts'
import { inSpan, ROUTE } from './route.ts'
import { ROAD } from './routeDefinition.ts'

const VERGE: Surface = { grip: 0.75, drag: 1 }
const GRAVEL: Surface = { grip: 0.6, drag: 4 }
const ASPHALT_EDGE = ROAD.halfWidth + 0.8
const VERGE_EDGE = ROAD.halfWidth + ROAD.vergeWidth

/** Surface at a distance to either side of the centre line. Curbs count as asphalt. */
export function surfaceAt(offset: number): Surface {
  const side = Math.abs(offset)
  if (side < ASPHALT_EDGE) return ASPHALT
  return side < VERGE_EDGE ? VERGE : GRAVEL
}

/**
 * What the ground is made of at a point, as it is drawn: mown grass with worn
 * patches of bare earth beside the road, and gravel beyond it.
 */
export function surfaceKindAt(distance: number, offset: number, x: number, z: number): SurfaceKind {
  const side = Math.abs(offset)
  if (side < ASPHALT_EDGE) return 'asphalt'
  if (inSpan(distance, ROUTE.bridge, 0) || inSpan(distance, ROUTE.tunnel, 0)) return 'asphalt'
  if (side >= VERGE_EDGE) return 'gravel'
  // Bare earth along the edge of the asphalt and at the foot of the barrier, worn in patches.
  const across = (side - ROAD.halfWidth) / ROAD.vergeWidth + fbm(x / 24, z / 24, 3, 61) * 0.25
  return across < 0.4 || across > 0.88 ? 'dirt' : 'grass'
}
