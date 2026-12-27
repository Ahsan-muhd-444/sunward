import { CanvasTexture, LinearMipmapLinearFilter } from 'three';
import { ICONS, type IconId } from '@/content/icons';

/** Part of a cell that the icon fills. The rest is room for its glow. */
const FILL = 0.62;

/** Many icons in one picture. The red channel has the shapes, the green one a blurred copy for the glow. */
export const iconAtlas = (icons: readonly IconId[], grid: number, cell: number): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = grid * cell;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'lighter';
  const scale = (cell * FILL) / 24;
  const margin = (cell * (1 - FILL)) / 2;
  icons.forEach((id, i) => {
    const path = new Path2D(ICONS[id]);
    const x = (i % grid) * cell;
    const y = Math.floor(i / grid) * cell;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cell, cell);
    ctx.clip();
    ctx.translate(x + margin, y + margin);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#f00';
    ctx.fill(path, 'evenodd');
    // The shape is drawn far outside the canvas, only its blurred shadow lands inside the cell.
    ctx.shadowColor = '#0f0';
    ctx.shadowBlur = cell / 10;
    ctx.shadowOffsetX = 4000;
    ctx.setTransform(scale, 0, 0, scale, x + margin - 4000, y + margin);
    ctx.fillStyle = '#0f0';
    ctx.fill(path, 'evenodd');
    ctx.restore();
  });
  const t = new CanvasTexture(canvas);
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
};

/** GLSL: reads icon number `n`. `uv` goes from 0 to 1 over its cell. */
export const readIcon = (grid: number): string => /* glsl */ `
vec2 icon(sampler2D atlas, float n, vec2 uv) {
  // A number that travels through the triangles comes out as 11.9999 here and 12.0001 there.
  n = floor(n + .5);
  vec2 cell = vec2(mod(n, ${grid}.), ${grid - 1}. - floor(n / ${grid}.));
  return texture2D(atlas, (cell + clamp(uv, .01, .99)) / ${grid}.).rg;
}
`;
