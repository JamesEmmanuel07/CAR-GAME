import { useRef } from 'react'
import { Physics, type RapierRigidBody } from '@react-three/rapier'
import type { Group } from 'three'
import { ChaseCamera } from '../camera/ChaseCamera.tsx'
import { PHYSICS } from '../config/physics.ts'
import { Effects } from '../effects/Effects.tsx'
import { driveInput } from '../input/driveInput.ts'
import { TestTrack } from '../track/TestTrack.tsx'
import { Vehicle } from '../vehicle/Vehicle.tsx'
import { ASPHALT } from '../vehicle/drivingModel.ts'
import { PLAYER_CAR, PLAYER_CAR_VISUAL } from '../vehicle/playerCar.ts'
import { createTelemetry, type VehicleTelemetry } from '../vehicle/telemetry.ts'
import { Sun } from './Sun.tsx'

const RESET_POSE = { x: 35, y: 0, z: 20, heading: 0 }

/** Flat test track for checking car handling. Open the game with ?scene=test to use it. */
export function TestScene() {
  const car = useRef<Group>(null)
  const bodyRef = useRef<RapierRigidBody>(null)
  const placedRef = useRef(false)
  const telemetryRef = useRef<VehicleTelemetry>(createTelemetry())

  const takePlacement = () => {
    if (!driveInput.consumeReset() && placedRef.current) return null
    placedRef.current = true
    return RESET_POSE
  }

  return (
    <>
      <hemisphereLight args={['#ffffff', '#55604a', 1.2]} />
      <Physics
        gravity={PHYSICS.gravity}
        timeStep={PHYSICS.timeStep}
        updatePriority={PHYSICS.updatePriority}
      >
        <TestTrack />
        <Vehicle
          setup={PLAYER_CAR}
          visual={PLAYER_CAR_VISUAL}
          bodyRef={bodyRef}
          objectRef={car}
          telemetryRef={telemetryRef}
          takePlacement={takePlacement}
          readInput={driveInput.readInto}
          getSurface={() => ASPHALT}
        />
      </Physics>
      <Sun targetRef={car} />
      <ChaseCamera targetRef={car} telemetryRef={telemetryRef} />
      <Effects
        landscape={false}
        car={{ objectRef: car, telemetryRef, setup: PLAYER_CAR, visual: PLAYER_CAR_VISUAL }}
      />
    </>
  )
}
