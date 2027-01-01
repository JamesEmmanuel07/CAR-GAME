import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { RENDERING } from '../config/rendering.ts'
import { isTestScene } from '../game/launchOptions.ts'
import { settings } from '../game/settings.ts'
import { RaceScene } from './RaceScene.tsx'
import { TestScene } from './TestScene.tsx'

/** Owns the WebGL renderer and camera. Scene content belongs in child components. */
export function GameCanvas() {
  const resolution = settings.use((value) => value.resolution)

  return (
    <Canvas
      shadows="percentage"
      dpr={RENDERING.dpr[resolution]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 60, near: 0.5, far: 2500 }}
      fallback={<p>WebGL is not available on this device.</p>}
    >
      <color attach="background" args={[RENDERING.skyColor]} />
      {/* Suspends while the Rapier WebAssembly module loads. */}
      <Suspense fallback={null}>
        {isTestScene ? <TestScene /> : <RaceScene />}
      </Suspense>
    </Canvas>
  )
}
