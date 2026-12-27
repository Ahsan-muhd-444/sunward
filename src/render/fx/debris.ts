import {
  BufferAttribute,
  Color,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { FAST_NOISE, noiseUniform } from '../gl/noise';

const STRIDE = 16;

/** Larger pieces than this look like a rock, and people try to dodge them. */
const CRUMB = 0.34;

const rand = (a: number, b: number): number => a + (b - a) * Math.random();
const spread = (v: number): number => (Math.random() - 0.5) * 2 * v;

const VERTEX = /* glsl */ `
attribute float aCorner;
attribute vec4 d0; // position, start
attribute vec4 d1; // velocity, life
attribute vec4 d2; // colour, heat
attribute vec4 d3; // size, spin, seed, 0 = plate 1 = chunk
uniform float uTime;
varying vec3 vWorld;
varying vec3 vColor2;
varying float vHeat;
varying float vFade;
varying vec3 vObj;
${FAST_NOISE}
void main() {
  float age = uTime - d0.w;
  float k = age / d1.w;
  if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  // Each splinter gets its own shape by moving the corners of a box.
  vec4 j = texelFetch(uNoise, ivec3(int(aCorner), int(d3.z * 64.), 7), 0) - .5;
  vec4 s = texelFetch(uNoise, ivec3(int(d3.z * 64.), 3, 21), 0);
  vec3 shape = d3.w > .5 ? vec3(.8, .75, .8) + s.xyz * .4 : vec3(.35 + s.x * .5, .07, .6 + s.y * .7);
  vec3 p = (position + j.xyz * (d3.w > .5 ? vec3(.75) : vec3(.9, .4, .7))) * shape;
  vObj = p * 2. + d3.z * 31.;
  vec3 axis = normalize(s.xyz - .5 + vec3(.01));
  float a = d3.y * age + s.w * 6.28;
  float c = cos(a), sn = sin(a);
  p = p * c + cross(axis, p) * sn + axis * dot(axis, p) * (1. - c);
  float drag = .55;
  vec3 at = d0.xyz + d1.xyz * (1. - exp(-drag * age)) / drag;
  vFade = smoothstep(1., .8, k);
  vWorld = at + p * d3.x * vFade;
  vColor2 = d2.rgb;
  vHeat = d2.w * exp(-age * 1.9);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vColor2;
varying float vHeat;
varying float vFade;
varying vec3 vObj;
uniform vec3 uKeyDir, uKey, uSky, uGround;
${FAST_NOISE}
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float lit = max(dot(n, uKeyDir), 0.);
  vec3 view = normalize(cameraPosition - vWorld);
  float spec = pow(max(dot(reflect(-uKeyDir, n), view), 0.), 24.);
  float dirt = vnoise(vObj * 3.);
  vec3 col = vColor2 * (.6 + dirt * .7) * (uKey * lit * .32 + mix(uGround, uSky, n.y * .5 + .5) * .5) + uKey * spec * .22;
  float hot = clamp(vHeat * (1.5 - dirt), 0., 1.6);
  col += mix(vec3(1.4, .12, .01), vec3(5., 2., .5), clamp(hot - .4, 0., 1.)) * hot * 1.6;
  gl_FragColor = vec4(col, 1.);
}
`;

const BOX = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
] as const;
const FACES = [
  0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3,
];

/** Broken plates and stone chunks. Like the particles, the graphics card moves them. */
export class Debris {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly data: Float32Array;
  private readonly buffer: InstancedInterleavedBuffer;
  private head = 0;
  private from = 0;
  private written = 0;
  time = 0;

  constructor(private readonly capacity: number) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(BOX.flat().map((v) => v * 0.5)), 3));
    g.setAttribute('aCorner', new BufferAttribute(new Float32Array(BOX.map((_, i) => i)), 1));
    g.setIndex(FACES);
    this.data = new Float32Array(capacity * STRIDE);
    for (let i = 0; i < capacity; i++) {
      this.data[i * STRIDE + 3] = -1000;
      this.data[i * STRIDE + 7] = 1;
    }
    this.buffer = new InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.buffer.setUsage(35048);
    for (let i = 0; i < 4; i++) g.setAttribute(`d${i}`, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
    g.instanceCount = capacity;
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        name: 'debris',
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: 2,
        uniforms: {
          uTime: { value: 0 },
          uKeyDir: { value: new Vector3(0, 1, 0) },
          uKey: { value: new Color(1, 1, 1) },
          uSky: { value: new Color(0.4, 0.4, 0.4) },
          uGround: { value: new Color(0.1, 0.1, 0.1) },
          uNoise: noiseUniform,
        },
      }),
    );
    this.mesh.frustumCulled = false;
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    r: number,
    g: number,
    b: number,
    heat: number,
    chunk: boolean,
    spin: number,
  ): void {
    const { data } = this;
    const o = this.head * STRIDE;
    data[o] = x;
    data[o + 1] = y;
    data[o + 2] = z;
    data[o + 3] = this.time;
    data[o + 4] = vx;
    data[o + 5] = vy;
    data[o + 6] = vz;
    data[o + 7] = life;
    data[o + 8] = r;
    data[o + 9] = g;
    data[o + 10] = b;
    data[o + 11] = heat;
    data[o + 12] = size;
    data[o + 13] = spin;
    data[o + 14] = Math.random();
    data[o + 15] = chunk ? 1 : 0;
    this.head = (this.head + 1) % this.capacity;
    this.written++;
  }

  /**
   * Throws pieces in all directions. During a fight they stay small and are gone soon, because what looks
   * like a rock has to be one. Only a `wreck`, after which nothing else is left, breaks into large pieces.
   */
  scatter(
    count: number,
    x: number,
    y: number,
    z: number,
    speed: number,
    size: number,
    color: readonly [number, number, number],
    heat: number,
    chunk: boolean,
    vx: number,
    vz: number,
    wreck = false,
  ): void {
    const largest = wreck ? size : Math.min(size, CRUMB);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * rand(0.25, 1);
      const shade = rand(0.65, 1.2);
      this.emit(
        x + Math.sin(a) * size,
        y,
        z + Math.cos(a) * size,
        Math.sin(a) * v + vx,
        spread(0.7) * v,
        Math.cos(a) * v + vz,
        wreck ? rand(0.8, 1.9) : rand(0.35, 0.85),
        largest * rand(0.35, 1),
        color[0] * shade,
        color[1] * shade,
        color[2] * shade,
        heat,
        chunk,
        spread(13),
      );
    }
  }

  setLight(dir: Vector3, key: Color, sky: Color, ground: Color): void {
    const u = this.mesh.material.uniforms;
    u.uKeyDir!.value.copy(dir).normalize();
    u.uKey!.value.copy(key);
    u.uSky!.value.copy(sky);
    u.uGround!.value.copy(ground);
  }

  update(dt: number): void {
    this.time += dt;
    this.mesh.material.uniforms.uTime!.value = this.time;
    if (this.written === 0) return;
    const { buffer, capacity } = this;
    buffer.clearUpdateRanges();
    const n = Math.min(this.written, capacity);
    if (n === capacity) buffer.addUpdateRange(0, capacity * STRIDE);
    else {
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
    this.mesh.material.dispose();
  }
}
