import { useRef } from 'react'
import { Physics, type RapierRigidBody } from '@react-three/rapier'
import type { Group } from 'three'
import { ChaseCamera } from '../camera/ChaseCamera.tsx'
import { PHYSICS } from '../config/physics.ts'
import { RENDERING } from '../config/rendering.ts'
import { RaceDirector } from '../race/RaceDirector.tsx'
import { RouteTracker } from '../race/RouteTracker.ts'
import { START_DISTANCE, TimeTrial } from '../race/TimeTrial.ts'
import { Circuit } from '../track/Circuit.tsx'
import { CHECKPOINTS, poseAt } from '../track/route.ts'
import { surfaceAt } from '../track/surfaces.ts'
import { PLAYER_CAR } from '../vehicle/playerCar.ts'
import { createTelemetry, type VehicleTelemetry } from '../vehicle/telemetry.ts'
import { Vehicle } from '../vehicle/Vehicle.tsx'
import { Sun } from './Sun.tsx'

/** The time trial: one car on the full circuit. */
export function RaceScene() {
  const carRef = useRef<Group>(null)
  const bodyRef = useRef<RapierRigidBody>(null)
  const telemetryRef = useRef<VehicleTelemetry>(createTelemetry())
  const trackerRef = useRef(new RouteTracker(START_DISTANCE))
  const trialRef = useRef(new TimeTrial(CHECKPOINTS))

  // Puts the car back at the last checkpoint, or at the start before the first one.
  const getResetPose = () => {
    const distance = trialRef.current.lastCheckpoint ?? START_DISTANCE
    trackerRef.current.placeAt(distance)
    trialRef.current.relocate(distance)
    return poseAt(distance)
  }

  return (
    <>
      <fog attach="fog" args={[RENDERING.skyColor, 250, 2200]} />
      <hemisphereLight args={['#ffffff', '#55604a', 1.2]} />
      <Physics
        gravity={PHYSICS.gravity}
        timeStep={PHYSICS.timeStep}
        updatePriority={PHYSICS.updatePriority}
      >
        <Circuit />
        <Vehicle
          setup={PLAYER_CAR}
          bodyRef={bodyRef}
          objectRef={carRef}
          telemetryRef={telemetryRef}
          getResetPose={getResetPose}
          getSurface={() => surfaceAt(trackerRef.current.offset)}
        />
        <RaceDirector carBodyRef={bodyRef} trackerRef={trackerRef} trialRef={trialRef} />
      </Physics>
      {/* Plain ground until the terrain milestone. */}
      <mesh rotation-x={-Math.PI / 2} position-y={12}>
        <planeGeometry args={[9000, 9000]} />
        <meshStandardMaterial color="#56643c" />
      </mesh>
      <Sun targetRef={carRef} />
      <ChaseCamera targetRef={carRef} telemetryRef={telemetryRef} />
    </>
  )
}
