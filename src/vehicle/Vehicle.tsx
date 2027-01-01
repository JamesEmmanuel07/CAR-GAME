import { useRef, type RefObject } from 'react'
import {
  CoefficientCombineRule,
  CuboidCollider,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type RapierRigidBody,
} from '@react-three/rapier'
import { Quaternion, Vector3, type Group } from 'three'
import { PHYSICS } from '../config/physics.ts'
import { driveInput } from '../input/driveInput.ts'
import { CarModel } from './CarModel.tsx'
import { maxSteerAngle, moveTowards, nextForwardSpeed, yawRateFor } from './drivingModel.ts'
import { VEHICLE, type VehicleTelemetry } from './vehicleConfig.ts'

const { body: BODY, steering: STEERING, grip: GRIP, spawn: SPAWN } = VEHICLE

/** Inertia of a solid box, so turning torque can be worked out from the yaw rate we want. */
const INERTIA = {
  x: (BODY.mass * (BODY.height ** 2 + BODY.length ** 2)) / 12,
  y: (BODY.mass * (BODY.width ** 2 + BODY.length ** 2)) / 12,
  z: (BODY.mass * (BODY.width ** 2 + BODY.height ** 2)) / 12,
}
const MASS_PROPERTIES = {
  mass: BODY.mass,
  centerOfMass: { x: 0, y: BODY.height / 2, z: 0 },
  principalAngularInertia: INERTIA,
  angularInertiaLocalFrame: { x: 0, y: 0, z: 0, w: 1 },
}

/** Height above the car's origin where the ground check starts. */
const GROUND_RAY_START = 0.5

const YAW_ONLY: [boolean, boolean, boolean] = [false, true, false]
const ZERO = { x: 0, y: 0, z: 0 }
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 }
const SPAWN_POINT = { x: SPAWN.position[0], y: SPAWN.position[1], z: SPAWN.position[2] }

interface VehicleProps {
  /** Follows the interpolated body, for the camera and lights. */
  objectRef: RefObject<Group | null>
  telemetryRef: RefObject<VehicleTelemetry>
}

/**
 * Arcade vehicle controller. One rigid body rests on the ground without
 * friction, and every physics step applies impulses for drive, tyre grip and
 * steering. Rapier handles gravity, contact and collisions.
 */
export function Vehicle({ objectRef, telemetryRef }: VehicleProps) {
  const bodyRef = useRef<RapierRigidBody>(null)
  const { rapier } = useRapier()

  // Reused every step to avoid creating garbage.
  const scratch = useRef<{
    rotation: Quaternion
    forward: Vector3
    right: Vector3
    up: Vector3
    impulse: Vector3
    ray: InstanceType<typeof rapier.Ray>
  }>(null)

  useBeforePhysicsStep((world) => {
    const body = bodyRef.current
    if (!body) return
    scratch.current ??= {
      rotation: new Quaternion(),
      forward: new Vector3(),
      right: new Vector3(),
      up: new Vector3(),
      impulse: new Vector3(),
      ray: new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }),
    }
    const { rotation, forward, right, up, impulse, ray } = scratch.current
    const live = telemetryRef.current
    const dt = PHYSICS.timeStep

    if (driveInput.consumeReset()) {
      body.setTranslation(SPAWN_POINT, true)
      body.setRotation(UPRIGHT, true)
      body.setLinvel(ZERO, true)
      body.setAngvel(ZERO, true)
      live.speed = 0
      live.steerAngle = 0
      return
    }

    rotation.copy(body.rotation())
    forward.set(0, 0, -1).applyQuaternion(rotation)
    right.set(1, 0, 0).applyQuaternion(rotation)
    up.set(0, 1, 0).applyQuaternion(rotation)

    const velocity = body.linvel()
    const speed = forward.dot(velocity)
    const sidewaysSpeed = right.dot(velocity)
    live.speed = speed

    const steerTarget = driveInput.steering() * maxSteerAngle(speed)
    live.steerAngle = moveTowards(live.steerAngle, steerTarget, STEERING.turnRate * dt)

    // An airborne car gets no drive or grip.
    const position = body.translation()
    ray.origin.x = position.x + up.x * GROUND_RAY_START
    ray.origin.y = position.y + up.y * GROUND_RAY_START
    ray.origin.z = position.z + up.z * GROUND_RAY_START
    ray.dir.x = -up.x
    ray.dir.y = -up.y
    ray.dir.z = -up.z
    const ground = world.castRay(
      ray,
      GROUND_RAY_START + VEHICLE.groundTolerance,
      true,
      undefined,
      undefined,
      undefined,
      body,
    )
    if (!ground) return

    const handbrake = driveInput.isHeld('handbrake')
    const driveChange =
      nextForwardSpeed(
        speed,
        driveInput.isHeld('throttle'),
        driveInput.isHeld('brake'),
        handbrake,
        dt,
      ) - speed

    // Cancel sideways sliding, but only as fast as the tyres can manage.
    const gripStep = (handbrake ? GRIP.handbrakeLateral : GRIP.lateral) * dt
    const gripChange = moveTowards(sidewaysSpeed, 0, gripStep) - sidewaysSpeed

    impulse
      .set(0, 0, 0)
      .addScaledVector(forward, driveChange * BODY.mass)
      .addScaledVector(right, gripChange * BODY.mass)
    body.applyImpulse(impulse, true)

    const yawRate = up.dot(body.angvel())
    const yawTarget =
      yawRateFor(speed, live.steerAngle) * (handbrake ? STEERING.handbrakeYawBoost : 1)
    const yawChange = moveTowards(yawRate, yawTarget, STEERING.yawResponse * dt) - yawRate
    body.applyTorqueImpulse(impulse.copy(up).multiplyScalar(yawChange * INERTIA.y), true)
  })

  return (
    <RigidBody
      ref={bodyRef}
      position={SPAWN.position}
      colliders={false}
      canSleep={false}
      ccd
      // Yaw only. Without suspension, a fast wall impact would flip the car over.
      // Unlock pitch and roll when suspension or ramps are added.
      enabledRotations={YAW_ONLY}
      angularDamping={BODY.angularDamping}
    >
      {/* Frictionless, because the controller provides all tyre forces. */}
      <CuboidCollider
        args={[BODY.width / 2, BODY.height / 2, BODY.length / 2]}
        position={[0, BODY.height / 2, 0]}
        massProperties={MASS_PROPERTIES}
        friction={0}
        frictionCombineRule={CoefficientCombineRule.Min}
        restitution={0}
      />
      <group ref={objectRef} name="vehicle">
        <CarModel telemetryRef={telemetryRef} />
      </group>
    </RigidBody>
  )
}
