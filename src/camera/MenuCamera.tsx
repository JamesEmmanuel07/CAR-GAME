import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3, type Group } from 'three'
import { MENU_CAMERA as CONFIG } from './cameraConfig.ts'

/** Drifts slowly around the front of the parked car, behind the main menu. */
export function MenuCamera({ targetRef }: { targetRef: RefObject<Group | null> }) {
  const time = useRef(0)
  const position = useRef(new Vector3())
  const forward = useRef(new Vector3())

  useFrame(({ camera, size }, delta) => {
    if (!targetRef.current) return
    time.current += delta
    const car = targetRef.current.getWorldPosition(position.current)
    const facing = targetRef.current.getWorldDirection(forward.current)
    // getWorldDirection gives the car's rear, so half a turn from it is the front.
    const front = Math.atan2(facing.x, facing.z) + Math.PI
    const angle = front + CONFIG.angle + Math.sin(time.current * CONFIG.speed) * CONFIG.swing

    // On wide screens the menu covers the left side, so aim left of the car.
    const aspect = size.width / size.height
    const shift = aspect > 1 ? CONFIG.sideShift : 0
    const distance = aspect > 1 ? CONFIG.distance : CONFIG.portraitDistance
    const lookX = car.x - Math.cos(angle) * shift
    const lookZ = car.z + Math.sin(angle) * shift
    camera.position.set(
      lookX + Math.sin(angle) * distance,
      car.y + CONFIG.height,
      lookZ + Math.cos(angle) * distance,
    )
    camera.lookAt(lookX, car.y + CONFIG.lookHeight, lookZ)
  })

  return null
}
