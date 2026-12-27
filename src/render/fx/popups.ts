import { CanvasTexture, Color, LinearFilter } from 'three';
import { Quads } from '../gl/quads';

const GLYPHS = '0123456789+x';
const CELL_W = 48;
const CELL_H = 72;

const atlas = (): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * GLYPHS.length;
  canvas.height = CELL_H;
  const ctx = canvas.getContext('2d')!;
  ctx.font = `800 62px "Big Shoulders Variable", "Big Shoulders", "Arial Narrow", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  [...GLYPHS].forEach((c, i) => ctx.fillText(c, (i + 0.5) * CELL_W, CELL_H * 0.54));
  const t = new CanvasTexture(canvas);
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  return t;
};

const VERTEX = /* glsl */ `
varying vec2 vUv2;
varying vec4 vC;
uniform float uTime;
void main() {
  float age = uTime - q1.x;
  float k = age / q1.y;
  if (k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float pop = 1. + .55 * exp(-age * 16.) * sin(min(age * 30., 3.14));
  float size = q1.z * pop;
  vec4 mv = viewMatrix * vec4(q0.xyz, 1.);
  mv.xy += vec2(q0.w * size * .62 + position.x * size * .36, position.y * size * .54 + (1. - exp(-age * 3.2)) * 1.5);
  gl_Position = projectionMatrix * mv;
  vUv2 = vec2((q1.w + position.x * .5 + .5) / ${GLYPHS.length}., position.y * .5 + .5);
  vC = vec4(q2.rgb, smoothstep(1., .62, k));
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vUv2;
varying vec4 vC;
uniform sampler2D uAtlas;
void main() {
  float a = texture2D(uAtlas, vUv2).a;
  float shade = max(a, texture2D(uAtlas, vUv2 + vec2(-.0035, .035)).a * .6);
  gl_FragColor = vec4(vC.rgb * a, shade) * vC.a;
}
`;

interface Popup {
  x: number;
  y: number;
  z: number;
  text: string;
  size: number;
  color: Color;
  start: number;
  life: number;
}

/** Points that jump out of destroyed targets. */
export class Popups {
  private readonly quads = new Quads(360, 3, {
    name: 'popups',
    vertex: VERTEX,
    fragment: FRAGMENT,
    uniforms: { uAtlas: { value: null }, uTime: { value: 0 } },
    settings: { depthTest: false },
  });
  private readonly list: Popup[] = [];
  private time = 0;
  enabled = true;

  get mesh() {
    return this.quads.mesh;
  }

  constructor() {
    this.quads.mesh.renderOrder = 36;
    this.quads.uniforms.uAtlas!.value = atlas();
  }

  /** Draws the digits again once the web font has loaded. */
  refreshFont(): void {
    this.quads.uniforms.uAtlas!.value.dispose();
    this.quads.uniforms.uAtlas!.value = atlas();
  }

  add(x: number, y: number, z: number, text: string, size: number, color: Color, life = 0.95): void {
    if (!this.enabled) return;
    if (this.list.length > 48) this.list.shift();
    this.list.push({ x, y, z, text, size, color, start: this.time, life });
  }

  update(dt: number): void {
    this.time += dt;
    const { quads, list } = this;
    quads.uniforms.uTime!.value = this.time;
    quads.begin();
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]!;
      if (this.time - p.start >= p.life) {
        list.splice(i, 1);
        continue;
      }
      const n = p.text.length;
      for (let c = 0; c < n; c++) {
        const glyph = GLYPHS.indexOf(p.text[c]!);
        const o = quads.push();
        if (glyph < 0 || o < 0) continue;
        quads.data.set(
          [p.x, p.y, p.z, c - (n - 1) / 2, p.start, p.life, p.size, glyph, p.color.r, p.color.g, p.color.b, 1],
          o,
        );
      }
    }
    quads.end();
  }

  clear(): void {
    this.list.length = 0;
  }

  dispose(): void {
    this.quads.uniforms.uAtlas!.value.dispose();
    this.quads.dispose();
  }
}
