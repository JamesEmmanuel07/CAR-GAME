import { useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { Mesh, PMREMGenerator, Scene, SphereGeometry, type WebGLRenderer } from 'three'
import { showInReflections } from '../../effects/shared.ts'
import { worldUniforms } from '../materials/worldShading.ts'
import { useDisposal } from '../useDisposal.ts'
import { useWorld } from '../useWorld.ts'
import { installAtmosphere } from './atmosphere.ts'
import { createSkyMaterial } from './skyMaterial.ts'

installAtmosphere()

/** The sky as a light source for everything in the scene. */
function photographSky(renderer: WebGLRenderer) {
  const generator = new PMREMGenerator(renderer)
  const geometry = new SphereGeometry(1, 32, 24)
  const material = createSkyMaterial(worldUniforms.noiseMap.value!, true)
  const surroundings = new Scene()
  surroundings.add(new Mesh(geometry, material))
  const environment = generator.fromScene(surroundings, 0, 0.1, 10)
  geometry.dispose()
  material.dispose()
  generator.dispose()
  return environment
}

/** The visible sky, the haze, and the light that the sky casts on everything. */
export function Sky() {
  useWorld()
  const gl = useThree((state) => state.gl)
  const geometry = useMemo(() => new SphereGeometry(1, 32, 24), [])
  const material = useMemo(() => createSkyMaterial(worldUniforms.noiseMap.value!), [])

  const light = useMemo(() => photographSky(gl), [gl])
  useDisposal(geometry)
  useDisposal(material)
  useDisposal(light)

  return (
    <>
      <primitive object={light.texture} attach="environment" />
      {/* Only switches fog on. Its colour and density come from atmosphere.ts. */}
      <fog attach="fog" args={['#b9a58c', 1, 10000]} />
      {/* Drawn last, where nothing else covers it. */}
      <mesh
        geometry={geometry}
        material={material}
        frustumCulled={false}
        renderOrder={10}
        onUpdate={(mesh) => showInReflections(mesh)}
      />
    </>
  )
}
