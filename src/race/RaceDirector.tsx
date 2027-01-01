import type { RefObject } from 'react'
import { useAfterPhysicsStep, type RapierRigidBody } from '@react-three/rapier'
import type { VehicleTelemetry } from '../vehicle/telemetry.ts'
import type { RaceSession } from './RaceSession.ts'

interface RaceDirectorProps {
  session: RaceSession
  carBodyRef: RefObject<RapierRigidBody | null>
  telemetryRef: RefObject<VehicleTelemetry>
}

/** Tells the race session where the car is after every physics step. */
export function RaceDirector({ session, carBodyRef, telemetryRef }: RaceDirectorProps) {
  useAfterPhysicsStep(() => {
    const body = carBodyRef.current
    if (!body) return
    const { x, z } = body.translation()
    session.afterStep(x, z, telemetryRef.current)
  })
  return null
}
