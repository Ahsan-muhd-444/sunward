import { describe, expect, it } from 'vitest';
import { Dust } from '@/render/views/dust';

const SPEED = 69;
const CALM = { x: 0, z: 0 };

/** Lets the dust fly for a while and returns what its shader gets. */
const fly = (dust: Dust, stream: { x: number; z: number }, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) dust.update(1 / 60, SPEED, t, 0, 1, stream);
  const u = dust.mesh.material.uniforms;
  return { drift: u.uDrift!.value as number, wind: u.uWind!.value as number, power: u.uPower!.value as number };
};

describe('dust', () => {
  it('flies straight at the ship while nothing pushes', () => {
    const { drift, wind } = fly(new Dust(10), CALM, 1);
    expect(drift).toBe(0);
    expect(wind).toBe(0);
  });

  it('shows to which side a stream pushes the ship, clearly even for a weak one', () => {
    const right = fly(new Dust(10), { x: 6, z: 0 }, 1);
    const left = fly(new Dust(10), { x: -6, z: 0 }, 1);
    expect(right.drift).toBeGreaterThan(15);
    expect(left.drift).toBeCloseTo(-right.drift);
    // The specks are drawn along their way, so this is how far the streaks lean.
    expect(Math.atan2(right.wind, SPEED)).toBeGreaterThan(0.35);
    expect(left.wind).toBeCloseTo(-right.wind);
  });

  it('is brighter in a stream than in the calm of a fight', () => {
    expect(fly(new Dust(10), { x: 6, z: 0 }, 1).power).toBeGreaterThan(fly(new Dust(10), CALM, 1).power * 1.5);
  });

  it('goes back to normal when the stream ends', () => {
    const dust = new Dust(10);
    const before = fly(dust, CALM, 1).power;
    fly(dust, { x: -8, z: 0 }, 1);
    const after = fly(dust, CALM, 3);
    expect(after.wind).toBeCloseTo(0, 1);
    expect(after.power).toBeCloseTo(before, 2);
  });
});
