import { Color, Group, Quaternion, Euler } from 'three';
import { lerp } from '@/core/math';
import { LIMITS } from '@/sim/config';
import type { FriendlyShot, HostileShot } from '@/sim/types';
import type { World } from '@/sim/world';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { Instances } from '../gl/instances';
import { AXIAL, Quads } from '../gl/quads';
import { Kit } from '../kit';
import { createHullMaterial } from '../materials/hull';
import { P } from '../models/paints';
import type { Flames } from './flames';

const FRIENDLY: Record<FriendlyShot, number> = { bolt: 0, pellet: 1, drone: 2, missile: 0 };
const HOSTILE: Record<HostileShot, number> = { orb: 0, heavy: 1, shard: 2, needle: 3 };

/**
 * The colour rule of the game: mint belongs to the player, crimson with a white core is danger.
 * Danger is drawn last and has a dark edge, so it stays visible in front of the brightest sun.
 */
const DANGER = /* glsl */ `
varying vec2 vQ;
varying vec4 vI; // kind, age, seed, unused
uniform float uTime, uClear;
uniform vec3 uDanger, uHot;
${FAST_NOISE}
void main() {
  int kind = int(vI.x + .5);
  float beat = .5 + .5 * sin(vI.y * 15. + vI.z * 6.28);
  float core, body, r;
  if (kind == 3) {
    // Needle: a hot rod
    vec2 q = vec2(vQ.x * 2.2, max(abs(vQ.y) - .52, 0.) * 2.6);
    r = length(q);
    r *= 1. + .3 * smoothstep(0., 1., -vQ.y);
  } else {
    r = length(vQ) * 2.1;
  }
  if (kind == 2) {
    // Shard: a spinning four-pointed star
    float a = vI.y * 6. + vI.z * 9.;
    vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * vQ * 2.1;
    q = abs(q);
    float s = pow(q.x, .62) + pow(q.y, .62);
    r = pow(s, 1.62) * .8;
  }
  core = smoothstep(.72, .34, r);
  body = smoothstep(1.02, .9, r);
  vec3 col = uDanger * (.75 + .35 * beat) * 3.1;
  // Brighter rim, like hot glass
  col *= mix(.62, 1.35, smoothstep(.5, .92, r));
  if (kind == 1) {
    // Heavy: two arcs of fire turn around the core
    float a = atan(vQ.y, vQ.x);
    float arcs = smoothstep(.25, .9, sin(a * 2. - vI.y * 9.) * .5 + .5);
    col = mix(col * .8, uHot * 1.4, arcs * smoothstep(.5, .7, r) * smoothstep(1., .86, r));
    core = smoothstep(.52, .2, r + (vnoise(vec3(vQ * 4., vI.y * 3.)) - .5) * .25);
  }
  col = mix(col, vec3(7., 5.6, 4.8), core);
  float glow = exp(-max(r - .95, 0.) * 3.6) * (1. - body);
  float shade = smoothstep(1.75, 1., r) * mix(.62, .95, uClear);
  // Option for better visibility: a bone-white outline and a darker surrounding.
  float line = smoothstep(.06, .02, abs(r - 1.02)) * uClear;
  col += vec3(2.4, 2.2, 1.9) * line;
  body = max(body, line);
  glow *= 1. - uClear * .7;
  float a = max(body, shade);
  gl_FragColor = vec4(col * body + uDanger * glow * 1.15, a);
}
`;

const DANGER_VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec4 vI;
${AXIAL}
void main() {
  vQ = position.xy;
  vI = vec4(q1.x, q1.z, q1.w, 0.);
  float grow = mix(.35, 1., smoothstep(0., .09, q1.z));
  float r = q1.y * grow;
  if (q1.x > 2.5) {
    vec3 dir = vec3(-sin(q0.w), 0., -cos(q0.w));
    gl_Position = axial(q0.xyz, dir, position.xy, r * 1.7, r * 4.6, r * 3.4);
  } else {
    float size = r * 2.1 * (q1.x > 1.5 ? 1.25 : 1.12);
    vec4 mv = viewMatrix * vec4(q0.xyz, 1.);
    mv.xy += position.xy * size;
    gl_Position = projectionMatrix * mv;
  }
}
`;

const ENERGY_VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec4 vI;
${AXIAL}
void main() {
  vQ = position.xy;
  vI = vec4(q1.x, q1.z, q1.w, 0.);
  vec3 dir = vec3(-sin(q0.w), 0., -cos(q0.w));
  float grow = smoothstep(0., .045, q1.z);
  float len = q1.x < .5 ? 2.15 : (q1.x < 1.5 ? 1.05 : 1.35);
  float wide = (q1.x < .5 ? .36 : (q1.x < 1.5 ? .5 : .28)) * q1.y;
  gl_Position = axial(q0.xyz, dir, position.xy, wide, len * mix(.25, 1., grow), .8 * q1.y);
}
`;

const ENERGY = /* glsl */ `
varying vec2 vQ;
varying vec4 vI;
uniform vec3 uBolt, uPellet, uGold;
uniform float uOver;
void main() {
  vec3 tint = vI.x > .5 && vI.x < 1.5 ? uPellet : uBolt;
  tint = mix(tint, uGold, uOver);
  float along = clamp(vQ.y * .5 + .5, 0., 1.);
  // Drop shape: round nose, long fading tail
  float w = mix(.12, 1., smoothstep(0., .86, along)) * sqrt(max(0., 1. - pow(max(0., (along - .86) / .14), 2.)));
  float x = abs(vQ.x) / max(w, .02);
  float body = smoothstep(1., .15, x) * step(.001, w);
  float core = smoothstep(.5, .0, x) * smoothstep(.15, .85, along);
  float fade = smoothstep(0., .5, along);
  vec3 col = tint * body * fade * 1.9 + mix(tint, vec3(1.), .75) * core * 3.6;
  gl_FragColor = vec4(col, 0.);
}
`;

const missileModel = () => {
  const k = new Kit();
  k.lathe(
    [
      [0.001, 0.62],
      [0.06, 0.5],
      [0.1, 0.3],
      [0.105, -0.35],
      [0.075, -0.5],
      [0.06, -0.48],
    ],
    P.bone,
    [0, 0, 0],
    [0, Math.PI, 0],
    12,
  );
  k.tube(0.108, 0.108, 0.1, P.flame, [0, 0, -0.18], [0, 0, 0], 12);
  for (let i = 0; i < 4; i++)
    k.group([0, 0, 0.36], [0, 0, (i / 4) * Math.PI * 2 + Math.PI / 4], () =>
      k.box(0.02, 0.2, 0.2, P.flame, [0, 0.16, 0]),
    );
  k.ball(0.055, P.mint, [0, 0, 0.5]);
  return k.build();
};

const turn = new Quaternion();
const euler = new Euler(0, 0, 0, 'YXZ');

export class ShotsView {
  readonly group = new Group();
  private readonly danger = new Quads(LIMITS.hostileShots, 2, {
    name: 'danger-shots',
    vertex: DANGER_VERTEX,
    fragment: DANGER,
    uniforms: {
      uTime: { value: 0 },
      uClear: { value: 0 },
      uDanger: { value: new Color(0xff2446) },
      uHot: { value: new Color(0xffb04a) },
      uNoise: noiseUniform,
    },
    settings: { depthTest: false },
  });
  private readonly energy = new Quads(LIMITS.friendlyShots, 2, {
    name: 'energy-shots',
    vertex: ENERGY_VERTEX,
    fragment: ENERGY,
    uniforms: {
      uBolt: { value: new Color(0x55f2d2) },
      uPellet: { value: new Color(0xa6f59a) },
      uGold: { value: new Color(0xffc04a) },
      uOver: { value: 0 },
    },
  });
  private readonly missiles = new Instances(missileModel(), createHullMaterial({ panelScale: 4 }), 60, {
    receive: false,
  });

  constructor() {
    this.energy.mesh.renderOrder = 18;
    this.danger.mesh.renderOrder = 40;
    this.group.add(this.energy.mesh, this.danger.mesh, this.missiles.mesh);
  }

  /** Stronger outlines around enemy shots. */
  set clear(on: boolean) {
    this.danger.uniforms.uClear!.value = on ? 1 : 0;
  }

  update(w: World, alpha: number, flames: Flames): void {
    const { danger, energy, missiles } = this;
    danger.begin();
    for (let i = 0; i < w.hostile.count; i++) {
      const s = w.hostile.items[i]!;
      const o = danger.push();
      if (o < 0) break;
      const d = danger.data;
      d[o] = lerp(s.px, s.x, alpha);
      d[o + 1] = lerp(s.py, s.y, alpha);
      d[o + 2] = lerp(s.pz, s.z, alpha);
      d[o + 3] = s.heading;
      d[o + 4] = HOSTILE[s.kind as HostileShot];
      // Drawn a little larger than the part that hurts, so every near miss is a real one.
      d[o + 5] = s.r * 1.12;
      d[o + 6] = s.age;
      d[o + 7] = (s.id * 0.618) % 1;
    }
    danger.end();

    energy.uniforms.uOver!.value = w.player.overdriveT > 0 ? 1 : 0;
    energy.begin();
    missiles.begin();
    for (let i = 0; i < w.friendly.count; i++) {
      const s = w.friendly.items[i]!;
      const x = lerp(s.px, s.x, alpha);
      const y = lerp(s.py, s.y, alpha);
      const z = lerp(s.pz, s.z, alpha);
      if (s.kind === 'missile') {
        turn.setFromEuler(euler.set(0, s.heading, s.age * 5));
        missiles.add(x, y, z, turn, 1.15, 1.15, 1.15);
        flames.add(
          x + Math.sin(s.heading) * 0.55,
          y,
          z + Math.cos(s.heading) * 0.55,
          Math.sin(s.heading),
          0,
          Math.cos(s.heading),
          1.5,
          0.17,
          0.42,
          1.0,
          0.85,
          1.3,
        );
        continue;
      }
      const o = energy.push();
      if (o < 0) continue;
      const d = energy.data;
      d[o] = x;
      d[o + 1] = y;
      d[o + 2] = z;
      d[o + 3] = s.heading;
      d[o + 4] = FRIENDLY[s.kind as FriendlyShot];
      d[o + 5] = s.kind === 'bolt' ? 0.75 + Math.min(1, s.dmg / 11) * 0.45 : 1;
      d[o + 6] = s.age;
      d[o + 7] = 0;
    }
    energy.end();
    missiles.end();
  }

  dispose(): void {
    this.danger.dispose();
    this.energy.dispose();
    this.missiles.dispose();
  }
}
