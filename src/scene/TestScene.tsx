import { useRef } from 'react'
import { Physics } from '@react-three/rapier'
import type { Group } from 'three'
import { ChaseCamera } from '../camera/ChaseCamera.tsx'
import { PHYSICS } from '../config/physics.ts'
import { TestTrack } from '../track/TestTrack.tsx'
import { Vehicle } from '../vehicle/Vehicle.tsx'
import type { VehicleTelemetry } from '../vehicle/vehicleConfig.ts'
import { Sun } from './Sun.tsx'

/** Driving prototype: one car on a flat test track. */
export function TestScene() {
  const car = useRef<Group>(null)
  const telemetryRef = useRef<VehicleTelemetry>({ speed: 0, steerAngle: 0 })

  return (
    <>
      <hemisphereLight args={['#ffffff', '#55604a', 1.2]} />
      <Physics
        gravity={PHYSICS.gravity}
        timeStep={PHYSICS.timeStep}
        updatePriority={PHYSICS.updatePriority}
      >
        <TestTrack />
        <Vehicle objectRef={car} telemetryRef={telemetryRef} />
      </Physics>
      <Sun targetRef={car} />
      <ChaseCamera targetRef={car} telemetryRef={telemetryRef} />
    </>
  )
}
