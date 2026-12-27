import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial } from 'three';
import { ADDITIVE } from '../gl/quads';
import { retire } from '../gl/retire';

const VERTEX = /* glsl */ `
attribute vec3 aDir;
attribute vec2 aInfo; // side, age 0..1
uniform float uWidth;
varying vec2 vI;
void main() {
  vI = aInfo;
  vec3 c = (viewMatrix * vec4(position, 1.)).xyz;
  vec3 d = (viewMatrix * vec4(aDir, 0.)).xyz;
  vec3 side = cross(d, -c);
  side = length(side) > 1e-5 ? normalize(side) : vec3(1., 0., 0.);
  float w = max(uWidth * (1. - aInfo.y * .7), -c.z * .0009);
  gl_Position = projectionMatrix * vec4(c + side * aInfo.x * w, 1.);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vI;
uniform vec3 uColor;
uniform float uPower;
void main() {
  float x = abs(vI.x);
  float a = smoothstep(1., .0, x);
  float fade = 1. - vI.y;
  gl_FragColor = vec4(uColor * a * a * fade * fade * fade * uPower, 1.);
}
`;

const POINTS = 40;

/**
 * A ribbon of light that a wing tip leaves behind.
 * The ship stays in the middle of the screen while space rushes past, so old points drift backwards.
 */
export class Trail {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly x = new Float32Array(POINTS);
  private readonly y = new Float32Array(POINTS);
  private readonly z = new Float32Array(POINTS);
  private filled = 0;
  private clock = 0;

  constructor(color: Color, width: number) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(POINTS * 6), 3));
    g.setAttribute('aDir', new BufferAttribute(new Float32Array(POINTS * 6), 3));
    const info = new Float32Array(POINTS * 4);
    const index: number[] = [];
    for (let i = 0; i < POINTS; i++) {
      info.set([-1, i / (POINTS - 1), 1, i / (POINTS - 1)], i * 4);
      if (i < POINTS - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('aInfo', new BufferAttribute(info, 2));
    g.setIndex(index);
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        name: 'trails',
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { uColor: { value: color }, uPower: { value: 1 }, uWidth: { value: width } },
        side: 2,
        ...ADDITIVE,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 14;
  }

  reset(): void {
    this.filled = 0;
  }

  /** `drift` is how fast space moves past, `power` the brightness. */
  update(x: number, y: number, z: number, dt: number, drift: number, power: number): void {
    const { x: X, y: Y, z: Z } = this;
    if (this.filled === 0) {
      X.fill(x);
      Y.fill(y);
      Z.fill(z);
      this.filled = 1;
    }
    for (let i = 0; i < POINTS; i++) Z[i]! += drift * dt;
    // New points at a fixed rate keep the length independent of the frame rate.
    this.clock += dt;
    const every = 1 / 110;
    let steps = Math.min(6, Math.floor(this.clock / every));
    this.clock -= steps * every;
    while (steps-- > 0) {
      X.copyWithin(1, 0, POINTS - 1);
      Y.copyWithin(1, 0, POINTS - 1);
      Z.copyWithin(1, 0, POINTS - 1);
    }
    X[0] = x;
    Y[0] = y;
    Z[0] = z;
    const g = this.mesh.geometry;
    const pos = g.getAttribute('position') as BufferAttribute;
    const dir = g.getAttribute('aDir') as BufferAttribute;
    for (let i = 0; i < POINTS; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(POINTS - 1, i + 1);
      let dx = X[b]! - X[a]!;
      let dy = Y[b]! - Y[a]!;
      let dz = Z[b]! - Z[a]!;
      const len = Math.hypot(dx, dy, dz) || 1;
      dx /= len;
      dy /= len;
      dz /= len;
      pos.setXYZ(i * 2, X[i]!, Y[i]!, Z[i]!);
      pos.setXYZ(i * 2 + 1, X[i]!, Y[i]!, Z[i]!);
      dir.setXYZ(i * 2, dx, dy, dz);
      dir.setXYZ(i * 2 + 1, dx, dy, dz);
    }
    pos.needsUpdate = true;
    dir.needsUpdate = true;
    this.mesh.material.uniforms.uPower!.value = power;
    this.mesh.visible = power > 0.01;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    retire(this.mesh.material);
  }
}
