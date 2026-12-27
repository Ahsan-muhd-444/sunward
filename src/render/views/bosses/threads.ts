import type { Object3D } from 'three';
import { ADDITIVE, AXIAL, Quads } from '../../gl/quads';

const VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
varying vec4 vI; // speed of the beads, seed, brightness of the beads
varying float vLen;
${AXIAL}
void main() {
  vQ = position.xy;
  vC = q2.rgb;
  vI = vec4(q2.w, q1.w, q3.x, 0.);
  vec3 a = (modelMatrix * vec4(q0.xyz, 1.)).xyz;
  vec3 d = (modelMatrix * vec4(q1.xyz, 1.)).xyz - a;
  vLen = length(d);
  gl_Position = axial(a, d / max(vLen, .001), position.xy, q0.w, 0., vLen);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
varying vec4 vI;
varying float vLen;
uniform float uTime;
void main() {
  float x = abs(vQ.x);
  float y = vQ.y * .5 + .5;
  float line = exp(-x * x * 26.);
  float halo = exp(-x * 3.2) * (1. - x);
  // Beads of light run along the thread
  float bead = pow(.5 + .5 * cos((y * vLen * .16 - uTime * vI.x + vI.y) * 6.2832), 26.);
  vec3 col = vC * (line * 1.15 + halo * .16) + mix(vC, vec3(1.), .55) * bead * vI.z * (line * 3.4 + halo * .5);
  gl_FragColor = vec4(col, 1.);
}
`;

/** Thin lines of light between two points. They live in the space of the thing that they hang on. */
export class Threads {
  private readonly quads: Quads;

  constructor(capacity: number, parent: Object3D) {
    this.quads = new Quads(capacity, 4, {
      name: 'threads',
      vertex: VERTEX,
      fragment: FRAGMENT,
      uniforms: { uTime: { value: 0 } },
      settings: ADDITIVE,
    });
    this.quads.mesh.renderOrder = 14;
    parent.add(this.quads.mesh);
  }

  begin(time: number): void {
    this.quads.uniforms.uTime!.value = time % 100;
    this.quads.begin();
  }

  add(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    width: number,
    rgb: readonly [number, number, number],
    power: number,
    speed: number,
    beads: number,
  ): void {
    const o = this.quads.push();
    if (o < 0) return;
    const { data } = this.quads;
    data[o] = ax;
    data[o + 1] = ay;
    data[o + 2] = az;
    data[o + 3] = width;
    data[o + 4] = bx;
    data[o + 5] = by;
    data[o + 6] = bz;
    data[o + 7] = (o * 0.0381) % 1;
    data[o + 8] = rgb[0] * power;
    data[o + 9] = rgb[1] * power;
    data[o + 10] = rgb[2] * power;
    data[o + 11] = speed;
    data[o + 12] = beads;
  }

  end(): void {
    this.quads.end();
  }
}
