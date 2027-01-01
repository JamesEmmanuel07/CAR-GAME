import type { RefObject } from 'react'
import { useAfterPhysicsStep, type RapierRigidBody } from '@react-three/rapier'
import { PHYSICS } from '../config/physics.ts'
import type { RouteTracker } from './RouteTracker.ts'
import type { TimeTrial } from './TimeTrial.ts'

interface RaceDirectorProps {
  carBodyRef: RefObject<RapierRigidBody | null>
  trackerRef: RefObject<RouteTracker>
  trialRef: RefObject<TimeTrial>
}

/** Follows the car's progress and checkpoints after every physics step. */
export function RaceDirector({ carBodyRef, trackerRef, trialRef }: RaceDirectorProps) {
  useAfterPhysicsStep(() => {
    const body = carBodyRef.current
    if (!body) return
    const { x, z } = body.translation()
    trackerRef.current.update(x, z)
    trialRef.current.advance(PHYSICS.timeStep, trackerRef.current.distance)
  })
  return null
}
