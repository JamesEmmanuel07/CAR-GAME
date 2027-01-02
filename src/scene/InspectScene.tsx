import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, type Group } from 'three'
import { Effects } from '../effects/Effects.tsx'
import { Landscape } from '../environment/Landscape.tsx'
import { inspectFrom } from '../game/launchOptions.ts'
import { TrackSurfaces } from '../track/TrackSurfaces.tsx'
import { poseAt, ROUTE } from '../track/route.ts'

const SPEED = 45
const JUMP = 250

/**
 * A free camera that follows the road, for looking at the landscape without
 * racing. W and S move along the circuit, A and D across it, E and Q up and
 * down. Shift goes faster, Page Up and Page Down jump, and dragging looks around.
 */
export function InspectScene() {
  const focus = useRef<Group>(null)
  const canvas = useThree((state) => state.gl.domElement)
  const keys = useRef(new Set<string>())
  const view = useRef({ ...inspectFrom })

  useEffect(() => {
    const held = new Set<string>()
    keys.current = held
    const down = (event: KeyboardEvent) => {
      held.add(event.code)
      if (event.code === 'PageUp') view.current.distance += JUMP
      if (event.code === 'PageDown') view.current.distance -= JUMP
    }
    const up = (event: KeyboardEvent) => held.delete(event.code)
    const drag = (event: PointerEvent) => {
      if (event.buttons === 0) return
      view.current.turn += event.movementX * 0.004
      view.current.tilt = MathUtils.clamp(view.current.tilt + event.movementY * 0.004, -1.5, 1.5)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    canvas.addEventListener('pointermove', drag)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      canvas.removeEventListener('pointermove', drag)
    }
  }, [canvas])

  useFrame(({ camera }, delta) => {
    const v = view.current
    const axis = (plus: string, minus: string) =>
      Number(keys.current.has(plus)) - Number(keys.current.has(minus))
    const step = SPEED * delta * (keys.current.has('ShiftLeft') ? 5 : 1)
    v.distance = MathUtils.euclideanModulo(v.distance + axis('KeyW', 'KeyS') * step, ROUTE.length)
    v.offset += axis('KeyD', 'KeyA') * step * 0.5
    v.height = Math.max(0.5, v.height + axis('KeyE', 'KeyQ') * step * 0.5)
    const pose = poseAt(v.distance, v.offset)
    camera.position.set(pose.x, pose.y + v.height, pose.z)
    camera.rotation.set(v.tilt, pose.heading + v.turn, 0, 'YXZ')
    focus.current?.position.copy(camera.position)
  }, -20)

  return (
    <>
      <group ref={focus} />
      <TrackSurfaces />
      <Landscape targetRef={focus} />
      <Effects landscape />
    </>
  )
}
