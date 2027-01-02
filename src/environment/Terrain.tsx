import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { DRAW_ORDER, sceneParts, showInReflections } from '../effects/shared.ts'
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
    result.mesh.renderOrder = DRAW_ORDER.ground
    showInReflections(result.mesh)
    return result
  }, [world, surfaceRelief, terrainDetail])
  useDisposal(batch)
  useEffect(() => {
    sceneParts.simplified.add(batch)
    return () => {
      sceneParts.simplified.delete(batch)
    }
  }, [batch])
  useFrame(({ camera }) => batch.update(camera.position))
  return <primitive object={batch.mesh} />
}
