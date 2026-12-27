import { Color } from 'three';
import type { SimEvent } from '@/sim/events';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { ADDITIVE, AXIAL, Quads } from '../gl/quads';

const VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec4 vI; // half width, length, seed, power
varying float vFade;
${AXIAL}
void main() {
  vQ = position.xy;
  vec3 way = q1.xyz - q0.xyz;
  float len = max(length(way), .01);
  vI = vec4(q2.x, len, q0.w, q1.w);
  vFade = q2.y;
  gl_Position = axial(q0.xyz, way / len, position.xy, q2.x, 0., len);
}
`;

/**
 * Lightning: a broken line between two points. Each corner is a random number, and between the corners
 * the line is straight, so it looks torn and not like a wave.
 */
const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec4 vI;
varying float vFade;
uniform vec3 uMint, uGold;
uniform float uOver;
${FAST_NOISE}
float corner(float k, float seed) { return fhash(vec3(k, seed * 61., seed * 23.)) - .5; }
float torn(float y, float step_, float seed) {
  float k = y / step_;
  return mix(corner(floor(k), seed), corner(floor(k) + 1., seed), fract(k));
}
void main() {
  float y = (vQ.y * .5 + .5) * vI.y;
  float x = vQ.x * vI.x;
  float ends = smoothstep(0., 1.4, y) * smoothstep(0., 1.1, vI.y - y);
  float at = (torn(y, 1.7, vI.z) * 1.9 + torn(y, .55, vI.z + .31) * .62) * ends;
  float d = abs(x - at);
  float w = .05 + vI.w * .022;
  float core = smoothstep(w, w * .3, d);
  float glow = w * 1.5 / (d + w * .8);
  // A thinner arm leaves the line somewhere and runs out into nothing.
  float from = vI.y * (.15 + .5 * fract(vI.z * 7.7));
  float run = clamp((y - from) / 4.2, 0., 1.);
  float arm = at + run * 2.6 * (fract(vI.z * 13.1) > .5 ? 1. : -1.) + torn(y, .7, vI.z + .77) * .7 * run;
  float side = smoothstep(w * .7, w * .1, abs(x - arm)) * step(from, y) * (1. - run) * step(.01, run);
  vec3 tint = mix(uMint, uGold, uOver);
  float edge = smoothstep(1., .55, abs(vQ.x)) * smoothstep(0., .5, y) * smoothstep(0., .5, vI.y - y);
  vec3 col = tint * (glow * glow * 2.4 + side * 2.6) + mix(tint, vec3(1.), .8) * core * 6.5;
  gl_FragColor = vec4(col * edge * vFade, 1.);
}
`;

interface Bolt {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  age: number;
  power: number;
  seed: number;
}

const CAPACITY = 240;
const LIFE = 0.15;

/** All lightning of the player: the Arc, Thunderhead and the storm coil. */
export class BoltsView {
  private readonly quads = new Quads(CAPACITY, 3, {
    name: 'bolts',
    vertex: VERTEX,
    fragment: FRAGMENT,
    uniforms: {
      uMint: { value: new Color(0x58f0dc) },
      uGold: { value: new Color(0xffc24a) },
      uOver: { value: 0 },
      uNoise: noiseUniform,
    },
    settings: { ...ADDITIVE, depthTest: false },
  });
  private readonly bolts: Bolt[] = Array.from({ length: CAPACITY }, () => ({
    ax: 0,
    az: 0,
    bx: 0,
    bz: 0,
    age: LIFE,
    power: 0,
    seed: 0,
  }));
  private head = 0;

  get mesh() {
    return this.quads.mesh;
  }

  constructor() {
    this.quads.mesh.renderOrder = 24;
  }

  handle(e: SimEvent): void {
    if (e.t !== 'arc') return;
    for (let i = 0; i + 3 < e.points.length; i += 2) {
      const b = this.bolts[this.head]!;
      this.head = (this.head + 1) % CAPACITY;
      b.ax = e.points[i]!;
      b.az = e.points[i + 1]!;
      b.bx = e.points[i + 2]!;
      b.bz = e.points[i + 3]!;
      b.age = 0;
      b.power = e.power;
      b.seed = Math.random();
    }
  }

  clear(): void {
    for (const b of this.bolts) b.age = LIFE;
  }

  update(dt: number, over: boolean): void {
    const { quads } = this;
    quads.uniforms.uOver!.value = over ? 1 : 0;
    quads.begin();
    for (const b of this.bolts) {
      if (b.age >= LIFE) continue;
      const k = 1 - b.age / LIFE;
      // It jumps to another place while it fades.
      const seed = (b.seed + Math.floor(b.age * 28) * 0.37) % 1;
      const o = quads.push();
      if (o >= 0) quads.data.set([b.ax, 0.2, b.az, seed, b.bx, 0.2, b.bz, b.power, 2.6, k * k, 0, 0], o);
      b.age += dt;
    }
    quads.end();
  }

  dispose(): void {
    this.quads.dispose();
  }
}
