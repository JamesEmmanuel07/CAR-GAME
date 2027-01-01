import { ASPHALT, type Surface } from '../vehicle/drivingModel.ts'
import { ROAD } from './routeDefinition.ts'

const VERGE: Surface = { grip: 0.75, drag: 1 }
const GRAVEL: Surface = { grip: 0.6, drag: 4 }

/** Surface at a distance to either side of the centre line. Curbs count as asphalt. */
export function surfaceAt(offset: number): Surface {
  const side = Math.abs(offset)
  if (side < ROAD.halfWidth + 0.8) return ASPHALT
  return side < ROAD.halfWidth + ROAD.vergeWidth ? VERGE : GRAVEL
}
