import { MERCEDES_C300 } from './specs/mercedesC300.ts'
import { createVehicleSetup } from './vehicleConfig.ts'
import { C300_W206 } from './visual/cars/c300W206.ts'

/** The car being driven. To add a car, see "Adding a car" in the README. */
export const PLAYER_CAR = createVehicleSetup(MERCEDES_C300)

/** What it looks like. */
export const PLAYER_CAR_VISUAL = C300_W206
