import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, type Group } from 'three'
import { Landscape } from '../environment/Landscape.tsx'
import { VehicleShading } from '../environment/lighting/VehicleShading.tsx'
import { Effects } from '../effects/Effects.tsx'
import { carViewFrom } from '../game/launchOptions.ts'
import { poseAt } from '../track/route.ts'
import { TrackSurfaces } from '../track/TrackSurfaces.tsx'
import { PLAYER_CAR, PLAYER_CAR_VISUAL } from '../vehicle/playerCar.ts'
import { createTelemetry } from '../vehicle/telemetry.ts'
import { VehicleModel } from '../vehicle/visual/VehicleModel.tsx'
import { DEFAULT_SWITCHES, type LampSwitches } from '../vehicle/visual/vehicleVisual.ts'

/**
 * The car on its own, parked on the circuit, for looking at the model. Drag to
 * look around and scroll to move closer. W rolls the wheels, A and D steer, B
 * brakes, R selects reverse, Q and E indicate, L switches the headlights and C
 * looks from the driver's seat.
 */
export function VehicleScene() {
  const car = useRef<Group>(null)
  const canvas = useThree((state) => state.gl.domElement)
  const keys = useRef(new Set<string>())
  const view = useRef({ ...carViewFrom })
  const telemetry = useRef({ ...createTelemetry(), groundedWheels: 4 })
  const switches = useRef<LampSwitches>({ ...DEFAULT_SWITCHES })
  const pose = poseAt(carViewFrom.place)

  useEffect(() => {
    const held = new Set<string>()
    keys.current = held
    const down = (event: KeyboardEvent) => {
      if (event.repeat) return
      held.add(event.code)
      const s = switches.current
      if (event.code === 'KeyQ') s.left = !s.left
      if (event.code === 'KeyE') s.right = !s.right
      if (event.code === 'KeyL') s.headlights = !s.headlights
      if (event.code === 'KeyC') view.current.inside = !view.current.inside
    }
    const up = (event: KeyboardEvent) => held.delete(event.code)
    const drag = (event: PointerEvent) => {
      if (event.buttons === 0) return
      view.current.turn -= event.movementX * 0.006
      view.current.tilt = MathUtils.clamp(view.current.tilt + event.movementY * 0.005, -0.1, 1.5)
    }
    const zoom = (event: WheelEvent) => {
      view.current.distance = MathUtils.clamp(view.current.distance * Math.exp(event.deltaY * 0.001), 1.5, 120)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    canvas.addEventListener('pointermove', drag)
    canvas.addEventListener('wheel', zoom, { passive: true })
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      canvas.removeEventListener('pointermove', drag)
      canvas.removeEventListener('wheel', zoom)
    }
  }, [canvas])

  useFrame(({ camera }, delta) => {
    const held = (key: string) => keys.current.has(key)
    const t = telemetry.current
    const { maxAngle } = PLAYER_CAR.spec.steering
    t.steerAngle = MathUtils.damp(t.steerAngle, (Number(held('KeyA')) - Number(held('KeyD'))) * maxAngle, 6, delta)
    t.wheelAngle += Number(held('KeyW')) * 6 * delta
    t.braking = held('KeyB')
    t.gear = held('KeyR') ? -1 : 1

    const { turn, tilt, distance, inside, aimHeight } = view.current
    const heading = pose.heading + turn
    if (inside) {
      const [x, y, z] = PLAYER_CAR_VISUAL.interior.driverEye
      const cos = Math.cos(pose.heading)
      const sin = Math.sin(pose.heading)
      camera.position.set(pose.x + x * cos + z * sin, pose.y + y, pose.z - x * sin + z * cos)
      camera.rotation.set(-0.12, pose.heading, 0, 'YXZ')
    } else {
      // Starts behind the car, like the chase camera. Half a turn shows the front.
      const flat = Math.cos(tilt) * distance
      camera.position.set(
        pose.x + Math.sin(heading) * flat,
        pose.y + aimHeight + Math.sin(tilt) * distance,
        pose.z + Math.cos(heading) * flat,
      )
      camera.lookAt(pose.x, pose.y + aimHeight, pose.z)
    }
    const near = inside ? 0.05 : 0.5
    if (camera.near !== near) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
  }, -20)

  return (
    <>
      <group ref={car} position={[pose.x, pose.y, pose.z]} rotation={[0, pose.heading, 0]}>
        <VehicleModel
          setup={PLAYER_CAR}
          visual={PLAYER_CAR_VISUAL}
          telemetryRef={telemetry}
          switchesRef={switches}
        />
      </group>
      <VehicleShading targetRef={car} />
      <TrackSurfaces />
      <Landscape targetRef={car} />
      <Effects
        landscape
        car={{ objectRef: car, telemetryRef: telemetry, setup: PLAYER_CAR, visual: PLAYER_CAR_VISUAL }}
      />
    </>
  )
}
