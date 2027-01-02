import {
  Color,
  CustomBlending,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type Material,
} from 'three'
import type { VehicleMaterials } from './vehicleVisual.ts'

/** Surfaces a model file can use. Lamps are separate, see `lamps.ts`. */
export const SURFACES = [
  'paint',
  'gloss',
  'trim',
  'chrome',
  'fabric',
  'glass',
  'lens',
  'lens_red',
  'interior',
  'tyre',
  'metal',
] as const
export type Surface = (typeof SURFACES)[number]

/**
 * A see-through layer. Its reflections keep their full strength, while
 * `absorbed` only darkens what is behind it, as with real glass.
 */
function clear(absorbed: number, color: [number, number, number] = [0, 0, 0], roughness = 0.03) {
  return new MeshStandardMaterial({
    color: new Color(...color),
    roughness,
    metalness: 0,
    transparent: true,
    opacity: absorbed,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  })
}

/** Colour and shade of these surfaces are stored in the model's vertices. */
const solid = (roughness: number, metalness = 0) =>
  new MeshStandardMaterial({ vertexColors: true, roughness, metalness })

/** One set of materials per car, so that two cars of the same model can have different paint. */
export function createMaterials({ paint, glassTint, roofTint = [1, 1, 1] }: VehicleMaterials) {
  const fabric = solid(0.94)
  // The model stores white with baked shade. This is the black cloth itself.
  fabric.color.setRGB(0.011 * roofTint[0], 0.011 * roofTint[1], 0.013 * roofTint[2])
  const interior = solid(0.8)
  interior.color.setScalar(0.6)
  const gloss = solid(0.13)
  gloss.color.setRGB(0.009, 0.009, 0.01)

  // Effects read the depth of the picture, so that dust behind a window does not show up inside the car.
  const glass = clear(glassTint)
  glass.depthWrite = true

  return {
    paint: new MeshPhysicalMaterial({
      color: new Color(...paint.color),
      metalness: paint.metalness,
      roughness: paint.roughness,
      clearcoat: paint.clearcoat,
      clearcoatRoughness: 0.04,
    }),
    gloss,
    trim: solid(0.68),
    chrome: solid(0.14, 1),
    fabric,
    glass,
    lens: clear(0.06),
    lens_red: clear(0.5, [0.1, 0.001, 0.002], 0.06),
    interior,
    tyre: solid(0.86),
    metal: solid(0.34, 0.88),
  } satisfies Record<Surface, MeshStandardMaterial>
}

/** Casts a shadow without being drawn. */
export const createShadowMaterial = (): Material =>
  new MeshBasicMaterial({ colorWrite: false, depthWrite: false })
