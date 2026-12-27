import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { ADDITIVE, AXIAL, Quads } from '../gl/quads';

const VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
varying float vSeed;
varying float vLen;
${AXIAL}
void main() {
  vQ = position.xy;
  vC = q2.rgb;
  vSeed = q2.w;
  vLen = q0.w / max(q1.w, .01);
  gl_Position = axial(q0.xyz, q1.xyz, position.xy, q1.w * 1.9, q1.w * .7, q0.w);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
varying float vSeed;
varying float vLen;
uniform float uTime;
${FAST_NOISE}
void main() {
  float y = clamp(vQ.y * .5 + .5, 0., 1.); // 0 at the nozzle, 1 at the tip
  float x = vQ.x * 1.9;
  float flow = vnoise(vec3(x * 1.6, y * 2.6 - uTime * 7.5, vSeed * 31. + uTime * .8));
  float fine = vnoise(vec3(x * 3.5, y * 7. - uTime * 15., vSeed * 17.));
  float width = mix(1., .18, pow(y, .75)) * smoothstep(-.06, .1, y) * (.82 + flow * .4);
  float d = abs(x) / max(width, .01);
  float body = exp(-d * d * 1.7);
  float fade = pow(1. - y, 1.35) * (.65 + .6 * fine);
  // Bright knots in the stream, like in a real rocket exhaust
  float knots = pow(.5 + .5 * cos((y * vLen * .62 - .12) * 6.28), 6.) * exp(-y * 3.2) * exp(-d * d * 5.);
  float core = exp(-d * d * 7.5) * pow(1. - y, 2.);
  vec3 col = vC * body * fade * 2.6 + mix(vC, vec3(1.), .72) * (core * 5.5 + knots * 3.5);
  gl_FragColor = vec4(col * smoothstep(1., .85, abs(vQ.x)), 1.);
}
`;

/** Exhaust of every engine in the game, in one draw call. */
export class Flames {
  private readonly quads = new Quads(260, 3, {
    name: 'flames',
    vertex: VERTEX,
    fragment: FRAGMENT,
    uniforms: { uTime: { value: 0 }, uNoise: noiseUniform },
    settings: ADDITIVE,
  });

  get mesh() {
    return this.quads.mesh;
  }

  constructor() {
    this.quads.mesh.renderOrder = 16;
  }

  begin(time: number): void {
    this.quads.uniforms.uTime!.value = time % 200;
    this.quads.begin();
  }

  add(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    length: number,
    radius: number,
    r: number,
    g: number,
    b: number,
    power = 1,
  ): void {
    const o = this.quads.push();
    if (o < 0) return;
    const d = this.quads.data;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = length;
    d[o + 4] = dx;
    d[o + 5] = dy;
    d[o + 6] = dz;
    d[o + 7] = radius;
    d[o + 8] = r * power;
    d[o + 9] = g * power;
    d[o + 10] = b * power;
    d[o + 11] = (o * 0.137) % 1;
  }

  end(): void {
    this.quads.end();
  }

  dispose(): void {
    this.quads.dispose();
  }
}
