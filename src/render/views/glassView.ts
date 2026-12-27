import { Color, DoubleSide } from 'three';
import { clamp01, easeOutCubic } from '@/core/math';
import { GLASS_X } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { World } from '@/sim/world';
import { Quads } from '../gl/quads';

/** From behind the last enemy to below the ship. */
const FAR = -68;
const NEAR = 10;
const FOOT = -1.2;
const TOP = 3.2;
/** Seconds until a wall stands, until it has melted, and until the ring of a shot is gone. */
const RISE = 0.6;
const MELT = 0.45;
const RING = 0.5;
const RING_SIZE = 3;
const MOST_RINGS = 24;

const VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec3 vAt; // z, height 0..1, kind
varying vec4 vB;
void main() {
  vQ = position.xy;
  vB = q1;
  float h = position.y * .5 + .5;
  vec3 p = q0.w > .5
    ? vec3(q0.x, position.y * q0.z, q0.y + position.x * q0.z)
    : vec3(q0.x, mix(${FOOT.toFixed(1)}, ${TOP.toFixed(1)}, h), mix(q0.y, q0.z, position.x * .5 + .5));
  vAt = vec3(p.z, h, q0.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec3 vAt;
varying vec4 vB;
uniform float uTime;
uniform vec3 uTint;
float hash(float n) { return fract(sin(n * 91.7) * 43758.5); }
void main() {
  if (vAt.z > .5) {
    // The ring of a shot that has just come back
    float t = vB.x;
    float r = length(vQ);
    float ring = exp(-abs(r - .12 - t * .74) * mix(18., 9., t)) * (1. - t) * (1. - t);
    float star = exp(-r * 8.) * pow(1. - t, 4.) * 4.;
    gl_FragColor = vec4(uTint * (ring * 2.4 + star) * smoothstep(1., .85, r), 0.);
    return;
  }
  float z = vAt.x;
  float h = vAt.y;
  float power = vB.y;
  // It grows from far away towards the ship, with a bright edge.
  float front = mix(${FAR.toFixed(1)}, ${(NEAR + 8).toFixed(1)}, vB.x);
  float shown = smoothstep(0., 5., front - z);
  float lead = exp(-abs(front - z) * .4) * step(z, front) * smoothstep(1., .8, vB.x);
  // Panes of different brightness, each cut at the same angle
  float u = z * .13 + h * .4 + vB.z * 7.;
  float cell = floor(u);
  float f = fract(u);
  float cut = smoothstep(.035, .0, min(f, 1. - f));
  // The two walls differ. What comes from the corners is never quite even, so it is made a whole number first.
  float side = floor(vB.z * 10. + .5);
  float pane = hash(cell + side * 40.);
  float sheen = pow(max(0., sin(z * .11 + pane * 5. - uTime * 1.1)), 10.);
  float foot = exp(-h * 26.);
  float rim = exp(-(1. - h) * 34.);
  float haze = smoothstep(${FAR.toFixed(1)}, -36., z);
  float lit = .05 + pane * .1 + sheen * .3 + cut * .3 + rim * .32 + foot * 1.5 + lead * 2.2;
  float cover = .16 + pane * .12 + foot * .6;
  gl_FragColor = vec4(uTint * lit, cover) * shown * power * mix(.45, 1., haze);
}
`;

/** The two walls that send every shot back once. They stand just outside of where a ship can fly. */
export class GlassView {
  readonly quads = new Quads(2 + MOST_RINGS, 2, {
    name: 'glass',
    vertex: VERTEX,
    fragment: FRAGMENT,
    // Neither red nor mint: the wall itself does no harm and is nobody's friend.
    uniforms: { uTime: { value: 0 }, uTint: { value: new Color(0xb9dfe8) } },
    settings: { depthTest: false, side: DoubleSide },
  });
  /** 0 when a wall begins to grow, 1 when it stands. */
  private open = 0;
  /** 1 while it stands, 0 when it has melted. */
  private power = 0;
  private next = 0;
  private readonly rings = Array.from({ length: MOST_RINGS }, () => ({ x: 0, z: 0, left: 0 }));

  constructor() {
    // Everything that flies is drawn over it.
    this.quads.mesh.renderOrder = 12;
  }

  handle(e: SimEvent): void {
    if (e.t !== 'glassHit') return;
    Object.assign(this.rings[this.next]!, { x: Math.sign(e.x) * GLASS_X, z: e.z, left: RING });
    this.next = (this.next + 1) % MOST_RINGS;
  }

  clear(): void {
    this.open = this.power = 0;
    for (const r of this.rings) r.left = 0;
  }

  update(w: World, time: number, dt: number): void {
    const { quads } = this;
    if (w.glass.left > 0) {
      // A wall that has started to melt stands again at once, only a new one has to grow.
      this.power = 1;
      this.open = Math.min(1, this.open + dt / RISE);
    } else {
      this.power = Math.max(0, this.power - dt / MELT);
      if (this.power === 0) this.open = 0;
    }
    quads.uniforms.uTime!.value = time % 100;
    quads.begin();
    if (this.power > 0) {
      const open = easeOutCubic(this.open);
      this.push(-GLASS_X, FAR, NEAR, 0, open, this.power, 0.3);
      this.push(GLASS_X, FAR, NEAR, 0, open, this.power, 0.8);
    }
    for (const r of this.rings) {
      if (r.left <= 0) continue;
      this.push(r.x, r.z, RING_SIZE, 1, clamp01(1 - r.left / RING), 1, 0);
      r.left -= dt;
    }
    quads.end();
  }

  private push(x: number, a: number, b: number, kind: number, age: number, power: number, seed: number): void {
    const o = this.quads.push();
    if (o >= 0) this.quads.data.set([x, a, b, kind, age, power, seed, 0], o);
  }

  dispose(): void {
    this.quads.dispose();
  }
}
