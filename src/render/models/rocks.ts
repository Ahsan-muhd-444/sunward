import { BufferAttribute, IcosahedronGeometry, Vector3, type BufferGeometry } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Noise3 } from '@/core/noise';
import { Rng } from '@/core/rng';
import { Kit, type V3 } from '../kit';

export const ROCK_VARIANTS = 8;

/**
 * An asteroid: a ball that is stretched, dented by craters, cut by flat breaks and roughened.
 * `aCavity` stores how deep a point lies, so the material can darken cracks and brighten edges.
 */
const buildRock = (variant: number, detail: number): BufferGeometry => {
  const rng = new Rng(500 + variant * 97);
  const noise = new Noise3(40 + variant);
  let g: BufferGeometry = new IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const pos = g.getAttribute('position') as BufferAttribute;
  const cavity = new Float32Array(pos.count);

  const stretch = new Vector3(rng.range(0.82, 1.18), rng.range(0.74, 1.02), rng.range(0.86, 1.22));
  const randomDir = (): Vector3 => {
    const u = rng.range(-1, 1);
    const a = rng.range(0, Math.PI * 2);
    const s = Math.sqrt(1 - u * u);
    return new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
  };
  const cuts = Array.from({ length: 7 }, () => ({ dir: randomDir(), at: rng.range(0.7, 0.93) }));
  const craters = Array.from({ length: 6 }, () => ({ dir: randomDir(), size: rng.range(0.16, 0.42) }));
  const v = new Vector3();
  const d = new Vector3();

  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    const { x, y, z } = d;
    let r = 1 + noise.fbm(x * 1.15 + 3, y * 1.15, z * 1.15, 3) * 0.62;
    // Broken faces. The soft minimum keeps a thin worn edge.
    for (const cut of cuts) {
      const along = d.dot(cut.dir);
      if (along <= 0.05) continue;
      const plane = cut.at / along;
      const k = 0.05;
      const h = Math.max(0, Math.min(1, 0.5 + (plane - r) / (2 * k)));
      r = plane + (r - plane) * h - k * h * (1 - h);
    }
    let depth = 0;
    for (const c of craters) {
      const a = Math.acos(Math.min(1, d.dot(c.dir))) / c.size;
      if (a > 1.35) continue;
      const bowl = a < 1 ? (a * a - 1) * 0.3 * c.size : 0;
      const rim = Math.exp(-((a - 1) ** 2) * 26) * 0.085 * c.size;
      r += bowl + rim;
      depth += bowl * 3 + rim * 5;
    }
    const ridge = 1 - Math.abs(noise.fbm(x * 2.6, y * 2.6 + 7, z * 2.6, 4)) * 2.4;
    const fine = noise.fbm(x * 7.5, y * 7.5, z * 7.5 + 5, 3);
    r += (ridge - 0.6) * 0.07 + fine * 0.075;
    cavity[i] = Math.max(0, Math.min(1, 0.55 + (ridge - 0.6) * 0.5 + fine * 0.9 + depth));
    v.copy(d).multiplyScalar(r).multiply(stretch);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  // Same volume for every variant, so the hit circle fits.
  g.computeBoundingSphere();
  let mean = 0;
  for (let i = 0; i < pos.count; i++) mean += v.fromBufferAttribute(pos, i).length();
  const fit = 1.04 / (mean / pos.count);
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * fit, pos.getY(i) * fit, pos.getZ(i) * fit);
  g.setAttribute('aCavity', new BufferAttribute(cavity, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
};

const cache = new Map<string, BufferGeometry>();
/** `fine` is the version for the two largest sizes. */
export const rockGeometry = (variant: number, fine: boolean): BufferGeometry => {
  const key = `${variant}${fine}`;
  let g = cache.get(key);
  if (!g) cache.set(key, (g = buildRock(variant, fine ? 22 : 11)));
  return g;
};

let crystals: BufferGeometry | null = null;
/** Gold crystals that stick out of a rich rock. Drawn with the same transform as the rock. */
export const crystalGeometry = (): BufferGeometry => {
  if (crystals) return crystals;
  const k = new Kit();
  const rng = new Rng(77);
  const paint = { color: 0xffb648, glow: 2.4 };
  for (let c = 0; c < 6; c++) {
    const u = -0.85 + (c / 5) * 1.7;
    const a = c * 2.4;
    const s = Math.sqrt(1 - u * u);
    const dir: V3 = [Math.cos(a) * s, u, Math.sin(a) * s];
    // Turn the local y axis into the direction out of the rock.
    const pitch = Math.acos(dir[1]);
    const yaw = Math.atan2(dir[0], dir[2]);
    k.group([dir[0] * 0.78, dir[1] * 0.78, dir[2] * 0.78], [0, yaw, 0], () => {
      k.group([0, 0, 0], [pitch, 0, 0], () => {
        for (let i = 0; i < 4; i++) {
          const h = rng.range(0.28, 0.62) * (i === 0 ? 1.35 : 0.8);
          const w = h * 0.2;
          const lean = i === 0 ? 0 : 0.45;
          k.group([0, 0, 0], [0, (i / 3) * Math.PI * 2, 0], () => {
            k.group([0, 0, i === 0 ? 0 : 0.09], [lean, 0, 0], () => {
              k.lathe(
                [
                  [0.001, h],
                  [w * 0.9, h * 0.72],
                  [w, 0.0],
                  [w * 0.7, -0.15],
                ],
                paint,
                [0, 0, 0],
                [-Math.PI / 2, 0, 0],
                6,
                0.1,
              );
            });
          });
        }
      });
    });
  }
  return (crystals = k.build());
};
