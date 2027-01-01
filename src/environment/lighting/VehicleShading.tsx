import { useLayoutEffect, type RefObject } from 'react'
import { Mesh, MeshStandardMaterial, type Group } from 'three'
import { shadeWorld, STRUCTURE_LIGHT } from '../materials/worldShading.ts'

/**
 * Gives the car the landscape's light: shade from hills, the dark and the lamps
 * of the tunnel. It works on whatever model is inside the group.
 */
export function VehicleShading({ targetRef }: { targetRef: RefObject<Group | null> }) {
  useLayoutEffect(() => {
    targetRef.current?.traverse((object) => {
      if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return
      shadeWorld(object.material, { key: 'vehicle', light: STRUCTURE_LIGHT }).needsUpdate = true
    })
  }, [targetRef])
  return null
}
