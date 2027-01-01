import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import type { VehicleTelemetry } from './telemetry.ts'
import type { VehicleSetup } from './vehicleConfig.ts'

interface CarModelProps {
  setup: VehicleSetup
  telemetryRef: RefObject<VehicleTelemetry>
}

/**
 * Placeholder visuals only. To use a detailed model, replace this component and
 * keep the same origin (on the ground, centred) and direction (facing -Z).
 */
export function CarModel({ setup, telemetryRef }: CarModelProps) {
  const { dimensions: size, tyres } = setup.spec
  const steerGroups = useRef<(Group | null)[]>([])
  const spinGroups = useRef<(Group | null)[]>([])

  useFrame((_, delta) => {
    const { speed, steerAngle, wheelOffsets } = telemetryRef.current
    const spin = (speed * delta) / tyres.radius
    setup.wheels.forEach((wheel, index) => {
      const steerGroup = steerGroups.current[index]
      const spinGroup = spinGroups.current[index]
      if (steerGroup) {
        steerGroup.position.y = tyres.radius + wheelOffsets[index]
        if (wheel.front) steerGroup.rotation.y = steerAngle
      }
      if (spinGroup) spinGroup.rotation.x -= spin
    })
  })

  return (
    <>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[size.width - 0.25, 0.5, size.length]} />
        <meshStandardMaterial color="#d62828" />
      </mesh>
      {/* The cabin sits towards the rear, so the long bonnet shows which way is forward. */}
      <mesh position={[0, 1.02, 0.35]} castShadow>
        <boxGeometry args={[size.width - 0.4, 0.45, 1.6]} />
        <meshStandardMaterial color="#20262e" />
      </mesh>
      <mesh position={[0, 0.62, -size.length / 2]}>
        <boxGeometry args={[1.3, 0.14, 0.06]} />
        <meshBasicMaterial color="#fff3b0" />
      </mesh>
      <mesh position={[0, 0.62, size.length / 2]}>
        <boxGeometry args={[1.3, 0.14, 0.06]} />
        <meshBasicMaterial color="#ff3b30" />
      </mesh>

      {setup.wheels.map((wheel, index) => (
        <group
          key={index}
          position={[wheel.x, tyres.radius, wheel.z]}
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
              <cylinderGeometry args={[tyres.radius, tyres.radius, tyres.width, 16]} />
              <meshStandardMaterial color="#15171a" />
            </mesh>
            {/* A bar across the hub makes the wheel's rotation visible. */}
            <mesh>
              <boxGeometry args={[tyres.width + 0.02, tyres.radius * 1.3, 0.1]} />
              <meshStandardMaterial color="#c9ced6" />
            </mesh>
          </group>
        </group>
      ))}
    </>
  )
}
