/** Measurements over the last few seconds, taken by PerformanceProbe and shown by PerformancePanel. */
export const measurements = {
  /** Time of each recent frame in milliseconds, oldest first. */
  frames: [] as number[],
  drawCalls: 0,
  peakDrawCalls: 0,
  triangles: 0,
  peakTriangles: 0,
  geometries: 0,
  textures: 0,
  /** Bytes of the pictures that effects draw into. */
  targetBytes: 0,
  /** Particles started since the scene began. */
  particles: { clouds: 0, chips: 0 },
}

const KEPT_FRAMES = 600

export function recordFrame(milliseconds: number) {
  measurements.frames.push(milliseconds)
  if (measurements.frames.length > KEPT_FRAMES) measurements.frames.shift()
}

export function summarise() {
  const { frames } = measurements
  const sorted = [...frames].sort((a, b) => a - b)
  const average = frames.reduce((sum, value) => sum + value, 0) / (frames.length || 1)
  const memory = (performance as { memory?: { usedJSHeapSize: number } }).memory
  return {
    fps: average > 0 ? 1000 / average : 0,
    frameTime95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
    /** Megabytes, or null in browsers that do not report it. */
    memory: memory ? memory.usedJSHeapSize / 1048576 : null,
  }
}

export function restartMeasurements() {
  measurements.frames.length = 0
  measurements.peakDrawCalls = 0
  measurements.peakTriangles = 0
}
