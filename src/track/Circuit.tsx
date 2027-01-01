import { useLayoutEffect } from 'react'
import { useRapier } from '@react-three/rapier'
import { createTrackBody } from './trackCollision.ts'
import { TrackSurfaces } from './TrackSurfaces.tsx'

/** The race circuit: what you see and what the car collides with, from the same route data. */
export function Circuit() {
  const { rapier, world } = useRapier()

  useLayoutEffect(() => {
    const body = createTrackBody(rapier, world)
    return () => {
      // When the whole scene closes, Physics frees the world first.
      if (world.bodies) world.removeRigidBody(body)
    }
  }, [rapier, world])

  return <TrackSurfaces />
}
