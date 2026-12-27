import { Rng } from './rng';

/** Gradient noise in [-1, 1] for work done once on the CPU, for example rock shapes. */
export class Noise3 {
  private readonly perm = new Uint8Array(512);

  constructor(seed: number) {
    const rng = new Rng(seed);
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = rng.int(0, i);
      [p[i], p[j]] = [p[j]!, p[i]!];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255]!;
  }

  private grad(hash: number, x: number, y: number, z: number): number {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }

  at(x: number, y: number, z: number): number {
    const { perm } = this;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const fx = x - xi;
    const fy = y - yi;
    const fz = z - zi;
    const X = xi & 255;
    const Y = yi & 255;
    const Z = zi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const A = perm[X]! + Y;
    const B = perm[X + 1]! + Y;
    const AA = perm[A]! + Z;
    const AB = perm[A + 1]! + Z;
    const BA = perm[B]! + Z;
    const BB = perm[B + 1]! + Z;
    const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
    return mix(
      mix(
        mix(this.grad(perm[AA]!, fx, fy, fz), this.grad(perm[BA]!, fx - 1, fy, fz), u),
        mix(this.grad(perm[AB]!, fx, fy - 1, fz), this.grad(perm[BB]!, fx - 1, fy - 1, fz), u),
        v,
      ),
      mix(
        mix(this.grad(perm[AA + 1]!, fx, fy, fz - 1), this.grad(perm[BA + 1]!, fx - 1, fy, fz - 1), u),
        mix(this.grad(perm[AB + 1]!, fx, fy - 1, fz - 1), this.grad(perm[BB + 1]!, fx - 1, fy - 1, fz - 1), u),
        v,
      ),
      w,
    );
  }

  fbm(x: number, y: number, z: number, octaves: number): number {
    let a = 0.5;
    let sum = 0;
    for (let i = 0; i < octaves; i++) {
      sum += a * this.at(x, y, z);
      x = x * 2.03 + 11.7;
      y = y * 2.03 + 3.1;
      z = z * 2.03 + 7.9;
      a *= 0.5;
    }
    return sum;
  }
}
