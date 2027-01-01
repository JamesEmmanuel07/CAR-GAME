import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Mesh } from 'three'
import { RENDERING } from '../config/rendering.ts'

/** Proves rendering, lighting, shadows and the frame loop work. Replace with the first track. */
export function TestScene() {
  const box = useRef<Mesh>(null)

  // Scale by delta so speed is the same on 60, 90 and 120 Hz displays.
  useFrame((_, delta) => {
    if (box.current) box.current.rotation.y += delta * 0.8
  })

  return (
    <>
      <hemisphereLight args={['#ffffff', '#55604a', 1.2]} />
      <directionalLight
        position={[6, 10, 4]}
        intensity={2}
        castShadow
        shadow-mapSize={[RENDERING.shadowMapSize, RENDERING.shadowMapSize]}
      />
      <mesh ref={box} position={[0, 1, 0]} castShadow>
        <boxGeometry args={[1.5, 1.5, 1.5]} />
        <meshStandardMaterial color="#d62828" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#5b6b4f" />
      </mesh>
    </>
  )
}
