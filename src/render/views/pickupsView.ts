import { CanvasTexture, Color, Euler, Group, LinearMipmapLinearFilter, Quaternion, Vector3 } from 'three';
import { clamp01, lerp } from '@/core/math';
import { ICONS, type IconId } from '@/content/icons';
import { PICKUP_COLORS } from '@/content/pickups';
import { LIMITS } from '@/sim/config';
import type { PickupId, WeaponId } from '@/sim/types';
import type { World } from '@/sim/world';
import { Instances } from '../gl/instances';
import { Quads } from '../gl/quads';
import { Kit } from '../kit';
import { createHullMaterial } from '../materials/hull';
import { P } from '../models/paints';

const GRID = 4;
const CELL = 160;
const ORDER: IconId[] = [
  'power',
  'pulse',
  'scatter',
  'lance',
  'shield',
  'repair',
  'missile',
  'drone',
  'nova',
  'life',
  'salvage',
];

/** Icons in the red channel, a blurred copy for the glow in the green one. */
const iconAtlas = (): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GRID * CELL;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'lighter';
  ORDER.forEach((id, i) => {
    const path = new Path2D(ICONS[id]);
    const x = (i % GRID) * CELL;
    const y = Math.floor(i / GRID) * CELL;
    const scale = (CELL * 0.62) / 24;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, CELL, CELL);
    ctx.clip();
    ctx.translate(x + CELL * 0.19, y + CELL * 0.19);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#f00';
    ctx.fill(path, 'evenodd');
    // The shape is drawn far outside the canvas, only its blurred shadow lands inside the cell.
    ctx.shadowColor = '#0f0';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetX = 4000;
    ctx.setTransform(scale, 0, 0, scale, x + CELL * 0.19 - 4000, y + CELL * 0.19);
    ctx.fillStyle = '#0f0';
    ctx.fill(path, 'evenodd');
    ctx.restore();
  });
  const t = new CanvasTexture(canvas);
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
};

const VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
varying vec4 vI; // icon, age, urgency, kind (0 crate, 1 salvage)
void main() {
  vQ = position.xy;
  vC = q1.rgb;
  vI = q2;
  vec4 mv = viewMatrix * vec4(q0.xyz, 1.);
  // A little towards the camera, so the frame does not cut through the icon.
  mv.xyz *= 1. - 1.4 / length(mv.xyz);
  mv.xy += position.xy * q0.w;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
varying vec4 vI;
uniform sampler2D uAtlas;
uniform float uTime;
void main() {
  float r = length(vQ);
  // Read before the branch: Direct3D cannot choose the right mip level inside one.
  vec2 uv = vQ / 1.24 + .5;
  vec2 cell = vec2(mod(vI.x, ${GRID}.), ${GRID - 1}. - floor(vI.x / ${GRID}.));
  vec2 t = texture2D(uAtlas, (cell + clamp(uv, .01, .99)) / ${GRID}.).rg;
  if (vI.w > .5) {
    float g = exp(-r * r * 5.) * smoothstep(1., .6, r);
    float star = exp(-abs(vQ.x) * 26.) * exp(-abs(vQ.y) * 3.4) + exp(-abs(vQ.y) * 26.) * exp(-abs(vQ.x) * 3.4);
    gl_FragColor = vec4(vC * (g * .75 + star * .9 * smoothstep(1., .5, r)), 0.);
    return;
  }
  // Blinks before it disappears
  float blink = mix(1., .35 + .65 * step(.5, fract(uTime * 5.)), vI.z);
  float disc = smoothstep(.62, .59, r);
  float ring = smoothstep(.62, .6, r) * smoothstep(.535, .56, r);
  float halo = exp(-max(r - .56, 0.) * 7.5) * smoothstep(1., .75, r) * (1. - disc);
  // Light that runs around the ring
  float a = atan(vQ.y, vQ.x);
  float run = pow(.5 + .5 * cos(a - uTime * 3.4 + vI.y), 10.);
  vec3 dark = vC * .05 + vec3(.004, .012, .016);
  vec3 col = dark * disc + vC * disc * (.16 + .22 * smoothstep(.2, .6, r));
  col += vC * ring * (1.6 + run * 5.);
  col = mix(col, mix(vC, vec3(1.), .55) * 3.4, t.x * disc);
  col += vC * t.y * disc * .7;
  col += vC * halo * (.65 + .25 * sin(uTime * 4. + vI.y));
  gl_FragColor = vec4(col * blink, disc * .86 * blink);
}
`;

const frameModel = () => {
  const k = new Kit();
  for (let i = 0; i < 3; i++) {
    k.group([0, 0, 0], [0, (i / 3) * Math.PI * 2, 0], () => {
      k.hoop(1.12, 0.075, P.steel, [0, 0, 0], [0, 0.22, 0], 14, 1.65, 6);
      k.slab(0.34, 0.2, 0.2, P.bone, [0, 0, 1.13]);
      k.box(0.18, 0.22, 0.05, P.whiteLamp, [0, 0, 1.23]);
    });
  }
  return k.build();
};

const gemModel = () => {
  const k = new Kit();
  const gold = { color: 0xffb23e, metal: 0.75, rough: 0.16, panel: 0 };
  k.lathe(
    [
      [0.001, 0.52],
      [0.24, 0.12],
      [0.24, -0.06],
      [0.001, -0.42],
    ],
    gold,
    [0, 0, 0],
    [-Math.PI / 2, 0, 0],
    6,
    0.1,
  );
  k.lathe(
    [
      [0.001, 0.36],
      [0.13, 0.05],
      [0.001, -0.28],
    ],
    { color: 0xffc85a, glow: 1.4 },
    [0, 0, 0],
    [-Math.PI / 2, 0, 0],
    6,
    0.1,
  );
  return k.build();
};

const turn = new Quaternion();
const spin = new Quaternion();
const UP = new Vector3(0, 1, 0);
const euler = new Euler();

/** Power-ups and salvage. */
export class PickupsView {
  readonly group = new Group();
  private readonly material = createHullMaterial({ panelScale: 3 });
  private readonly frames = new Instances(frameModel(), this.material, 24, { receive: false });
  private readonly gems = new Instances(gemModel(), this.material, LIMITS.pickups, { receive: false, shadow: false });
  private readonly faces = new Quads(LIMITS.pickups, 3, {
    name: 'pickup-faces',
    vertex: VERTEX,
    fragment: FRAGMENT,
    uniforms: { uAtlas: { value: null }, uTime: { value: 0 } },
  });
  private readonly colors = Object.fromEntries(
    Object.entries(PICKUP_COLORS).map(([id, hex]) => [id, new Color(hex)]),
  ) as Record<PickupId | WeaponId, Color>;

  constructor() {
    this.faces.uniforms.uAtlas!.value = iconAtlas();
    this.faces.mesh.renderOrder = 17;
    this.group.add(this.frames.mesh, this.gems.mesh, this.faces.mesh);
  }

  update(w: World, alpha: number, time: number): void {
    const { frames, gems, faces } = this;
    faces.uniforms.uTime!.value = time % 100;
    frames.begin();
    gems.begin();
    faces.begin();
    for (let i = 0; i < w.pickups.count; i++) {
      const p = w.pickups.items[i]!;
      const x = lerp(p.px, p.x, alpha);
      const z = lerp(p.pz, p.z, alpha);
      const born = clamp01(p.age / 0.25);
      const phase = p.id * 1.7;
      const o = faces.push();
      if (p.kind === 'salvage') {
        const size = (0.72 + Math.min(1, p.value / 8) * 0.55) * born * clamp01(p.life / 0.4);
        turn.setFromEuler(euler.set(0.5 + Math.sin(time * 1.3 + phase) * 0.4, time * 3 + phase, 0.3));
        gems.add(x, 0.1, z, turn, size, size, size, 0, 0, 0.1 + 0.1 * Math.sin(time * 6 + phase));
        const c = this.colors.salvage;
        if (o >= 0) faces.data.set([x, 0.1, z, size * 1.55, c.r * 0.9, c.g * 0.9, c.b * 0.9, 1, 0, phase, 0, 1], o);
        continue;
      }
      const bob = Math.sin(time * 2.1 + phase) * 0.12;
      const size = born * (1 + Math.sin(born * Math.PI) * 0.25);
      // The frame stands up towards the camera and turns around the icon.
      turn.setFromEuler(euler.set(0.85, 0, 0));
      turn.multiply(spin.setFromAxisAngle(UP, time * 1.1 + phase));
      frames.add(x, bob, z, turn, size, size, size, 0, 0, 0, 0);
      const icon = p.kind === 'weapon' ? p.variant : p.kind;
      const c = this.colors[icon as PickupId];
      if (o >= 0)
        faces.data.set(
          [x, bob, z, size * 1.62, c.r, c.g, c.b, 1, ORDER.indexOf(icon as IconId), phase, p.life < 3.5 ? 1 : 0, 0],
          o,
        );
    }
    frames.end();
    gems.end();
    faces.end();
  }

  dispose(): void {
    this.frames.dispose();
    this.gems.dispose();
    this.faces.dispose();
    this.material.dispose();
  }
}
