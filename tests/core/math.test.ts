import { describe, expect, it } from 'vitest';
import {
  angleDelta,
  approach,
  clamp,
  damp,
  distSqToSegment,
  easeInCubic,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  easeOutExpo,
  lerpAngle,
  remap,
  smoothstep,
  turnTowards,
} from '@/core/math';

describe('ranges', () => {
  it('clamp keeps a value between two limits', () => {
    expect(clamp(-3, 0, 5)).toBe(0);
    expect(clamp(3, 0, 5)).toBe(3);
    expect(clamp(9, 0, 5)).toBe(5);
  });

  it('remap moves a value from one range to another and stops at the ends', () => {
    expect(remap(5, 0, 10, 100, 200)).toBe(150);
    expect(remap(-5, 0, 10, 100, 200)).toBe(100);
    expect(remap(50, 0, 10, 100, 200)).toBe(200);
  });

  it('remap survives an empty range', () => {
    expect(remap(1, 2, 2, 10, 20)).toBe(10);
  });

  it('smoothstep is flat at both ends', () => {
    expect(smoothstep(0, 1, 0)).toBe(0);
    expect(smoothstep(0, 1, 1)).toBe(1);
    expect(smoothstep(0, 1, 0.01)).toBeLessThan(0.01);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
  });
});

describe('movement over time', () => {
  it('damp gives the same result no matter how the time is cut into frames', () => {
    let a = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 10, 4, 1 / 60);
    let b = 0;
    for (let i = 0; i < 144; i++) b = damp(b, 10, 4, 1 / 144);
    expect(a).toBeCloseTo(b, 10);
    expect(a).toBeCloseTo(damp(0, 10, 4, 1), 10);
  });

  it('approach never overshoots', () => {
    expect(approach(0, 1, 0.4)).toBeCloseTo(0.4);
    expect(approach(0.9, 1, 0.4)).toBe(1);
    expect(approach(1, 0, 0.4)).toBeCloseTo(0.6);
  });
});

describe('angles', () => {
  it('always takes the short way round', () => {
    expect(angleDelta(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(angleDelta(Math.PI * 2 - 0.1, 0.1)).toBeCloseTo(0.2);
    expect(Math.abs(angleDelta(0, Math.PI * 7))).toBeCloseTo(Math.PI);
  });

  it('stays in range for any input', () => {
    for (let i = -50; i < 50; i++) {
      const d = angleDelta(i * 0.77, i * -1.31);
      expect(d).toBeGreaterThan(-Math.PI - 1e-9);
      expect(d).toBeLessThanOrEqual(Math.PI + 1e-9);
    }
  });

  it('turns by at most one step', () => {
    expect(turnTowards(0, 2, 0.5)).toBeCloseTo(0.5);
    expect(turnTowards(0, 0.2, 0.5)).toBeCloseTo(0.2);
    expect(lerpAngle(0, 1, 0.25)).toBeCloseTo(0.25);
  });
});

describe('easing curves', () => {
  it.each([
    ['easeOutCubic', easeOutCubic],
    ['easeInCubic', easeInCubic],
    ['easeInOutCubic', easeInOutCubic],
    ['easeOutBack', easeOutBack],
    ['easeOutExpo', easeOutExpo],
  ])('%s starts at 0 and ends at 1', (_name, ease) => {
    expect(ease(0)).toBeCloseTo(0, 6);
    expect(ease(1)).toBeCloseTo(1, 6);
  });
});

describe('distance to a line', () => {
  it('measures to the nearest point, also past the ends', () => {
    expect(distSqToSegment(5, 3, 0, 0, 10, 0)).toBeCloseTo(9);
    expect(distSqToSegment(-4, 0, 0, 0, 10, 0)).toBeCloseTo(16);
    expect(distSqToSegment(13, 4, 0, 0, 10, 0)).toBeCloseTo(25);
  });

  it('works when the line is only a point', () => {
    expect(distSqToSegment(3, 4, 0, 0, 0, 0)).toBeCloseTo(25);
  });
});
