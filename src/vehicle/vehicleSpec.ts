/**
 * What makes one car different from another, in the terms a real data sheet
 * uses. The physics controller contains no numbers for any particular car: it
 * only reads values worked out from a spec by `createVehicleSetup`.
 *
 * Units: metres, kilograms, seconds, watts and radians, unless stated.
 */
export interface VehicleSpec {
  id: string
  name: string
  dimensions: {
    length: number
    width: number
    height: number
    wheelbase: number
    /** Distance between the left and right wheel centres. */
    trackWidth: number
    clearance: number
    centerOfMassHeight: number
  }
  /** Kilograms, including the driver. */
  mass: number
  /** Share of the weight on the front wheels when parked. */
  frontWeight: number
  powertrain: {
    /** Peak engine power. */
    power: number
    /**
     * Share of peak power that reaches the road on average, after transmission
     * losses, gear changes and time spent away from peak revs.
     */
    usablePower: number
    drivenWheels: 'front' | 'rear' | 'all'
    /** Limit set by gearing or electronics, in m/s. Drag may hold the car below it. */
    topSpeed: number
    reverseSpeed: number
    /** Slowing from the engine with no pedal held, in m/s². */
    engineBraking: number
  }
  gearing: {
    /** One ratio per forward gear, first gear first. */
    ratios: readonly number[]
    finalDrive: number
    /** Engine speeds in revolutions per minute. */
    redline: number
    idle: number
  }
  aero: {
    /** Drag coefficient times frontal area, in m². */
    dragArea: number
    /** Lift coefficient times area, in m². Positive presses the car down. */
    downforceArea: number
  }
  tyres: {
    radius: number
    width: number
    /** Peak grip on dry asphalt, in g. */
    lateralGrip: number
    longitudinalGrip: number
    rollingResistance: number
  }
  /** Full braking on dry asphalt, in g. */
  braking: number
  suspension: {
    /** Bounces per second. Higher is stiffer. */
    frequency: number
    /** 1 stops bouncing completely, 0 never stops. */
    dampingRatio: number
    /** How far a wheel can drop below its normal height. */
    droop: number
  }
  steering: {
    /** Largest front wheel angle. */
    maxAngle: number
    /** Seconds from straight ahead to the limit for the current speed. */
    timeToFullLock: number
    /** Share of the sideways grip that full steering uses. Below 1 keeps the car stable. */
    gripUse: number
    /** Highest yaw acceleration, in rad/s². */
    response: number
  }
  /** Published performance, used to check the simulation. It does not affect driving. */
  reference?: {
    zeroTo100: number
    zeroTo200?: number
    standingKilometre?: number
    topSpeedKmh: number
  }
}
