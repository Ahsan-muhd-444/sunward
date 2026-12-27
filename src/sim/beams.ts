import { ARENA } from './config';
import type { Beam } from './types';
import type { World } from './world';

export const beamBurning = (b: Beam): boolean => b.age >= b.warm && b.age < b.warm + b.live;

export const updateBeams = (w: World, dt: number): void => {
  const { beams } = w;
  for (let i = beams.count - 1; i >= 0; i--) {
    const b = beams.items[i]!;
    b.px = b.x;
    b.pz = b.z;
    b.pheading = b.heading;
    const before = b.age;
    b.age += dt;
    if (b.follow && !b.follow(b)) {
      beams.free(i);
      continue;
    }
    if (before < b.warm && b.age >= b.warm) w.emit({ t: 'beamFire', x: b.x, z: b.z, width: b.width });
    if (b.age > b.warm + b.live + 0.18 || b.z > ARENA.cullZ + 30) beams.free(i);
  }
};
