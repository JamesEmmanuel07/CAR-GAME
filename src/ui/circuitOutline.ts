import { ROUTE } from '../track/route.ts'

const STEP = 8
const MARGIN = 120

const indices = Array.from({ length: Math.ceil(ROUTE.samples / STEP) }, (_, i) => i * STEP)
const minX = Math.min(...ROUTE.x) - MARGIN
const minZ = Math.min(...ROUTE.z) - MARGIN
const width = Math.max(...ROUTE.x) + MARGIN - minX
const height = Math.max(...ROUTE.z) + MARGIN - minZ

/** The circuit seen from above, for SVG. North is up. */
export const CIRCUIT_OUTLINE = {
  viewBox: `${minX} ${minZ} ${width} ${height}`,
  path: `M${indices.map((i) => `${ROUTE.x[i].toFixed(0)} ${ROUTE.z[i].toFixed(0)}`).join('L')}Z`,
}
