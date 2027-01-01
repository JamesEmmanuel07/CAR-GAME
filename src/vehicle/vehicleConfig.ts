/**
 * All tuning values for the car. Units are metres, seconds, kilograms and
 * radians. The car faces -Z, +X is its right side, and its origin is on the
 * ground at the centre of the car.
 */
export const VEHICLE = {
  body: {
    width: 1.8,
    height: 1.3,
    length: 4.2,
    mass: 1200,
    /** Damps the spin left over from collisions. */
    angularDamping: 1.5,
  },
  wheels: {
    radius: 0.36,
    width: 0.26,
    /** Distance between the front and rear axles. */
    wheelbase: 2.6,
    /** Distance between the left and right wheel centres. */
    trackWidth: 1.64,
  },
  drive: {
    /** m/s. 32 m/s is about 115 km/h. */
    maxSpeed: 32,
    maxReverseSpeed: 9,
    /** From standstill, in m/s². Fades to zero at maximum speed. */
    acceleration: 11,
    reverseAcceleration: 7,
    braking: 20,
    handbrakeBraking: 9,
    /** Slowing with no pedal held. */
    coastBraking: 2.5,
  },
  steering: {
    /** Front wheel angle at parking speed. */
    maxAngle: 0.55,
    /** How fast the wheels turn towards the requested angle, in rad/s. */
    turnRate: 2.8,
    /**
     * Sideways acceleration that full steering aims for, in m/s². This is what
     * reduces the steering angle with speed. Keep it below `grip.lateral`, or
     * the car slides wide in every fast corner.
     */
    corneringAcceleration: 12,
    /** Highest yaw acceleration, in rad/s². */
    yawResponse: 12,
    /** Extra rotation while the handbrake is held. */
    handbrakeYawBoost: 1.7,
  },
  grip: {
    /** Highest sideways acceleration the tyres can provide, in m/s². */
    lateral: 16,
    handbrakeLateral: 5,
  },
  /** How far the car may lift off the ground before it loses drive and grip. */
  groundTolerance: 0.25,
  spawn: {
    position: [35, 0.05, 20] as [number, number, number],
  },
} as const

/** Live values the controller writes and the car model and camera read, without React renders. */
export interface VehicleTelemetry {
  /** Forward speed in m/s. Negative in reverse. */
  speed: number
  /** Front wheel angle. Positive is left. */
  steerAngle: number
}
