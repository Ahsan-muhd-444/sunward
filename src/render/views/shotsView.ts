import { Color, Group, Quaternion, Euler } from 'three';
import { lerp } from '@/core/math';
import { LIMITS } from '@/sim/config';
import type { FriendlyShot, HostileShot, Shot } from '@/sim/types';
import type { World } from '@/sim/world';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { Instances } from '../gl/instances';
import { AXIAL, Quads } from '../gl/quads';
import { Kit } from '../kit';
import { createHullMaterial } from '../materials/hull';
import { P } from '../models/paints';
import type { Flames } from './flames';

const FRIENDLY: Record<FriendlyShot, number> = {
  bolt: 0,
  pellet: 1,
  drone: 2,
  missile: 0,
  flame: 3,
  disc: 4,
  swarm: 5,
  slug: 6,
  splinter: 7,
};
const HOSTILE: Record<HostileShot, number> = { orb: 0, heavy: 1, shard: 2, needle: 3, seeker: 4, veil: 5 };

/**
 * The colour rule of the game: mint belongs to the player, crimson with a white core is danger.
 * Danger is drawn last and has a dark edge, so it stays visible in front of the brightest sun.
 */
const DANGER = /* glsl */ `
varying vec2 vQ;
varying vec4 vI; // kind, age, seed
uniform float uTime, uClear;
uniform vec3 uDanger, uHot;
${FAST_NOISE}
void main() {
  int kind = int(vI.x + .5);
  float beat = .5 + .5 * sin(vI.y * 15. + vI.z * 6.28);
  float core, body, r;
  float tail = 0.;
  if (kind == 4) {
    // Seeker: an arrowhead, so everybody sees where it is going, with a flame behind it
    float along = mix(-5., 2.6, vQ.y * .5 + .5);
    float across = abs(vQ.x) * 2.5;
    float front = (along + across * 1.15 - 1.5) * .8;
    float back = (-.6 - along - across * .35) * 1.4;
    r = 1. + max(front, back);
    float t = clamp((-along - .4) / 4.4, 0., 1.);
    float wave = vnoise(vec3(along * 1.4 + uTime * 22., vQ.x * 3., vI.z * 30.));
    tail = (1. - t) * (1. - t) * smoothstep(1., .1, across / mix(.95, .15, t)) * step(.001, t) * (.55 + .9 * wave);
  } else if (kind == 3) {
    // Needle: a hot rod
    vec2 q = vec2(vQ.x * 2.2, max(abs(vQ.y) - .52, 0.) * 2.6);
    r = length(q);
    r *= 1. + .3 * smoothstep(0., 1., -vQ.y);
  } else if (kind == 5) {
    // Veil: a curtain of light. The hem hurts, one line without a gap. What hangs from it only glows
    float hem = vQ.y - .13 * sin(vQ.x * .8 + uTime * 4.) - .06 * sin(vQ.x * 2.3 - uTime * 7.);
    r = abs(hem) * 2.4;
    float folds = vnoise(vec3(vQ.x * .9 + uTime * .5, uTime * .9, vQ.y * .1)) * .6
                + vnoise(vec3(vQ.x * 3.4 - uTime * 1.2, uTime * 1.6, 3.)) * .4;
    tail = step(0., hem) * exp(-hem * .55) * smoothstep(.22, .8, folds) * smoothstep(4.6, 2.2, hem);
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
  vec3 fire = (uDanger * 2.2 + uHot * tail * 1.4) * tail * (1. - body);
  gl_FragColor = vec4(col * body + uDanger * glow * 1.15 + fire, a);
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
  if (q1.x > 4.5) {
    // One link ends where the next one begins. The two at the ends of the wall reach out of the picture, so nobody
    // looks for a way around them
    float x = q0.x + position.x * .755;
    if (abs(q0.x) > 20.5 && position.x * q0.x > 0.) x += sign(q0.x) * 50.;
    // The hem lies in the plane of the fight. The rest leans back and hangs above it
    float up = (position.y * .5 + .5) * 6. - 1.2;
    vQ = vec2(x, up);
    vec3 p = vec3(x, q0.y + up * .45, q0.z - up * .9);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  } else if (q1.x > 3.5) {
    vec3 dir = vec3(-sin(q0.w), 0., -cos(q0.w));
    gl_Position = axial(q0.xyz, dir, position.xy, r * 2.5, r * 5., r * 2.6);
  } else if (q1.x > 2.5) {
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
varying vec4 vI; // kind, age, seed, half length for slugs
${AXIAL}
void main() {
  vQ = position.xy;
  vI = vec4(q1.x, q1.z, q1.w, 0.);
  vec3 dir = vec3(-sin(q0.w), 0., -cos(q0.w));
  float grow = smoothstep(0., .045, q1.z);
  float size = q1.y;
  if (q1.x > 3.5 && q1.x < 4.5) {
    // Blades lie flat, so one sees them spin
    vec3 p = q0.xyz + vec3(position.x, 0., -position.y) * size * 1.55 * mix(.3, 1., grow);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    return;
  }
  if (q1.x > 2.5 && q1.x < 3.5) {
    // Flames get bigger on their way
    vec4 mv = viewMatrix * vec4(q0.xyz, 1.);
    mv.xy += position.xy * size * (1.3 + min(q1.z * 2.8, 1.5));
    gl_Position = projectionMatrix * mv;
    return;
  }
  float len = q1.x < .5 ? 2.15 : (q1.x < 1.5 ? 1.05 : 1.35);
  float wide = (q1.x < .5 ? .36 : (q1.x < 1.5 ? .5 : .28)) * size;
  float front = .8 * size;
  if (q1.x > 6.5) { len = 1.5; wide = .3; front = .5; }
  else if (q1.x > 5.5) { len = 13.; wide = size * 1.7; front = 1.8; }
  else if (q1.x > 4.5) { len = 2.2; wide = .5; front = .6; }
  gl_Position = axial(q0.xyz, dir, position.xy, wide, len * mix(.25, 1., grow), front);
}
`;

const ENERGY = /* glsl */ `
varying vec2 vQ;
varying vec4 vI;
uniform vec3 uBolt, uPellet, uGold, uSting;
uniform float uOver, uTime;
${FAST_NOISE}
void main() {
  int kind = int(vI.x + .5);
  float age = vI.y;
  vec3 tint = kind == 1 || kind == 7 ? uPellet : (kind == 5 ? uSting : uBolt);
  tint = mix(tint, uGold, uOver);
  if (kind == 3) {
    // Dragonfire: a tongue of burning copper
    float r = length(vQ);
    float n = vfbm(vec3(vQ * 2.3 + vI.z * 19., age * 6. + uTime * 2.)) * 1.15;
    float life = clamp(age / .6, 0., 1.);
    float body = smoothstep(1., .1, r + (n - .5) * 1.5 + life * .35);
    float heart = smoothstep(.62, 0., r + (n - .5) * 1.1 + life * .5);
    gl_FragColor = vec4(tint * body * 1.5 * (1. - life * .7) + mix(tint, vec3(1.), .75) * heart * 2.6, 0.);
    return;
  }
  if (kind == 4) {
    // Blade: eight teeth, a bright edge and a hub
    float r = length(vQ) * 1.55;
    float a = atan(vQ.y, vQ.x) - age * 24.;
    float tooth = 1.06 - .26 * fract(a / 6.28318 * 8.);
    float body = smoothstep(tooth, tooth - .06, r) * smoothstep(.3, .36, r);
    float edge = body * smoothstep(tooth - .26, tooth - .02, r);
    float hub = smoothstep(.22, .12, r);
    float arcs = pow(.5 + .5 * cos(a * 2. + r * 5.), 3.);
    float glow = exp(-max(r - .9, 0.) * 5.5) * smoothstep(1.55, 1.1, r) * (1. - body);
    vec3 col = tint * (body * (.45 + arcs * .9) + glow * .8) + mix(tint, vec3(1.), .75) * (edge * 3.2 + hub * 3.);
    gl_FragColor = vec4(col, max(body, hub) * .55);
    return;
  }
  float along = clamp(vQ.y * .5 + .5, 0., 1.);
  if (kind == 6) {
    // Rail: a white needle that is too fast to follow, with rings of pressed light around it
    float x = abs(vQ.x);
    float tail = pow(along, 2.2);
    float nose = smoothstep(1., .985, along);
    float core = smoothstep(.17, .03, x) * tail;
    float body = exp(-x * x * 22.) * tail;
    float rings = pow(.5 + .5 * cos(along * 62.), 10.) * smoothstep(1., .55, x) * smoothstep(.25, .9, along);
    vec3 col = tint * (body * 2.6 + rings * .8 * along) + mix(tint, vec3(1.), .85) * core * 7.;
    gl_FragColor = vec4(col * nose, 0.);
    return;
  }
  if (kind == 5) {
    // Swarm: a wasp of light. Two wings beat beside a slim body, and three sparks fly behind it
    vec2 p = vec2(abs(vQ.x) * .5, along * 2.8 - 2.15);   // in world units
    float body = smoothstep(.13, .06, length(p * vec2(1.2, .4)));
    float span = .3 + .16 * sin(age * 70. + vI.z * 40.);
    float wing = smoothstep(.1, .03, abs(p.y + p.x * .9 - .02)) * smoothstep(span, span - .16, p.x);
    float s = (-.36 - p.y) / .5;
    float n = floor(s);
    float r = .1 - n * .022;
    float sparks = step(0., s) * step(n, 2.5) * smoothstep(r, r * .3, length(vec2(p.x, (fract(s) - .5) * .5)));
    float glow = exp(-length(p * vec2(1., .6)) * 8.) * smoothstep(.5, .3, p.x);
    vec3 light = tint * (wing * 1.7 + sparks * (1. - n * .26) * 2. + glow * 1.3);
    gl_FragColor = vec4(light + mix(tint, vec3(1.), .8) * body * 4.5, 0.);
    return;
  }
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

/** Stronger shots look stronger. */
const sizeOf = (s: Shot): number => {
  if (s.kind === 'bolt') return 0.75 + Math.min(1, s.dmg / 11) * 0.45;
  return s.kind === 'flame' || s.kind === 'disc' || s.kind === 'slug' ? s.r : 1;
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
      uSting: { value: new Color(0xd2f56a) },
      uOver: { value: 0 },
      uTime: { value: 0 },
      uNoise: noiseUniform,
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

  update(w: World, alpha: number, time: number, flames: Flames): void {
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
    energy.uniforms.uTime!.value = time % 100;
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
      d[o + 5] = sizeOf(s);
      d[o + 6] = s.age;
      d[o + 7] = (s.id * 0.618) % 1;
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
