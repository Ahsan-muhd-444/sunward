import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import { FAST_NOISE, noiseUniform } from '../../gl/noise';
import { PREMULTIPLIED } from '../../gl/quads';
import { cloakGeometry, EYE } from '../../models/bosses/nyx';

const EYE_VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vView;
void main() {
  vP = position;
  vN = normalMatrix * normal;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const EYE_FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vView;
uniform vec3 uLook;
uniform float uPower, uFlash, uTime, uRage, uFocus, uEnd, uShut;
${FAST_NOISE}
void main() {
  vec3 p = normalize(vP);
  float ndv = clamp(dot(normalize(vN), normalize(vView)), 0., 1.);
  vec3 right = normalize(cross(vec3(0., 1., 0.), uLook));
  vec2 d = vec2(dot(p, right), dot(p, cross(uLook, right)));
  float far = length(d);
  float th = dot(p, uLook) > 0. ? far : 2. - far;
  vec2 way = d / max(far, .0001);
  float t = uTime * .55;

  // The pupil is a hole. The more it wants something, the narrower it gets.
  float narrow = clamp(uFocus * .75 + uRage * .3, 0., 1.);
  float hole = length(d / vec2(mix(.27, .1, narrow), mix(.27, .4, narrow)) * (1. - uEnd * .75));

  // Light that it has caught runs into the hole.
  float rays = vfbm(vec3(way * 3.6, th * 3.2 + t));
  float streaks = vnoise(vec3(way * 11., th * 1.6 + t * .8));
  float heat = rays * .95 + (1. - th) * .62 + streaks * .28;
  vec3 fire = mix(vec3(.62, .012, .012), vec3(1., .13, .02), smoothstep(.5, .86, heat));
  fire = mix(fire, vec3(1., .36, .07), smoothstep(.84, 1.18, heat));
  fire = mix(fire, vec3(1., .78, .5), smoothstep(1.16, 1.5, heat));
  // While it stares, its fire turns from orange to a deep red with a white rim around the hole.
  fire = mix(fire, fire * vec3(1.15, .5, .3), uFocus * .75);
  fire *= (.75 + streaks * .9) * (1.45 + uRage * .35);
  fire += vec3(1., .8, .52) * exp(-max(hole - 1., 0.) * mix(5., 9., uFocus)) * (2. + uFocus * 1.6);

  // What is white in other eyes is dark blood here, with veins that glow.
  vec3 w = vnoise4(p * 2.3 + 3.).xyz - .5;
  float veins = pow(1. - abs(vfbm(p * 2.9 + w * 1.7) * 2.28 - 1.), 11.);
  vec3 flesh = vec3(.13, .004, .01) + vec3(1., .1, .035) * veins * (.7 + .3 * sin(uTime * 2. + p.x * 5.));
  float iris = 1. - smoothstep(.7, .84, th + (rays - .44) * .16);
  vec3 col = mix(flesh, fire, iris);
  col *= 1. - .65 * exp(-pow((th - .8) * 11., 2.));
  col *= smoothstep(.9, 1.08, hole);
  col *= (.4 + .6 * ndv) * uPower * (1. - uEnd * .75);
  // While the lids are closed, all of its light goes to the gap between them.
  float side = atan(p.x, p.z);
  col += vec3(1., .3, .06) * 5. * uShut * (1. - smoothstep(.05, .24, abs(p.y + .105 - .06 * side * side)));
  // Wet
  vec3 n = normalize(vN);
  col += vec3(1., .8, .7) * pow(clamp(dot(n, normalize(normalize(vView) + vec3(-.5, .75, 0.))), 0., 1.), 240.) * 1.3;
  // It is hit all the time and very large, so a hit only lets its fire flare up. The hole stays black.
  col = col * (1. + uFlash * .55) + vec3(1., .14, .06) * pow(1. - ndv, 2.) * uFlash * 1.4;
  gl_FragColor = vec4(col, 1.);
}
`;

const CLOAK_VERTEX = /* glsl */ `
attribute vec3 aAcross;
attribute vec3 aAlong;
uniform float uTime, uRage;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
/** How far the cloth is away from its place at rest: folds that hang down, and waves that run through them. */
float lift(float a, float s) {
  float fold = cos(a * 11. + sin(a * 2.7) * 1.6) * (.05 + .62 * s) * smoothstep(0., .22, s);
  float wave = sin(a * 2.6 + uTime * .8 - s * 3.) * .8 + sin(a * 6.1 - uTime * 1.3 - s * 7.) * .34
    + sin(s * 13. - uTime * 3. + a * 1.7) * .15;
  return fold + wave * s * s * (1. + uRage * .7);
}
void main() {
  float a = uv.x, s = uv.y;
  vUv = uv;
  vec3 n = normalize(cross(aAlong, aAcross));
  const float e = .012;
  vec3 across = aAcross + n * (lift(a + e, s) - lift(a - e, s)) / (2. * e);
  vec3 along = aAlong + n * (lift(a, s + e) - lift(a, s - e)) / (2. * e);
  vN = normalMatrix * cross(along, across);
  vec4 mv = modelViewMatrix * vec4(position + n * lift(a, s), 1.);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const CLOAK_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
uniform float uTime, uRage, uBurn, uGlow;
${FAST_NOISE}
void main() {
  float a = vUv.x, s = vUv.y;
  // Rags of different length that end in a point
  float strip = vnoise(vec3(a * 2.3 + 5., 1.5, 2.5));
  float saw = fract(a * 2.15 + strip * 1.7);
  float point = 1. - abs(saw - .5) * 2.;
  float grain = vfbm(vec3(a * 11., s * 6., uTime * .06));
  float end = mix(.7 - uRage * .1, 1.02, pow(point, .8) * (.4 + .6 * strip)) + (grain - .44) * .26;
  float left = end - uBurn * 1.3 - s;
  // Holes in the lower half
  float hole = vfbm(vec3(a * 5.3 + 9., s * 5., 6.));
  left = min(left, (.69 - uRage * .06 - hole) * .8 + max(0., .6 - s));
  // In front it is torn open from the ring down to the hem.
  left = min(left, (2.86 - abs(a)) * 1.1 - (.03 + .8 * s * s) * vfbm(vec3(s * 8., sign(a) * 4., uTime * .05)));
  if (left < 0.) discard;

  vec3 v = normalize(vView);
  vec3 n = normalize(vN);
  n *= sign(dot(n, v));
  float ndv = clamp(dot(n, v), 0., 1.);
  float up = clamp(dot(n, normalize(vec3(-.25, .85, .45))), 0., 1.);
  // Black, and a dark red shine on the folds: that is how one sees it in front of the night.
  vec3 col = vec3(.004, .0015, .003) + vec3(.075, .005, .009) * up * up * up;
  col += vec3(.62, .022, .035) * pow(1. - ndv, 2.2) * (.5 + uRage * .5) * (.4 + .6 * s);
  // Every light that it has ever taken is still in there.
  vec2 g = vec2(a * 13., s * 11. + uTime * .05);
  vec2 cell = floor(g);
  vec4 r = texelFetch(uNoise, ivec3(int(mod(cell.x, 64.)), int(mod(cell.y, 64.)), 7), 0);
  vec2 off = fract(g) - .25 - .5 * r.xy;
  float star = exp(-dot(off, off) * 260.) * step(.66, r.z) * (.5 + .5 * sin(uTime * (1. + r.w * 3.) + r.w * 40.));
  col += vec3(1., .8, .66) * star * 1.1 * smoothstep(.05, .3, left);
  // The hem burns.
  float ember = exp(-left * 42.) + exp(-left * 11.) * .13;
  col = mix(col, vec3(0.), exp(-left * 14.) * .6);
  col += vec3(1., .17, .035) * ember * (1.9 + uGlow * 1.6) * (.6 + .8 * vnoise(vec3(a * 16., s * 12. - uTime * 1.2, uTime * .5)));
  gl_FragColor = vec4(col, 1.);
}
`;

const GLOOM_VERTEX = /* glsl */ `
varying vec2 vQ;
void main() {
  vQ = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;
const GLOOM_FRAGMENT = /* glsl */ `
varying vec2 vQ;
uniform float uTime, uDark, uGlow;
${FAST_NOISE}
void main() {
  float r = length(vQ);
  vec2 way = vQ / max(r, .001);
  float smoke = vfbm(vec3(vQ * 2.6, uTime * .09));
  float rays = vnoise(vec3(way * 4.2, r * 1.2 - uTime * .22)) * vnoise(vec3(way * 9., uTime * .13));
  float dark = (1. - smoothstep(.34, .98, r + (smoke - .44) * .42)) * uDark;
  vec3 col = vec3(1., .055, .05) * exp(-abs(r - .36) * 7.5) * (.12 + rays * 1.5) * uGlow;
  gl_FragColor = vec4(col * (1. - smoothstep(.7, 1., r)), dark);
}
`;

const eyeball = new SphereGeometry(EYE, 48, 32);
const sheet = new PlaneGeometry(2, 2);

const skin = (
  name: string,
  vertexShader: string,
  fragmentShader: string,
  own: string[],
  settings = {},
): ShaderMaterial =>
  new ShaderMaterial({
    name,
    vertexShader,
    fragmentShader,
    uniforms: { ...Object.fromEntries(own.map((key) => [key, { value: 0 }])), uNoise: noiseUniform },
    ...settings,
  });

/** One surface of Nyx with a shader of its own. */
export class Skin {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor(kind: 'eye' | 'cloak' | 'gloom', parent: Object3D) {
    if (kind === 'eye') {
      this.material = skin('nyx-eye', EYE_VERTEX, EYE_FRAGMENT, [
        'uPower',
        'uFlash',
        'uTime',
        'uRage',
        'uFocus',
        'uEnd',
        'uShut',
      ]);
      this.material.uniforms.uLook = { value: new Vector3(0, 0, 1) };
      this.mesh = new Mesh(eyeball, this.material);
    } else if (kind === 'cloak') {
      this.material = skin('nyx-cloak', CLOAK_VERTEX, CLOAK_FRAGMENT, ['uTime', 'uRage', 'uBurn', 'uGlow'], {
        side: DoubleSide,
      });
      this.mesh = new Mesh(cloakGeometry(), this.material);
    } else {
      this.material = skin('nyx-gloom', GLOOM_VERTEX, GLOOM_FRAGMENT, ['uTime', 'uDark', 'uGlow'], PREMULTIPLIED);
      this.mesh = new Mesh(sheet, this.material);
      // After everything that is far away, before everything that flies in front of it.
      this.mesh.renderOrder = 14;
    }
    parent.add(this.mesh);
  }

  set(name: string, value: number): this {
    this.material.uniforms[name]!.value = value;
    return this;
  }

  /** Where the eye looks, as a direction in its own space. */
  look(yaw: number, pitch: number): void {
    (this.material.uniforms.uLook!.value as Vector3).set(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
  }
}
