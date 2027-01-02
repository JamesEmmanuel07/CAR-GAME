import {
  BufferAttribute,
  BufferGeometry,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type IUniform,
  type RenderTargetOptions,
  type WebGLRenderer,
} from 'three'

const triangle = new BufferGeometry()
triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

/** A shader run once for every pixel of a target. */
export class ScreenPass {
  readonly material: ShaderMaterial
  private readonly scene = new Scene()

  constructor(
    fragmentShader: string,
    uniforms: Record<string, IUniform>,
    defines: Record<string, number | string> = {},
  ) {
    this.material = new ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv;\n${fragmentShader}`,
      uniforms,
      defines,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      toneMapped: false,
    })
    const mesh = new Mesh(triangle, this.material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
    this.scene.matrixWorldAutoUpdate = false
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null) {
    renderer.setRenderTarget(target)
    renderer.render(this.scene, camera)
  }

  dispose() {
    this.material.dispose()
  }
}

/** A target that can hold light brighter than white. */
export const lightTarget = (options: RenderTargetOptions = {}) =>
  new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
    ...options,
  })

/** Turns the depth buffer back into distances and positions as seen from the camera. */
export const DEPTH_TOOLS = /* glsl */ `
#define PI 3.14159265
uniform sampler2D depthMap;
/** near * far, far, far - near */
uniform vec3 depthRange;
/** Half the width and height of the view at a distance of one metre. */
uniform vec2 viewScale;
float toDistance(float depth) { return depthRange.x / (depthRange.y - depth * depthRange.z); }
float distanceAt(vec2 uv) { return toDistance(texture2D(depthMap, uv).r); }
vec3 viewPosition(vec2 uv, float away) { return vec3((uv * 2.0 - 1.0) * viewScale * away, -away); }
/** A different value for every pixel, spread evenly among neighbours. */
float pixelNoise(vec2 pixel) { return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))); }
`
