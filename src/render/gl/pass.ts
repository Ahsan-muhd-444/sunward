import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  GLSL3,
  Mesh,
  NoBlending,
  RawShaderMaterial,
  type IUniform,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { noiseUniform } from './noise';

const triangle = new BufferGeometry();
triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

const VERTEX = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

const camera = new Camera();

/** A shader that covers the whole screen (or render target) with one triangle. */
export class FullscreenPass<U extends Record<string, IUniform>> {
  readonly uniforms: U;
  private readonly mesh: Mesh<BufferGeometry, RawShaderMaterial>;

  constructor(fragment: string, uniforms: U, defines: Record<string, string | number> = {}) {
    this.uniforms = uniforms;
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: `precision highp float;\nprecision highp int;\nin vec2 vUv;\n${fragment}`,
      uniforms: fragment.includes('uNoise') ? { ...uniforms, uNoise: noiseUniform } : uniforms,
      defines,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.mesh = new Mesh(triangle, material);
    this.mesh.frustumCulled = false;
  }

  get material(): RawShaderMaterial {
    return this.mesh.material;
  }

  /** Changes a #define. The shader is compiled again only when the value is new. */
  define(name: string, value: string | number): void {
    const { material } = this.mesh;
    if (material.defines![name] === value) return;
    material.defines![name] = value;
    material.needsUpdate = true;
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null): void {
    renderer.setRenderTarget(target);
    renderer.render(this.mesh, camera);
  }

  dispose(): void {
    this.mesh.material.dispose();
  }
}
