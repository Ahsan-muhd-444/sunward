import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector4 } from 'three';
import { Rng } from '@/core/rng';
import { CALM, calmShared } from '../calm';

/** The stars that have always been there come first in the list. After this number come the new ones. */
export const FIRST_NEW = 2600;
const NEW = 9400;
/** A new star needs this much starlight to get from nothing to its full light. */
const RISE = 0.04;
/** For stars that are not part of a normal sky. */
const NEVER = 9;

const VERTEX = /* glsl */ `
attribute vec4 aStar; // colour, size
attribute vec2 aBirth; // starlight at which it is there, and at which it has the light of a clear sky
uniform float uScale, uTime, uPower, uFull, uStarlight;
uniform vec4 uLens; // direction of something heavy, and how far it bends the light
#ifdef MIRROR
uniform vec4 uMirror; // the surface: its normal, and how strong the reflection is
#endif
varying vec3 vCol;
void main() {
  vec3 d = position;
  if (uLens.w > 0.) {
    float c = dot(d, uLens.xyz);
    float a = acos(clamp(c, -1., 1.));
    float b = .5 * (a + sqrt(a * a + uLens.w));
    d = uLens.xyz * cos(b) + normalize(d - uLens.xyz * c + 1e-5) * sin(b);
  }
  float here = smoothstep(0., ${RISE}, uStarlight - aBirth.x) * uPower;
  float more = max(uFull - here, 0.) * smoothstep(0., ${RISE}, uStarlight - aBirth.y);
  // A star that comes back flares up first, so that the eye finds it.
  more *= 1. + 2.2 * exp(-max(uStarlight - aBirth.y - ${RISE}, 0.) * 34.);
  float power = here + more;
#ifdef MIRROR
  float up = dot(d, uMirror.xyz);
  d -= uMirror.xyz * 2. * up;
  // Light that hits the glass at a flat angle is thrown back, the rest goes in.
  power *= uMirror.w * step(.004, up) * pow(1. - up, 7.);
#endif
  vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(d, 1.);
  gl_Position = power > 0. ? p.xyww : vec4(2., 2., 2., 1.);
#ifdef MIRROR
  // In front of the surface, which hides everything else down there.
  gl_Position.z = 0.;
#endif
  float twinkle = .82 + .18 * sin(uTime * (1.5 + aStar.w) + position.x * 91.);
  gl_PointSize = max(1.4, aStar.w * uScale);
  vCol = aStar.rgb * twinkle * power;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vCol;
${CALM}
void main() {
  vec2 q = (gl_PointCoord - .5) * 2.;
#ifdef MIRROR
  q.x *= 1.9;
#endif
  float a = exp(-dot(q, q) * 5.);
  if (a < .01) discard;
  gl_FragColor = vec4(calm(vCol * a), 1.);
}
`;

const createGeometry = (): BufferGeometry => {
  const rng = new Rng(77);
  const n = FIRST_NEW + NEW;
  const pos = new Float32Array(n * 3);
  const star = new Float32Array(n * 4);
  const birth = new Float32Array(n * 2);
  const c = new Color();
  for (let i = 0; i < n; i++) {
    const fresh = i >= FIRST_NEW;
    const u = rng.range(-1, 1);
    const a = rng.range(0, Math.PI * 2);
    const s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * s, u, Math.sin(a) * s], i * 3);
    // Most stars are faint, a few are bright.
    const m = rng.next() ** (fresh ? 5 : 7);
    const temperature = rng.next();
    c.setHSL(temperature < 0.4 ? 0.08 : 0.55, 0.35 + rng.next() * 0.4, 0.82);
    const power = 0.22 + m * 3.4;
    star.set([c.r * power, c.g * power, c.b * power, 1.7 + m * 5.5], i * 4);
  }
  // From here on another row of numbers, so the old stars stay where they have always been.
  const order = new Rng(311);
  for (let i = 0; i < n; i++) {
    const first = i < FIRST_NEW ? order.next() * 0.95 : NEVER;
    // Evenly spread with a little disorder, so there is never a crowd and never a pause.
    const place = i < FIRST_NEW ? order.next() : (((i - FIRST_NEW) * 0.618034) % 1) * 0.985 + order.next() * 0.015;
    birth.set([first, 1 + place * 0.95], i * 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aStar', new BufferAttribute(star, 4));
  g.setAttribute('aBirth', new BufferAttribute(birth, 2));
  return g;
};

/**
 * All stars of the sky.
 *
 * `starlight` is 1 normally. Below that they go out one by one until none is left at 0. Above it stars come back
 * that nobody has seen for a long time, one after the other, until there are three times as many at 2.
 */
export class Stars {
  readonly mesh: Points<BufferGeometry, ShaderMaterial>;
  private light = 1;

  constructor() {
    this.mesh = new Points(
      createGeometry(),
      new ShaderMaterial({
        name: 'stars',
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uScale: { value: 1 },
          uTime: { value: 0 },
          uPower: { value: 2.6 },
          uFull: { value: 2.6 },
          uStarlight: { value: 1 },
          uLens: { value: new Vector4(0, 0, -1, 0) },
          ...calmShared,
        },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -90;
    this.mesh.geometry.setDrawRange(0, FIRST_NEW);
  }

  /** The same stars once more, as they look in a mirror. They follow everything that happens to these. */
  mirrored(normal: Vector4): Points<BufferGeometry, ShaderMaterial> {
    const { geometry, material } = this.mesh;
    const twin = new Points(
      geometry,
      new ShaderMaterial({
        name: 'stars-mirrored',
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        defines: { MIRROR: 1 },
        uniforms: { ...material.uniforms, uMirror: { value: normal } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    twin.frustumCulled = false;
    return twin;
  }

  /** How bright the stars of this sector are, 1 is a clear sky. */
  set power(v: number) {
    const u = this.mesh.material.uniforms;
    u.uPower!.value = v * 2.6;
    u.uFull!.value = Math.max(v, 1) * 2.6;
  }

  get starlight(): number {
    return this.light;
  }

  set starlight(v: number) {
    this.light = v;
    const { mesh } = this;
    mesh.material.uniforms.uStarlight!.value = v;
    mesh.geometry.setDrawRange(0, v > 1 ? FIRST_NEW + NEW : FIRST_NEW);
    mesh.visible = v > 0;
  }

  update(time: number, pixelHeight: number): void {
    const u = this.mesh.material.uniforms;
    u.uTime!.value = time;
    u.uScale!.value = pixelHeight / 1080;
  }
}
