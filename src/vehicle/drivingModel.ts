import { VEHICLE } from './vehicleConfig.ts'

const { drive, steering, wheels } = VEHICLE

/** Moves `current` towards `target` by at most `maxStep`, without overshooting. */
export function moveTowards(current: number, target: number, maxStep: number) {
  const difference = target - current
  return Math.abs(difference) <= maxStep ? target : current + Math.sign(difference) * maxStep
}

/** Forward speed after one step of `dt` seconds with the given pedals. */
export function nextForwardSpeed(
  speed: number,
  throttle: boolean,
  brake: boolean,
  handbrake: boolean,
  dt: number,
) {
  if (handbrake) return moveTowards(speed, 0, drive.handbrakeBraking * dt)
  if (throttle && brake) return moveTowards(speed, 0, drive.braking * dt)

  if (throttle) {
    if (speed < 0) return moveTowards(speed, 0, drive.braking * dt)
    return speed + powerFade(speed, drive.maxSpeed) * drive.acceleration * dt
  }
  if (brake) {
    if (speed > 0) return moveTowards(speed, 0, drive.braking * dt)
    return speed - powerFade(-speed, drive.maxReverseSpeed) * drive.reverseAcceleration * dt
  }
  return moveTowards(speed, 0, drive.coastBraking * dt)
}

/** 1 at standstill, 0 at top speed. */
function powerFade(speed: number, maxSpeed: number) {
  return Math.max(0, 1 - (speed / maxSpeed) ** 2)
}

/** Largest useful front wheel angle: full lock when slow, a few degrees at top speed. */
export function maxSteerAngle(speed: number) {
  const gripLimitedAngle = Math.atan(
    (wheels.wheelbase * steering.corneringAcceleration) / Math.max(speed * speed, 1),
  )
  return Math.min(steering.maxAngle, gripLimitedAngle)
}

/**
 * Turning rate from the bicycle model. It is zero at standstill and changes
 * sign in reverse, as in a real car.
 */
export function yawRateFor(speed: number, steerAngle: number) {
  return (speed * Math.tan(steerAngle)) / wheels.wheelbase
}
