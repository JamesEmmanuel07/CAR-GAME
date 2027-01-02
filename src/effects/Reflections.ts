import {
  Color,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  PerspectiveCamera,
  Plane,
  Vector3,
  Vector4,
  WebGLCubeRenderTarget,
  type Object3D,
  type Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import type { EFFECTS } from '../config/rendering.ts'
import { LAKE } from '../environment/environmentConfig.ts'
import { NO_MIRROR, NO_SURROUNDINGS, worldUniforms } from '../environment/materials/worldShading.ts'
import { lightTarget } from './passes.ts'
import { LAYERS, sceneParts } from './shared.ts'

type Quality = (typeof EFFECTS.reflections)[keyof typeof EFFECTS.reflections]

/** Where the six faces of a cube picture look, and which way is up in them. */
const FACES = [
  [1, 0, 0, 0, 1, 0],
  [-1, 0, 0, 0, 1, 0],
  [0, 1, 0, 0, 0, -1],
  [0, -1, 0, 0, 0, 1],
  [0, 0, 1, 0, 1, 0],
  [0, 0, -1, 0, 1, 0],
] as const

/** The lake is mirrored while the camera is this close to its middle, in metres. */
const LAKE_RANGE = 700
/** The camera must be this far above a surface for it to be worth mirroring. */
const LOWEST = 0.15

const mirrorTarget = () =>
  lightTarget({
    type: HalfFloatType,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    depthBuffer: true,
  })

/**
 * Draws the scene again for reflections: mirrored in the plane of the road, and
 * in the lake when it is in view, and in all directions around the car. The
 * materials in `environment/materials/mirrors.ts` read the results.
 */
export class Reflections {
  private readonly quality: Quality
  private readonly road = mirrorTarget()
  private readonly carOnly = mirrorTarget()
  private readonly lake = mirrorTarget()
  private readonly around: WebGLCubeRenderTarget
  private readonly mirrorCamera = new PerspectiveCamera()
  /** The negative angle turns the picture half way round, as cube pictures are stored. */
  private readonly faceCamera = new PerspectiveCamera(-90, 1, 0.5, 9500)
  private frame = 0
  private face = 0
  private started = false

  // Reused every frame to avoid creating garbage.
  private readonly point = new Vector3()
  private readonly normal = new Vector3()
  private readonly eye = new Vector3()
  private readonly target = new Vector3()
  private readonly previous = new Vector3(Infinity, 0, 0)
  private readonly plane = new Plane()
  private readonly clip = new Vector4()
  private readonly corner = new Vector4()
  private readonly clearColor = new Color()

  constructor(quality: Quality) {
    this.quality = quality
    this.around = new WebGLCubeRenderTarget(quality.probeSize, {
      type: HalfFloatType,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
    })
    this.faceCamera.layers.set(LAYERS.distant)
  }

  setSize(width: number, height: number) {
    const w = Math.max(1, Math.round(width * this.quality.planarScale))
    const h = Math.max(1, Math.round(height * this.quality.planarScale))
    for (const target of [this.road, this.carOnly, this.lake]) target.setSize(w, h)
  }

  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const { car, lake, landscape } = sceneParts
    if (!landscape) return
    const u = worldUniforms
    const shadowUpdates = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    u.recordAmbient.value = 0
    for (const scenery of sceneParts.simplified) scenery.simplify(this.quality.range)
    const { planarEvery, probeEvery } = this.quality
    this.frame++

    // A picture cannot be read while it is drawn, so the materials see none of them meanwhile.
    u.roadMirror.value = u.carMirror.value = u.lakeMirror.value = NO_MIRROR
    u.surroundings.value = NO_SURROUNDINGS
    const surroundingsShare = u.surroundingsShare.value
    u.surroundingsShare.value = 0
    const { x, y, z, w } = u.roadPlane.value
    u.roadPlane.value.set(0, 0, 0, 0)
    u.lakeMirrored.value = 0

    const seesLake = lake !== null && this.lakeIsInView(camera)
    // With both in view they take turns. Each keeps the camera it was drawn with, so neither slides.
    // The mirrored picture and the surroundings also avoid the same frame where they can.
    const turn = this.frame % planarEvery === 0
    const forLake = seesLake && (this.frame / planarEvery) % 2 === 0
    let road: [number, number, number, number] = [x, y, z, w]
    if (car) {
      car.updateWorldMatrix(true, false)
      car.getWorldPosition(this.point)
      this.normal.set(0, 1, 0).transformDirection(car.matrixWorld)
      const above = this.eye.copy(camera.position).sub(this.point).dot(this.normal)
      if (above > LOWEST && this.normal.y > 0.8) {
        // The car moves too fast for an old picture of it, so it is drawn every time.
        this.aimMirror(camera, u.carMirrorMatrix.value)
        if ((turn && !forLake) || !this.started) {
          u.roadMirrorMatrix.value.copy(u.carMirrorMatrix.value)
          this.mirrorCamera.layers.set(this.quality.planarTrees ? LAYERS.surroundings : LAYERS.distant)
          this.draw(renderer, scene, this.road, this.mirrorCamera)
        }
        this.mirrorCamera.layers.set(LAYERS.car)
        this.drawCar(renderer, scene)
        road = [this.normal.x, this.normal.y, this.normal.z, -this.normal.dot(this.point)]
      } else road = [0, 0, 0, 0]
    }
    if (lake && turn && forLake) {
      this.point.set(camera.position.x, LAKE.level, camera.position.z)
      this.normal.set(0, 1, 0)
      this.aimMirror(camera, u.lakeMirrorMatrix.value)
      this.mirrorCamera.layers.set(this.quality.planarTrees ? LAYERS.surroundings : LAYERS.distant)
      lake.visible = false
      this.draw(renderer, scene, this.lake, this.mirrorCamera)
      lake.visible = true
    }

    let share = surroundingsShare
    if (car) {
      car.getWorldPosition(this.point)
      const jumped = this.point.distanceTo(this.previous) > 30
      if (jumped || (this.frame + 1) % probeEvery === 0) {
        this.previous.copy(this.point)
        this.drawSurroundings(renderer, scene, car, this.started && !jumped ? 1 : 6)
        this.started = true
        share = 1
      }
    } else {
      road = [0, 0, 0, 0]
      share = 0
    }

    u.roadMirror.value = this.road.texture
    u.carMirror.value = this.carOnly.texture
    u.lakeMirror.value = this.lake.texture
    u.surroundings.value = this.around.texture
    u.roadPlane.value.set(...road)
    u.lakeMirrored.value = seesLake ? 1 : 0
    u.surroundingsShare.value = share
    u.recordAmbient.value = 1
    renderer.shadowMap.autoUpdate = shadowUpdates
    for (const scenery of sceneParts.simplified) scenery.restore(this.quality.range)
  }

  private lakeIsInView(camera: PerspectiveCamera) {
    const lake = sceneParts.lake!
    const sphere = lake.geometry.boundingSphere ?? (lake.geometry.computeBoundingSphere(), lake.geometry.boundingSphere!)
    this.point.copy(sphere.center)
    const distance = this.point.distanceTo(camera.position)
    if (distance > LAKE_RANGE || camera.position.y < LAKE.level + LOWEST) return false
    // The lake is large and the view wide, so a cone around the view is exact enough.
    camera.getWorldDirection(this.target)
    this.eye.copy(this.point).sub(camera.position)
    const spread = Math.atan2(sphere.radius, distance) + MathUtils.degToRad(camera.fov) * camera.aspect * 0.6
    return this.eye.angleTo(this.target) < spread
  }

  /** Puts the camera on the other side of the plane through `point` along `normal`, looking back up. */
  private aimMirror(camera: PerspectiveCamera, matrix: typeof worldUniforms.roadMirrorMatrix.value) {
    const { mirrorCamera: mirror, point, normal, eye, target, plane, clip, corner } = this
    const reflect = (v: Vector3) => v.sub(point).reflect(normal).add(point)
    reflect(eye.setFromMatrixPosition(camera.matrixWorld))
    camera.getWorldDirection(target).add(camera.position)
    reflect(target)
    mirror.position.copy(eye)
    mirror.up.set(0, 1, 0).transformDirection(camera.matrixWorld).reflect(normal)
    mirror.lookAt(target)
    mirror.updateMatrixWorld()
    mirror.projectionMatrix.copy(camera.projectionMatrix)

    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    matrix.multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse)

    // The near plane is laid along the surface, which leaves out everything below it (Lengyel, 2005).
    plane.setFromNormalAndCoplanarPoint(normal, point).applyMatrix4(mirror.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const e = mirror.projectionMatrix.elements
    corner.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    clip.multiplyScalar(2 / clip.dot(corner))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
  }

  private draw(renderer: WebGLRenderer, scene: Scene, target: WebGLRenderTarget, camera: PerspectiveCamera) {
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(scene, camera)
  }

  /** The car on a clear background, so that the road can lay it over the landscape. */
  private drawCar(renderer: WebGLRenderer, scene: Scene) {
    const background = scene.background
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(this.clearColor)
    scene.background = null
    renderer.setClearColor(0x000000, 0)
    this.draw(renderer, scene, this.carOnly, this.mirrorCamera)
    renderer.setClearColor(this.clearColor, alpha)
    scene.background = background
  }

  private drawSurroundings(renderer: WebGLRenderer, scene: Scene, car: Object3D, faces: number) {
    const { faceCamera: camera, target } = this
    car.getWorldPosition(camera.position)
    camera.position.y += 0.9
    for (let i = 0; i < faces; i++) {
      this.face = (this.face + 1) % 6
      const [x, y, z, upX, upY, upZ] = FACES[this.face]
      camera.up.set(upX, upY, upZ)
      camera.lookAt(target.set(x, y, z).add(camera.position))
      camera.updateMatrixWorld()
      renderer.setRenderTarget(this.around, this.face)
      renderer.clear()
      renderer.render(scene, camera)
    }
  }

  get targetBytes() {
    const flat = [this.road, this.carOnly, this.lake].reduce((sum, t) => sum + t.width * t.height * (8 * 4 / 3 + 4), 0)
    return flat + this.around.width ** 2 * 6 * (8 * 4 / 3 + 4)
  }

  dispose() {
    for (const target of [this.road, this.carOnly, this.lake, this.around]) target.dispose()
    const u = worldUniforms
    u.roadMirror.value = u.carMirror.value = u.lakeMirror.value = NO_MIRROR
    u.surroundings.value = NO_SURROUNDINGS
    u.surroundingsShare.value = u.lakeMirrored.value = 0
    u.roadPlane.value.set(0, 0, 0, 0)
  }
}
