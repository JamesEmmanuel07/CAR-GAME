import { BufferAttribute, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'

const COLUMNS = 10
const ROWS = 18
/** How far the shade reaches past the edges of the car, in metres. */
const SPREAD = 0.28
const DARKNESS = 0.82

const fade = (distance: number) => {
  const t = Math.min(Math.max(0.5 - distance / (SPREAD * 2), 0), 1)
  return t * t * (3 - 2 * t)
}

/**
 * The shade on the road under a car, where hardly any light reaches. Shadow
 * maps are too coarse to join a tyre to the road, and without this the car
 * seems to float. The softness is stored in the vertices, so it needs no texture.
 */
export function createContactShadow(width: number, length: number) {
  const geometry = new PlaneGeometry(width + SPREAD * 2, length + SPREAD * 2, COLUMNS, ROWS)
  geometry.rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 4)
  for (let i = 0; i < position.count; i++) {
    const across = Math.abs(position.getX(i)) - width / 2
    const along = Math.abs(position.getZ(i)) - length / 2
    colors[i * 4 + 3] = fade(across) * fade(along) * DARKNESS
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 4))
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    // Haze would tint the shade, and it is never far enough away to need any.
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const mesh = new Mesh(geometry, material)
  mesh.position.y = 0.012
  return mesh
}
