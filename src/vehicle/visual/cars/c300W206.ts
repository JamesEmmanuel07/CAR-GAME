import type { VehicleVisual } from '../vehicleVisual.ts'

/**
 * 2024 Mercedes-Benz C 300 (W206) with the AMG Line: saloon with four doors,
 * panoramic roof, 19 inch multi-spoke wheels, left-hand drive. The model is built
 * by `tools/vehicles/c300-w206`, where its sources and limits are written down.
 */
export const C300_W206: VehicleVisual = {
  id: 'c300-w206',
  model: 'vehicles/c300-w206.glb',
  wheel: { radius: 0.331, width: 0.225 },
  materials: {
    // A deep metallic blue under clear lacquer.
    paint: { color: [0.012, 0.045, 0.135], metalness: 0.62, roughness: 0.3, clearcoat: 1 },
    glassTint: 0.35,
  },
  lamps: {
    head: { off: [0.35, 0.36, 0.38], on: [1, 0.97, 0.9] },
    drl: { off: [0.3, 0.3, 0.3], on: [0.95, 0.95, 0.92] },
    tail: { off: [0.05, 0.002, 0.002], on: [0.24, 0.004, 0.003] },
    brake: { off: [0.06, 0.002, 0.002], on: [1, 0.05, 0.03] },
    reverse: { off: [0.2, 0.2, 0.21], on: [0.95, 0.95, 0.93] },
    indicator: { off: [0.16, 0.07, 0.015], on: [1, 0.36, 0.01] },
    dials: { off: [0.02, 0.02, 0.02], on: [0.35, 0.34, 0.31] },
  },
  brakeGlow: [
    { position: [-0.66, 0.9, 2.17], radius: 0.19, color: [0.75, 0.025, 0.012] },
    { position: [0.66, 0.9, 2.17], radius: 0.19, color: [0.75, 0.025, 0.012] },
    { position: [0, 1.34, 1.3], radius: 0.09, color: [0.45, 0.015, 0.008] },
  ],
  exhausts: [
    [-0.53, 0.25, 2.4],
    [0.53, 0.25, 2.4],
  ],
  interior: { driverEye: [-0.37, 1.13, 0.36], steeringRatio: 7 },
  animation: {
    rollPerG: 0.03,
    pitchPerG: 0.018,
    maxLean: 0.045,
    leanHeight: 0.33,
    leanRate: 6,
    blinkTime: 0.7,
  },
}
