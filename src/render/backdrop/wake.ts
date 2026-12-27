import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  type IUniform,
} from 'three';
import { Rng } from '@/core/rng';
import { CALM, calmShared } from '../calm';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { ADDITIVE } from '../gl/quads';
import { release, type Marvel } from './common';
import type { MarvelLook } from './looks';

const DEG = Math.PI / 180;

/** The line in which the pieces leave. s runs from 0, behind our back, to 1, where nobody can see them any more. */
const LINE = /* glsl */ `
vec3 line(float s) {
  float z = 34. * (exp(s * 4.75) - 1.) - 60.;
  float near = 1. / (1. + max(z, 0.) * .0021);
  float bend = sin(s * 5.2 + .5) * 38. * sqrt(near);
  return vec3(128. * near + 14. + bend, -104. * near - 6. + sin(s * 7.) * 9. * near, -z);
}
`;

const CURTAIN_VERTEX = /* glsl */ `
uniform float uTime;
varying vec2 vAt;
varying float vFace;
varying float vWhich;
varying float vEnds;
${FAST_NOISE}
/** The lower hem of a curtain. Large bends first, then folds, and the folds have folds of their own. */
vec3 hem(float u, float k) {
  float z = 190. * exp(u * 3.);
  float far = sqrt(z / 190.);
  float side = k < 1.5 ? -1. : 1.;
  float inner = 1. - mod(k, 2.);
  vec3 a = vnoise4(vec3(u * 3.7 + k * 11.3, uTime * .012, k * 5.1)).xyz - .5;
  vec3 b = vnoise4(vec3(u * 13. + k * 7.7 + a.x * 2., uTime * .035, k * 3.3 + 20.)).xyz - .5;
  vec3 c = vnoise4(vec3(u * 37. + k * 5.9 + b.x * 3., uTime * .06, k * 2.7 + 40.)).xyz - .5;
  vec2 fold = a.xy * vec2(170., 90.) + b.xy * vec2(96., 130.) + c.xy * vec2(22., 38.);
  float x = side * (mix(360., 185., inner) + (side > 0. ? 40. : 0.));
  // On the left we look down onto a hem, everywhere else they hang above us.
  float y = k < .5 ? -78. : k < 1.5 ? 96. : k < 2.5 ? -34. : 150.;
  return vec3(x + fold.x * far, (y + a.z * 110. + b.z * 34. + c.z * 7.) * far, -z + fold.y * far);
}
void main() {
  float u = position.x, h = position.y, k = position.z;
  vec3 p = hem(u, k);
  vec3 along = hem(u + .0012, k) - hem(u - .0012, k);
  float side = k < 1.5 ? -1. : 1.;
  vec3 up = normalize(vec3(side * .16, 1., .1));
  float far = pow(exp(u * 3.), .62);
  p += up * h * mix(300., 215., 1. - mod(k, 2.)) * far;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  // Where we look along the cloth of light, there is more of it behind each other.
  vec3 n = normalize(cross(mat3(modelViewMatrix) * along, mat3(modelViewMatrix) * up));
  vFace = dot(n, normalize(mv.xyz));
  vAt = vec2(u, h);
  vWhich = k;
  vEnds = smoothstep(0., .1, u) * smoothstep(1., .7, u);
  gl_Position = (projectionMatrix * mv).xyww;
}
`;

const CURTAIN = /* glsl */ `
uniform float uTime, uPower;
uniform vec3 uDeep, uTeal, uGreen, uPale;
varying vec2 vAt;
varying float vFace;
varying float vWhich;
varying float vEnds;
${CALM}
${FAST_NOISE}
void main() {
  float h = vAt.y, k = floor(vWhich + .5);
  float s = vAt.x * 44. + k * 13.;
  // Light runs along the cloth in slow waves, and in each wave rays stand next to each other.
  float wave = vnoise(vec3(s * .16 - uTime * .035, k * 3., uTime * .02));
  float tall = vnoise(vec3(s * .5, uTime * .05, k * 5. + 9.));
  float ray = vnoise(vec3(s * 2.6, h * .7, uTime * .11 + 3.));
  float fine = vnoise(vec3(s * 11., h * .5, uTime * .2 + 9.));
  fine = mix(fine, .5, smoothstep(.25, 1.1, fwidth(s * 11.)));
  float strand = (.3 + ray * ray * 1.5) * (.5 + fine);
  float reach = mix(.07, .34, tall) * (.55 + .9 * strand);
  float cloth = smoothstep(0., .022, h) * exp(-h / reach);
  float lace = exp(-pow((h - .026) / .014, 2.)) * (.5 + ray);
  // Far above the rays are soft and blue.
  float veil = smoothstep(0., .2, h) * smoothstep(1., .25, h) * .1 * (.4 + ray);
  float thick = 1. / max(abs(vFace), .13);
  float light = smoothstep(.16, .72, wave);
  vec3 tint = mix(uGreen, uTeal, smoothstep(.03, .3, h));
  tint = mix(tint, uDeep, smoothstep(.2, .7, h));
  vec3 col = tint * (cloth * strand * 1.15 + veil) + mix(uGreen, uPale, .6) * lace * .5;
  float dim = mod(k, 2.) > .5 ? .5 : 1.;
  gl_FragColor = vec4(calm(col * thick * light * vEnds * dim * uPower * .3), 1.);
}
`;

const TRAIL_VERTEX = /* glsl */ `
varying vec2 vAt;
${LINE}
void main() {
  float s = position.x;
  vec3 p = (modelViewMatrix * vec4(line(s), 1.)).xyz;
  vec3 along = mat3(modelViewMatrix) * (line(s + .004) - line(s - .004));
  vec3 side = normalize(cross(along, p));
  // It never gets thinner than a few pixels.
  p += side * position.y * max(length(p) * .008, 44. / (1. + s * 1.2));
  vAt = position.xy;
  gl_Position = (projectionMatrix * vec4(p, 1.)).xyww;
}
`;
const TRAIL = /* glsl */ `
uniform float uTime, uPower;
uniform vec3 uTeal, uGreen, uPale, uWarm;
varying vec2 vAt;
${CALM}
${FAST_NOISE}
void main() {
  float s = vAt.x, y = vAt.y;
  float flow = s * 26. - uTime * .07;
  // The dust of the shell, drawn out into hundreds of fine streaks. It is thick in some places and torn in others.
  vec4 slow = vnoise4(vec3(flow * .4, 2., uTime * .02));
  float v = y + (slow.x - .5) * .7 * (1.1 - s) + (slow.y - .5) * .16;
  float wide = .16 + .95 * slow.z * slow.z + .12 * slow.w;
  float clump = .3 + 1.5 * smoothstep(.2, .8, vnoise(vec3(flow * .9, v * 1.7, 6.)));
  float body = exp(-v * v * 6. / wide) * clump;
  float streaks = vnoise(vec3(flow * .16, v * 11., 4.)) * vnoise(vec3(flow * .3, v * 29., 8.)) * 3.2;
  float fine = vnoise(vec3(flow * .5, v * 83., 2.));
  float px = fwidth(v * 83.);
  streaks *= mix(.45 + fine * 1.1, 1., smoothstep(.4, 1.4, px));
  float mist = body * (.35 + .65 * vnoise(vec3(flow, v * 3., uTime * .03)));
  float ends = smoothstep(.14, .5, s) * smoothstep(1.02, .93, s);
  vec3 col = uTeal * mist * .24 + mix(uTeal, uPale, .38) * streaks * body * body * .27 + uPale * exp(-v * v * 90.) * .1 * s * s;
  col += uWarm * streaks * exp(-v * v * 22.) * .1 * smoothstep(.8, .3, s);
  gl_FragColor = vec4(calm(col * ends * smoothstep(1., .7, abs(y)) * uPower) * (1. - .5 * uCalm), 1.);
}
`;

const PIECE_VERTEX = /* glsl */ `
attribute vec4 aWay; // place in the line, distance from its middle, size
attribute vec4 aTurn; // axis, seed
attribute vec3 aBary;
uniform float uTime, uShow;
varying vec3 vN;
varying vec3 vView;
varying vec3 vBary;
varying vec3 vLocal;
varying float vSeed;
varying float vS;
${LINE}
vec3 tumble(vec3 p, vec3 axis, float a) {
  return p * cos(a) + cross(axis, p) * sin(a) + axis * dot(axis, p) * (1. - cos(a));
}
void main() {
  float s = fract(aWay.x + uTime * .0016);
  float a = aTurn.w * 40. + uTime * (.05 + .12 * fract(aTurn.w * 7.));
  float grow = smoothstep(0., .06, s) * smoothstep(1., .84, s) * uShow;
  vec3 at = line(s) + vec3(aWay.yz, (aWay.z - aWay.y) * .8) * (.5 + s * 1.3);
  vec3 p = at + tumble(position * aWay.w * grow, aTurn.xyz, a);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vN = mat3(modelViewMatrix) * tumble(normal, aTurn.xyz, a);
  vView = mv.xyz;
  vBary = aBary;
  vLocal = position;
  vSeed = aTurn.w;
  vS = s;
  gl_Position = grow > 0. ? projectionMatrix * mv : vec4(2., 2., 2., 1.);
}
`;

/** Black metal. The free sun behind us shines on it, the light of the curtains runs along its edges. */
const PIECE = /* glsl */ `
varying vec3 vN;
varying vec3 vView;
varying vec3 vBary;
varying vec3 vLocal;
varying float vSeed;
varying float vS;
uniform vec3 uTeal, uGreen, uPale, uWarm, uSunView;
uniform float uTime, uPower;
${CALM}
${FAST_NOISE}
void main() {
  // Dents and scratches, so that light never lies evenly on a plate.
  vec4 dent = vnoise4(vLocal * vec3(2.6, 3.4, 2.) + vSeed * 40.);
  float rough = vnoise(vLocal * vec3(31., 9., 5.) + vSeed * 20.);
  vec3 N = normalize(normalize(vN) + (dent.xyz - .5) * .5);
  vec3 V = -normalize(vView);
  if (dot(N, V) < 0.) N = -N;
  float edge = pow(1. - max(dot(N, V), 0.), 3.);
  float glint = pow(max(dot(N, normalize(uSunView + V)), 0.), 34.) * (.4 + rough);
  float sides = smoothstep(.1, 1., abs(N.x)) * .7 + max(N.y, 0.) * .3;
  vec3 col = vec3(.004, .0058, .0064) * (.5 + rough) + mix(uWarm, vec3(.8, .95, 1.), .7) * glint * .1 + uTeal * sides * (.012 + .05 * dent.w * rough);
  col += mix(uTeal, uGreen, .5) * edge * .34;
  // The same plates as on the sun: triangles inside of triangles, with joints that once let light through.
  float b = min(vBary.x, min(vBary.y, vBary.z));
  float wide = fwidth(b);
  if (b < .9) {
    float groove = smoothstep(wide * 1.6, wide * .4, abs(b - .07)) + smoothstep(wide * 1.4, wide * .3, abs(b - .19)) * .7;
    col *= 1. - groove * .55;
    col *= .75 + .4 * step(.07, b) + .3 * step(.19, b) * fract(vSeed * 7.3);
    float seam = smoothstep(.01 + wide, 0., abs(b - .13)) * step(.82, fract(vSeed * 11.));
    float beat = .6 + .4 * sin(uTime * (.4 + fract(vSeed * 5.)) + vSeed * 40.);
    col += vec3(1., .36, .1) * seam * beat * .7 * smoothstep(.75, .3, vS);
  }
  // Far away the mist of the line lies over them.
  col = mix(col, uTeal * .1, smoothstep(.55, 1., vS) * .7);
  gl_FragColor = vec4(calm(col * uPower), 1.);
}
`;

/** The first light at the end of the way: a cold star that swells and fades, slowly like a lighthouse. */
const STAR_VERTEX = /* glsl */ `
varying vec2 vQ;
void main() {
  vQ = vec2(position.x * 2. - 1., position.y);
  vec4 mv = modelViewMatrix * vec4(0., 0., -3600., 1.);
  mv.xy += vQ * 210.;
  gl_Position = (projectionMatrix * mv).xyww;
}
`;
const STAR = /* glsl */ `
varying vec2 vQ;
uniform float uTime, uPower;
uniform vec3 uTeal, uPale;
${CALM}
void main() {
  float d = length(vQ);
  if (d > 1.) discard;
  float swell = .62 + .38 * pow(.5 + .5 * sin(uTime * .42), 3.);
  float light = .0011 / (d * d + .00035) * swell + .012 / (d + .04) * swell;
  vec3 col = mix(uTeal, uPale, .75) * light * smoothstep(1., .3, d);
  gl_FragColor = vec4(calm(col * uPower), 1.);
}
`;

/** Four curtains, two on each side. x is the way along the hem, y the height, z the number of the curtain. */
const curtains = (steps: number): BufferGeometry => {
  const rows = [0, 0.06, 0.3, 1];
  const at: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < 4; k++)
    for (let i = 0; i <= steps; i++) {
      const n = at.length / 3;
      for (const h of rows) at.push(i / steps, h, k);
      if (i === steps) continue;
      for (let j = 0; j < rows.length - 1; j++) {
        const [a, b] = [n + j, n + j + rows.length];
        index.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
};

const strip = (steps: number): BufferGeometry => {
  const at: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    at.push(i / steps, -1, 0, i / steps, 1, 0);
    if (i < steps) index.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
};

/** A plate of the shell with one or two corners torn off, or a beam. Its radius is about 1. */
const pieceGeometry = (rng: Rng, kind: number): InstancedBufferGeometry => {
  const corner = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    return new Vector2(Math.cos(a), Math.sin(a));
  }) as [Vector2, Vector2, Vector2];
  let outline: Vector2[];
  if (kind === 2) {
    outline = [new Vector2(-1.25, -0.07), new Vector2(1.1, -0.09), new Vector2(1.25, 0.05), new Vector2(-1.1, 0.09)];
  } else {
    outline = [...corner];
    for (let cut = 0; cut <= kind; cut++) {
      // Cuts along a random line, and the new edge is ragged.
      const a = rng.range(0, Math.PI * 2);
      const n = new Vector2(Math.cos(a), Math.sin(a));
      const at = rng.range(0.12, 0.42);
      const next: Vector2[] = [];
      outline.forEach((p, i) => {
        const q = outline[(i + 1) % outline.length]!;
        const [dp, dq] = [p.dot(n) - at, q.dot(n) - at];
        if (dp <= 0) next.push(p);
        if (dp <= 0 !== dq <= 0) next.push(p.clone().lerp(q, dp / (dp - dq)));
      });
      const torn: Vector2[] = [];
      next.forEach((p, i) => {
        const q = next[(i + 1) % next.length]!;
        torn.push(p);
        if (Math.abs(p.dot(n) - at) < 1e-6 && Math.abs(q.dot(n) - at) < 1e-6)
          for (const t of [0.22, 0.4, 0.63, 0.8])
            torn.push(p.clone().lerp(q, t).addScaledVector(n, rng.range(-0.17, 0.1)));
      });
      outline = torn;
    }
  }
  const middle = outline.reduce((s, p) => s.add(p), new Vector2()).divideScalar(outline.length);
  const area = (a: Vector2, b: Vector2, c: Vector2): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const whole = area(...corner);
  const bary = (p: Vector2): [number, number, number] =>
    kind === 2
      ? [1, 1, 1]
      : [
          area(p, corner[1], corner[2]) / whole,
          area(corner[0], p, corner[2]) / whole,
          area(corner[0], corner[1], p) / whole,
        ];
  const thick = kind === 2 ? 0.08 : 0.055;
  const [at, normal, inside]: [number[], number[], number[]] = [[], [], []];
  const put = (p: Vector2, z: number, n: Vector3, b: [number, number, number]): void => {
    at.push(p.x, p.y, z);
    normal.push(n.x, n.y, n.z);
    inside.push(...b);
  };
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    for (const z of [1, -1]) {
      const n = new Vector3(0, 0, z);
      put(middle, z * thick, n, bary(middle));
      put(z > 0 ? p : q, z * thick, n, bary(z > 0 ? p : q));
      put(z > 0 ? q : p, z * thick, n, bary(z > 0 ? q : p));
    }
    const n = new Vector3(q.y - p.y, p.x - q.x, 0).normalize();
    for (const [v, z] of [
      [p, -1],
      [q, -1],
      [q, 1],
      [p, -1],
      [q, 1],
      [p, 1],
    ] as const)
      put(v, z * thick, n, [1, 1, 1]);
  });
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('aBary', new BufferAttribute(new Float32Array(inside), 3));
  return g;
};

const SHAPES = 5;

/**
 * Where the shell went: its broken plates leave in one long line towards a cold star, and the sky closes
 * behind them in two curtains of light, like water behind a ship.
 */
export class Wake implements Marvel {
  readonly group = new Group();
  readonly shines = false;
  readonly flash = 0;
  burst = 0;
  private readonly time = { value: 0 };
  private readonly power = { value: 1 };
  private readonly show = { value: 1 };
  private readonly pieces: Mesh[] = [];

  constructor(look: MarvelLook, width: number) {
    const [deep, teal, green, pale] = look.colors.map((c) => ({ value: new Color(c) })) as [
      IUniform<Color>,
      IUniform<Color>,
      IUniform<Color>,
      IUniform<Color>,
    ];
    const uniforms: Record<string, IUniform> = {
      uTime: this.time,
      uPower: this.power,
      uDeep: deep,
      uTeal: teal,
      uGreen: green,
      uPale: pale,
      uWarm: { value: new Color(0xffd29a) },
      uNoise: noiseUniform,
      ...calmShared,
    };
    const add = (name: string, geometry: BufferGeometry, vertexShader: string, fragmentShader: string): Mesh => {
      const material = new ShaderMaterial({
        name,
        vertexShader,
        fragmentShader,
        uniforms,
        side: DoubleSide,
        ...ADDITIVE,
      });
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = -60 + this.group.children.length;
      this.group.add(mesh);
      return mesh;
    };
    add('wake-curtains', curtains(width > 1500 ? 560 : 320), CURTAIN_VERTEX, CURTAIN);
    add('wake-trail', strip(150), TRAIL_VERTEX, TRAIL);
    add('wake-star', strip(1), STAR_VERTEX, STAR);

    const rng = new Rng(4711);
    const material = new ShaderMaterial({
      name: 'wake-pieces',
      vertexShader: PIECE_VERTEX,
      fragmentShader: PIECE,
      uniforms: { ...uniforms, uShow: this.show, uSunView: { value: new Vector3(0.25, 0.45, 0.86).normalize() } },
    });
    const each = width > 1500 ? 90 : 48;
    for (let shape = 0; shape < SHAPES; shape++) {
      const g = pieceGeometry(rng, shape % 3);
      const way = new Float32Array(each * 4);
      const turn = new Float32Array(each * 4);
      const axis = new Vector3();
      for (let i = 0; i < each; i++) {
        const spread = 27 * rng.next() ** 1.5;
        const a = rng.range(0, Math.PI * 2);
        // A few are large and lie close to the middle, most are splinters.
        const size = 1.6 + 11 * rng.next() ** 3;
        way.set(
          [(i * SHAPES + shape + rng.next()) / (each * SHAPES), Math.cos(a) * spread, Math.sin(a) * spread * 0.7, size],
          i * 4,
        );
        axis.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
        turn.set([axis.x, axis.y, axis.z, rng.next()], i * 4);
      }
      g.setAttribute('aWay', new InstancedBufferAttribute(way, 4));
      g.setAttribute('aTurn', new InstancedBufferAttribute(turn, 4));
      g.instanceCount = each;
      const mesh = new Mesh(g, material);
      mesh.frustumCulled = false;
      this.pieces.push(mesh);
      this.group.add(mesh);
    }
    this.group.rotation.set(look.pitch * DEG, -look.yaw * DEG, look.tilt[1] * DEG, 'YXZ');
  }

  update(time: number, light: number, calm: number): void {
    this.time.value = time;
    this.power.value = light;
    // Whatever is solid during a fight can hurt. So the pieces wait until it is over.
    this.show.value = Math.max(0, 1 - calm * 1.25);
    for (const p of this.pieces) p.visible = this.show.value > 0;
  }

  dispose(): void {
    release(this.group);
  }
}
