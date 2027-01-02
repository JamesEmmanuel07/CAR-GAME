const options = new URLSearchParams(window.location.search)
const scene = options.get('scene')

/** Opens the flat handling track, without the race or its interface. */
export const isTestScene = scene === 'test'

/** Opens a free camera over the circuit, for looking at the landscape. */
export const isInspectScene = scene === 'inspect'

/** Opens the car on its own, for looking at the model. */
export const isVehicleScene = scene === 'car'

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

/** Where the car viewer begins: degrees around the car from behind it and above it, and metres from it. */
export const carViewFrom = {
  turn: (numberOption('turn', 150) * Math.PI) / 180,
  tilt: (numberOption('tilt', 8) * Math.PI) / 180,
  distance: numberOption('distance', 6),
  aimHeight: numberOption('aim', 0.6),
  /** Metres from the start line. */
  place: numberOption('at', 30),
  inside: options.has('inside'),
}

/** Shows frame rate, draw calls and memory. */
export const showStats = options.has('stats')
