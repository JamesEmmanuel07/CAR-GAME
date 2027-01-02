import { AdditiveBlending, BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial } from 'three'
import type { LampGlow } from './vehicleVisual.ts'

const SEGMENTS = 20
/** Distance from the middle and brightness there, as shares of the whole. */
const RINGS = [
  [0, 1],
  [0.2, 0.72],
  [0.4, 0.38],
  [0.65, 0.12],
  [1, 0],
] as const

/**
 * Soft light around lamps, as the eye sees it: flat discs that fade outwards,
 * all in one mesh. They light nothing else, which a real light source would do
 * at a cost for every material in the scene.
 */
export function createGlow(glows: readonly LampGlow[]) {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  for (const { position, radius, color } of glows) {
    const facing = Math.sign(position[2])
    const first = positions.length / 3
    for (const [distance, strength] of RINGS) {
      for (let i = 0; i < SEGMENTS; i++) {
        const angle = (i / SEGMENTS) * Math.PI * 2 * facing
        positions.push(
          position[0] + Math.cos(angle) * distance * radius,
          position[1] + Math.sin(angle) * distance * radius,
          position[2],
        )
        colors.push(color[0] * strength, color[1] * strength, color[2] * strength)
      }
    }
    for (let ring = 0; ring < RINGS.length - 1; ring++) {
      for (let i = 0; i < SEGMENTS; i++) {
        const a = first + ring * SEGMENTS + i
        const b = first + ring * SEGMENTS + ((i + 1) % SEGMENTS)
        indices.push(a, a + SEGMENTS, b + SEGMENTS, a, b + SEGMENTS, b)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.setIndex(indices)
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  })
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = 2
  return mesh
}
