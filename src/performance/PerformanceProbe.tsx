import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { WebGLRenderer } from 'three'
import { measurements, recordFrame } from './measurements.ts'

/** By default three.js starts counting again for every shadow map and picture within a frame. */
function countWholeFrames({ info }: WebGLRenderer, on: boolean) {
  info.autoReset = !on
}

/** Counts everything drawn in each frame, shadow maps included. Add ?stats to the address to use it. */
export function PerformanceProbe() {
  const gl = useThree((state) => state.gl)
  const last = useRef(0)

  useEffect(() => {
    countWholeFrames(gl, true)
    return () => countWholeFrames(gl, false)
  }, [gl])

  useFrame(() => {
    // This runs before the frame is drawn, so the counters hold the previous frame.
    const now = performance.now()
    const { render, memory } = gl.info
    if (last.current > 0 && render.calls > 0) {
      recordFrame(now - last.current)
      measurements.drawCalls = render.calls
      measurements.triangles = render.triangles
      measurements.peakDrawCalls = Math.max(measurements.peakDrawCalls, render.calls)
      measurements.peakTriangles = Math.max(measurements.peakTriangles, render.triangles)
      measurements.geometries = memory.geometries
      measurements.textures = memory.textures
    }
    last.current = now
    gl.info.reset()
  }, -100)

  return null
}
