import type { DirectionalLight, Group, Mesh, Object3D } from 'three'

/**
 * Object layers: what the mirrored pictures show. Layer 0 is the normal
 * picture, so anything not listed here is left out of reflections.
 */
export const LAYERS = {
  /** Landscape, trees, barriers, signs and sky, as the road and the lake mirror them. */
  surroundings: 1,
  /** The car, which the road reflects but the car itself does not. */
  car: 2,
  /** The same surroundings without detailed trees, for the small pictures around the car. */
  distant: 3,
} as const

/** Objects that effects need and other parts of the scene own. Null while they do not exist. */
export const sceneParts = {
  /** The light whose shadow map the volumetric light and contact shadows follow. */
  sun: null as DirectionalLight | null,
  /** Whether the scene has the landscape's haze, baked light and tunnel. */
  landscape: false,
  lake: null as Mesh | null,
  car: null as Group | null,
  /** Scenery that has simpler versions for reflections. */
  simplified: new Set<{ simplify(range: number): void; restore(range: number): void }>(),
}

/** Makes a part of the landscape appear in every kind of reflection. */
export function showInReflections(object: Object3D) {
  object.layers.enable(LAYERS.surroundings)
  object.layers.enable(LAYERS.distant)
}

/**
 * Order of the solid parts of the scene. What is near and covers the most comes
 * first, so the graphics card can skip the costly ground behind it.
 */
export const DRAW_ORDER = { car: -5, built: -4, plants: -3, road: -2, ground: -1 } as const
