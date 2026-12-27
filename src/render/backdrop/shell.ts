import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { Rng } from '@/core/rng';
import { CALM, calmShared } from '../calm';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { retire } from '../gl/retire';

const VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vBary;
varying float vSeed;
varying float vHeat;
attribute float aSeed;
#ifndef USE_INSTANCING
attribute vec3 aBary;
attribute vec3 aMid;
#endif
uniform float uBurst;
uniform vec3 uWound;

vec3 tumble(vec3 p, vec3 axis, float a) {
  return p * cos(a) + cross(axis, p) * sin(a) + axis * dot(axis, p) * (1. - cos(a));
}

void main() {
  #ifdef USE_INSTANCING
  vec3 mid = instanceMatrix[3].xyz;
  vec3 local = mat3(instanceMatrix) * position;
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  // Position along the beam, 0 and 1 are the torn ends.
  vBary = vec3(position.z + .5, 1., 1.);
  vSeed = 0.;
  #else
  vec3 mid = aMid;
  vec3 local = position - aMid;
  vec3 n = normal;
  vBary = aBary;
  vSeed = aSeed;
  #endif
  vHeat = 0.;
  if (uBurst > 0.) {
    // The break starts at the wound and runs around the whole sphere.
    vec4 s = fract(aSeed * vec4(3.1, 7.7, 11.3, 5.9) + vec4(.13, .57, .31, .77));
    float start = acos(clamp(dot(normalize(mid), uWound), -1., 1.)) * .13 + s.w * .2;
    float t = clamp((uBurst - start) / .4, 0., 1.);
    // Pieces are thrown out first. Then the sun pulls them in.
    float push = t * (1. - t) * 4.;
    vec3 axis = normalize(s.xyz - .5 + vec3(.001));
    float a = t * (1.6 + 5. * s.y);
    local = tumble(local, axis, a) * (1. - .3 * t);
    n = tumble(n, axis, a);
    mid *= 1. + push * (.07 + .3 * s.z * s.z) - smoothstep(.4, 1., t) * .34;
    vHeat = smoothstep(0., .1, t) * (.55 + .45 * smoothstep(.4, .9, t));
  }
  vec4 w = modelMatrix * vec4(mid + local, 1.);
  vN = normalize(mat3(modelMatrix) * n);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** Black metal in front of the sun: only the edges catch light, and some seams still burn. */
const FRAGMENT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vBary;
varying float vSeed;
varying float vHeat;
uniform vec3 uCenter, uGlow;
uniform float uTime;
${CALM}
${FAST_NOISE}
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uCenter - vWorld);
  float toSun = clamp(dot(N, L), 0., 1.);
  float edge = pow(1. - abs(dot(N, V)), 3.);
  float plate = vnoise(vWorld * .11);
  vec3 col = vec3(.012, .009, .007) * (.6 + plate);
  col += uGlow * vec3(1., .55, .28) * (toSun * toSun * .3 + edge * .22);
  // Plates are built from nested triangles. Light leaks through the outer joint and a few slots.
  float b = min(vBary.x, min(vBary.y, vBary.z));
  float wide = fwidth(b);
  if (vSeed > 0.) {
    float groove = smoothstep(wide * 1.6, wide * .4, abs(b - .07)) + smoothstep(wide * 1.4, wide * .3, abs(b - .19)) * .7;
    col *= 1. - groove * .6;
    col *= .8 + .4 * step(.07, b) + .35 * step(.19, b) * fract(vSeed * 7.3);
    float joint = smoothstep(.02 + wide, .0, b) * step(.35, fract(vSeed * 3.7));
    vec3 along = fract(vBary * 9.);
    float slot = smoothstep(.012 + wide, .0, abs(b - .125)) * step(.35, along.x) * step(along.x, .7) * step(.55, fract(vSeed * 11.));
    float beat = .75 + .25 * sin(uTime * (1. + fract(vSeed * 5.)) + vSeed * 40.);
    col += uGlow * vec3(1., .42, .16) * (joint * .5 + slot * .75) * beat;
  }
  // Torn edges are white hot, and the glow eats into the piece on its way into the sun.
  float torn = abs(vBary.x - .5) * 2.;
  float rim = vSeed > 0. ? smoothstep(.16 * vHeat, 0., b) : smoothstep(1. - .75 * vHeat * vHeat, 1.02, torn) + smoothstep(.75, 1., vHeat) * .35;
  col += uGlow * vec3(1.4, .62, .2) * vHeat * (rim * 1.5 + edge * .4 + plate * plate * .35 * vHeat);
  gl_FragColor = vec4(calm(col), 1.);
}
`;

/**
 * The shell that the Shroud builds around the sun: a cage of beams with half of its plates in place.
 * Set `burst` from 0 to 1 to break it.
 */
export class SunShell {
  readonly group = new Group();
  private readonly material: ShaderMaterial;
  private readonly turn = new Quaternion();

  constructor(radius: number, color: number, state?: { closed: number; broken: number }) {
    this.material = new ShaderMaterial({
      name: 'shell',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uCenter: { value: new Vector3() },
        uGlow: { value: new Color(color).multiplyScalar(2.2) },
        uTime: { value: 0 },
        uBurst: { value: 0 },
        uWound: { value: new Vector3(0, 0, 1) },
        uNoise: noiseUniform,
        ...calmShared,
      },
      side: DoubleSide,
    });
    const rng = new Rng(8);
    const source = new IcosahedronGeometry(radius, 4).getAttribute('position');
    const points: Vector3[] = [];
    for (let i = 0; i < source.count; i++) points.push(new Vector3().fromBufferAttribute(source, i));

    // Beams along all edges, without doubles.
    const key = (a: Vector3, b: Vector3): string => {
      const m = a.clone().add(b);
      return `${Math.round(m.x)},${Math.round(m.y)},${Math.round(m.z)}`;
    };
    const edges = new Map<string, [Vector3, Vector3]>();
    const plates: number[] = [];
    const bary: number[] = [];
    const mids: number[] = [];
    const seeds: number[] = [];
    for (let i = 0; i < points.length; i += 3) {
      const tri = [points[i]!, points[i + 1]!, points[i + 2]!] as const;
      const mid = tri[0].clone().add(tri[1]).add(tri[2]).normalize();
      // The cage is closed at the bottom and at the sides, and still open where we fly in.
      const cover = 0.5 - mid.y * 0.45 + Math.abs(mid.x) * 0.55 - Math.max(0, mid.z) * 0.28;
      const filled = rng.next() < (state ? state.closed : cover * 0.62);
      const missing = !filled && rng.next() < (state ? state.broken : 0.16);
      for (const [a, b] of [
        [tri[0], tri[1]],
        [tri[1], tri[2]],
        [tri[2], tri[0]],
      ] as const) {
        if (!missing) edges.set(key(a, b), [a, b]);
      }
      if (!filled) continue;
      bary.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
      const seed = 0.05 + rng.next() * 0.95;
      seeds.push(seed, seed, seed);
      const centre = tri[0].clone().add(tri[1]).add(tri[2]).divideScalar(3);
      for (const p of tri) {
        mids.push(centre.x, centre.y, centre.z);
        const q = p
          .clone()
          .multiplyScalar(3)
          .add(mid.clone().multiplyScalar(radius * 0.04))
          .lerp(mid.clone().multiplyScalar(radius * 3), 0.07)
          .divideScalar(3);
        plates.push(q.x, q.y, q.z);
      }
    }
    const list = [...edges.values()];
    const box = new BoxGeometry(1, 1, 1);
    box.setAttribute(
      'aSeed',
      new InstancedBufferAttribute(
        Float32Array.from(list, () => rng.next()),
        1,
      ),
    );
    const beams = new InstancedMesh(box, this.material, list.length);
    const m = new Matrix4();
    const dir = new Vector3();
    const out = new Vector3();
    const side = new Vector3();
    list.forEach(([a, b], i) => {
      dir.subVectors(b, a);
      const length = dir.length();
      dir.normalize();
      out.addVectors(a, b).normalize();
      side.crossVectors(out, dir).normalize();
      const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, out, dir));
      const w = radius * (rng.chance(0.14) ? 0.021 : 0.0085);
      m.compose(out.clone().multiplyScalar(a.clone().add(b).length() / 2), q, new Vector3(w, w * 1.5, length * 1.01));
      beams.setMatrixAt(i, m);
    });
    beams.frustumCulled = false;
    this.group.add(beams);

    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(plates), 3));
    g.setAttribute('aBary', new BufferAttribute(new Float32Array(bary), 3));
    g.setAttribute('aSeed', new BufferAttribute(new Float32Array(seeds), 1));
    g.setAttribute('aMid', new BufferAttribute(new Float32Array(mids), 3));
    g.computeVertexNormals();
    const plating = new Mesh(g, this.material);
    plating.frustumCulled = false;
    this.group.add(plating);
  }

  /** 0 is whole, 1 is gone. */
  set burst(v: number) {
    this.material.uniforms.uBurst!.value = v;
  }

  update(time: number, center: Vector3): void {
    const u = this.material.uniforms;
    u.uTime!.value = time;
    u.uCenter!.value.copy(center);
    this.group.rotation.set(0.12, time * 0.006, 0.1);
    // The last machine fell in front of the side that faces us, a little below the middle.
    this.group.getWorldQuaternion(this.turn).invert();
    (u.uWound!.value as Vector3).copy(center).normalize().negate().applyQuaternion(this.turn).normalize();
  }

  dispose(): void {
    retire(this.material);
    for (const c of this.group.children) (c as Mesh).geometry.dispose();
  }
}
