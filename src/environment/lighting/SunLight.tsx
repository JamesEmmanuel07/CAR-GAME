import { useEffect, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils, Vector3, type DirectionalLight, type Group } from 'three'
import { EFFECTS } from '../../config/rendering.ts'
import { sceneParts } from '../../effects/shared.ts'
import { poseAt, ROUTE } from '../../track/route.ts'
import { settings } from '../../game/settings.ts'
import { EXPOSURE, SUN } from '../environmentConfig.ts'
import { SHADOW_HEIGHT, worldUniforms } from '../materials/worldShading.ts'
import { useScenery } from '../useWorld.ts'

const TOWARDS = new Vector3(...SUN.direction)
const RIGHT = new Vector3(0, 1, 0).cross(TOWARDS).normalize()
const UP = TOWARDS.clone().cross(RIGHT)
const DISTANCE = 260

/** Low golden sunlight. Real-time shadows cover the road ahead of the car; baked ones cover the rest. */
export function SunLight({ targetRef }: { targetRef: RefObject<Group | null> }) {
  const { shadowRange: range } = useScenery()
  const level = settings.use((value) => value.shadows)
  const shadows = level !== 'off'
  const shadowMapSize = EFFECTS.shadows[level === 'off' ? 'low' : level].mapSize
  const light = useRef<DirectionalLight>(null)
  const tools = useRef({ center: new Vector3(), ahead: new Vector3() })

  useEffect(() => {
    sceneParts.sun = light.current
    sceneParts.landscape = true
    return () => {
      sceneParts.sun = null
      sceneParts.landscape = false
      worldUniforms.shadowArea.value[2] = 0
    }
  }, [range, shadowMapSize])

  useFrame(({ camera }) => {
    if (!light.current || !targetRef.current) return
    const { center, ahead } = tools.current
    targetRef.current.getWorldPosition(center)
    camera.getWorldDirection(ahead).setY(0).normalize()
    center.addScaledVector(ahead, range * 0.55)
    // Move in whole texels, so that shadow edges do not crawl as the car drives.
    const texel = (range * 2) / shadowMapSize
    const across = center.dot(RIGHT)
    const along = center.dot(UP)
    center
      .addScaledVector(RIGHT, Math.round(across / texel) * texel - across)
      .addScaledVector(UP, Math.round(along / texel) * texel - along)
    const { target, position } = light.current
    target.position.copy(center)
    target.updateMatrixWorld() // the target is not part of the scene graph
    position.copy(center).addScaledVector(TOWARDS, DISTANCE)
    worldUniforms.shadowArea.value[0] = center.x
    worldUniforms.shadowArea.value[1] = center.z
    worldUniforms.shadowArea.value[2] = shadows ? range : 0
  }, -5)

  const height = range * SHADOW_HEIGHT
  return (
    <directionalLight
      key={`${range}-${shadowMapSize}`}
      ref={light}
      color={SUN.color}
      intensity={SUN.intensity}
      castShadow={shadows}
      shadow-mapSize={[shadowMapSize, shadowMapSize / 2]}
      shadow-bias={-0.0006}
      shadow-normalBias={0.06}
      shadow-radius={1.6}
    >
      <orthographicCamera attach="shadow-camera" args={[-range, range, height, -height, 1, DISTANCE * 2]} />
    </directionalLight>
  )
}

const entrance = poseAt(ROUTE.tunnel.from)
const tunnelLength = ROUTE.tunnel.to - ROUTE.tunnel.from

/** Brightens the picture inside the tunnel and darkens it outside, as an eye would. */
export function EyeAdaptation() {
  const exposure = useRef<number>(EXPOSURE.outside)
  useFrame(({ camera, gl }, delta) => {
    const dx = camera.position.x - entrance.x
    const dz = camera.position.z - entrance.z
    const along = -dx * Math.sin(entrance.heading) - dz * Math.cos(entrance.heading)
    const aside = Math.abs(dx * Math.cos(entrance.heading) - dz * Math.sin(entrance.heading))
    const inside = aside < 14 && along > 4 && along < tunnelLength - 12
    const goal = inside ? EXPOSURE.tunnel : EXPOSURE.outside
    exposure.current = MathUtils.damp(exposure.current, goal, inside ? 1.6 : 2.6, delta)
    gl.toneMappingExposure = exposure.current
  })
  return null
}
