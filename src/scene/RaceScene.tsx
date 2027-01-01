import { useRef, useState } from 'react'
import { Physics, type RapierRigidBody } from '@react-three/rapier'
import type { Group } from 'three'
import { ChaseCamera } from '../camera/ChaseCamera.tsx'
import { MenuCamera } from '../camera/MenuCamera.tsx'
import { PHYSICS } from '../config/physics.ts'
import { Landscape } from '../environment/Landscape.tsx'
import { VehicleShading } from '../environment/lighting/VehicleShading.tsx'
import { game } from '../game/gameState.ts'
import { RaceDirector } from '../race/RaceDirector.tsx'
import { RaceSession } from '../race/RaceSession.ts'
import { Circuit } from '../track/Circuit.tsx'
import { PLAYER_CAR } from '../vehicle/playerCar.ts'
import { createTelemetry, type VehicleTelemetry } from '../vehicle/telemetry.ts'
import { Vehicle } from '../vehicle/Vehicle.tsx'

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
      <VehicleShading targetRef={carRef} />
      <Landscape targetRef={carRef} />
      {inMenu ? (
        <MenuCamera targetRef={carRef} />
      ) : (
        <ChaseCamera targetRef={carRef} telemetryRef={telemetryRef} />
      )}
    </>
  )
}
