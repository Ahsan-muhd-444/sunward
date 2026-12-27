import {
  ClampToEdgeWrapping,
  Color,
  Group,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { CALM, calmShared } from '../calm';
import { NOISE, FAST_NOISE, noiseUniform } from '../gl/noise';
import { FullscreenPass } from '../gl/pass';
import { PREMULTIPLIED } from '../gl/quads';
import { canvas, hang, release, type Marvel, type MarvelParts } from './common';
import type { MarvelLook } from './looks';

const DEG = Math.PI / 180;

/**
 * The gas of the disc, painted once: around the hole from left to right, outwards from bottom to top.
 * r is the body of the gas, g are bright threads in it, b are the dark lanes between them.
 */
const DISC = /* glsl */ `
out vec4 frag;
${NOISE}
void main() {
  float r = vUv.y;
  float a = vUv.x * 6.2831853 + r * 2.6;
  vec2 c = vec2(cos(a), sin(a));
  // Along the way around the hole everything is drawn out into long threads.
  vec3 w = fbm3(vec3(c * 1.3, r * 5.) + 4., 4);
  float body = fbm(vec3(c * 1.7, r * 17.) + w * 1.5, 7) + .5;
  float thread = ridged(vec3(c * 2.3, r * 27.) + w * 2.1 + 9., 6);
  float lane = smoothstep(-.28, .2, fbm(vec3(c * .9, r * 8.) + w * 1.1 + 21., 5));
  frag = vec4(clamp(body, 0., 1.), clamp(pow(thread, 2.4) * 1.5, 0., 1.), lane, 1.);
}
`;

const VERTEX = /* glsl */ `
uniform float uReach;
varying vec2 vP;
void main() { vP = position.xy * uReach; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;

/**
 * Lengths are measured in radii of the hole itself. Its shadow is 2.6 times as large, because everything
 * that comes closer to it falls in.
 *
 * Where the light of the disc arrives follows from one formula, so nothing has to be traced through the bent
 * space step by step (A. M. Beloborodov, "Gravitational bending of light near compact objects", 2002).
 */
const FRAGMENT = /* glsl */ `
varying vec2 vP;
uniform sampler2D uGas;
uniform float uTime, uFree, uPower;
uniform vec2 uHigh, uLean; // cos and sin of the height above the disc, and of its lean
uniform vec3 uLow, uMid, uHot, uWhite;
${CALM}
${FAST_NOISE}
const float TAU = 6.2831853, SHADOW = 2.6, IN = 3.05, OUT = 12.5;

/** The gas at this distance from the hole, q is the direction in the plane of the disc. */
vec4 gas(float R, vec2 q, float dim) {
  float k = (R - IN) / (OUT - IN);
  vec2 gx = vec2((q.x * dFdx(q.y) - q.y * dFdx(q.x)) / TAU, dFdx(k));
  vec2 gy = vec2((q.x * dFdy(q.y) - q.y * dFdy(q.x)) / TAU, dFdy(k));
  if (k <= 0. || k >= 1.) return vec4(0.);
  // The inside runs around faster than the outside. Before the threads are wound up too tightly they start
  // again, in two layers that take turns.
  float at = atan(q.y, q.x) / TAU - uTime * .0042;
  float fast = pow(IN / R, 1.5) * .62;
  float t = fract(uTime / 52.), t2 = fract(uTime / 52. + .5);
  vec3 g = mix(
    textureGrad(uGas, vec2(at - (t - .5) * fast, k), gx, gy).rgb,
    textureGrad(uGas, vec2(at - (t2 - .5) * fast + .37, k), gx, gy).rgb,
    abs(t * 2. - 1.)
  );
  // The side that comes towards us is brighter.
  float speed = .3 * sqrt(IN / R) * q.x * uHigh.x;
  float boost = pow(1. / (1. - speed), 2.4);
  float edge = smoothstep(0., .03, k) * smoothstep(1., .38, k);
  float near = pow(IN / R, 1.25);
  float light = near * (g.r * .85 + g.g * 2.) * mix(.14, 1., g.b) * edge * boost * dim;
  float heat = near * (.42 + .5 * g.r + .8 * g.g) * mix(1., boost, .4);
  // The gas catches fire from the inside to the outside.
  float free = uFree * smoothstep(0., .35, uFree * 3. - k * 1.4);
  vec3 tint = mix(mix(uLow, uMid, free), mix(uMid, uHot, free), smoothstep(.12, .48, heat));
  tint = mix(tint, mix(uHot, uWhite, free), smoothstep(.42, 1., heat));
  return vec4(tint * light * uPower, clamp(edge * (g.r * .7 + g.g) * mix(.2, 1.5, g.b), 0., 1.));
}

void main() {
  vec2 p = vec2(vP.x * uLean.x + vP.y * uLean.y, vP.y * uLean.x - vP.x * uLean.y);
  float b = max(length(p), 1e-3);
  vec2 e = p / b;
  float px = fwidth(b);

  // A ray stays in one plane with the hole. That plane cuts the disc in a line, and this is its angle to us.
  float slope = e.y * uHigh.x / uHigh.y;
  float c = -slope * inversesqrt(1. + slope * slope);
  float k = 1. - c;
  float A = max(k * (2. - k), 1e-4), B = k * k;
  float R = (sqrt(B * B + 4. * A * b * b) - B) / (2. * A);
  vec2 q = normalize(vec2(e.x * uHigh.y, -e.y));

  // The light that went around below shows the far side a second time, from underneath.
  float turn = acos(clamp(c, -1., 1.));
  float back = SHADOW + (b - SHADOW) * exp(2.9 * min(turn, 2.2));
  float R2 = back * back * .25;

  vec4 first = gas(R, q, 1.);
  vec4 second = gas(R2, -q, .5) * smoothstep(.02, -.25, e.y) * step(SHADOW, b);

  float hole = smoothstep(SHADOW + px, SHADOW - px, b);
  // Light that has circled the hole.
  float thin = max(.045, px * .8);
  float ring = exp(-pow((b - SHADOW - .1) / thin, 2.)) * (.045 / thin);
  float wide = exp(-abs(b - SHADOW - .1) * 3.4) * smoothstep(SHADOW - .5, SHADOW + .1, b);
  float side = .75 + .6 * e.x + .15 * e.y;
  vec3 col = second.rgb * (1. - hole);
  float a = max(hole, second.a * (1. - hole));
  col += mix(uHot, uWhite, .3 + .7 * uFree) * (ring * 1.2 + wide * .07) * side * uPower;

  col = col * (1. - first.a) + first.rgb;
  a = a + first.a - a * first.a;

  // Glow of the whole disc in the thin gas around it.
  float oval = length(vec2(p.x, p.y * 2.1));
  float veil = 1. - hole * .94;
  col += mix(uMid, uHot, uFree * .7) * (.045 * exp(-oval * .15) + .1 * exp(-oval * .42)) * uPower * veil;

  // The flat plane of the disc goes on far outside. While the hole is hungry, one last stream falls in there.
  // When it gives its light away, the light runs out along two arms, and a wave of it runs ahead.
  if (R > IN) {
    float ang = atan(q.y, q.x);
    float far = log(R / OUT);
    float past = max(far, 0.);
    if (uFree < 1.) {
      float off = (fract((ang + far * 2.7 - .6) / TAU + .5) - .5) * TAU;
      off += (vnoise(vec3(far * 5. + uTime * .03, 3., 8.)) - .5) * .3;
      float strands = vfbm(vec3(off * 17., far * 3.4 + uTime * .05, 5.)) * 1.15;
      float stream = exp(-off * off * 26.) * pow(strands, 3.) * smoothstep(-.35, .15, far) * exp(-past * 2.1);
      col += mix(uMid, uHot, .45) * stream * 1.5 * (1. - uFree) * uPower * veil;
    }
    if (uFree > 0.) {
      float two = .5 + .5 * cos(2. * (ang + far * 2.1 + uTime * .06));
      float run = vfbm(vec3(q * 3.2, far * 5. - uTime * .22)) * 1.15;
      float fine = vnoise(vec3(q * 11., far * 15. - uTime * .5));
      float out_ = smoothstep(-.7, .2, far) * exp(-past * mix(4., 1.05, uFree));
      float glow = (two * two + .22) * run * run * (.55 + .9 * fine) * out_ * uFree;
      col += mix(uHot, uWhite, clamp(.25 + glow * 1.4, 0., 1.)) * glow * uPower * .85 * veil * (1. - first.a);
    }
  }
  if (uFree > 0. && uFree < 1.) {
    // The first light: a ring that races out along the disc, and a thin shell that goes in all directions.
    float grain = vnoise(vec3(q * 7., uTime * .3)) * vnoise(vec3(q * 19., 4.)) * 2.4;
    float run = log(R / (IN + uFree * 105.));
    float ring = exp(-run * run * 700.) * .5 + exp(min(run, 0.) * 5.) * smoothstep(.03, -.03, run) * .3 * grain;
    float shell = b - uFree * 88.;
    float rays = .1 + 1.8 * vnoise(vec3(e * 4., 9.)) * vnoise(vec3(e * 15., 2.));
    float skin = exp(-shell * shell * 13.) * .06 + exp(min(shell, 0.) * .35) * smoothstep(.3, -.3, shell) * .045 * rays;
    float fade = pow(1. - uFree, 4.) * smoothstep(0., .02, uFree);
    col += mix(uHot, uWhite, .5) * (ring * step(IN, R) + skin) * fade * veil * 1.6;
  }
  gl_FragColor = vec4(calm(max(col, 0.)), a);
}
`;

/** A black hole with a disc of burning gas around it. `burst` 1 is the moment when it gives its light away. */
export class BlackHole implements Marvel {
  readonly group = new Group();
  readonly shines = true;
  readonly flash = 0;
  private readonly material: ShaderMaterial;
  private readonly gas: WebGLRenderTarget;

  constructor(look: MarvelLook, { renderer, width }: MarvelParts) {
    this.gas = canvas(width / 2, width / 8, { wrapT: ClampToEdgeWrapping });
    paintGas(renderer, this.gas);
    const [low, mid, hot, white] = look.colors;
    const [high, lean] = look.tilt;
    this.material = new ShaderMaterial({
      name: 'black-hole',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uGas: { value: this.gas.texture },
        uReach: { value: 1 },
        uHigh: { value: new Vector2(Math.cos(high * DEG), Math.sin(high * DEG)) },
        uLean: { value: new Vector2(Math.cos(lean * DEG), Math.sin(lean * DEG)) },
        uLow: { value: new Color(low) },
        uMid: { value: new Color(mid) },
        uHot: { value: new Color(hot) },
        uWhite: { value: new Color(white) },
        uTime: { value: 0 },
        uFree: { value: 0 },
        uPower: { value: 1 },
        uNoise: noiseUniform,
        ...calmShared,
      },
      ...PREMULTIPLIED,
    });
    const { mesh, reach } = hang(this.material, look.yaw, look.pitch, look.size / 2.6);
    this.material.uniforms.uReach!.value = reach;
    mesh.renderOrder = -70;
    this.group.add(mesh);
  }

  get burst(): number {
    return this.material.uniforms.uFree!.value;
  }

  set burst(v: number) {
    this.material.uniforms.uFree!.value = v;
  }

  update(time: number, light: number): void {
    const u = this.material.uniforms;
    u.uTime!.value = time;
    u.uPower!.value = (1.5 + 3 * this.burst) * light;
  }

  dispose(): void {
    this.gas.dispose();
    release(this.group);
  }
}

let painter: FullscreenPass<Record<string, never>> | null = null;
const paintGas = (renderer: WebGLRenderer, target: WebGLRenderTarget): void => {
  painter ??= new FullscreenPass(DISC, {});
  painter.render(renderer, target);
};
