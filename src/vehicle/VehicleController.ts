import type { RapierContext, RapierRigidBody } from '@react-three/rapier'
import { Quaternion, Vector3 } from 'three'
import { COLLISION_GROUPS, PHYSICS } from '../config/physics.ts'
import {
  maxSteerAngle,
  moveTowards,
  nextForwardSpeed,
  yawRateFor,
  type DriverInput,
  type Surface,
} from './drivingModel.ts'
import { driveAcceleration, revsIn, selectGear } from './gearbox.ts'
import type { VehicleTelemetry } from './telemetry.ts'
import { ASSISTS, type VehicleSetup } from './vehicleConfig.ts'
import { hardestManoeuvre, updateWheelSlip, type SurfaceUnder } from './wheelContact.ts'

const ZERO = { x: 0, y: 0, z: 0 }
const WORLD_UP = new Vector3(0, 1, 0)
/** Impacts kept until someone shows them, and the smallest worth keeping in m/s. */
const MAX_IMPACTS = 6
const SMALLEST_IMPACT = 0.35

/** A place to put the car. */
export interface Pose {
  x: number
  y: number
  z: number
  /** Rotation about the vertical axis. 0 faces -Z. */
  heading: number
}

/**
 * Arcade vehicle controller. Before every physics step it applies impulses for
 * four spring-and-damper wheels, drive and braking, sideways tyre grip, and
 * steering. Rapier does the rest. It does not depend on React, so a whole lap
 * can also be simulated outside the browser. It has no numbers for any
 * particular car: those come from the setup.
 */
export class VehicleController {
  private readonly setup: VehicleSetup
  private readonly telemetry: VehicleTelemetry
  private readonly ray: InstanceType<RapierContext['rapier']['Ray']>
  // Reused every step to avoid creating garbage.
  private readonly rotation = new Quaternion()
  private readonly forward = new Vector3()
  private readonly right = new Vector3()
  private readonly up = new Vector3()
  private readonly normal = new Vector3()
  private readonly mount = new Vector3()
  private readonly arm = new Vector3()
  private readonly velocity = new Vector3()
  private readonly spin = new Vector3()
  private readonly center = new Vector3()
  private readonly pointVelocity = new Vector3()
  private readonly impulse = new Vector3()
  private readonly torque = new Vector3()
  /** Seconds until the gear change under way is finished. */
  private shifting = 0
  /** Velocity at the end of the last step's controls, or null after the car was moved. */
  private expected: Vector3 | null = null
  private readonly lastVelocity = new Vector3()
  private readonly change = new Vector3()
  private readonly hardest: number

  constructor(rapier: RapierContext['rapier'], setup: VehicleSetup, telemetry: VehicleTelemetry) {
    this.setup = setup
    this.telemetry = telemetry
    this.hardest = hardestManoeuvre(setup)
    this.ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  }

  placeAt(body: RapierRigidBody, pose: Pose) {
    body.setTranslation({ x: pose.x, y: pose.y + 0.1, z: pose.z }, true)
    this.rotation.setFromAxisAngle(WORLD_UP, pose.heading)
    body.setRotation(this.rotation, true)
    body.setLinvel(ZERO, true)
    body.setAngvel(ZERO, true)
    this.telemetry.speed = 0
    this.telemetry.acceleration = 0
    this.telemetry.steerAngle = 0
    this.telemetry.gear = 1
    this.shifting = 0
    this.expected = null
    for (const wheel of this.telemetry.wheels) wheel.slip = wheel.slide = wheel.heat = 0
  }

  /** `surfaceUnder` tells what each wheel stands on. It only affects what the telemetry reports. */
  step(
    world: RapierContext['world'],
    body: RapierRigidBody,
    input: DriverInput,
    surface: Surface,
    surfaceUnder?: SurfaceUnder,
  ) {
    const { rotation, forward, right, up, normal, velocity, spin, impulse, telemetry, setup } = this
    const dt = PHYSICS.timeStep

    rotation.copy(body.rotation())
    forward.set(0, 0, -1).applyQuaternion(rotation)
    right.set(1, 0, 0).applyQuaternion(rotation)
    up.set(0, 1, 0).applyQuaternion(rotation)
    velocity.copy(body.linvel())
    spin.copy(body.angvel())
    this.noticeImpact(world, body)
    this.limitTiltRate(body)

    this.applySuspension(world, body)
    const grounded = telemetry.groundedWheels > 0
    if (!grounded) normal.copy(WORLD_UP)
    this.applyLeveling(body)

    const speed = forward.dot(velocity)
    telemetry.acceleration +=
      ((speed - telemetry.speed) / dt - telemetry.acceleration) * Math.min(1, 8 * dt)
    telemetry.speed = speed
    const gear = selectGear(setup.spec, telemetry.gear, speed)
    this.shifting = Math.max(0, this.shifting - dt)
    // Only changes up interrupt the drive noticeably.
    if (gear > telemetry.gear && telemetry.gear > 0) this.shifting = setup.spec.gearing.shiftTime
    telemetry.gear = gear
    telemetry.revs = revsIn(setup.spec, telemetry.gear, speed)
    telemetry.wheelAngle += (speed * dt) / setup.spec.tyres.radius
    telemetry.throttle = input.throttle && !input.brake && !input.handbrake
    telemetry.braking = input.handbrake || (input.brake && speed > 0.5)

    const steerLimit = maxSteerAngle(setup, speed)
    telemetry.steerAngle = moveTowards(
      Math.max(-steerLimit, Math.min(steerLimit, telemetry.steerAngle)),
      input.steering * steerLimit,
      (steerLimit / setup.spec.steering.timeToFullLock) * dt,
    )
    if (!grounded) {
      for (const wheel of telemetry.wheels) wheel.slip = wheel.slide = 0
      return
    }

    // Act along the road surface, so hills do not turn drive into lift.
    forward.addScaledVector(normal, -forward.dot(normal)).normalize()
    right.crossVectors(forward, normal)
    const roadSpeed = forward.dot(velocity)
    const sidewaysSpeed = right.dot(velocity)
    const drive = this.shifting > 0 ? 0 : driveAcceleration(setup, gear, roadSpeed)
    const driveChange = nextForwardSpeed(setup, roadSpeed, input, surface, drive, dt) - roadSpeed
    // Cancel sideways sliding, but only as fast as the tyres can manage.
    const gripStep =
      setup.lateralAcceleration * surface.grip * (input.handbrake ? ASSISTS.handbrakeGrip : 1) * dt
    const gripChange = moveTowards(sidewaysSpeed, 0, gripStep) - sidewaysSpeed
    const downforce = setup.downforceFactor * speed * speed * dt

    impulse
      .set(0, 0, 0)
      .addScaledVector(forward, driveChange)
      .addScaledVector(right, gripChange)
      .addScaledVector(normal, -downforce)
      .multiplyScalar(setup.mass)
    body.applyImpulse(impulse, true)

    const yawRate = up.dot(spin)
    if (surfaceUnder) for (const wheel of telemetry.wheels) wheel.surface = surfaceUnder(wheel.x, wheel.z)
    updateWheelSlip(
      telemetry.wheels,
      setup,
      input,
      surface,
      { forward: roadSpeed, right: sidewaysSpeed, yaw: yawRate, steerAngle: telemetry.steerAngle, drive },
      dt,
    )
    const yawTarget =
      yawRateFor(setup, roadSpeed, telemetry.steerAngle) *
      (input.handbrake ? ASSISTS.handbrakeYawBoost : 1)
    const yawChange = moveTowards(yawRate, yawTarget, setup.spec.steering.response * surface.grip * dt) - yawRate
    body.applyTorqueImpulse(impulse.copy(up).multiplyScalar(yawChange * setup.inertia.y), true)
  }

  /** Casts a ray down from each wheel and pushes up like a spring and damper. */
  private applySuspension(world: RapierContext['world'], body: RapierRigidBody) {
    const { ray, rotation, up, normal, mount, arm, center, pointVelocity, impulse, telemetry } = this
    const { suspension, collider, wheels } = this.setup
    const position = body.translation()
    center.set(0, collider.centerHeight, 0).applyQuaternion(rotation).add(position)
    normal.set(0, 0, 0)
    telemetry.groundedWheels = 0
    ray.dir.x = -up.x
    ray.dir.y = -up.y
    ray.dir.z = -up.z

    for (let i = 0; i < wheels.length; i++) {
      const wheel = wheels[i]
      mount.set(wheel.x, suspension.mountHeight, wheel.z).applyQuaternion(rotation).add(position)
      ray.origin.x = mount.x
      ray.origin.y = mount.y
      ray.origin.z = mount.z
      const reach = suspension.springLength + suspension.droop
      const hit = world.castRayAndGetNormal(
        ray,
        reach,
        true,
        undefined,
        COLLISION_GROUPS.suspensionRay,
        undefined,
        body,
      )
      const length = hit ? hit.timeOfImpact : reach
      telemetry.wheelOffsets[i] = suspension.mountHeight - length
      const state = telemetry.wheels[i]
      state.touching = hit !== null
      state.load = 0
      if (!hit) continue
      state.x = mount.x - up.x * length
      state.y = mount.y - up.y * length
      state.z = mount.z - up.z * length

      telemetry.groundedWheels++
      normal.x += hit.normal.x
      normal.y += hit.normal.y
      normal.z += hit.normal.z
      arm.subVectors(mount, center)
      pointVelocity.crossVectors(this.spin, arm).add(this.velocity)
      const force =
        suspension.stiffness * Math.max(0, suspension.springLength - length) -
        suspension.damping * pointVelocity.dot(up)
      if (force > 0) {
        state.load = Math.min((force * wheels.length) / (this.setup.mass * 9.81), 3)
        impulse.copy(up).multiplyScalar(force * PHYSICS.timeStep)
        body.applyImpulseAtPoint(impulse, mount, true)
      }
    }
    normal.normalize()
  }

  /**
   * Tyres can only change the car's speed so much in one step. More than that
   * means it hit something, and the physics engine knows where.
   */
  private noticeImpact(world: RapierContext['world'], body: RapierRigidBody) {
    const { velocity, lastVelocity, change, telemetry } = this
    const known = this.expected !== null
    change.subVectors(velocity, lastVelocity).setY(0)
    lastVelocity.copy(velocity)
    this.expected = lastVelocity
    const speed = change.length() - this.hardest * PHYSICS.timeStep
    if (!known || speed < SMALLEST_IMPACT || body.numColliders() === 0) return

    change.normalize()
    const own = body.collider(0)
    let found = false
    world.contactPairsWith(own, (other) => {
      if (found) return
      world.contactPair(own, other, (manifold) => {
        for (let i = 0; i < manifold.numSolverContacts() && !found; i++) {
          const point = manifold.solverContactPoint(i)
          const normal = manifold.normal()
          // The road also touches the car, but pushes it up and not to the side.
          if (!point || Math.abs(normal.y) > 0.7) continue
          found = true
          const along = Math.abs(velocity.x * change.z - velocity.z * change.x)
          const impact = { x: point.x, y: point.y, z: point.z, normalX: change.x, normalZ: change.z, speed, scrape: along }
          if (telemetry.impacts.length >= MAX_IMPACTS) telemetry.impacts.shift()
          telemetry.impacts.push(impact)
        }
      })
    })
  }

  /** Slows pitch and roll to the assist limit. Turning is not affected. */
  private limitTiltRate(body: RapierRigidBody) {
    const { spin, up, torque } = this
    const yaw = spin.dot(up)
    torque.copy(spin).addScaledVector(up, -yaw)
    const rate = torque.length()
    if (rate <= ASSISTS.maxTiltRate) return
    spin.copy(up).multiplyScalar(yaw).addScaledVector(torque, ASSISTS.maxTiltRate / rate)
    body.setAngvel(spin, true)
  }

  /** Turns the car's up direction towards the road's, and damps pitch and roll. */
  private applyLeveling(body: RapierRigidBody) {
    const { up, normal, spin, right, forward, torque, impulse } = this
    const { inertia } = this.setup
    torque
      .crossVectors(up, normal)
      .multiplyScalar(ASSISTS.levelingStrength)
      .addScaledVector(spin, -ASSISTS.levelingDamping)
      .multiplyScalar(PHYSICS.timeStep)
    impulse
      .copy(right)
      .multiplyScalar(torque.dot(right) * inertia.x)
      .addScaledVector(forward, torque.dot(forward) * inertia.z)
    body.applyTorqueImpulse(impulse, true)
  }
}
