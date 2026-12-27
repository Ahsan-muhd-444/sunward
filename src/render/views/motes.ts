import {
  BufferAttribute,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three';
import type { MoteKind, SectorLook } from '../backdrop/looks';
import { CALM, calmShared } from '../calm';
import { ADDITIVE } from '../gl/quads';
import { retire } from '../gl/retire';

/** From the point where they come into view to the point behind the camera. */
const RANGE = 184;

const VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uTravel, uTime, uWidth;
uniform vec2 uDepth, uSize;
varying vec2 vQ;
varying float vA;
varying float vSeed;
varying float vTwist;

/** A line that always shows its broad side, and never gets thinner than a pixel and a half. */
vec4 ribbon(vec3 at, vec3 along, float side, float halfWidth) {
  vec3 p = (viewMatrix * vec4(at, 1.)).xyz;
  vec3 d = (viewMatrix * vec4(along, 0.)).xyz;
  vec3 s = normalize(cross(d, -p) + 1e-6);
  return projectionMatrix * vec4(p + s * side * max(halfWidth, -p.z * .0011), 1.);
}

void main() {
  vec4 s = fract(aSeed.wxyz * vec4(7.3, 3.7, 5.1, 9.7));
  float size = mix(uSize.x, uSize.y, s.x * s.x);
  float way = mod(aSeed.z * ${RANGE.toFixed(1)} + uTravel * mix(.8, 1.2, s.y), ${RANGE.toFixed(1)});
  vec3 at = vec3((aSeed.x - .5) * uWidth, mix(uDepth.x, uDepth.y, aSeed.y), way - ${(RANGE - 34).toFixed(1)});
  vA = smoothstep(0., 40., way) * smoothstep(${RANGE.toFixed(1)}, ${(RANGE - 26).toFixed(1)}, way);
  vQ = position.xy;
  vSeed = aSeed.w;
  vTwist = 1.;
#if KIND == 0
  // Ribbons of light that came off the curtains. They turn like silk under water: broad and pale, then narrow and bright.
  float k = position.y, turn = (s.z - .5) * 1.3;
  vec3 dir = vec3(sin(turn), (s.w - .5) * .3, -cos(turn)), across = vec3(cos(turn), .35, sin(turn));
  float l = size, bend = k * 1.7 + uTime * .23 + s.y * 40.;
  vec3 p = at + dir * k * l + across * (sin(bend) + .16 * sin(bend * 1.9 + s.x * 9.)) * l * .13;
  vec3 along = dir * l + across * (cos(bend) * 1.7 + .52 * cos(bend * 1.9 + s.x * 9.)) * l * .13;
  vTwist = .16 + .84 * abs(sin(k * 1.9 + uTime * .17 + s.w * 20.));
  gl_Position = ribbon(p, along, position.x, .62 * vTwist);
#elif KIND == 4
  // Sparks that fall towards the hole, so they fly the same way as we do, only faster.
  at.z = 34. - way;
  vA = smoothstep(0., 20., way) * smoothstep(${RANGE.toFixed(1)}, ${(RANGE - 60).toFixed(1)}, way);
  vA *= .55 + .45 * sin(uTime * (3. + 4. * s.y) + s.z * 40.);
  at.x *= 1. - way / ${(RANGE * 2.4).toFixed(1)};
  at.y += way * .06 + sin(uTime * .5 + s.w * 30.) * .8;
  vec3 dir = normalize(vec3(-at.x * .0016, .06, -1.));
  gl_Position = ribbon(at + dir * position.y * size, dir, position.x, .035);
#else
  at += vec3(sin(uTime * .31 + s.x * 40.), sin(uTime * .23 + s.y * 40.), 0.) * (1.2 + size);
  #if KIND == 1
  // Every few seconds the beam of the dead star runs over them.
  float sweep = at.x / uWidth * 2. - fract(uTime / 7.5) * 3.4 + 1.7;
  vA *= .4 + 2.2 * exp(-sweep * sweep * 14.);
  #endif
  float a = uTime * (.3 + .9 * s.z) + s.w * 30.;
  #if KIND == 3
  // Thin flakes of glass. Whenever one of them faces the light, it flashes up for a moment.
  float b = uTime * (.2 + .7 * s.y) + s.z * 30.;
  vec3 u = vec3(cos(a), 0., sin(a)), n = normalize(vec3(sin(a) * cos(b), sin(b), -cos(a) * cos(b)));
  vec3 v = cross(n, u);
  at += (u * vQ.x + v * vQ.y * .7) * size;
  float glint = abs(dot(n, normalize(vec3(.2, .75, .62))));
  vA *= .12 + pow(glint, 16.) * 1.7;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
  #else
  vec4 mv = viewMatrix * vec4(at, 1.);
  mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * vQ * max(size, -mv.z * .0014);
  gl_Position = projectionMatrix * mv;
  #endif
#endif
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying float vA;
varying float vSeed;
varying float vTwist;
uniform vec3 uColor, uHot;
uniform float uPower, uTime;
${CALM}
void main() {
  float r = length(vQ);
#if KIND == 0
  float ends = 1. - vQ.y * vQ.y;
  float runner = fract(uTime * .07 + vSeed * 9.) * 3. - 1.5;
  float d = (vQ.y - runner) * 4.;
  float x = vQ.x * vQ.x, soft = (1. - x) * (1. - x);
  float a = soft * (.07 + .07 / vTwist) * ends * ends * (.35 + 1.5 * exp(-d * d));
  vec3 col = mix(uColor, uHot, .25 + .6 * exp(-d * d) * soft);
#elif KIND == 1
  // Grains of ash, each with another ragged outline.
  float ang = atan(vQ.y, vQ.x);
  float edge = .62 + .2 * sin(ang * 3. + vSeed * 40.) + .14 * sin(ang * 5. + vSeed * 90.);
  float a = smoothstep(edge, edge - .35, r) * (.45 + .55 * fract(vSeed * 17.));
  vec3 col = mix(uColor, uHot, fract(vSeed * 5.) * .5);
#elif KIND == 2
  // Seeds: a warm core in a ball of fine hair.
  float ang = atan(vQ.y, vQ.x);
  float hair = .5 + .5 * sin(ang * 13. + vSeed * 60.) * sin(ang * 5. + vSeed * 20.);
  float ball = smoothstep(1., .5, r) * (.2 + .8 * r * r * hair);
  float a = ball * .8 + exp(-r * r * 9.) * .35 + exp(-r * r * 60.) * 1.6;
  vec3 col = mix(uColor, uHot, exp(-r * r * 9.)) * (.7 + .3 * sin(uTime * .9 + vSeed * 50.));
#elif KIND == 3
  vec2 q = abs(vQ);
  float a = smoothstep(1., .93, max(q.x + q.y * .55, q.y)) * (.55 + .45 * smoothstep(.55, .95, max(q.x + q.y * .55, q.y)));
  vec3 col = mix(uColor, uHot, .5);
#else
  float head = vQ.y * .5 + .5;
  float a = (1. - abs(vQ.x)) * head * head * smoothstep(1., .9, head);
  vec3 col = mix(uColor, uHot, head * head);
#endif
  gl_FragColor = vec4(calm(col) * a * vA * uPower, 1.);
}
`;

interface Swarm {
  kind: number;
  count: number;
  /** Height below the fight, from the highest to the lowest. */
  depth: [number, number];
  size: [number, number];
  width: number;
  /** Compared with the ship. */
  speed: number;
  power: number;
  /** Points along a line. Everything else is a square. */
  segments: number;
}

const SWARMS: Record<MoteKind, Swarm> = {
  threads: { kind: 0, count: 40, depth: [-15, -48], size: [8, 21], width: 150, speed: 15, power: 0.8, segments: 28 },
  ash: { kind: 1, count: 260, depth: [-12, -50], size: [0.06, 0.24], width: 130, speed: 20, power: 1, segments: 1 },
  spores: { kind: 2, count: 90, depth: [-13, -46], size: [0.3, 1.1], width: 120, speed: 13, power: 0.75, segments: 1 },
  flakes: { kind: 3, count: 170, depth: [-12, -44], size: [0.12, 0.6], width: 120, speed: 17, power: 1, segments: 1 },
  sparks: { kind: 4, count: 110, depth: [-16, -52], size: [0.8, 2.6], width: 170, speed: 26, power: 1.1, segments: 1 },
};

/** Light things that drift past below the fight. Their places are worked out on the graphics card. */
export class Motes {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly swarm: Swarm;
  private travel = 0;

  constructor(kind: MoteKind, look: SectorLook, density: number) {
    const swarm = SWARMS[kind];
    this.swarm = swarm;
    const n = Math.max(8, Math.round(swarm.count * density));
    const corners: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= swarm.segments; i++) {
      const y = (i / swarm.segments) * 2 - 1;
      corners.push(-1, y, 0, 1, y, 0);
      if (i < swarm.segments) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    }
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
    g.setIndex(index);
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    g.instanceCount = n;
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        name: `motes-${kind}`,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        defines: { KIND: swarm.kind },
        uniforms: {
          uTravel: { value: 0 },
          uTime: { value: 0 },
          uWidth: { value: swarm.width },
          uDepth: { value: swarm.depth },
          uSize: { value: swarm.size },
          uColor: { value: new Color(look.sky.gasB).lerp(new Color(look.dust.color), 0.35) },
          uHot: { value: new Color(look.dust.color) },
          uPower: { value: swarm.power },
          ...calmShared,
        },
        side: DoubleSide,
        ...ADDITIVE,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  /** `speed` is 1 in normal flight, `calm` is 1 during a fight. */
  update(dt: number, speed: number, time: number, calm: number): void {
    const u = this.mesh.material.uniforms;
    this.travel = (this.travel + this.swarm.speed * speed * dt) % (RANGE * 1000);
    u.uTravel!.value = this.travel;
    u.uTime!.value = time % 1000;
    u.uPower!.value = this.swarm.power * (1 - 0.72 * calm);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    retire(this.mesh.material);
  }
}
