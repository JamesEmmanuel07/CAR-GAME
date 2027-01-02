import {
  Color,
  DepthTexture,
  Matrix4,
  Scene,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { EFFECTS } from '../config/rendering.ts'
import { SUN } from '../environment/environmentConfig.ts'
import { NO_MIRROR, worldUniforms } from '../environment/materials/worldShading.ts'
import type { Settings } from '../game/settings.ts'
import type { VehicleTelemetry } from '../vehicle/telemetry.ts'
import type { VehicleSetup } from '../vehicle/vehicleConfig.ts'
import { lightTarget, ScreenPass } from './passes.ts'
import { Reflections } from './Reflections.ts'
import { AMBIENT_OCCLUSION, OCCLUSION_BLUR } from './shaders/ambientOcclusion.ts'
import { BLOOM_DOWN, BLOOM_START, BLOOM_UP } from './shaders/bloom.ts'
import { COMBINE } from './shaders/combine.ts'
import { FINISH } from './shaders/finish.ts'
import { VOLUMETRIC_LIGHT } from './shaders/volumetric.ts'
import { sceneParts } from './shared.ts'

/** The car as motion blur needs it. */
export interface MovingCar {
  setup: VehicleSetup
  telemetry: VehicleTelemetry
}

/** Something drawn softly over the scene at reduced size: smoke and dust. */
export interface SoftLayer {
  scene: Scene
  readonly active: boolean
  setSize(width: number, height: number): void
}

const BLOOM_LEVELS = 4
/** The shutter stays open this long, so blur follows speed and not frame rate. Seconds. */
const SHUTTER = 0.011
const MSAA_SAMPLES = 4

/**
 * Draws a frame: reflections, the scene into a picture that can hold bright
 * light, then the effects that work on that picture. Parts that are switched
 * off are not created, so they cost neither time nor memory.
 */
export class RenderPipeline {
  /** Uniforms about the current picture, shared with everything that reads its depth. */
  readonly view = {
    depthMap: { value: null as Texture | null },
    depthRange: { value: new Vector3() },
    viewScale: { value: new Vector2() },
    shadowMap: { value: null as Texture | null },
    shadowMatrix: { value: new Matrix4() },
  }
  private readonly settings: Settings
  private readonly size = new Vector2()
  private readonly main: WebGLRenderTarget
  private readonly joined: WebGLRenderTarget
  private readonly occlusion: [WebGLRenderTarget, WebGLRenderTarget] | null = null
  private readonly haze: WebGLRenderTarget | null = null
  private readonly soft: WebGLRenderTarget | null = null
  private readonly bloom: WebGLRenderTarget[] = []
  private readonly reflections: Reflections | null = null
  private readonly occlusionPass: ScreenPass | null = null
  private readonly blurPass: ScreenPass | null = null
  private readonly hazePass: ScreenPass | null = null
  private readonly bloomPasses: { start: ScreenPass; down: ScreenPass; up: ScreenPass } | null = null
  private readonly combinePass: ScreenPass
  private readonly finishPass: ScreenPass
  private readonly moving: boolean

  private readonly cameraWorld = { value: new Matrix4() }
  private readonly previousView = { value: new Matrix4() }
  private readonly carInverse = { value: new Matrix4() }
  private readonly carPrevious = { value: new Matrix4() }
  private readonly carLast = new Matrix4()
  private readonly cameraLast = new Vector3()
  private readonly sunInView = { value: new Vector3() }
  private readonly wheels = { value: Array.from({ length: 4 }, () => new Vector4()) }
  private readonly place = new Vector3()
  private readonly picture = new Vector2()
  private readonly clearColor = new Color()
  private wheelAngle = 0
  private settled = false

  constructor(settings: Settings, landscape: boolean) {
    this.settings = settings
    const { view } = this
    this.main = lightTarget({ depthBuffer: true, samples: settings.antialiasing === 'msaa' ? MSAA_SAMPLES : 0 })
    this.main.depthTexture = new DepthTexture(1, 1, UnsignedIntType)
    this.joined = lightTarget()
    view.depthMap.value = this.main.depthTexture
    const depth = { depthMap: view.depthMap, depthRange: view.depthRange, viewScale: view.viewScale }

    if (settings.ambientOcclusion !== 'off') {
      const { directions, steps } = EFFECTS.ambientOcclusion[settings.ambientOcclusion]
      this.occlusion = [lightTarget(), lightTarget()]
      this.occlusionPass = new ScreenPass(
        AMBIENT_OCCLUSION,
        { ...depth, texel: { value: new Vector2() }, sunDirection: this.sunInView, projection: { value: new Matrix4() } },
        { DIRECTIONS: directions, STEPS: steps },
      )
      this.blurPass = new ScreenPass(OCCLUSION_BLUR, { source: { value: null }, stride: { value: new Vector2() } })
    }
    if (settings.volumetricLight !== 'off' && landscape) {
      const { steps, reach } = EFFECTS.volumetricLight[settings.volumetricLight]
      this.haze = lightTarget()
      this.hazePass = new ScreenPass(
        VOLUMETRIC_LIGHT,
        {
          ...depth, ...worldUniforms,
          shadowMap: view.shadowMap, shadowMatrix: view.shadowMatrix, cameraWorld: this.cameraWorld,
          sunDirection: { value: new Vector3(...SUN.direction) },
          sunColor: { value: new Vector3(...SUN.color).multiplyScalar(SUN.intensity) },
          reach: { value: reach }, ground: { value: 0 },
        },
        { STEPS: steps },
      )
    }
    if (settings.particles !== 'off') this.soft = lightTarget()
    if (settings.reflections !== 'off' && landscape) this.reflections = new Reflections(EFFECTS.reflections[settings.reflections])
    if (settings.bloom === 'on') {
      for (let i = 0; i < BLOOM_LEVELS * 2 - 1; i++) this.bloom.push(lightTarget())
      const uniforms = () => ({ source: { value: null }, larger: { value: null }, texel: { value: new Vector2() } })
      this.bloomPasses = {
        start: new ScreenPass(BLOOM_START, uniforms()),
        down: new ScreenPass(BLOOM_DOWN, uniforms()),
        up: new ScreenPass(BLOOM_UP, uniforms()),
      }
    }

    this.moving = settings.motionBlur !== 'off'
    this.combinePass = new ScreenPass(
      COMBINE,
      {
        ...depth, cameraWorld: this.cameraWorld, carInverse: this.carInverse,
        sceneMap: { value: this.main.texture },
        occlusionMap: { value: this.occlusion?.[0].texture ?? null }, occlusionSize: { value: new Vector2() },
        volumetricMap: { value: this.haze?.texture ?? null }, volumetricSize: { value: new Vector2() },
        particleMap: { value: null },
        carMiddle: { value: new Vector3() }, carHalf: { value: new Vector3() },
      },
      {
        ...(this.occlusion && { OCCLUSION: '' }), ...(this.haze && { VOLUMETRIC: '' }),
        ...(this.soft && { PARTICLES: '' }), ...(this.moving && { MOTION: '' }),
      },
    )
    this.finishPass = new ScreenPass(
      FINISH,
      {
        ...depth, cameraWorld: this.cameraWorld, previousView: this.previousView,
        carInverse: this.carInverse, carPrevious: this.carPrevious,
        source: { value: this.joined.texture }, bloomMap: { value: null },
        texel: { value: new Vector2() }, exposure: { value: 1 },
        wheels: this.wheels, wheelSize: { value: new Vector2() }, wheelTurn: { value: 0 }, shutter: { value: 0 },
      },
      {
        ...(this.bloomPasses && { BLOOM: '' }), ...(settings.colourGrading === 'on' && { GRADING: '' }),
        ...(settings.antialiasing === 'fxaa' && { FXAA: '' }),
        ...(settings.motionBlur !== 'off' && { MOTION: '', SAMPLES: EFFECTS.motionBlur[settings.motionBlur].samples }),
      },
    )
    worldUniforms.leafLight.value = settings.leafLight === 'on' ? 1 : 0
  }

  private resize(width: number, height: number, layer: SoftLayer | null) {
    if (this.size.x === width && this.size.y === height) return
    this.size.set(width, height)
    const scaled = (target: WebGLRenderTarget, scale: number) =>
      target.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
    const { settings } = this
    this.main.setSize(width, height)
    this.joined.setSize(width, height)
    if (this.occlusion && settings.ambientOcclusion !== 'off') {
      for (const target of this.occlusion) scaled(target, EFFECTS.ambientOcclusion[settings.ambientOcclusion].scale)
      const { width: w, height: h } = this.occlusion[0]
      this.occlusionPass!.material.uniforms.texel.value.set(1 / w, 1 / h)
      this.combinePass.material.uniforms.occlusionSize.value.set(w, h)
    }
    if (this.haze && settings.volumetricLight !== 'off') {
      scaled(this.haze, EFFECTS.volumetricLight[settings.volumetricLight].scale)
      this.combinePass.material.uniforms.volumetricSize.value.set(this.haze.width, this.haze.height)
    }
    if (this.soft && settings.particles !== 'off') {
      scaled(this.soft, EFFECTS.particles[settings.particles].scale)
      layer?.setSize(this.soft.width, this.soft.height)
    }
    this.bloom.forEach((target, i) => scaled(target, 0.25 / 2 ** (i < BLOOM_LEVELS ? i : i - BLOOM_LEVELS)))
    this.reflections?.setSize(width, height)
    this.finishPass.material.uniforms.texel.value.set(1 / width, 1 / height)
  }

  render(
    renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, car: MovingCar | null, layer: SoftLayer | null, delta: number,
  ) {
    renderer.getDrawingBufferSize(this.picture)
    this.resize(this.picture.x, this.picture.y, layer)
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    this.look(camera, car, delta)

    this.reflections?.render(renderer, scene, camera)
    renderer.setRenderTarget(this.main)
    renderer.clear()
    renderer.render(scene, camera)
    this.findShadows()

    if (this.occlusion) this.occlude(renderer, camera)
    if (this.hazePass) {
      this.hazePass.material.uniforms.ground.value = (sceneParts.car ?? camera).getWorldPosition(this.place).y - (sceneParts.car ? 0 : 2)
      this.hazePass.render(renderer, this.haze)
    }
    const combine = this.combinePass.material.uniforms
    if (this.soft) {
      const shown = layer?.active ?? false
      if (layer && shown) this.drawSoft(renderer, layer, camera)
      combine.particleMap.value = shown ? this.soft.texture : NO_MIRROR
    }
    this.combinePass.render(renderer, this.joined)
    if (this.bloomPasses) this.glow(renderer)
    this.finishPass.material.uniforms.exposure.value = renderer.toneMappingExposure
    this.finishPass.render(renderer, null)
    this.remember(camera)
  }

  /** Works out where the camera and car were a frame ago. */
  private look(camera: PerspectiveCamera, car: MovingCar | null, delta: number) {
    const { near, far, projectionMatrix } = camera
    this.view.depthRange.value.set(near * far, far, far - near)
    this.view.viewScale.value.set(1 / projectionMatrix.elements[0], 1 / projectionMatrix.elements[5])
    this.cameraWorld.value.copy(camera.matrixWorld)
    const { sun, car: group } = sceneParts
    if (sun) {
      this.sunInView.value.copy(sun.position).sub(sun.target.position).transformDirection(camera.matrixWorldInverse)
    } else this.sunInView.value.set(0, 0, 0)
    if (!this.moving) return

    const finish = this.finishPass.material.uniforms
    const combine = this.combinePass.material.uniforms
    if (group && car) {
      const { setup, telemetry } = car
      const { width, length, height } = setup.spec.dimensions
      const { radius, width: tyre } = setup.spec.tyres
      // The box reaches around the mirrors, and begins just above the road.
      combine.carHalf.value.set(width / 2 + 0.14, height / 2 + 0.02, length / 2 + 0.06)
      combine.carMiddle.value.set(0, height / 2 + 0.05, 0)
      this.carInverse.value.copy(group.matrixWorld).invert()
      this.carPrevious.value.copy(this.settled ? this.carLast : group.matrixWorld)
      this.carLast.copy(group.matrixWorld)
      setup.wheels.forEach((wheel, i) => this.wheels.value[i].set(wheel.x, radius + telemetry.wheelOffsets[i], wheel.z, 0))
      finish.wheelSize.value.set(radius + 0.01, tyre.rear / 2 + 0.04)
      finish.wheelTurn.value = Math.min(Math.max(telemetry.wheelAngle - this.wheelAngle, -2), 2)
      this.wheelAngle = telemetry.wheelAngle
    } else combine.carHalf.value.set(-1, -1, -1)

    // A camera that jumps has not travelled, so that frame stays sharp.
    const jumped = this.cameraLast.distanceTo(camera.position) > Math.max(6, 130 * delta)
    finish.shutter.value = this.settled && !jumped ? Math.min(SHUTTER / Math.max(delta, 1 / 240), 1) : 0
  }

  private remember(camera: PerspectiveCamera) {
    this.previousView.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.cameraLast.copy(camera.position)
    this.settled = true
  }

  /** The sun's shadow map exists only once the scene has been drawn. */
  private findShadows() {
    const shadow = sceneParts.sun?.castShadow ? sceneParts.sun.shadow : null
    this.view.shadowMap.value = shadow?.map?.depthTexture ?? null
    if (shadow) this.view.shadowMatrix.value.copy(shadow.matrix)
  }

  private occlude(renderer: WebGLRenderer, camera: PerspectiveCamera) {
    const [first, second] = this.occlusion!
    const { uniforms } = this.occlusionPass!.material
    uniforms.projection.value.copy(camera.projectionMatrix)
    this.occlusionPass!.render(renderer, first)
    const blur = this.blurPass!
    blur.material.uniforms.source.value = first.texture
    blur.material.uniforms.stride.value.set(1 / first.width, 0)
    blur.render(renderer, second)
    blur.material.uniforms.source.value = second.texture
    blur.material.uniforms.stride.value.set(0, 1 / first.height)
    blur.render(renderer, first)
  }

  private drawSoft(renderer: WebGLRenderer, layer: SoftLayer, camera: PerspectiveCamera) {
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(this.clearColor)
    renderer.setClearColor(0x000000, 0)
    renderer.setRenderTarget(this.soft)
    renderer.clear()
    renderer.render(layer.scene, camera)
    renderer.setClearColor(this.clearColor, alpha)
  }

  private glow(renderer: WebGLRenderer) {
    const { start, down, up } = this.bloomPasses!
    const draw = (pass: ScreenPass, source: WebGLRenderTarget, target: WebGLRenderTarget, larger?: WebGLRenderTarget) => {
      const { uniforms } = pass.material
      uniforms.source.value = source.texture
      uniforms.larger.value = larger?.texture ?? null
      uniforms.texel.value.set(1 / source.width, 1 / source.height)
      pass.render(renderer, target)
    }
    const { bloom } = this
    draw(start, this.joined, bloom[0])
    for (let i = 1; i < BLOOM_LEVELS; i++) draw(down, bloom[i - 1], bloom[i])
    let from = bloom[BLOOM_LEVELS - 1]
    for (let i = BLOOM_LEVELS - 2; i >= 0; i--) {
      draw(up, from, bloom[BLOOM_LEVELS + i], bloom[i])
      from = bloom[BLOOM_LEVELS + i]
    }
    this.finishPass.material.uniforms.bloomMap.value = from.texture
  }

  /** Memory of all the pictures this pipeline draws into, in bytes. Shadow maps are not part of it. */
  get targetBytes() {
    const bytes = (target: WebGLRenderTarget | null, mips = false) =>
      target ? target.width * target.height * 8 * (1 + target.samples) * (mips ? 4 / 3 : 1) : 0
    const depth = this.main.width * this.main.height * 4 * (1 + this.main.samples)
    return (
      depth + bytes(this.main) + bytes(this.joined) + bytes(this.haze) + bytes(this.soft) +
      [...(this.occlusion ?? []), ...this.bloom].reduce((sum, target) => sum + bytes(target), 0) +
      (this.reflections?.targetBytes ?? 0)
    )
  }

  dispose() {
    this.main.depthTexture?.dispose()
    for (const target of [this.main, this.joined, this.haze, this.soft, ...(this.occlusion ?? []), ...this.bloom]) target?.dispose()
    for (const pass of [
      this.occlusionPass, this.blurPass, this.hazePass, this.combinePass, this.finishPass,
      this.bloomPasses?.start, this.bloomPasses?.down, this.bloomPasses?.up,
    ]) pass?.dispose()
    this.reflections?.dispose()
  }
}
