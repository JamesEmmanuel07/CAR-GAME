import { moveTowards, type DriverInput, type Surface } from './drivingModel.ts'
import type { SurfaceKind, WheelState } from './telemetry.ts'
import { ASSISTS, GRAVITY, type VehicleSetup } from './vehicleConfig.ts'

/**
 * How each tyre moves over the ground. The driving model has no separate wheel
 * speeds: it limits drive and braking to what the tyres can hold. What is over
 * that limit is turned into slip here, for smoke, dust and sound. Nothing in
 * this file acts back on the car.
 *
 * The numbers are estimates, chosen to agree with how a car with stability
 * control behaves: a few metres per second of wheelspin when pulling away hard,
 * and wheels that nearly lock when braking at the limit.
 */
const SLIP = {
  /** Metres per second of wheelspin for each m/s² of drive that the tyres cannot hold. */
  spinPerExcess: 1.5,
  maxSpin: 9,
  /** How quickly spin builds up and dies away, in m/s². */
  spinRate: 22,
  /** Share of road speed by which the tread lags when braking as hard as possible. */
  brakeLag: 0.1,
  /** Sliding sideways slower than this, in m/s, is ordinary cornering. */
  quietSlide: 0.35,
} as const

/** Tread temperature, from 0 (rolling) to 1 (smoking thickly). Smoke needs sustained slip. */
const HEAT = { perMetre: 0.16, cooling: 1.15 } as const

interface Motion {
  /** Along and across the car, in m/s, and turning in rad/s. */
  forward: number
  right: number
  yaw: number
  steerAngle: number
  /** Acceleration that the engine gives at this moment. */
  drive: number
}

export function updateWheelSlip(
  wheels: readonly WheelState[],
  setup: VehicleSetup,
  input: DriverInput,
  surface: Surface,
  motion: Motion,
  dt: number,
) {
  const { forward, right, yaw, steerAngle, drive } = motion
  const { drivenWheels } = setup.spec.powertrain
  const direction = Number(input.throttle) - Number(input.brake)
  const opposing = direction !== 0 && forward * direction < -0.5
  const footBrake = (input.throttle && input.brake) || opposing
  const pushing = direction !== 0 && !footBrake && !input.handbrake
  const excess = pushing ? Math.max(0, drive - setup.tractionAcceleration * surface.grip) : 0
  const spin = Math.min(excess * SLIP.spinPerExcess, SLIP.maxSpin) * direction
  const limit = setup.spec.tyres.longitudinalGrip * GRAVITY
  const brakeLag = footBrake ? Math.min(setup.brakingAcceleration / limit, 1.2) * SLIP.brakeLag : 0

  setup.wheels.forEach((mount, i) => {
    const wheel = wheels[i]
    const driven = drivenWheels === 'all' || (drivenWheels === 'front') === mount.front
    let slip = driven ? spin : 0
    if (footBrake) slip = -forward * brakeLag
    // The handbrake holds the rear wheels still while the car moves on.
    if (input.handbrake && !mount.front) slip = -forward
    wheel.slip = moveTowards(wheel.slip, slip, SLIP.spinRate * dt * (1 + Math.abs(forward) * 0.2))

    // Speed of the ground under this wheel, across the direction in which it points.
    const along = forward + yaw * mount.x
    const across = right - yaw * mount.z
    const angle = mount.front ? steerAngle : 0
    const slide = across * Math.cos(angle) + along * Math.sin(angle)
    wheel.slide = Math.abs(slide) > SLIP.quietSlide ? slide : 0

    const rubbed = wheel.touching ? Math.hypot(wheel.slip, wheel.slide) * wheel.load : 0
    wheel.heat = Math.min(1, wheel.heat + rubbed * HEAT.perMetre * dt) * Math.exp(-HEAT.cooling * dt * (rubbed > 1 ? 0.25 : 1))
  })
}

export type SurfaceUnder = (x: number, z: number) => SurfaceKind

/** Sideways acceleration that tyres can give at most, used to tell crashes from driving. */
export const hardestManoeuvre = (setup: VehicleSetup) =>
  Math.max(setup.lateralAcceleration, setup.brakingAcceleration, ASSISTS.handbrakeBraking * GRAVITY) * 1.5
