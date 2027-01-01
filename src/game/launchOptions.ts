const options = new URLSearchParams(window.location.search)
const scene = options.get('scene')

/** Opens the flat handling track, without the race or its interface. */
export const isTestScene = scene === 'test'

/** Opens a free camera over the circuit, for looking at the landscape. */
export const isInspectScene = scene === 'inspect'

const numberOption = (name: string, fallback: number) => {
  const value = Number.parseFloat(options.get(name) ?? '')
  return Number.isFinite(value) ? value : fallback
}

/** Where the free camera begins: metres from the start line and above the road, and angles in degrees. */
export const inspectFrom = {
  distance: numberOption('at', 0),
  offset: numberOption('offset', 0),
  height: numberOption('height', 2.2),
  turn: (numberOption('turn', 0) * Math.PI) / 180,
  tilt: (numberOption('tilt', -2) * Math.PI) / 180,
}

/** Shows frame rate, draw calls and memory. */
export const showStats = options.has('stats')
