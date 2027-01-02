import { useMemo, type RefObject } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RENDERING } from '../../config/rendering.ts'
import { useDisposal } from '../../environment/useDisposal.ts'
import { settings } from '../../game/settings.ts'
import type { VehicleTelemetry } from '../telemetry.ts'
import type { VehicleSetup } from '../vehicleConfig.ts'
import { VehicleRig } from './VehicleRig.ts'
import { DEFAULT_SWITCHES, type LampSwitches, type VehicleVisual } from './vehicleVisual.ts'

interface VehicleModelProps {
  setup: VehicleSetup
  visual: VehicleVisual
  telemetryRef: RefObject<VehicleTelemetry>
  /** Headlights and indicators. Without it the headlights are on. */
  switchesRef?: RefObject<LampSwitches>
}

const place = new Vector3()

/** Draws any car. Its origin is on the ground midway between the axles, and it faces -Z. Suspends while loading. */
export function VehicleModel({ setup, visual, telemetryRef, switchesRef }: VehicleModelProps) {
  const { scene } = useLoader(GLTFLoader, import.meta.env.BASE_URL + visual.model)
  const limits = RENDERING.vehicleDetail[settings.use((value) => value.scenery)]
  const rig = useMemo(() => new VehicleRig(scene, setup, visual), [scene, setup, visual])
  useDisposal(rig)

  // After the physics, which runs at a negative priority, and before drawing.
  useFrame(({ camera }, delta) => {
    rig.chooseLevel(rig.root.getWorldPosition(place).distanceTo(camera.position), limits)
    rig.update(telemetryRef.current, switchesRef?.current ?? DEFAULT_SWITCHES, delta)
  })

  return <primitive object={rig.root} />
}
