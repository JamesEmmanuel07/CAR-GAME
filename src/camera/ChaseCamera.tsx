import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils, Vector3, type Group } from 'three'
import type { VehicleTelemetry } from '../vehicle/telemetry.ts'
import { CHASE_CAMERA as CONFIG } from './cameraConfig.ts'

interface ChaseCameraProps {
  targetRef: RefObject<Group | null>
  telemetryRef: RefObject<VehicleTelemetry>
}

/**
 * Orbits behind the car. Heading, distance and height are smoothed, while the
 * horizontal position stays locked to the car: smoothing that too would make
 * the car shake on screen whenever the frame rate varies.
 */
export function ChaseCamera({ targetRef, telemetryRef }: ChaseCameraProps) {
  const state = useRef({
    started: false,
    heading: 0,
    distance: CONFIG.distance as number,
    groundHeight: 0,
    position: new Vector3(),
    previous: new Vector3(),
    forward: new Vector3(),
  })

  useFrame(({ camera, size }, delta) => {
    if (!targetRef.current) return
    const s = state.current
    targetRef.current.getWorldPosition(s.position)
    targetRef.current.getWorldDirection(s.forward).negate() // three.js reports +Z; the car faces -Z

    const snap =
      !s.started || s.position.distanceToSquared(s.previous) > CONFIG.snapDistance ** 2
    s.previous.copy(s.position)
    s.started = true

    // Keep the last heading if the car points straight up or down.
    const hasHeading = Math.hypot(s.forward.x, s.forward.z) > 0.2
    const targetHeading = hasHeading ? Math.atan2(-s.forward.x, -s.forward.z) : s.heading
    const speedRatio = Math.min(Math.abs(telemetryRef.current.speed) / CONFIG.fullDistanceSpeed, 1)
    const targetDistance = CONFIG.distance + CONFIG.extraDistanceAtTopSpeed * speedRatio

    if (snap) {
      s.heading = targetHeading
      s.distance = targetDistance
      s.groundHeight = s.position.y
    } else {
      // Turn the short way round when the heading crosses ±180°.
      const turn = MathUtils.euclideanModulo(targetHeading - s.heading + Math.PI, Math.PI * 2) - Math.PI
      s.heading = MathUtils.damp(s.heading, s.heading + turn, CONFIG.turnSmoothing, delta)
      s.distance = MathUtils.damp(s.distance, targetDistance, CONFIG.distanceSmoothing, delta)
      s.groundHeight = MathUtils.damp(s.groundHeight, s.position.y, CONFIG.heightSmoothing, delta)
    }

    const sin = Math.sin(s.heading)
    const cos = Math.cos(s.heading)
    const scale = size.width < size.height ? CONFIG.portraitScale : 1
    camera.position.set(
      s.position.x + sin * s.distance * scale,
      s.groundHeight + CONFIG.height * scale,
      s.position.z + cos * s.distance * scale,
    )
    camera.lookAt(
      s.position.x - sin * CONFIG.lookAhead,
      s.groundHeight + CONFIG.lookHeight,
      s.position.z - cos * CONFIG.lookAhead,
    )
  })

  return null
}
