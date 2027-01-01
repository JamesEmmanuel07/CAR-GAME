import { use } from 'react'
import { RENDERING } from '../config/rendering.ts'
import { settings } from '../game/settings.ts'
import { loadWorld } from './world.ts'

/** The landscape. Suspends until it has been built. */
export const useWorld = () => use(loadWorld())

/** The current scenery setting's values. */
export const useScenery = () => RENDERING.scenery[settings.use((value) => value.scenery)]
