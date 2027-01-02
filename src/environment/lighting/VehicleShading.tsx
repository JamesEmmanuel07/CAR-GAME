import { useLayoutEffect, type RefObject } from 'react'
import { Mesh, MeshStandardMaterial, type Group } from 'three'
import { CAR_MIRROR_PARS } from '../materials/mirrors.ts'
import { shadeWorld, STRUCTURE_LIGHT } from '../materials/worldShading.ts'

/**
 * The tunnel's lamps are added as plain light, which suits concrete. On a car,
 * metal reflects most of it away, and the sides get less of it than the roof.
 */
const CAR_LIGHT = /* glsl */ `
${STRUCTURE_LIGHT}
{
  float upward = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * 0.5 + 0.5;
  extraLight *= (1.0 - 0.72 * metalnessFactor) * mix(0.25, 1.1, upward);
}`

/**
 * What the paint and glass mirror. Surfaces that face upwards look into the
 * mirrored picture of the road ahead, which is sharper; the rest use the
 * surroundings recorded around the car.
 */
const CAR_REFLECTION = /* glsl */ `
if (surroundingsShare > 0.0) {
  vec3 facing = (vec4(normal, 0.0) * viewMatrix).xyz;
  vec3 ray = reflect(normalize(vWorld - cameraPosition), facing);
  mirrored = surroundingsShare;
  radiance = mix(radiance, carSurroundings(vWorld, ray, facing, material.roughness), mirrored);
  #ifdef USE_CLEARCOAT
    clearcoatRadiance = mix(clearcoatRadiance, carSurroundings(vWorld, ray, facing, material.clearcoatRoughness), mirrored);
  #endif
}`

/**
 * Gives the car the landscape's light: shade from hills, the dark and the lamps
 * of the tunnel. It works on whatever model is inside the group.
 */
export function VehicleShading({ targetRef }: { targetRef: RefObject<Group | null> }) {
  useLayoutEffect(() => {
    targetRef.current?.traverse((object) => {
      if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return
      shadeWorld(object.material, {
        key: 'vehicle',
        light: CAR_LIGHT,
        fragmentPars: CAR_MIRROR_PARS,
        reflection: CAR_REFLECTION,
      }).needsUpdate = true
    })
  }, [targetRef])
  return null
}
