import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { RENDERING } from '../config/rendering.ts'
import { isInspectScene, isTestScene, isVehicleScene, showStats } from '../game/launchOptions.ts'
import { settings } from '../game/settings.ts'
import { PerformanceProbe } from '../performance/PerformanceProbe.tsx'
import { InspectScene } from './InspectScene.tsx'
import { RaceScene } from './RaceScene.tsx'
import { TestScene } from './TestScene.tsx'
import { VehicleScene } from './VehicleScene.tsx'

/** Owns the WebGL renderer and camera. Scene content belongs in child components. */
export function GameCanvas() {
  const resolution = settings.use((value) => value.resolution)

  return (
    <Canvas
      shadows="percentage"
      dpr={RENDERING.dpr[resolution]}
      // Effects.tsx draws into its own targets and smooths edges there.
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      camera={{ fov: 60, near: 0.5, far: RENDERING.viewDistance }}
      fallback={<p>WebGL is not available on this device.</p>}
    >
      <color attach="background" args={[RENDERING.skyColor]} />
      {/* Suspends while the Rapier WebAssembly module loads. */}
      <Suspense fallback={null}>
        {isTestScene ? (
          <TestScene />
        ) : isInspectScene ? (
          <InspectScene />
        ) : isVehicleScene ? (
          <VehicleScene />
        ) : (
          <RaceScene />
        )}
      </Suspense>
      {showStats && <PerformanceProbe />}
    </Canvas>
  )
}
