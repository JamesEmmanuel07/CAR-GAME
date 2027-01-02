import type { VehicleSpec } from '../vehicleSpec.ts'

/**
 * Mercedes-Benz C 300 sedan (W206), model year 2024, AMG Line, US market, rear-wheel drive.
 * Not the AMG C 43 or C 63.
 *
 * Published:
 * - 255 hp at 5800 rpm, 295 lb-ft (400 Nm) from 2000 to 3200 rpm, 0-60 mph in about 6 s
 *   (mbusa.com, cars.com).
 * - 4751 x 1820 x 1437 mm, wheelbase 2865 mm, track 1582 and 1594 mm, drag
 *   coefficient 0.24 (autodata1.com, cararac.com).
 * - 3825 lb (1735 kg) with rear-wheel drive (Edmunds). A 75 kg driver is added.
 * - Standard tyres are 225/45 R18 in front and 245/40 R18 behind (cars.com, ADAC). This
 *   car has the optional 19 inch AMG wheels, as the model does, with 225/40 R19 and
 *   255/35 R19. Their sizes give radii of 331 and 330 mm; the physics uses 331 for all four.
 * - Top speed limited to 130 mph in the US (The Drive). Cars sold in Europe reach 250 km/h.
 * - Final drive 3.07 and second gear 3.24 (automobile-catalog.com). The other ratios
 *   are those Mercedes published for the same 9G-TRONIC in the 2020 C 300.
 *
 * Estimated: the torque curve between and beyond the published points, red line,
 * efficiency, shift time, converter speed, how the 48 V motor's 15 kW is used,
 * frontal area (2.24 m²), weight distribution, height of the centre of mass,
 * clearance, grip, braking, suspension and steering.
 */
export const MERCEDES_C300: VehicleSpec = {
  id: 'mercedes-c300-w206',
  name: 'Mercedes-Benz C 300',
  dimensions: {
    length: 4.751,
    width: 1.82,
    height: 1.437,
    wheelbase: 2.865,
    trackWidth: { front: 1.582, rear: 1.594 },
    clearance: 0.13,
    centerOfMassHeight: 0.52,
  },
  mass: 1810,
  frontWeight: 0.52,
  powertrain: {
    power: 190_000,
    torqueCurve: [
      [1000, 220],
      [1500, 330],
      [2000, 400],
      [3200, 400],
      [4000, 385],
      [5000, 352],
      [5800, 313],
      [6300, 270],
    ],
    boost: { power: 15_000, torque: 200, fadesAt: 3200 },
    efficiency: 0.87,
    drivenWheels: 'rear',
    topSpeed: 130 * 0.44704,
    reverseSpeed: 11,
    engineBraking: 0.5,
  },
  gearing: {
    ratios: [5.35, 3.24, 2.25, 1.64, 1.21, 1, 0.87, 0.72, 0.6],
    reverse: 4.8,
    finalDrive: 3.07,
    redline: 6300,
    idle: 750,
    launchSpeed: 2000,
    shiftUp: 0.95,
    shiftTime: 0.16,
  },
  aero: { dragArea: 0.24 * 2.24, downforceArea: 0 },
  tyres: {
    radius: 0.331,
    width: { front: 0.225, rear: 0.255 },
    lateralGrip: 0.9,
    longitudinalGrip: 1,
    rollingResistance: 0.011,
  },
  braking: 1.02,
  suspension: { frequency: 1.5, dampingRatio: 0.45, droop: 0.11 },
  steering: { maxAngle: 0.6, timeToFullLock: 0.36, gripUse: 0.9, response: 6.5 },
  reference: { zeroTo100: 6, topSpeedKmh: 209 },
}
