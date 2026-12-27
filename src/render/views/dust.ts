import { BufferAttribute, Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { clamp01, damp } from '@/core/math';
import { ADDITIVE, AXIAL } from '../gl/quads';

const VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uScroll, uSpeed, uStretch, uTime, uRise, uDrift, uWind;
varying vec2 vQ;
varying float vA;
${AXIAL}
void main() {
  const float RANGE = 150.;
  float near = aSeed.w;
  float z = mod(aSeed.z * RANGE + uScroll * mix(.75, 1.25, near), RANGE) - 118.;
  vec3 at = vec3(mod(aSeed.x * 110. + uDrift * mix(.75, 1.25, near), 110.) - 55., mix(-26., 12., aSeed.y), z);
  at.x += sin(uTime * .7 + aSeed.w * 40.) * uRise;
  at.y += uRise * 3. * sin(uTime * .9 + aSeed.x * 50.);
  vQ = position.xy;
  float len = (.12 + uSpeed * .0062 * uStretch) * mix(.7, 1.5, near);
  float w = mix(.018, .045, near) + uRise * .05;
  // Fade in at the far end and before it hits the camera.
  vA = smoothstep(-118., -84., z) * smoothstep(30., 14., z) * mix(.25, 1., near * near);
  vA *= mix(1., .35 + .65 * sin(uTime * 6. + aSeed.x * 90.), min(1., uRise));
  // Along its way. A stream from the side makes all streaks lean.
  gl_Position = axial(at, normalize(vec3(-uWind, 0., -uSpeed - 1.)), position.xy, w, len, len);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying float vA;
uniform vec3 uColor;
uniform float uPower;
void main() {
  float a = smoothstep(1., 0., abs(vQ.x)) * smoothstep(1., .1, abs(vQ.y));
  gl_FragColor = vec4(uColor * a * a * vA * uPower, 1.);
}
`;

/** The specks lean much more than the ship drifts, so that the player sees a stream before feeling it. */
const LEAN = 7;

/** Specks that rush past and make the speed visible, and the stream that pushes the ship. Costs the processor nothing. */
export class Dust {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private scroll = 0;
  private drift = 0;
  private wind = 0;

  constructor(capacity: number) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(capacity * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        name: 'dust',
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uScroll: { value: 0 },
          uSpeed: { value: 40 },
          uStretch: { value: 1 },
          uTime: { value: 0 },
          uRise: { value: 0 },
          uDrift: { value: 0 },
          uWind: { value: 0 },
          uColor: { value: new Color() },
          uPower: { value: 1 },
        },
        ...ADDITIVE,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
  }

  setLook(color: number, count: number, embers: boolean): void {
    const u = this.mesh.material.uniforms;
    u.uColor!.value.set(color);
    u.uRise!.value = embers ? 1 : 0;
    this.mesh.geometry.instanceCount = Math.round(count);
  }

  /** `boost` is 0 normally and 1 at warp speed, `calm` is 1 during a fight, `stream` is what pushes the ship. */
  update(
    dt: number,
    speed: number,
    time: number,
    boost: number,
    calm: number,
    stream: { readonly x: number; readonly z: number },
  ): void {
    const u = this.mesh.material.uniforms;
    this.wind = damp(this.wind, stream.x * LEAN, 5, dt);
    const along = Math.max(0, speed + stream.z * LEAN);
    this.scroll = (this.scroll + along * dt) % 150_000;
    this.drift = (this.drift + this.wind * dt) % 110_000;
    u.uScroll!.value = this.scroll;
    u.uDrift!.value = this.drift;
    u.uWind!.value = this.wind;
    u.uSpeed!.value = along;
    u.uTime!.value = time % 400;
    const blowing = clamp01((Math.abs(this.wind) + Math.abs(stream.z) * LEAN) / 40);
    u.uStretch!.value = 1 + boost * 2.2 + blowing * 2.4;
    u.uPower!.value = 1.1 * (1 - 0.62 * calm * (1 - blowing)) + boost * 1.6 + blowing * 0.9;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
