import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import { VEHICLE, type VehicleTelemetry } from './vehicleConfig.ts'

const { body: BODY, wheels: WHEELS } = VEHICLE

const WHEEL_POSITIONS = [
  { key: 'front-left', front: true, x: -WHEELS.trackWidth / 2, z: -WHEELS.wheelbase / 2 },
  { key: 'front-right', front: true, x: WHEELS.trackWidth / 2, z: -WHEELS.wheelbase / 2 },
  { key: 'rear-left', front: false, x: -WHEELS.trackWidth / 2, z: WHEELS.wheelbase / 2 },
  { key: 'rear-right', front: false, x: WHEELS.trackWidth / 2, z: WHEELS.wheelbase / 2 },
]

interface CarModelProps {
  telemetryRef: RefObject<VehicleTelemetry>
}

/**
 * Placeholder visuals only. To use a detailed model, replace this component and
 * keep the same origin (on the ground, centred) and direction (facing -Z).
 */
export function CarModel({ telemetryRef }: CarModelProps) {
  const steerGroups = useRef<(Group | null)[]>([])
  const spinGroups = useRef<(Group | null)[]>([])

  useFrame((_, delta) => {
    const { speed, steerAngle } = telemetryRef.current
    const spin = (speed * delta) / WHEELS.radius
    WHEEL_POSITIONS.forEach((wheel, index) => {
      const steerGroup = steerGroups.current[index]
      const spinGroup = spinGroups.current[index]
      if (wheel.front && steerGroup) steerGroup.rotation.y = steerAngle
      if (spinGroup) spinGroup.rotation.x -= spin
    })
  })

  return (
    <>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[BODY.width - 0.25, 0.5, BODY.length]} />
        <meshStandardMaterial color="#d62828" />
      </mesh>
      {/* The cabin sits towards the rear, so the long bonnet shows which way is forward. */}
      <mesh position={[0, 1.02, 0.4]} castShadow>
        <boxGeometry args={[BODY.width - 0.45, 0.5, 1.9]} />
        <meshStandardMaterial color="#20262e" />
      </mesh>
      <mesh position={[0, 0.62, -BODY.length / 2]}>
        <boxGeometry args={[1.3, 0.14, 0.06]} />
        <meshBasicMaterial color="#fff3b0" />
      </mesh>
      <mesh position={[0, 0.62, BODY.length / 2]}>
        <boxGeometry args={[1.3, 0.14, 0.06]} />
        <meshBasicMaterial color="#ff3b30" />
      </mesh>

      {WHEEL_POSITIONS.map((wheel, index) => (
        <group
          key={wheel.key}
          position={[wheel.x, WHEELS.radius, wheel.z]}
          ref={(group) => {
            steerGroups.current[index] = group
          }}
        >
          <group
            ref={(group) => {
              spinGroups.current[index] = group
            }}
          >
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[WHEELS.radius, WHEELS.radius, WHEELS.width, 16]} />
              <meshStandardMaterial color="#15171a" />
            </mesh>
            {/* A bar across the hub makes the wheel's rotation visible. */}
            <mesh>
              <boxGeometry args={[WHEELS.width + 0.02, WHEELS.radius * 1.3, 0.1]} />
              <meshStandardMaterial color="#c9ced6" />
            </mesh>
          </group>
        </group>
      ))}
    </>
  )
}
