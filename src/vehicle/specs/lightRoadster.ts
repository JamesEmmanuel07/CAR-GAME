import type { VehicleSpec } from '../vehicleSpec.ts'

/**
 * A light rear-wheel-drive roadster, based on the Mazda MX-5 ND 2.0 (184 PS).
 *
 * Published: power, kerb weight (1052 kg plus a 75 kg driver), length, width,
 * wheelbase, gear ratios, top speed and the reference times.
 * Estimated: aero, grip, braking, suspension, steering, track width and centre
 * of mass. `usablePower` and `dragArea` are fitted to the reference times.
 */
export const LIGHT_ROADSTER: VehicleSpec = {
  id: 'light-roadster',
  name: 'Roadster 2.0',
  dimensions: {
    length: 3.915,
    width: 1.735,
    height: 1.23,
    wheelbase: 2.31,
    trackWidth: 1.5,
    clearance: 0.14,
    centerOfMassHeight: 0.46,
  },
  mass: 1127,
  frontWeight: 0.52,
  powertrain: {
    power: 135_000,
    usablePower: 0.78,
    drivenWheels: 'rear',
    topSpeed: 219 / 3.6,
    reverseSpeed: 11,
    engineBraking: 0.7,
  },
  gearing: {
    ratios: [5.087, 2.991, 2.035, 1.594, 1.286, 1],
    finalDrive: 2.866,
    redline: 7500,
    idle: 850,
  },
  aero: { dragArea: 0.64, downforceArea: 0 },
  tyres: {
    radius: 0.308,
    width: 0.205,
    lateralGrip: 0.98,
    longitudinalGrip: 0.85,
    rollingResistance: 0.013,
  },
  braking: 1.08,
  suspension: { frequency: 1.9, dampingRatio: 0.5, droop: 0.1 },
  steering: { maxAngle: 0.58, timeToFullLock: 0.28, gripUse: 0.92, response: 9 },
  reference: { zeroTo100: 6.5, zeroTo200: 29, standingKilometre: 26.7, topSpeedKmh: 219 },
}
