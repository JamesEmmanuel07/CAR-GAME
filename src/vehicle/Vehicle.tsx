import { useRef, type RefObject } from 'react'
import {
  CoefficientCombineRule,
  CuboidCollider,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type RapierRigidBody,
} from '@react-three/rapier'
import type { Group } from 'three'
import { CarModel } from './CarModel.tsx'
import type { DriverInput, Surface } from './drivingModel.ts'
import type { VehicleTelemetry } from './telemetry.ts'
import { ASSISTS, type VehicleSetup } from './vehicleConfig.ts'
import { VehicleController, type Pose } from './VehicleController.ts'

interface VehicleProps {
  /** Which car this is. Changing it needs a new `key`. */
  setup: VehicleSetup
  bodyRef: RefObject<RapierRigidBody | null>
  /** Follows the interpolated body, for the camera and lights. */
  objectRef: RefObject<Group | null>
  telemetryRef: RefObject<VehicleTelemetry>
  /** Called before every step. Returns where to put the car, or null to leave it alone. */
  takePlacement: () => Pose | null
  /** Called before every step to fill in the pedals and steering. */
  readInput: (input: DriverInput) => void
  /** Called every physics step. */
  getSurface: () => Surface
}

/** Connects the physics controller and car model to the scene. */
export function Vehicle({
  setup,
  bodyRef,
  objectRef,
  telemetryRef,
  takePlacement,
  readInput,
  getSurface,
}: VehicleProps) {
  const controllerRef = useRef<VehicleController>(null)
  const inputRef = useRef<DriverInput>({
    throttle: false,
    brake: false,
    handbrake: false,
    steering: 0,
  })
  const { rapier } = useRapier()
  const { collider } = setup

  useBeforePhysicsStep((world) => {
    const body = bodyRef.current
    if (!body) return
    controllerRef.current ??= new VehicleController(rapier, setup, telemetryRef.current)

    const placement = takePlacement()
    if (placement) controllerRef.current.placeAt(body, placement)
    readInput(inputRef.current)
    controllerRef.current.step(world, body, inputRef.current, getSurface())
  })

  return (
    <RigidBody
      ref={bodyRef}
      colliders={false}
      canSleep={false}
      ccd
      angularDamping={ASSISTS.angularDamping}
    >
      {/* Frictionless, because the controller provides all tyre forces. */}
      <CuboidCollider
        args={[collider.halfWidth, collider.halfHeight, collider.halfLength]}
        position={[0, collider.centerHeight, 0]}
        massProperties={{
          mass: setup.mass,
          centerOfMass: { x: 0, y: collider.centerHeight, z: 0 },
          principalAngularInertia: setup.inertia,
          angularInertiaLocalFrame: { x: 0, y: 0, z: 0, w: 1 },
        }}
        friction={0}
        frictionCombineRule={CoefficientCombineRule.Min}
        restitution={0}
      />
      <group ref={objectRef} name="vehicle">
        <CarModel setup={setup} telemetryRef={telemetryRef} />
      </group>
    </RigidBody>
  )
}
