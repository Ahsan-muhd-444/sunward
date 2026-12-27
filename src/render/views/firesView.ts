import { Color } from 'three';
import { clamp01, lerp } from '@/core/math';
import { LIMITS } from '@/sim/config';
import { fireSpread } from '@/sim/fires';
import type { World } from '@/sim/world';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { ADDITIVE, AXIAL, Quads } from '../gl/quads';
import type { Flames } from './flames';

const VERTEX = /* glsl */ `
varying vec2 vP;
varying vec4 vI; // length, radius, power, seed
${AXIAL}
void main() {
  vec3 way = q1.xyz - q0.xyz;
  float len = length(way);
  vec3 dir = len > .01 ? way / len : vec3(0., 0., -1.);
  float r = q0.w;
  float wide = r * 1.7;
  vP = vec2(position.x * wide, mix(-r, len + r, position.y * .5 + .5));
  vI = vec4(len, r, q1.w, q2.x);
  gl_Position = axial(q0.xyz, dir, position.xy, wide, r, len + r);
}
`;

/** A line of burning copper: turquoise, with a pale heart. */
const FRAGMENT = /* glsl */ `
varying vec2 vP;
varying vec4 vI;
uniform float uTime;
uniform vec3 uCool, uHeart;
${FAST_NOISE}
void main() {
  float past = max(max(-vP.y, vP.y - vI.x), 0.);
  float d = length(vec2(vP.x, past)) / vI.y;
  vec3 q = vec3(vP.x * .8, vP.y * .55 + uTime * 2.6, vI.w * 40. + uTime * 1.4);
  vec2 bend = vnoise4(q * .8).xy - .5;
  float n = vfbm(q * 1.5 + vec3(bend * 2.4, 0.)) * 1.15;
  float tongues = vnoise(vec3(vP.x * 2.6, vP.y * 1.3 + uTime * 7., vI.w * 9.));
  float body = smoothstep(1.05, .15, d + (n - .5) * 1.1);
  float hot = smoothstep(.62, .05, d + (tongues - .5) * .75);
  vec3 col = uCool * body * (.55 + tongues * 1.1) * 1.5 + uHeart * hot * 1.7;
  gl_FragColor = vec4(col * vI.z, 1.);
}
`;

/** Fire that lies on the field, and small flames on everything that burns. */
export class FiresView {
  private readonly quads = new Quads(LIMITS.fires, 3, {
    name: 'fires',
    vertex: VERTEX,
    fragment: FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uCool: { value: new Color(0x25d9c0) },
      uHeart: { value: new Color(0xd8ffe6) },
      uNoise: noiseUniform,
    },
    settings: { ...ADDITIVE, depthTest: false },
  });

  get mesh() {
    return this.quads.mesh;
  }

  constructor() {
    this.quads.mesh.renderOrder = 15;
  }

  update(w: World, alpha: number, time: number, flames: Flames): void {
    const { quads } = this;
    quads.uniforms.uTime!.value = time % 100;
    quads.begin();
    w.fires.forEach((f) => {
      const o = quads.push();
      if (o < 0) return;
      const power = clamp01(f.life / 0.45) * clamp01(f.age / 0.08 + 0.3);
      const far = fireSpread(f);
      const x = lerp(f.x, f.x2, far);
      const z = lerp(f.z, f.z2, far);
      quads.data.set([f.x, 0, f.z, f.r, x, 0, z, power, (f.id * 0.618) % 1, 0, 0, 0], o);
    });
    quads.end();

    w.enemies.forEach((e) => {
      if (e.burn > 0) burning(flames, lerp(e.px, e.x, alpha), lerp(e.py, e.y, alpha), lerp(e.pz, e.z, alpha), e, time);
    });
    for (const p of w.boss?.parts ?? []) if (p.burn > 0 && p.state === 'open') burning(flames, p.x, p.y, p.z, p, time);
  }

  dispose(): void {
    this.quads.dispose();
  }
}

const burning = (
  flames: Flames,
  x: number,
  y: number,
  z: number,
  it: { id: number; r: number; burn: number },
  time: number,
): void => {
  const k = clamp01(it.burn / 0.6);
  for (let i = 0; i < 3; i++) {
    const a = it.id * 2.1 + i * 2.1;
    const beat = 0.8 + 0.2 * Math.sin(time * 23 + a * 3);
    flames.add(
      x + Math.sin(a) * it.r * 0.5,
      y + it.r * 0.3,
      z + Math.cos(a) * it.r * 0.4,
      Math.sin(a) * 0.22,
      0.45,
      0.86,
      it.r * 1.7 * beat * k,
      it.r * 0.27 * k,
      0.24,
      1,
      0.8,
      0.85 * k,
    );
  }
};
