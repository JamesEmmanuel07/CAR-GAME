import { LIGHT_ROADSTER } from './specs/lightRoadster.ts'
import { createVehicleSetup } from './vehicleConfig.ts'

/** The car being driven. To add a car, write a spec in `specs/` and use it here. */
export const PLAYER_CAR = createVehicleSetup(LIGHT_ROADSTER)
