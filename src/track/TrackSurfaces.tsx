import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { DRAW_ORDER, sceneParts, showInReflections } from '../effects/shared.ts'
import { ChunkBatch } from '../environment/ChunkBatch.ts'
import { createBuiltMaterial } from '../environment/materials/builtMaterial.ts'
import { createRoadMaterial } from '../environment/materials/roadMaterial.ts'
import { useDisposal } from '../environment/useDisposal.ts'
import { useScenery, useWorld } from '../environment/useWorld.ts'
import { createSignMaterial } from './roadside/signs.ts'

/** The visible road, curbs, barriers, signs, bridge and tunnel, without physics. */
export function TrackSurfaces() {
  const world = useWorld()
  const { surfaceRelief, roadsideDetail } = useScenery()
  const { road, built } = useMemo(() => {
    const road = new ChunkBatch(world.road, createRoadMaterial(surfaceRelief), [])
    const built = new ChunkBatch(world.built, createBuiltMaterial(surfaceRelief), roadsideDetail)
    road.mesh.receiveShadow = true
    built.mesh.receiveShadow = true
    built.mesh.castShadow = true
    road.mesh.renderOrder = DRAW_ORDER.road
    built.mesh.renderOrder = DRAW_ORDER.built
    for (const { mesh } of [road, built]) showInReflections(mesh)
    return { road, built }
  }, [world, surfaceRelief, roadsideDetail])
  const signMaterial = useMemo(() => createSignMaterial(world.signTexture), [world])

  useDisposal(road)
  useDisposal(built)
  useEffect(() => {
    sceneParts.simplified.add(built)
    return () => {
      sceneParts.simplified.delete(built)
    }
  }, [built])
  useDisposal(signMaterial)
  useFrame(({ camera }) => built.update(camera.position))

  return (
    <>
      <primitive object={road.mesh} />
      <primitive object={built.mesh} />
      <mesh
        geometry={world.signs}
        material={signMaterial}
        receiveShadow
        onUpdate={(mesh) => showInReflections(mesh)}
      />
    </>
  )
}
