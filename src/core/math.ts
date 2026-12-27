/** Small math helpers shared by the simulation, the renderer and the UI. */

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number): number => (a === b ? 0 : (v - a) / (b - a));

export const remap = (v: number, a0: number, a1: number, b0: number, b1: number): number =>
  lerp(b0, b1, clamp01(invLerp(a0, a1, v)));

/** Frame-rate independent smoothing. `rate` is roughly "how many times per second it closes the gap". */
export const damp = (from: number, to: number, rate: number, dt: number): number =>
  to + (from - to) * Math.exp(-rate * dt);

/** Moves towards a target by at most `step`. */
export const approach = (from: number, to: number, step: number): number =>
  from < to ? Math.min(from + step, to) : Math.max(from - step, to);

export const smoothstep = (a: number, b: number, v: number): number => {
  const t = clamp01(invLerp(a, b, v));
  return t * t * (3 - 2 * t);
};

/** Shortest signed difference between two angles, in (-PI, PI]. */
export const angleDelta = (from: number, to: number): number => {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  else if (d <= -Math.PI) d += TAU;
  return d;
};

export const lerpAngle = (from: number, to: number, t: number): number => from + angleDelta(from, to) * t;

/** Turns an angle towards another by at most `step` radians. */
export const turnTowards = (from: number, to: number, step: number): number =>
  from + clamp(angleDelta(from, to), -step, step);

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
export const easeInCubic = (t: number): number => t * t * t;
export const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t: number): number => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
export const easeOutExpo = (t: number): number => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/**
 * Squared distance from a point to the segment a-b.
 * Used so that fast shots cannot skip over thin targets between two steps.
 */
export const distSqToSegment = (px: number, pz: number, ax: number, az: number, bx: number, bz: number): number => {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  const t = lenSq > 1e-12 ? clamp01(((px - ax) * dx + (pz - az) * dz) / lenSq) : 0;
  const cx = ax + dx * t - px;
  const cz = az + dz * t - pz;
  return cx * cx + cz * cz;
};
