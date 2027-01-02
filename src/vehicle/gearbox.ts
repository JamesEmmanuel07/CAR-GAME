import type { VehicleSetup } from './vehicleConfig.ts'
import type { VehicleSpec } from './vehicleSpec.ts'

/** A change down leaves the engine this far, as a share, below the speed for changing up again. */
const SHIFT_DOWN_MARGIN = 0.78

const ratioOf = ({ gearing }: VehicleSpec, gear: number) =>
  (gear < 0 ? gearing.reverse : gearing.ratios[Math.max(gear, 1) - 1]) * gearing.finalDrive

/** Engine speed in rpm if nothing slips between the engine and the road. */
const lockedRpm = (spec: VehicleSpec, gear: number, speed: number) =>
  ((Math.abs(speed) * ratioOf(spec, gear)) / (2 * Math.PI * spec.tyres.radius)) * 60

/** Engine speed as a share of the red line. */
export function revsIn(spec: VehicleSpec, gear: number, speed: number) {
  const { redline, idle } = spec.gearing
  return Math.min(Math.max(lockedRpm(spec, gear, speed), idle) / redline, 1)
}

/** Picks the gear for a speed, as an automatic gearbox at full throttle does. -1 is reverse. */
export function selectGear(spec: VehicleSpec, gear: number, speed: number) {
  const { ratios, shiftUp } = spec.gearing
  if (speed < -0.5) return -1
  if (gear < 1) return 1
  if (gear < ratios.length && revsIn(spec, gear, speed) > shiftUp) return gear + 1
  if (gear > 1 && revsIn(spec, gear - 1, speed) < shiftUp * SHIFT_DOWN_MARGIN) return gear - 1
  return gear
}

/** Full-throttle torque in Nm of the engine and its electric help. */
export function torqueAt({ powertrain }: VehicleSpec, rpm: number) {
  const { torqueCurve: curve, boost } = powertrain
  let torque = curve[curve.length - 1][1]
  if (rpm <= curve[0][0]) torque = curve[0][1]
  for (let i = 1; i < curve.length; i++) {
    const [from, low] = curve[i - 1]
    const [to, high] = curve[i]
    if (rpm >= from && rpm < to) torque = low + ((high - low) * (rpm - from)) / (to - from)
  }
  if (boost && rpm < boost.fadesAt) {
    const limit = boost.power / ((rpm * 2 * Math.PI) / 60)
    torque += Math.min(boost.torque, limit) * (1 - rpm / boost.fadesAt)
  }
  return torque
}

/** Acceleration in m/s² that full throttle gives in this gear, before tyre grip and drag. */
export function driveAcceleration({ spec, mass }: VehicleSetup, gear: number, speed: number) {
  const rpm = Math.max(lockedRpm(spec, gear, speed), spec.gearing.launchSpeed)
  const force = (torqueAt(spec, rpm) * ratioOf(spec, gear) * spec.powertrain.efficiency) / spec.tyres.radius
  return force / mass
}
