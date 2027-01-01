import { PHYSICS } from '../config/physics.ts'
import type { VehicleSpec } from './vehicleSpec.ts'

/** Assists and game rules that are the same for every car. */
export const ASSISTS = {
  /** Keeps a car parallel to the road after bumps, jumps and crashes. */
  levelingStrength: 18,
  levelingDamping: 6,
  /**
   * Fastest pitch and roll in rad/s. Driving stays well below this; the limit
   * stops a barrier impact from rolling the car over.
   */
  maxTiltRate: 0.8,
  /** With the handbrake held: remaining sideways grip, braking in g, and extra rotation. */
  handbrakeGrip: 0.35,
  handbrakeBraking: 0.6,
  handbrakeYawBoost: 1.6,
  /** Damps the spin left over from collisions. */
  angularDamping: 1,
} as const

const AIR_DENSITY = 1.225
export const GRAVITY = -PHYSICS.gravity[1]

/** Works out everything the physics controller needs from a car's spec. */
export function createVehicleSetup(spec: VehicleSpec) {
  const { dimensions: size, mass, powertrain, tyres, suspension } = spec
  const box = (a: number, b: number) => (mass * (a * a + b * b)) / 12

  // Weight moves backwards under acceleration, which helps driven rear wheels and hurts front ones.
  const mu = tyres.longitudinalGrip
  const transfer = (mu * size.centerOfMassHeight) / size.wheelbase
  const traction = {
    all: mu,
    rear: (mu * (1 - spec.frontWeight)) / (1 - transfer),
    front: (mu * spec.frontWeight) / (1 + transfer),
  }[powertrain.drivenWheels]

  const wheelMass = mass / 4
  const angularFrequency = 2 * Math.PI * suspension.frequency
  const stiffness = wheelMass * angularFrequency ** 2
  const mountHeight = tyres.radius + 0.45
  const halfWheelbase = size.wheelbase / 2
  const halfTrack = size.trackWidth / 2

  return {
    spec,
    mass,
    /** Inertia of a solid box of the car's size. */
    inertia: {
      x: box(size.height, size.length),
      y: box(size.width, size.length),
      z: box(size.width, size.height),
    },
    /** Power at the road divided by mass. Divide by speed to get acceleration. */
    specificPower: (powertrain.power * powertrain.usablePower) / mass,
    tractionAcceleration: traction * GRAVITY,
    brakingAcceleration: spec.braking * GRAVITY,
    lateralAcceleration: tyres.lateralGrip * GRAVITY,
    rollingAcceleration: tyres.rollingResistance * GRAVITY,
    /** Multiply by speed squared to get acceleration. */
    dragFactor: (0.5 * AIR_DENSITY * spec.aero.dragArea) / mass,
    downforceFactor: (0.5 * AIR_DENSITY * spec.aero.downforceArea) / mass,
    suspension: {
      stiffness,
      damping: 2 * suspension.dampingRatio * wheelMass * angularFrequency,
      /** Height of the spring's upper end above the road. */
      mountHeight,
      /** Chosen so that the parked car's origin sits exactly on the road. */
      springLength: mountHeight + (wheelMass * GRAVITY) / stiffness,
      droop: suspension.droop,
    },
    /**
     * Collision box. It is centred on the centre of mass, so hitting a barrier
     * pushes the car back instead of tipping it over.
     */
    collider: {
      halfWidth: size.width / 2,
      halfHeight: size.centerOfMassHeight - size.clearance,
      halfLength: size.length / 2,
      centerHeight: size.centerOfMassHeight,
    },
    /** Front left, front right, rear left, rear right. */
    wheels: [
      { front: true, x: -halfTrack, z: -halfWheelbase },
      { front: true, x: halfTrack, z: -halfWheelbase },
      { front: false, x: -halfTrack, z: halfWheelbase },
      { front: false, x: halfTrack, z: halfWheelbase },
    ],
  }
}

export type VehicleSetup = ReturnType<typeof createVehicleSetup>
