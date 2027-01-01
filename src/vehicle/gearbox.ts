import type { VehicleSpec } from './vehicleSpec.ts'

/** Share of the red line at which the gearbox changes up, and stays below after changing down. */
const SHIFT_UP = 0.94
const SHIFT_DOWN = 0.7

/** Engine speed as a share of the red line. */
export function revsIn(spec: VehicleSpec, gear: number, speed: number) {
  const { ratios, finalDrive, redline, idle } = spec.gearing
  const wheelTurnsPerMinute = (Math.abs(speed) / (2 * Math.PI * spec.tyres.radius)) * 60
  const ratio = ratios[Math.max(gear, 1) - 1] * finalDrive
  return Math.min(Math.max(wheelTurnsPerMinute * ratio, idle) / redline, 1)
}

/**
 * Automatic gearbox for the display. Gears come from the car's real ratios, but
 * do not change its acceleration: `usablePower` already averages that out.
 */
export function selectGear(spec: VehicleSpec, gear: number, speed: number) {
  if (speed < -0.5) return -1
  if (gear < 1) return 1
  if (gear < spec.gearing.ratios.length && revsIn(spec, gear, speed) > SHIFT_UP) return gear + 1
  if (gear > 1 && revsIn(spec, gear - 1, speed) < SHIFT_DOWN) return gear - 1
  return gear
}
