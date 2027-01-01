/** Live values the controller writes and visuals, camera and HUD read, without React renders. */
export interface VehicleTelemetry {
  /** Forward speed in m/s. Negative in reverse. */
  speed: number
  /** Forward acceleration in m/s², smoothed. */
  acceleration: number
  /** Front wheel angle. Positive is left. */
  steerAngle: number
  braking: boolean
  /** 1 and up, or -1 for reverse. */
  gear: number
  /** Engine speed as a share of the red line. */
  revs: number
  /** How far the wheels have rolled, in radians. */
  wheelAngle: number
  /** Number of wheels touching the road. */
  groundedWheels: number
  /** Height of each wheel relative to its resting place on the car. */
  wheelOffsets: [number, number, number, number]
}

export const createTelemetry = (): VehicleTelemetry => ({
  speed: 0,
  acceleration: 0,
  steerAngle: 0,
  braking: false,
  gear: 1,
  revs: 0,
  wheelAngle: 0,
  groundedWheels: 0,
  wheelOffsets: [0, 0, 0, 0],
})
