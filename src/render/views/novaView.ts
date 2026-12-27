import { Color, CylinderGeometry, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { clamp01, lerp } from '@/core/math';
import { NOVA } from '@/content/weapons';
import type { World } from '@/sim/world';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { ADDITIVE } from '../gl/quads';

const VERTEX = /* glsl */ `
varying vec2 vUv2;
varying vec3 vP;
void main() {
  vUv2 = uv;
  vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const DISC = /* glsl */ `
varying vec3 vP;
uniform float uRadius, uPower, uTime;
uniform vec3 uHot, uCold;
${FAST_NOISE}
void main() {
  float r = length(vP.xy);
  if (r > 1.) discard;
  float a = atan(vP.y, vP.x);
  vec3 q = vec3(vP.xy * uRadius * .16, uTime * 1.2);
  float n = vfbm(q + vnoise4(q * .7).xyz * 1.4);
  float streak = vnoise(vec3(a * 14., r * uRadius * .12 - uTime * 6., 2.));
  float behind = (1. - r) * uRadius;                 // distance behind the front, in world units
  float front = exp(-behind * .85) * smoothstep(0., .12, behind);
  float body = exp(-behind * .11) * (n * 1.3 + streak * .35);
  vec3 col = mix(uCold, uHot, clamp(front + n * .4, 0., 1.));
  gl_FragColor = vec4((col * (front * 4.2 + body * .85) + vec3(1.) * front * 1.4) * uPower, 1.);
}
`;

const WALL = /* glsl */ `
varying vec2 vUv2;
uniform float uPower, uTime, uRadius;
uniform vec3 uHot, uCold;
${FAST_NOISE}
void main() {
  float y = vUv2.y;
  float a = vUv2.x * 6.2832;
  float n = vfbm(vec3(cos(a) * uRadius * .22, sin(a) * uRadius * .22, y * 2.2 - uTime * 3.));
  float h = smoothstep(.85, .0, y + (n - .43) * 1.1);
  gl_FragColor = vec4(mix(uCold, uHot, h) * h * h * 1.6 * uPower, 1.);
}
`;

/** The Nova blast: a wall of light that runs over the whole field. */
export class NovaView {
  readonly group = new Group();
  private readonly shared = {
    uRadius: { value: 1 },
    uPower: { value: 1 },
    uTime: { value: 0 },
    uHot: { value: new Color(0xffd89a) },
    uCold: { value: new Color(0x3fd8c6) },
    uNoise: noiseUniform,
  };
  private readonly disc = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      name: 'nova-disc',
      vertexShader: VERTEX,
      fragmentShader: DISC,
      uniforms: this.shared,
      side: 2,
      depthTest: false,
      ...ADDITIVE,
    }),
  );
  private readonly wall = new Mesh(
    new CylinderGeometry(1, 1, 1, 96, 1, true),
    new ShaderMaterial({
      name: 'nova-wall',
      vertexShader: VERTEX,
      fragmentShader: WALL,
      uniforms: this.shared,
      side: 2,
      depthTest: false,
      ...ADDITIVE,
    }),
  );

  constructor() {
    this.disc.rotation.x = -Math.PI / 2;
    this.wall.position.y = 0.5;
    this.disc.renderOrder = this.wall.renderOrder = 30;
    this.disc.frustumCulled = this.wall.frustumCulled = false;
    this.group.add(this.disc, this.wall);
    this.group.visible = false;
  }

  update(w: World, alpha: number, time: number): void {
    const n = w.novaWave;
    this.group.visible = n.active;
    if (!n.active) return;
    const r = Math.max(0.2, lerp(n.pr, n.r, alpha));
    this.shared.uRadius.value = r;
    this.shared.uTime.value = time % 60;
    this.shared.uPower.value = clamp01((NOVA.maxR - r) / 34) ** 1.4;
    this.group.position.set(n.x, 0, n.z);
    this.disc.scale.set(r, r, 1);
    this.wall.scale.set(r, 5.5, r);
    this.wall.position.y = 2.75;
  }

  dispose(): void {
    for (const m of [this.disc, this.wall]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
