import type { RefObject } from 'react'
import type { Group } from 'three'
import { Lake } from './Lake.tsx'
import { Sky } from './lighting/Sky.tsx'
import { EyeAdaptation, SunLight } from './lighting/SunLight.tsx'
import { Terrain } from './Terrain.tsx'
import { Vegetation } from './Vegetation.tsx'

/** Everything around the circuit. `targetRef` is what the shadows follow. */
export function Landscape({ targetRef }: { targetRef: RefObject<Group | null> }) {
  return (
    <>
      <Sky />
      <SunLight targetRef={targetRef} />
      <EyeAdaptation />
      <Terrain />
      <Lake />
      <Vegetation />
    </>
  )
}
