import { Canvas } from '@react-three/fiber'
import { RENDERING } from '../config/rendering.ts'
import { TestScene } from './TestScene.tsx'

/** Owns the WebGL renderer and camera. Scene content belongs in child components. */
export function GameCanvas() {
  return (
    <Canvas
      shadows="percentage"
      dpr={RENDERING.dpr}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [5, 4, 7], fov: 55, near: 0.1, far: 200 }}
      fallback={<p>WebGL is not available on this device.</p>}
    >
      <color attach="background" args={[RENDERING.skyColor]} />
      <TestScene />
    </Canvas>
  )
}
