import { Color, Euler, Group, Quaternion, Vector3 } from 'three';
import { clamp01, easeOutCubic, lerp } from '@/core/math';
import type { IconId } from '@/content/icons';
import { FAMILY_COLORS, FUSIONS, GIFTS, POWERS, readCard } from '@/content/powers';
import type { SimEvent } from '@/sim/events';
import { GATE_ARRIVE, GATE_LEAN, GATE_R, GATE_X } from '@/sim/gates';
import type { Card } from '@/sim/types';
import type { World } from '@/sim/world';
import { iconAtlas, readIcon } from '../gl/iconAtlas';
import { Instances } from '../gl/instances';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { Quads } from '../gl/quads';
import { chamfer, Kit, type V3 } from '../kit';
import { createHullMaterial } from '../materials/hull';
import { P } from '../models/paints';

const GRID = 6;
const ORDER: IconId[] = [
  ...Object.values(POWERS).map((p) => p.icon),
  ...(Object.keys(FUSIONS) as IconId[]),
  ...Object.values(GIFTS).map((g) => g.icon),
];
/** All icons that can stand in a gate, and the squares of the picture that holds them. */
export const GATE_ICONS = { list: ORDER, grid: GRID };

const VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
varying vec4 vI; // icon, age, power, seed
varying float vKind;
varying float vLen;
void main() {
  vQ = position.xy;
  vC = q1.rgb;
  vI = q2;
  vKind = q1.w;
  vLen = q0.w;
  vec3 p = q0.xyz;
  if (q1.w > .5) p += vec3(position.x * 2.6, 0., (.5 - position.y * .5) * q0.w);
  else p += vec3(position.x, position.y * cos(${GATE_LEAN}), -position.y * sin(${GATE_LEAN})) * q0.w * 1.45;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
varying vec4 vI;
varying float vKind;
varying float vLen;
uniform sampler2D uAtlas;
uniform float uTime;
${FAST_NOISE}
${readIcon(GRID)}
void main() {
  vec2 q = vQ * 1.45;
  float r = length(q);
  // Read before the branch: Direct3D cannot choose the right mip level inside one.
  vec2 t = icon(uAtlas, vI.x, q / 1.5 + .5);
  if (vKind > .5) {
    // The lane in front of a gate: arrows that run into it
    float y = (.5 - vQ.y * .5) * vLen;
    float x = abs(vQ.x);
    float arrow = fract((y - x * 1.5) * .42 + uTime * 1.7);
    float line = smoothstep(.0, .12, arrow) * smoothstep(.42, .24, arrow) * smoothstep(.72, .6, x);
    float side = smoothstep(.06, .0, abs(x - .86)) * .8;
    float fade = pow(1. - clamp(y / vLen, 0., 1.), 1.5) * smoothstep(0., .6, y);
    gl_FragColor = vec4(vC * (line * .75 + side) * fade * vI.z * .8, 0.);
    return;
  }
  float a = atan(q.y, q.x);
  // A film of light: calm in the middle, where the icon is, and wild at the rim
  float swirl = vfbm(vec3(cos(a + r * 2.2 - uTime * .7) * r * 3.2, sin(a + r * 2.2 - uTime * .7) * r * 3.2, uTime * .5 + vI.w * 9.)) * 1.15;
  float inside = smoothstep(1., .97, r);
  float rim = exp(-abs(r - .985) * 20.);
  float glow = exp(-max(r - 1., 0.) * 8.) * smoothstep(1.45, 1.1, r) * (1. - inside);
  float film = inside * (pow(r, 3.) * (.35 + swirl * 1.5) + .05 + swirl * .1);
  float run = pow(.5 + .5 * cos(a * 3. - uTime * 2.6), 6.);
  // The icon stands on a dark ground, otherwise a bright sky would swallow it.
  float ground = inside * smoothstep(1.05, .1, r) * .72;
  vec3 col = vC * (film * 1.5 + rim * (1.5 + run * 3.4) + glow * .75);
  col = mix(col, mix(vC, vec3(1.), .62) * 4.2, t.x);
  col += vC * t.y * .95 * inside;
  gl_FragColor = vec4(col * vI.z, max(ground, t.x) * vI.z);
}
`;

const frameModel = () => {
  const k = new Kit();
  const at = (a: number, r: number): V3 => [Math.sin(a) * r, 0, Math.cos(a) * r];
  for (let i = 0; i < 3; i++) {
    const mid = (i / 3) * Math.PI * 2;
    k.hoop(1.09, 0.036, P.steel, [0, 0, 0], [0, mid, 0], 26, 1.62, 6);
    k.hoop(1.03, 0.016, P.mech, [0, 0, 0], [0, mid, 0], 26, 1.62, 5);
    // Claws that hold the light
    k.group(at(mid - 0.24, 1.1), [0, mid - 0.24, 0], () => {
      k.loft(
        [
          chamfer(-0.13, 0, 0.05, 0.05, 0.05),
          chamfer(-0.02, 0, 0.13, 0.08, 0.08),
          chamfer(0.09, 0, 0.17, 0.09, 0.09),
          chamfer(0.17, 0, 0.09, 0.05, 0.05),
        ],
        (_x, _y, z) => (z < -0.06 ? P.flame : P.bone),
      );
      k.box(0.12, 0.2, 0.035, P.whiteLamp, [0, 0, 0.12]);
    });
  }
  return k.build();
};

const tint = new Color();
const turn = new Quaternion();
const spin = new Quaternion();
const lean = new Quaternion();
const UP = new Vector3(0, 1, 0);
const euler = new Euler();

/** Seconds a gate needs to go out after the choice. */
const OUT = 0.4;

/** Three gates of light, each with the sign of its power. */
export class GatesView {
  readonly group = new Group();
  private readonly material = createHullMaterial({ panelScale: 3 });
  private readonly frames = new Instances(frameModel(), this.material, 3, { receive: false });
  private readonly light = new Quads(6, 3, {
    name: 'gates',
    vertex: VERTEX,
    fragment: FRAGMENT,
    uniforms: { uAtlas: { value: null }, uTime: { value: 0 }, uNoise: noiseUniform },
    settings: { depthTest: false },
  });
  private cards: Card[] = [];
  private z = 0;
  private outT = 0;
  private chosen = -1;

  constructor() {
    this.light.uniforms.uAtlas!.value = iconAtlas(ORDER, GRID, 128);
    // Behind everything that flies, so that ships and shots stay easy to see.
    this.light.mesh.renderOrder = 12;
    this.group.add(this.frames.mesh, this.light.mesh);
  }

  handle(e: SimEvent): void {
    if (e.t !== 'power') return;
    this.outT = OUT;
    this.chosen = (GATE_X as readonly number[]).indexOf(e.x);
    this.z = e.z;
  }

  clear(): void {
    this.outT = 0;
  }

  update(w: World, alpha: number, time: number, dt: number): void {
    const { offer } = w;
    const { frames, light } = this;
    this.outT = Math.max(0, this.outT - dt);
    light.uniforms.uTime!.value = time % 100;
    frames.begin();
    light.begin();
    if (offer) {
      this.cards = offer.cards;
      const open = easeOutCubic(clamp01(offer.age / GATE_ARRIVE));
      const z = lerp(offer.pz, offer.z, alpha);
      GATE_X.forEach((x, i) => this.add(i, x, z, 0.35 + 0.65 * open, open, time, 1));
    } else if (this.outT > 0) {
      const k = 1 - this.outT / OUT;
      GATE_X.forEach((x, i) => {
        if (i === this.chosen) this.add(i, x, this.z, 1 + easeOutCubic(k) * 0.9, (1 - k) ** 2, time, 5);
        else this.add(i, x, this.z, 1 - k * k, (1 - k) ** 2, time, 0.4);
      });
    }
    frames.end();
    light.end();
  }

  private add(i: number, x: number, z: number, size: number, power: number, time: number, speed: number): void {
    const card = this.cards[i];
    if (!card || size < 0.02) return;
    const { icon, look } = readCard(card, 0);
    tint.set(FAMILY_COLORS[look]);
    const r = GATE_R * size;
    const o = this.light.push();
    if (o >= 0)
      this.light.data.set([x, 0, z, r, tint.r, tint.g, tint.b, 0, ORDER.indexOf(icon), time, power, i * 0.31], o);
    const lane = this.light.push();
    if (lane >= 0)
      this.light.data.set([x, -0.6, z + r * 0.7, 8, tint.r, tint.g, tint.b, 1, 0, time, power * power, i * 0.31], lane);
    // The ring lies flat in the model. Stand it up, lean it back and let it turn.
    lean.setFromEuler(euler.set(Math.PI / 2 - GATE_LEAN, 0, 0));
    turn.copy(lean).multiply(spin.setFromAxisAngle(UP, time * 0.35 * speed + i * 0.7));
    this.frames.add(x, 0, z, turn, r, r, r, 0, 0, power * 0.3, 0);
  }

  dispose(): void {
    this.frames.dispose();
    this.light.dispose();
    this.material.dispose();
  }
}
