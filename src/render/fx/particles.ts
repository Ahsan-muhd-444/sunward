import {
  BufferAttribute,
  CustomBlending,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Color,
  Vector3,
  type Texture,
} from 'three';
import { FAST_NOISE, noiseUniform } from '../gl/noise';

/** What a particle looks like. */
export const KIND = { glow: 0, spark: 1, smoke: 2, flare: 3, chip: 4, fireball: 5 } as const;
export type Kind = (typeof KIND)[keyof typeof KIND];

const STRIDE = 20;

const VERTEX = /* glsl */ `
attribute vec4 a0; // position, start time
attribute vec4 a1; // velocity, life
attribute vec4 a2; // colour, 0 = light, 1 = solid
attribute vec4 a3; // size at start, size at end, drag, kind
attribute vec4 a4; // rotation, spin, stretch, seed
uniform float uTime;
varying vec2 vUv2;
varying vec4 vColor2;
varying vec4 vInfo; // kind, progress, seed, unused
varying vec2 vRot;
void main() {
  float age = uTime - a0.w;
  float k = age / a1.w;
  if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float drag = a3.z;
  float fall = exp(-drag * age);
  vec3 p = a0.xyz + a1.xyz * (drag > .001 ? (1. - fall) / drag : age);
  vec3 v = a1.xyz * fall;
  float grow = 1. - (1. - k) * (1. - k);
  float size = mix(a3.x, a3.y, grow);
  vec4 mv = viewMatrix * vec4(p, 1.);
  vec2 q = position.xy;
  float angle = a4.x + a4.y * age;
  vRot = vec2(cos(angle), sin(angle));
  if (a4.z > 0.) {
    vec2 dir = (viewMatrix * vec4(v, 0.)).xy;
    float len = length(dir);
    dir = len > 1e-4 ? dir / len : vec2(0., 1.);
    mv.xy += dir * q.y * (size + len * a4.z) + vec2(-dir.y, dir.x) * q.x * size;
    vRot = vec2(1., 0.);
  } else {
    mv.xy += vec2(q.x * vRot.x - q.y * vRot.y, q.x * vRot.y + q.y * vRot.x) * size;
  }
  gl_Position = projectionMatrix * mv;
  vUv2 = q;
  vColor2 = a2;
  vInfo = vec4(a3.w, k, a4.w, 0.);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vUv2;
varying vec4 vColor2;
varying vec4 vInfo;
varying vec2 vRot;
uniform sampler2D uFire;
uniform vec3 uLight, uShade;
${FAST_NOISE}
// Not texture2D: with that, Direct3D runs the fire and smoke code for every spark as well.
vec4 fireFrame(vec2 uv, float f) {
  vec2 cell = vec2(mod(f, 8.), 7. - floor(f / 8.));
  return textureLod(uFire, (cell + clamp(uv, .012, .988)) / 8., 0.);
}
vec3 heatColor(float h) {
  vec3 c = mix(vec3(.10, .006, .0), vec3(1.5, .16, .02), smoothstep(.0, .34, h));
  c = mix(c, vec3(4.6, 1.25, .16), smoothstep(.28, .62, h));
  return mix(c, vec3(9., 5.6, 2.6), smoothstep(.58, 1., h));
}
void main() {
  float r = length(vUv2);
  int kind = int(vInfo.x + .5);
  float k = vInfo.y;
  float fade = 1. - k;
  vec3 col = vColor2.rgb;
  vec4 o;
  if (kind == 0) {
    float a = exp(-r * r * 4.5) * smoothstep(1., .75, r) * fade * fade;
    o = vec4(col * a, a * vColor2.a);
  } else if (kind == 1) {
    // Hot streak: thin core that is brightest at the front
    float x = abs(vUv2.x), y = vUv2.y * .5 + .5;
    float a = smoothstep(1., .0, x) * smoothstep(0., .8, y) * smoothstep(1., .93, y);
    a *= a;
    o = vec4(mix(col, vec3(dot(col, vec3(.4))), smoothstep(.45, 0., x) * .6) * a * smoothstep(0., .35, fade) * 1.5, 0.);
  } else if (kind == 2) {
    vec4 n = vnoise4(vec3(vUv2 * 1.35, vInfo.z * 40. + k * .7));
    vec4 m = vnoise4(vec3(vUv2 * 3.1 + n.xy, vInfo.z * 17. - k));
    float d = (1. - r) * 1.25 + (n.x - .5) * .9 + (m.y - .5) * .5 - k * .75;
    float a = smoothstep(.0, .55, d) * smoothstep(1., .72, r) * vColor2.a * smoothstep(0., .08, k);
    // Light from the upper side of the screen
    vec2 up = vec2(vUv2.x * vRot.x - vUv2.y * vRot.y, vUv2.x * vRot.y + vUv2.y * vRot.x);
    float lit = clamp(.45 + up.y * .55 + (n.z - .5) * .7, 0., 1.);
    o = vec4(col * mix(uShade, uLight, lit) * a, a);
  } else if (kind == 3) {
    // Camera flash: soft disc with a cross of light
    float disc = exp(-r * r * 9.);
    float cross_ = exp(-abs(vUv2.x) * 22. - abs(vUv2.y) * 2.6) + exp(-abs(vUv2.y) * 22. - abs(vUv2.x) * 2.6);
    float a = (disc + cross_ * .55) * smoothstep(1., .6, r) * fade * fade;
    o = vec4(mix(col, vec3(max(col.r, max(col.g, col.b))), disc * .7) * a, 0.);
  } else if (kind == 4) {
    // Small tumbling splinter
    float shape = step(abs(vUv2.x) * 1.7 + abs(vUv2.y) * (.8 + vInfo.z * .5), .8);
    float glint = .45 + .55 * abs(sin(k * 26. + vInfo.z * 40.));
    float a = shape * smoothstep(0., .25, fade);
    o = vec4(col * glint * a, a);
  } else {
    float f = k * 62.;
    vec2 uv = vUv2 * .5 + .5;
    vec4 a0_ = fireFrame(uv, floor(f)), b0 = fireFrame(uv, min(63., floor(f) + 1.));
    vec4 s = mix(a0_, b0, fract(f));
    float heat = s.r / max(s.a, .02);
    float shade = s.g / max(s.a, .02);
    vec3 fire = heatColor(clamp(heat, 0., 1.)) * mix(vec3(1.), col, .75);
    vec3 smoke = mix(uShade, uLight, shade) * vec3(.115, .1, .095);
    vec3 c = fire * smoothstep(.02, .2, heat) + smoke;
    o = vec4(c * s.a, s.a * .94);
  }
  gl_FragColor = o;
}
`;

/**
 * All sparks, smoke, flashes and fireballs, in one draw call.
 *
 * A particle is written once, when it is born. The graphics card works out where it is from its
 * age, so thousands of them cost the processor nothing.
 */
export class Particles {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly data: Float32Array;
  private readonly buffer: InstancedInterleavedBuffer;
  private head = 0;
  /** Range written since the last upload. */
  private from = 0;
  private written = 0;
  time = 0;

  constructor(
    private readonly capacity: number,
    fire: Texture,
  ) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = new Float32Array(capacity * STRIDE);
    for (let i = 0; i < capacity; i++) {
      this.data[i * STRIDE + 3] = -1000;
      this.data[i * STRIDE + 7] = 1;
    }
    this.buffer = new InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.buffer.setUsage(35048); // DynamicDrawUsage
    for (let i = 0; i < 5; i++) g.setAttribute(`a${i}`, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
    g.instanceCount = capacity;
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        name: 'particles',
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uFire: { value: fire },
          uLight: { value: new Color(1, 1, 1) },
          uShade: { value: new Color(0.2, 0.2, 0.2) },
          uNoise: noiseUniform,
        },
        // Premultiplied colours: alpha 0 adds light, alpha 1 covers what is behind.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  emit(
    kind: Kind,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size0: number,
    size1: number,
    r: number,
    g: number,
    b: number,
    solid = 0,
    drag = 0,
    stretch = 0,
    rot = 0,
    spin = 0,
    delay = 0,
  ): void {
    const { data } = this;
    let o = this.head * STRIDE;
    data[o++] = x;
    data[o++] = y;
    data[o++] = z;
    data[o++] = this.time + delay;
    data[o++] = vx;
    data[o++] = vy;
    data[o++] = vz;
    data[o++] = life;
    data[o++] = r;
    data[o++] = g;
    data[o++] = b;
    data[o++] = solid;
    data[o++] = size0;
    data[o++] = size1;
    data[o++] = drag;
    data[o++] = kind;
    data[o++] = rot;
    data[o++] = spin;
    data[o++] = stretch;
    data[o] = Math.random();
    this.head = (this.head + 1) % this.capacity;
    this.written++;
  }

  setLight(light: Color, shade: Color): void {
    this.mesh.material.uniforms.uLight!.value.copy(light);
    this.mesh.material.uniforms.uShade!.value.copy(shade);
  }

  update(dt: number): void {
    this.time += dt;
    this.mesh.material.uniforms.uTime!.value = this.time;
    if (this.written === 0) return;
    const { buffer, capacity } = this;
    buffer.clearUpdateRanges();
    const n = Math.min(this.written, capacity);
    if (n === capacity) {
      buffer.addUpdateRange(0, capacity * STRIDE);
    } else {
      const first = Math.min(n, capacity - this.from);
      buffer.addUpdateRange(this.from * STRIDE, first * STRIDE);
      if (n > first) buffer.addUpdateRange(0, (n - first) * STRIDE);
    }
    buffer.needsUpdate = true;
    this.from = this.head;
    this.written = 0;
  }

  clear(): void {
    for (let i = 0; i < this.capacity; i++) this.data[i * STRIDE + 3] = -1000;
    this.written = this.capacity;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.uniforms.uFire!.value.dispose();
    this.mesh.material.dispose();
  }
}

export const tmpVec = new Vector3();
