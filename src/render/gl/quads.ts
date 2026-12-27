import {
  AdditiveBlending,
  BufferAttribute,
  CustomBlending,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  type IUniform,
} from 'three';

/** Colours are premultiplied: alpha 0 adds light, alpha 1 covers what is behind. */
export const PREMULTIPLIED = {
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
  transparent: true,
  depthWrite: false,
} as const;

export const ADDITIVE = { blending: AdditiveBlending, transparent: true, depthWrite: false } as const;

/**
 * Turns a quad so that it lies along a direction and still faces the camera.
 * `q` is the corner (-1..1), y runs along the direction.
 */
export const AXIAL = /* glsl */ `
vec4 axial(vec3 at, vec3 dir, vec2 q, float halfWidth, float back, float front) {
  vec3 c = (viewMatrix * vec4(at, 1.)).xyz;
  vec3 d = (viewMatrix * vec4(dir, 0.)).xyz;
  vec3 p = c + d * mix(-back, front, q.y * .5 + .5);
  vec3 side = cross(d, -p);
  side = length(side) > 1e-5 ? normalize(side) : vec3(1., 0., 0.);
  // Never thinner than about a pixel and a half, otherwise thin lights flicker.
  halfWidth = max(halfWidth, -p.z * .0011);
  return projectionMatrix * vec4(p + side * q.x * halfWidth, 1.);
}
`;

/** Many quads with free per-instance numbers, refilled every frame. */
export class Quads {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly data: Float32Array;
  private readonly buffer: InstancedInterleavedBuffer;
  private readonly stride: number;
  private readonly capacity: number;
  private n = 0;

  /** `vec4s` is how many vec4 attributes (q0, q1, ...) each instance has. */
  constructor(
    capacity: number,
    vec4s: number,
    shader: { name: string; vertex: string; fragment: string; uniforms?: Record<string, IUniform>; settings?: object },
  ) {
    this.capacity = capacity;
    this.stride = vec4s * 4;
    this.data = new Float32Array(capacity * this.stride);
    this.buffer = new InstancedInterleavedBuffer(this.data, this.stride, 1);
    this.buffer.setUsage(35048);
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    let head = '';
    for (let i = 0; i < vec4s; i++) {
      g.setAttribute(`q${i}`, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
      head += `attribute vec4 q${i};\n`;
    }
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        name: shader.name,
        vertexShader: head + shader.vertex,
        fragmentShader: shader.fragment,
        uniforms: shader.uniforms ?? {},
        ...PREMULTIPLIED,
        ...shader.settings,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  get uniforms(): Record<string, IUniform> {
    return this.mesh.material.uniforms;
  }

  get count(): number {
    return this.n;
  }

  begin(): void {
    this.n = 0;
  }

  /** Reserves one instance and returns where its numbers start in `data`, or -1 when full. */
  push(): number {
    if (this.n >= this.capacity) return -1;
    return this.n++ * this.stride;
  }

  end(): void {
    const { mesh, buffer, n } = this;
    mesh.geometry.instanceCount = n;
    mesh.visible = n > 0;
    if (n === 0) return;
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0, n * this.stride);
    buffer.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
