import { ASSISTS, GRAVITY, type VehicleSetup } from './vehicleConfig.ts'

export interface DriverInput {
  throttle: boolean
  brake: boolean
  handbrake: boolean
  /** 1 is full left, -1 is full right. */
  steering: number
}

/** What the tyres are on. */
export interface Surface {
  /** Multiplies all tyre grip. */
  grip: number
  /** Extra slowing while moving, in m/s². */
  drag: number
}

export const ASPHALT: Surface = { grip: 1, drag: 0 }

/** Below this speed in m/s, a pedal for the other direction changes direction instead of braking. */
const DIRECTION_CHANGE_SPEED = 0.5

/** Moves `current` towards `target` by at most `maxStep`, without overshooting. */
export function moveTowards(current: number, target: number, maxStep: number) {
  const difference = target - current
  return Math.abs(difference) <= maxStep ? target : current + Math.sign(difference) * maxStep
}

/**
 * Forward speed after one step of `dt` seconds with the given pedals. `drive` is
 * the acceleration that the engine can give in the current gear, in m/s².
 */
export function nextForwardSpeed(
  setup: VehicleSetup,
  speed: number,
  input: DriverInput,
  surface: Surface,
  drive: number,
  dt: number,
) {
  const { powertrain } = setup.spec
  const brakeStep = setup.brakingAcceleration * surface.grip * dt
  const resistance =
    setup.dragFactor * speed * speed + setup.rollingAcceleration + (speed === 0 ? 0 : surface.drag)

  if (input.throttle && input.brake) return moveTowards(speed, 0, brakeStep)
  if (input.handbrake) {
    return moveTowards(speed, 0, (ASSISTS.handbrakeBraking * GRAVITY * surface.grip + resistance) * dt)
  }

  const direction = Number(input.throttle) - Number(input.brake)
  if (direction === 0) {
    return moveTowards(speed, 0, (resistance + powertrain.engineBraking) * dt)
  }
  const along = speed * direction
  if (along < -DIRECTION_CHANGE_SPEED) return moveTowards(speed, 0, brakeStep + resistance * dt)

  // Tyre grip limits acceleration at low speed, the engine at high speed.
  const limit = direction > 0 ? powertrain.topSpeed : powertrain.reverseSpeed
  const push = Math.min(setup.tractionAcceleration * surface.grip, drive)
  const next = along + (push - resistance) * dt
  return direction * (next > limit ? Math.max(limit, along - resistance * dt) : next)
}

/** Largest useful front wheel angle: full lock when slow, a few degrees at top speed. */
export function maxSteerAngle(setup: VehicleSetup, speed: number) {
  const { steering, dimensions } = setup.spec
  const cornering = setup.lateralAcceleration * steering.gripUse
  const gripLimit = Math.atan((dimensions.wheelbase * cornering) / Math.max(speed * speed, 1))
  return Math.min(steering.maxAngle, gripLimit)
}

/**
 * Turning rate from the bicycle model. It is zero at standstill and changes
 * sign in reverse, as in a real car.
 */
export function yawRateFor(setup: VehicleSetup, speed: number, steerAngle: number) {
  return (speed * Math.tan(steerAngle)) / setup.spec.dimensions.wheelbase
}
