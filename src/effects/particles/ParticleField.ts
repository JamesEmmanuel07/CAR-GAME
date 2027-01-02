import {
  FloatType,
  GLSL3,
  HalfFloatType,
  NearestFilter,
  NoBlending,
  RGBAFormat,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  Mesh,
  Scene,
  OrthographicCamera,
  PlaneGeometry,
  type Vector3Like,
  type WebGLRenderer,
} from 'three'
import type { ParticleKind } from './kinds.ts'

/** Groups of new particles that can start in one frame. */
const MAX_BURSTS = 14

/** A group of particles that start together. The graphics card gives each one its own variation. */
export interface Burst {
  kind: number
  count: number
  /** World position, and how far it moved since the last frame. Particles are spread along that path. */
  place: Vector3Like
  moved: Vector3Like
  /** Radius in which they start, in metres. */
  radius: number
  velocity: Vector3Like
  /** Random speed in any direction, in m/s. */
  spread: number
  /** Radius of each particle in metres, varied by up to 40%. */
  size: number
  /** Height of the ground below. */
  ground: number
}

const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value))

const SIMULATION = (kinds: readonly ParticleKind[]) => /* glsl */ `
precision highp float;
layout(location = 0) out vec4 outPlace;
layout(location = 1) out vec4 outMotion;
layout(location = 2) out vec4 outTraits;

/** xyz: position from the moving origin, w: age in seconds, or -1 while unused. */
uniform sampler2D placeMap;
/** xyz: velocity, w: life in seconds. */
uniform sampler2D motionMap;
/** x: kind, y: size, z: random number, w: height of the ground below. */
uniform sampler2D traitMap;
uniform int columns;
uniform int capacity;
uniform float dt;
uniform float time;
uniform vec3 shift;
uniform vec3 wind;
uniform int bursts;
uniform vec4 burstRange[${MAX_BURSTS}]; // first slot, count, kind, size
uniform vec4 burstPlace[${MAX_BURSTS}]; // xyz, radius
uniform vec4 burstMoved[${MAX_BURSTS}]; // xyz, height of the ground
uniform vec4 burstPush[${MAX_BURSTS}];  // velocity, spread

const int KINDS = ${kinds.length};
/** Gravity, drag, turbulence, bounce. */
const vec4 NATURE[KINDS] = vec4[KINDS](${kinds.map((k) => `vec4(${[k.gravity, k.drag, k.turbulence, k.bounce].map(float).join(', ')})`).join(', ')});
const vec2 LIFE[KINDS] = vec2[KINDS](${kinds.map((k) => `vec2(${k.life.map(float).join(', ')})`).join(', ')});

vec4 random(float slot, float salt) {
  vec4 p = fract(vec4(slot * 0.1031, slot * 0.1030 + salt, slot * 0.0973 + time * 3.1, salt * 7.77 + time) * vec4(1.0, 1.7, 2.3, 3.1));
  p += dot(p, p.wzxy + 33.33);
  return fract((p.xxyz + p.yzzw) * p.zywx);
}

/** Air turning in on itself: the curl of a smooth field, so it neither piles up nor thins out. */
vec3 eddies(vec3 p) {
  vec3 a = p * 0.9 + vec3(0.0, time * 0.45, time * 0.2);
  vec3 b = p * 2.1 + vec3(time * 0.6, 0.0, -time * 0.3);
  return vec3(
    cos(a.y) * 0.6 - sin(a.z) * 0.6 + cos(b.y + b.z) * 0.4,
    cos(a.z) * 0.6 - sin(a.x) * 0.6 + cos(b.z + b.x) * 0.4,
    cos(a.x) * 0.6 - sin(a.y) * 0.6 + cos(b.x + b.y) * 0.4
  );
}

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  int slot = cell.y * columns + cell.x;
  float id = float(slot);

  // Birth: this slot may belong to one of the bursts of this frame.
  for (int i = 0; i < bursts; i++) {
    int place = slot - int(burstRange[i].x);
    if (place < 0) place += capacity; // bursts run on from the last slot to the first
    if (place >= int(burstRange[i].y)) continue;
    vec4 r = random(id, 0.37);
    vec4 q = random(id, 0.71);
    float along = (float(place) + r.w) / burstRange[i].y;
    vec3 ball = normalize(r.xyz - 0.5 + 1e-4) * pow(q.w, 0.34);
    int kind = int(burstRange[i].z);
    outPlace = vec4(burstPlace[i].xyz - burstMoved[i].xyz * along + ball * burstPlace[i].w, along * dt);
    outMotion = vec4(burstPush[i].xyz * (0.7 + 0.6 * q.x) + (q.yzw - 0.5) * 2.0 * burstPush[i].w, mix(LIFE[kind].x, LIFE[kind].y, r.y));
    outTraits = vec4(burstRange[i].z, burstRange[i].w * (0.6 + 0.8 * r.z), q.y, burstMoved[i].w);
    return;
  }

  vec4 place = texelFetch(placeMap, cell, 0);
  vec4 motion = texelFetch(motionMap, cell, 0);
  vec4 traits = texelFetch(traitMap, cell, 0);
  outTraits = vec4(traits.xyz, traits.w - shift.y);
  outMotion = motion;
  outPlace = place;
  // Death: the slot stays empty until a burst takes it again.
  if (place.w < 0.0 || place.w + dt > motion.w) { outPlace = vec4(0.0, 0.0, 0.0, -1.0); return; }

  vec4 nature = NATURE[int(traits.x)];
  vec3 position = place.xyz - shift;
  vec3 air = wind + eddies(position + traits.z * 9.0) * nature.z;
  // Solved for the end of the step, which stays steady however strong the drag is.
  vec3 velocity = (motion.xyz + dt * (vec3(0.0, -nature.x, 0.0) + nature.y * air)) / (1.0 + dt * nature.y);
  position += velocity * dt;
  float lowest = outTraits.w + traits.y * 0.5;
  if (position.y < lowest) {
    position.y = lowest;
    velocity.y = abs(velocity.y) * nature.w;
    velocity.xz *= nature.w > 0.0 ? 0.55 + 0.3 * nature.w : 1.0 - min(dt * 1.5, 1.0);
    if (velocity.y < 0.35) velocity.y = 0.0;
  }
  outPlace = vec4(position, place.w + dt);
  outMotion = vec4(velocity, motion.w);
}`

/**
 * Particles that live entirely on the graphics card. Their state is kept in
 * three textures; every frame a shader reads one set and writes the next. The
 * processor only says which slots begin anew, and never reads anything back.
 *
 * Slots are handed out in a ring, so the oldest particles are the ones replaced.
 */
export class ParticleField {
  readonly capacity: number
  /** Set each frame for the material that draws the particles. */
  readonly uniforms = {
    placeMap: { value: null as unknown },
    motionMap: { value: null as unknown },
    traitMap: { value: null as unknown },
    columns: { value: 0 },
    /** World position of the moving origin. */
    origin: { value: new Vector3() },
  }
  private readonly targets: [WebGLRenderTarget, WebGLRenderTarget]
  private readonly material: ShaderMaterial
  private readonly scene = new Scene()
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly longestLife: number
  private current = 0
  private next = 0
  private pending = 0
  private remaining = 0
  private started = false
  /** Particles started since the beginning, for tests and the performance panel. */
  spawned = 0

  constructor(renderer: WebGLRenderer, [width, height]: readonly [number, number], kinds: readonly ParticleKind[]) {
    this.capacity = width * height
    this.longestLife = Math.max(...kinds.map((kind) => kind.life[1]))
    // Some phones cannot draw into 32-bit textures. Positions count from a nearby origin, so 16 bits also do.
    const type = renderer.extensions.has('EXT_color_buffer_float') ? FloatType : HalfFloatType
    const create = () =>
      new WebGLRenderTarget(width, height, {
        count: 3,
        type,
        format: RGBAFormat,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        depthBuffer: false,
        generateMipmaps: false,
      })
    this.targets = [create(), create()]
    const vectors = () => Array.from({ length: MAX_BURSTS }, () => new Vector4())
    this.material = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: SIMULATION(kinds),
      uniforms: {
        placeMap: { value: null },
        motionMap: { value: null },
        traitMap: { value: null },
        columns: { value: width },
        capacity: { value: this.capacity },
        dt: { value: 0 },
        time: { value: 0 },
        shift: { value: new Vector3() },
        wind: { value: new Vector3() },
        bursts: { value: 0 },
        burstRange: { value: vectors() },
        burstPlace: { value: vectors() },
        burstMoved: { value: vectors() },
        burstPush: { value: vectors() },
      },
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    })
    const quad = new Mesh(new PlaneGeometry(2, 2), this.material)
    quad.frustumCulled = false
    this.scene.add(quad)
    this.uniforms.columns.value = width
  }

  /** Whether any particle can still be alive. Nothing is simulated or drawn otherwise. */
  get active() {
    return this.remaining > 0
  }

  /** Starts particles in the next step. Returns false if this frame has no room for another burst. */
  emit(burst: Burst) {
    const count = Math.min(Math.round(burst.count), this.capacity >> 1)
    if (count < 1) return true
    if (this.pending >= MAX_BURSTS) return false
    const u = this.material.uniforms
    const i = this.pending++
    const { origin } = this.uniforms
    const { place, moved, velocity } = burst
    u.burstRange.value[i].set(this.next, count, burst.kind, burst.size)
    u.burstPlace.value[i].set(place.x - origin.value.x, place.y - origin.value.y, place.z - origin.value.z, burst.radius)
    u.burstMoved.value[i].set(moved.x, moved.y, moved.z, burst.ground - origin.value.y)
    u.burstPush.value[i].set(velocity.x, velocity.y, velocity.z, burst.spread)
    this.next = (this.next + count) % this.capacity
    this.spawned += count
    this.remaining = this.longestLife
    return true
  }

  /** Call before emitting. Moves the origin along with the car, so that positions stay small and exact. */
  follow(center: Vector3Like) {
    const { origin } = this.uniforms
    const shift = this.material.uniforms.shift.value as Vector3
    shift.set(0, 0, 0)
    if (Math.hypot(center.x - origin.value.x, center.y - origin.value.y, center.z - origin.value.z) < 24) return
    shift.set(Math.round(center.x), Math.round(center.y), Math.round(center.z)).sub(origin.value)
    origin.value.add(shift)
  }

  step(renderer: WebGLRenderer, dt: number, wind: Vector3Like) {
    if (!this.started) {
      this.started = true
      for (const target of this.targets) this.empty(renderer, target)
    }
    if (this.remaining <= 0) return
    this.remaining -= dt
    const u = this.material.uniforms
    const [place, motion, traits] = this.targets[this.current].textures
    u.placeMap.value = place
    u.motionMap.value = motion
    u.traitMap.value = traits
    u.dt.value = dt
    u.time.value = (u.time.value + dt) % 512
    u.wind.value.copy(wind)
    u.bursts.value = this.pending
    this.pending = 0
    this.current = 1 - this.current
    const target = this.targets[this.current]
    renderer.setRenderTarget(target)
    renderer.render(this.scene, this.camera)
    this.uniforms.placeMap.value = target.textures[0]
    this.uniforms.motionMap.value = target.textures[1]
    this.uniforms.traitMap.value = target.textures[2]
  }

  /** Starts with every slot unused, by running a step in which every life has ended. */
  private empty(renderer: WebGLRenderer, target: WebGLRenderTarget) {
    const u = this.material.uniforms
    const bursts = u.bursts.value
    u.bursts.value = 0
    u.dt.value = 1e6
    renderer.setRenderTarget(target)
    renderer.render(this.scene, this.camera)
    u.bursts.value = bursts
  }

  dispose() {
    for (const target of this.targets) target.dispose()
    this.material.dispose()
    for (const child of this.scene.children) (child as Mesh).geometry.dispose()
  }
}
