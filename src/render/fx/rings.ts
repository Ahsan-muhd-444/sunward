import {
  AdditiveBlending,
  BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three';

const VERTEX = /* glsl */ `
attribute vec4 r0; // position, start
attribute vec4 r1; // life, radius at start, radius at end, thickness
attribute vec4 r2; // colour, strength of the distortion
uniform float uTime;
varying vec2 vP;
varying vec4 vR;
varying vec3 vC;
varying vec2 vDir;
void main() {
  float age = uTime - r0.w;
  float k = age / r1.x;
  if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float radius = mix(r1.y, r1.z, 1. - pow(1. - k, 2.6));
  vec3 p = r0.xyz + vec3(position.x, 0., position.y) * radius;
  vec4 center = projectionMatrix * viewMatrix * vec4(r0.xyz, 1.);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  vDir = gl_Position.xy / gl_Position.w - center.xy / center.w;
  vP = position.xy;
  vR = vec4(k, r1.w, r2.w, radius);
  vC = r2.rgb;
}
`;

const LIGHT = /* glsl */ `
varying vec2 vP;
varying vec4 vR;
varying vec3 vC;
void main() {
  float r = length(vP);
  float w = vR.y;
  float edge = smoothstep(1. - w, 1. - w * .2, r) * smoothstep(1., 1. - w * .2, r);
  edge *= edge;
  float inner = pow(clamp(r, 0., 1.), 5.) * smoothstep(1., .97, r) * .1;
  float fade = (1. - vR.x) * (1. - vR.x);
  gl_FragColor = vec4(vC * (edge + inner) * fade, 1.);
}
`;

const BEND = /* glsl */ `
varying vec2 vP;
varying vec4 vR;
varying vec2 vDir;
void main() {
  float r = length(vP);
  float w = max(vR.y * 1.6, .22);
  float x = clamp((r - (1. - w)) / w, 0., 1.);
  float wave = sin(x * 3.14159) * smoothstep(1., .96, r);
  float fade = 1. - vR.x;
  vec2 dir = length(vDir) > 1e-4 ? normalize(vDir) : vec2(0.);
  gl_FragColor = vec4(-dir * wave * fade * vR.z * .03, 0., 1.);
}
`;

const CAPACITY = 64;

/** Shockwaves: a ring of light on the fight plane, and the same ring bending the picture. */
export class Rings {
  readonly light: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly bend: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly a: InstancedBufferAttribute[];
  private head = 0;
  private readonly time = { value: 0 };
  private lastEnd = -1;

  constructor() {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    this.a = [0, 1, 2].map((i) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
      if (i === 0) attribute.array.fill(-1000);
      g.setAttribute(`r${i}`, attribute);
      return attribute;
    });
    g.instanceCount = CAPACITY;
    const make = (fragmentShader: string): Mesh<InstancedBufferGeometry, ShaderMaterial> => {
      const mesh = new Mesh(
        g,
        new ShaderMaterial({
          name: 'rings',
          vertexShader: VERTEX,
          fragmentShader,
          uniforms: { uTime: this.time },
          blending: AdditiveBlending,
          transparent: true,
          depthWrite: false,
          depthTest: false,
        }),
      );
      mesh.frustumCulled = false;
      mesh.renderOrder = 15;
      return mesh;
    };
    this.light = make(LIGHT);
    this.bend = make(BEND);
    this.bend.visible = false;
  }

  add(
    x: number,
    y: number,
    z: number,
    life: number,
    from: number,
    to: number,
    thickness: number,
    color: readonly [number, number, number],
    bend: number,
    delay = 0,
  ): void {
    const i = this.head;
    this.head = (this.head + 1) % CAPACITY;
    this.a[0]!.setXYZW(i, x, y, z, this.time.value + delay);
    this.a[1]!.setXYZW(i, life, from, to, thickness);
    this.a[2]!.setXYZW(i, color[0], color[1], color[2], bend);
    for (const attribute of this.a) attribute.needsUpdate = true;
    this.lastEnd = Math.max(this.lastEnd, this.time.value + delay + life);
  }

  update(dt: number): void {
    this.time.value += dt;
    // Nothing to draw when the last ring is gone.
    this.light.visible = this.bend.visible = this.time.value < this.lastEnd;
  }

  clear(): void {
    this.a[0]!.array.fill(-1000);
    this.a[0]!.needsUpdate = true;
    this.lastEnd = -1;
  }

  dispose(): void {
    this.light.geometry.dispose();
    this.light.material.dispose();
    this.bend.material.dispose();
  }
}
