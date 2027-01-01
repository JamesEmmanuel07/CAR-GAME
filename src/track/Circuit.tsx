import { useLayoutEffect, useMemo } from 'react'
import { useRapier } from '@react-three/rapier'
import { DoubleSide } from 'three'
import { buildCircuitChunks } from './circuitGeometry.ts'
import { createRoadTexture } from './roadTexture.ts'
import { poseAt } from './route.ts'
import { ROAD } from './routeDefinition.ts'
import { createTrackBody } from './trackCollision.ts'

/** The race circuit: what you see and what the car collides with, from the same route data. */
export function Circuit() {
  const { rapier, world } = useRapier()
  const chunks = useMemo(() => buildCircuitChunks(), [])
  const roadTexture = useMemo(() => createRoadTexture(), [])
  const start = useMemo(() => poseAt(0), [])

  useLayoutEffect(() => {
    const body = createTrackBody(rapier, world)
    return () => {
      // When the whole scene closes, Physics frees the world first.
      if (world.bodies) world.removeRigidBody(body)
    }
  }, [rapier, world])

  return (
    <>
      {chunks.map(({ asphalt, roadside }, index) => (
        <group key={index}>
          <mesh geometry={asphalt} receiveShadow>
            <meshStandardMaterial map={roadTexture} roughness={0.9} />
          </mesh>
          <mesh geometry={roadside} receiveShadow>
            <meshStandardMaterial vertexColors roughness={0.85} side={DoubleSide} />
          </mesh>
        </group>
      ))}
      <mesh position={[start.x, start.y + 0.03, start.z]} rotation-y={start.heading}>
        <boxGeometry args={[ROAD.halfWidth * 2, 0.02, 1.2]} />
        <meshStandardMaterial color="#f5f5f0" />
      </mesh>
    </>
  )
}
