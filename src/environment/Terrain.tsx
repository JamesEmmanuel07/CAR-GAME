import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { ChunkBatch } from './ChunkBatch.ts'
import { createGroundMaterial } from './materials/groundMaterial.ts'
import { useDisposal } from './useDisposal.ts'
import { useScenery, useWorld } from './useWorld.ts'

/** Hills, roadside banks and mountains, all in one draw call. */
export function Terrain() {
  const world = useWorld()
  const { surfaceRelief, terrainDetail } = useScenery()
  const batch = useMemo(() => {
    const result = new ChunkBatch(world.ground, createGroundMaterial(surfaceRelief), terrainDetail)
    result.mesh.receiveShadow = true
    return result
  }, [world, surfaceRelief, terrainDetail])
  useDisposal(batch)
  useFrame(({ camera }) => batch.update(camera.position))
  return <primitive object={batch.mesh} />
}
