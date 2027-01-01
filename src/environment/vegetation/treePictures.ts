import {
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  DoubleSide,
  WebGLRenderTarget,
  type DataArrayTexture,
  type Texture,
  type WebGLRenderer,
} from 'three'
import { SURFACE } from '../materials/surfaceTextures.ts'
import { TREE_KINDS } from './placement.ts'
import { buildTree, TREE_CARD_WIDTH } from './plantModels.ts'

const PICTURE = { width: 256, height: 512 }

/** Photographs the near model of every tree from two sides, for the cards that stand in for it. */
export function takeTreePictures(
  renderer: WebGLRenderer,
  foliage: Texture,
  surfaceColor: DataArrayTexture,
) {
  const target = new WebGLRenderTarget(PICTURE.width * TREE_KINDS.length, PICTURE.height * 2, {
    samples: 4,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    anisotropy: 4,
  })
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { upsideDown: { value: false }, map: { value: foliage }, surfaceColor: { value: surfaceColor } },
    vertexShader: /* glsl */ `
      uniform bool upsideDown;
      attribute vec3 plant;
      varying vec2 vUv;
      varying vec3 vPlant;
      varying float vHeight;
      void main() {
        vUv = uv;
        vPlant = plant;
        vHeight = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        if (upsideDown) gl_Position.y = -gl_Position.y;
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2D map;
      uniform sampler2DArray surfaceColor;
      varying vec2 vUv;
      varying vec3 vPlant;
      varying float vHeight;
      void main() {
        vec4 leaf = texture2D(map, vUv);
        vec3 bark = texture(surfaceColor, vec3(vUv.x, vHeight * 5.0, ${SURFACE.bark}.0)).rgb;
        vec4 color = vPlant.z > 0.5 ? vec4(bark, 1.0) : leaf;
        if (color.a < 0.35) discard;
        gl_FragColor = vec4(sqrt(color.rgb * mix(0.4, 1.0, vPlant.x)), 1.0);
      }`,
  })
  const camera = new OrthographicCamera(-TREE_CARD_WIDTH / 2, TREE_CARD_WIDTH / 2, 1, 0, -2, 2)
  const before = {
    target: renderer.getRenderTarget(),
    color: renderer.getClearColor(new Color()),
    alpha: renderer.getClearAlpha(),
    autoClear: renderer.autoClear,
  }
  renderer.setRenderTarget(target)
  renderer.autoClear = false
  // Empty areas keep the average colour of needles, so edges do not turn dark.
  renderer.setClearColor(new Color(0.2, 0.22, 0.13), 0)
  renderer.clear()
  TREE_KINDS.forEach((kind, column) => {
    const geometry = buildTree(kind, 0)
    const mesh = new Mesh(geometry, material)
    const scene = new Scene()
    scene.add(mesh)
    for (let row = 0; row < 2; row++) {
      mesh.rotation.y = row * 1.9
      // The pictures meet at the tree tops, so that no trunk shows up above a neighbouring picture.
      material.uniforms.upsideDown.value = row === 1
      target.viewport.set(column * PICTURE.width, row * PICTURE.height, PICTURE.width, PICTURE.height)
      target.scissor.copy(target.viewport)
      target.scissorTest = true
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    }
    geometry.dispose()
  })
  target.scissorTest = false
  material.dispose()
  renderer.setRenderTarget(before.target)
  renderer.setClearColor(before.color, before.alpha)
  renderer.autoClear = before.autoClear
  return target
}
