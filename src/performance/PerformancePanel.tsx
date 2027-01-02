import { useEffect, useRef } from 'react'
import { measurements, restartMeasurements, summarise } from './measurements.ts'

const STYLE = {
  position: 'fixed',
  // Clear of the menu, the timer and the pause button.
  left: '50%',
  top: 12,
  margin: 0,
  padding: '8px 12px',
  background: 'rgb(20 17 15 / 78%)',
  color: '#f6efe3',
  font: '12px/1.5 ui-monospace, monospace',
  border: 0,
  textAlign: 'left',
  whiteSpace: 'pre',
  cursor: 'pointer',
  zIndex: 10,
} as const

/** Frame rate, draw calls and memory. Click to start measuring again. */
export function PerformancePanel() {
  const panel = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const timer = setInterval(() => {
      if (!panel.current) return
      const { fps, frameTime95, memory } = summarise()
      const m = measurements
      panel.current.textContent = [
        `${fps.toFixed(0)} fps average, ${frameTime95.toFixed(1)} ms at 95%`,
        `${m.drawCalls} draw calls (peak ${m.peakDrawCalls})`,
        `${(m.triangles / 1000).toFixed(0)}k triangles (peak ${(m.peakTriangles / 1000).toFixed(0)}k)`,
        memory === null ? 'JS memory not reported' : `${memory.toFixed(0)} MB JS memory`,
        `${m.geometries} geometries, ${m.textures} textures`,
        `${(m.targetBytes / 1048576).toFixed(0)} MB effect targets`,
        `${m.particles.clouds} clouds, ${m.particles.chips} chips started`,
      ].join('\n')
    }, 500)
    return () => clearInterval(timer)
  }, [])
  return (
    <button type="button" ref={panel} style={STYLE} tabIndex={-1} onClick={restartMeasurements}>
      Measuring
    </button>
  )
}
