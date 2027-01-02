import { useEffect, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import type { DirectionalLight, Group } from 'three'
import { RENDERING } from '../config/rendering.ts'
import { sceneParts } from '../effects/shared.ts'
import { settings } from '../game/settings.ts'

const OFFSET = { x: 12, y: 20, z: 8 }

/** Sunlight that follows a target, so a small, sharp shadow map is enough for the whole track. */
export function Sun({ targetRef }: { targetRef: RefObject<Group | null> }) {
  const shadows = settings.use((value) => value.shadows !== 'off')
  const light = useRef<DirectionalLight>(null)

  useEffect(() => {
    sceneParts.sun = light.current
    return () => {
      sceneParts.sun = null
    }
  }, [])

  useFrame(() => {
    if (!light.current || !targetRef.current) return
    const sunTarget = light.current.target
    targetRef.current.getWorldPosition(sunTarget.position)
    light.current.position.copy(sunTarget.position).add(OFFSET)
    sunTarget.updateMatrixWorld() // the target is not part of the scene graph
  })

  const range = RENDERING.shadowRange
  return (
    <directionalLight
      ref={light}
      intensity={2}
      castShadow={shadows}
      shadow-mapSize={[RENDERING.shadowMapSize, RENDERING.shadowMapSize]}
    >
      <orthographicCamera attach="shadow-camera" args={[-range, range, range, -range, 1, 60]} />
    </directionalLight>
  )
}
