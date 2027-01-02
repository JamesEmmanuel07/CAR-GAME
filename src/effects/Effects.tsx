import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Group, PerspectiveCamera } from 'three'
import { EFFECTS } from '../config/rendering.ts'
import { worldLoading } from '../environment/loading.ts'
import { useDisposal } from '../environment/useDisposal.ts'
import { game } from '../game/gameState.ts'
import { settings } from '../game/settings.ts'
import { measurements } from '../performance/measurements.ts'
import type { VehicleTelemetry } from '../vehicle/telemetry.ts'
import type { VehicleSetup } from '../vehicle/vehicleConfig.ts'
import type { VehicleVisual } from '../vehicle/visual/vehicleVisual.ts'
import { ParticleSystem } from './particles/ParticleSystem.ts'
import { RenderPipeline } from './RenderPipeline.ts'
import { sceneParts } from './shared.ts'

interface EffectsProps {
  /** Whether the scene has the landscape, with its haze, baked light and lake. */
  landscape: boolean
  car?: {
    objectRef: RefObject<Group | null>
    telemetryRef: RefObject<VehicleTelemetry>
    setup: VehicleSetup
    visual: VehicleVisual
    barrierMaterial?: () => 'concrete' | 'steel'
  }
}

const NO_DISPOSAL = { dispose() {} }
/** Longest step that particles take at once, in seconds. */
const LONGEST_STEP = 1 / 20
/** Seconds of drawing before the menu opens: shaders are compiled and the car has settled on its springs. */
const WARM_UP = 0.7

/** Takes over drawing from React Three Fiber and adds every visual effect. One per scene. */
export function Effects({ landscape, car }: EffectsProps) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const chosen = settings.use((value) => value)
  const pipeline = useMemo(() => new RenderPipeline(chosen, landscape), [chosen, landscape])
  useDisposal(pipeline)

  const { particles: level } = chosen
  const exhausts = car?.visual.exhausts
  const particles = useMemo(
    () =>
      level === 'off' || !exhausts
        ? null
        : new ParticleSystem(gl, EFFECTS.particles[level], pipeline.view, landscape, exhausts),
    [gl, level, pipeline, landscape, exhausts],
  )
  useDisposal(particles ?? NO_DISPOSAL)

  const objectRef = car?.objectRef
  useEffect(() => {
    sceneParts.car = objectRef?.current ?? null
    return () => {
      sceneParts.car = null
    }
  }, [objectRef])

  const warmUp = useRef(0)
  // A positive priority stops React Three Fiber from drawing the scene itself.
  useFrame(({ camera }, delta) => {
    const group = objectRef?.current
    if (particles && group && car) {
      const step = game.get().phase === 'paused' ? 0 : Math.min(delta, LONGEST_STEP)
      particles.update(gl, group, car.telemetryRef.current, car.barrierMaterial?.() ?? 'concrete', step)
      measurements.particles = particles.counts
    }
    const moving = car && { setup: car.setup, telemetry: car.telemetryRef.current }
    pipeline.render(gl, scene, camera as PerspectiveCamera, moving ?? null, particles, delta)
    measurements.targetBytes = pipeline.targetBytes
    if (warmUp.current < WARM_UP) {
      warmUp.current += Math.min(delta, LONGEST_STEP)
      if (landscape && warmUp.current >= WARM_UP) worldLoading.set(1)
    }
  }, 1)

  return particles ? <primitive object={particles.solid} /> : null
}
