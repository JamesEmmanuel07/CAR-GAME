import { useRef, useState } from 'react'
import { Physics, type RapierRigidBody } from '@react-three/rapier'
import type { Group } from 'three'
import { ChaseCamera } from '../camera/ChaseCamera.tsx'
import { MenuCamera } from '../camera/MenuCamera.tsx'
import { PHYSICS } from '../config/physics.ts'
import { RENDERING } from '../config/rendering.ts'
import { game } from '../game/gameState.ts'
import { RaceDirector } from '../race/RaceDirector.tsx'
import { RaceSession } from '../race/RaceSession.ts'
import { Circuit } from '../track/Circuit.tsx'
import { PLAYER_CAR } from '../vehicle/playerCar.ts'
import { createTelemetry, type VehicleTelemetry } from '../vehicle/telemetry.ts'
import { Vehicle } from '../vehicle/Vehicle.tsx'
import { Sun } from './Sun.tsx'

/** The time trial: one car on the full circuit. */
export function RaceScene() {
  const carRef = useRef<Group>(null)
  const bodyRef = useRef<RapierRigidBody>(null)
  const telemetryRef = useRef<VehicleTelemetry>(createTelemetry())
  const [session] = useState(() => new RaceSession())
  const paused = game.use((state) => state.phase === 'paused')
  const inMenu = game.use((state) => state.phase === 'menu')

  return (
    <>
      <fog attach="fog" args={[RENDERING.skyColor, 250, 2200]} />
      <hemisphereLight args={['#ffffff', '#55604a', 1.2]} />
      <Physics
        gravity={PHYSICS.gravity}
        timeStep={PHYSICS.timeStep}
        updatePriority={PHYSICS.updatePriority}
        paused={paused}
      >
        <Circuit />
        <Vehicle
          setup={PLAYER_CAR}
          bodyRef={bodyRef}
          objectRef={carRef}
          telemetryRef={telemetryRef}
          takePlacement={() => session.takePlacement()}
          readInput={(input) => session.readInput(input)}
          getSurface={() => session.surface}
        />
        <RaceDirector session={session} carBodyRef={bodyRef} telemetryRef={telemetryRef} />
      </Physics>
      {/* Plain ground until the terrain milestone. */}
      <mesh rotation-x={-Math.PI / 2} position-y={12}>
        <planeGeometry args={[9000, 9000]} />
        <meshStandardMaterial color="#56643c" />
      </mesh>
      <Sun targetRef={carRef} />
      {inMenu ? (
        <MenuCamera targetRef={carRef} />
      ) : (
        <ChaseCamera targetRef={carRef} telemetryRef={telemetryRef} />
      )}
    </>
  )
}
