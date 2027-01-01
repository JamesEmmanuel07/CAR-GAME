import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { ROAD } from './routeDefinition.ts'

const WIDTH = 512
const HEIGHT = 512

/** Asphalt with edge lines and a dashed centre line. The lines cost nothing extra to draw. */
export function createRoadTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')!
  context.fillStyle = '#3c3d40'
  context.fillRect(0, 0, WIDTH, HEIGHT)

  // Fixed-seed speckle, so the surface looks the same on every visit.
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 14000; i++) {
    const shade = 40 + random() * 50
    context.fillStyle = `rgba(${shade},${shade},${shade + 2},0.35)`
    context.fillRect(random() * WIDTH, random() * HEIGHT, 1 + random() * 2, 1 + random() * 2)
  }

  const perMetre = WIDTH / (ROAD.halfWidth * 2)
  context.fillStyle = '#dcdad2'
  context.fillRect(0.3 * perMetre, 0, 0.2 * perMetre, HEIGHT)
  context.fillRect(WIDTH - 0.5 * perMetre, 0, 0.2 * perMetre, HEIGHT)
  context.fillRect(WIDTH / 2 - 0.08 * perMetre, 0, 0.16 * perMetre, HEIGHT * 0.33)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.anisotropy = 8
  return texture
}
