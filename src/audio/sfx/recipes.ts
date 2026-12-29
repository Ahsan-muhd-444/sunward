import { Canvas } from './canvas';

/** Pitch of the 'ping' and 'chime' samples, so they can be tuned to the music. */
export const PING_NOTE = 81;

type Recipe = (sr: number) => Float32Array[];

/** Makes a few versions of a sound, so that repeated ones do not sound like a machine. */
const vary = (count: number, make: (i: number, k: number) => Float32Array): Float32Array[] =>
  Array.from({ length: count }, (_, i) => make(i, count === 1 ? 0 : (i / (count - 1)) * 2 - 1));

/** Every explosion has the same five layers: crack, fire, punch, rubble and a long tail. */
const explosion = (sr: number, size: number, seed: number): Float32Array => {
  const long = 0.32 + size * 0.75;
  return new Canvas(sr, long * 1.9, seed)
    .noise({ type: 'high', from: 2600, decay: 0.03 + size * 0.02, gain: 0.75 })
    .noise({
      type: 'low',
      from: 3800 - size * 900,
      to: 170,
      bend: 0.055 + size * 0.09,
      decay: long * 0.8,
      gain: 1.7,
      q: 0.9,
    })
    .tone({ from: 190 - size * 60, to: 46 - size * 12, bend: 0.05 + size * 0.05, decay: 0.2 + size * 0.5, gain: 1.25 })
    .drive(1.5 + size * 0.7)
    .noise({ at: 0.03, type: 'band', from: 2400, to: 700, bend: 0.3, q: 1.4, decay: long, gain: 1.1, sparse: 0.965 })
    .noise({ at: 0.02, type: 'low', from: 340, to: 90, bend: 0.4, decay: long * 1.5, gain: 0.75 })
    .done();
};

const jingle = (sr: number, notes: readonly number[], gap: number, ring: number, seconds: number): Float32Array => {
  const c = new Canvas(sr, seconds);
  notes.forEach((n, i) => {
    const f = 440 * 2 ** ((n - 69) / 12);
    c.tone({ at: i * gap, from: f, decay: ring, gain: 0.8, fm: [2, 1.5, ring * 0.5] }).tone({
      at: i * gap,
      from: f * 2,
      decay: ring * 0.6,
      gain: 0.25,
    });
  });
  return c.done(0.8);
};

/** All sounds are calculated at this rate. The browser converts them if the speakers use another one. */
export const SFX_RATE = 44100;

/** All sounds of the game. Everything is calculated while the game loads, there are no audio files. */
export const RECIPES = {
  // -------------------------------------------------------------- the player's weapons
  pulse: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.2, i)
        .tone({ from: 1500 + k * 90, to: 290, bend: 0.032, decay: 0.13, fm: [1.5, 1.7, 0.07] })
        .tone({ from: 760 + k * 40, to: 150, bend: 0.026, decay: 0.09, gain: 0.55, wave: 'triangle' })
        .noise({ type: 'band', from: 4200, to: 1500, decay: 0.028, gain: 0.55 })
        .done(),
    ),
  scatter: (sr) =>
    vary(2, (i, k) =>
      new Canvas(sr, 0.26, i + 5)
        .noise({ type: 'band', from: 2700, to: 520, bend: 0.045, decay: 0.12, gain: 1.4 })
        .tone({ from: 610 + k * 40, to: 105, bend: 0.03, decay: 0.15, gain: 0.95, fm: [2.5, 2.4, 0.06] })
        .drive(1.4)
        .done(),
    ),
  zap: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.24, i + 230)
        .noise({ type: 'high', from: 3400, decay: 0.03, gain: 0.8 })
        .noise({ type: 'band', from: 5200, to: 1700, bend: 0.05, q: 1.2, decay: 0.14, gain: 1.6, sparse: 0.93 })
        .tone({
          from: 920 + k * 120,
          to: 130,
          bend: 0.025,
          decay: 0.1,
          gain: 0.55,
          wave: 'saw',
          wobble: [60, 300],
        })
        .drive(1.3)
        .done(),
    ),
  blade: (sr) =>
    vary(2, (i, k) =>
      new Canvas(sr, 0.36, i + 234)
        .tone({
          from: 1180 + k * 70,
          to: 1720,
          bend: 0.09,
          attack: 0.006,
          decay: 0.24,
          gain: 0.5,
          fm: [1.41, 1.8, 0.2],
        })
        .noise({ type: 'band', from: 1800, to: 5600, bend: 0.09, q: 2.2, attack: 0.02, decay: 0.2, gain: 1 })
        .tone({ from: 300, to: 120, bend: 0.03, decay: 0.08, gain: 0.5 })
        .done(),
    ),
  swarm: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.26, i + 237)
        .noise({
          type: 'band',
          from: 700,
          to: 3200 + k * 300,
          bend: 0.07,
          q: 1.6,
          attack: 0.012,
          decay: 0.16,
          gain: 1.1,
        })
        .tone({ from: 420 + k * 40, to: 940, bend: 0.06, decay: 0.12, gain: 0.35, fm: [1, 1.2, 0.1] })
        .done(),
    ),
  rail: (sr) =>
    vary(2, (i, k) =>
      new Canvas(sr, 0.7, i + 241)
        .noise({ type: 'high', from: 2600, decay: 0.03, gain: 0.9 })
        .tone({ from: 250 + k * 12, to: 44, bend: 0.04, decay: 0.34, gain: 1.4 })
        .noise({ type: 'low', from: 5400, to: 300, bend: 0.05, decay: 0.24, gain: 1.1 })
        .drive(2)
        .tone({ from: 1960, to: 640, bend: 0.12, decay: 0.4, gain: 0.18, fm: [2.76, 1.6, 0.3] })
        .done(),
    ),
  launch: (sr) =>
    vary(2, (i) =>
      new Canvas(sr, 0.7, i + 9)
        .noise({ type: 'band', from: 480, to: 2500, bend: 0.17, q: 1.2, attack: 0.03, decay: 0.5, gain: 1 })
        .tone({ from: 150, to: 62, bend: 0.04, decay: 0.16, gain: 0.9 })
        .noise({ type: 'high', from: 3000, attack: 0.02, decay: 0.3, gain: 0.25 })
        .done(),
    ),
  drone: (sr) =>
    vary(2, (i, k) =>
      new Canvas(sr, 0.12, i)
        .tone({ from: 2300 + k * 160, to: 900, bend: 0.02, decay: 0.07, fm: [1, 0.8, 0.04] })
        .done(),
    ),
  nova: (sr) => [
    new Canvas(sr, 3.2, 21)
      .tone({ from: 130, to: 29, bend: 0.32, decay: 2.1, gain: 1.6 })
      .noise({ type: 'low', from: 5200, to: 150, bend: 0.34, decay: 1.7, gain: 1.5 })
      .drive(2.2)
      .tone({
        from: 294,
        to: 1180,
        bend: 0.6,
        attack: 0.05,
        decay: 1.6,
        gain: 0.24,
        fm: [1.5, 3, 1.4],
        wobble: [7, 30],
      })
      .noise({ at: 0.06, type: 'band', from: 900, to: 5200, bend: 0.7, q: 1.6, attack: 0.12, decay: 1.5, gain: 0.5 })
      .noise({ at: 0.1, type: 'band', from: 3200, q: 1.5, decay: 1.8, gain: 0.7, sparse: 0.975 })
      .done(),
  ],
  hole: (sr) => [
    new Canvas(sr, 3.6, 22)
      .tone({ from: 96, to: 27, bend: 0.9, attack: 0.3, hold: 0.6, decay: 2.1, gain: 1.5, wobble: [5, 60] })
      .noise({ type: 'band', from: 2800, to: 160, bend: 0.9, q: 1.6, attack: 0.5, hold: 0.4, decay: 2, gain: 1.3 })
      .drive(1.9)
      .tone({ from: 880, to: 55, bend: 0.8, attack: 0.1, decay: 2, gain: 0.28, fm: [1.5, 2.6, 1.8] })
      .done(),
  ],
  sunray: (sr) => [
    new Canvas(sr, 3.4, 23)
      .noise({ type: 'band', from: 400, to: 4200, bend: 0.12, q: 1.2, attack: 0.05, hold: 1.5, decay: 1, gain: 0.9 })
      .tone({ from: 73.4, attack: 0.04, hold: 1.5, decay: 1.1, wave: 'saw', gain: 0.8, wobble: [9, 22] })
      .tone({ from: 110.4, attack: 0.04, hold: 1.5, decay: 1.1, wave: 'saw', gain: 0.65, wobble: [13, 26] })
      .tone({ from: 150, to: 40, bend: 0.1, decay: 0.8, gain: 1.4 })
      .drive(2)
      .tone({ from: 587.3, attack: 0.1, hold: 1.4, decay: 1, gain: 0.3, fm: [2, 1.6, 3] })
      .done(),
  ],
  stasis: (sr) => {
    const c = new Canvas(sr, 2.6, 24)
      .tone({ from: 1174.7, to: 146.8, bend: 0.32, decay: 1.5, gain: 0.5, fm: [1, 1.8, 1.2] })
      .noise({ type: 'low', from: 5200, to: 130, bend: 0.24, decay: 1.3, gain: 1.1 })
      .tone({ from: 120, to: 36, bend: 0.14, decay: 1.4, gain: 1.4 });
    // A clock that gets slower and stops.
    [0.02, 0.16, 0.36, 0.66, 1.12].forEach((at, i) =>
      c
        .tone({ at, from: 2349 - i * 160, decay: 0.09, gain: 0.7 - i * 0.09, fm: [2.76, 1.4, 0.05] })
        .noise({ at, type: 'high', from: 5000, decay: 0.012, gain: 0.7 - i * 0.09 }),
    );
    return [c.done()];
  },
  dash: (sr) =>
    vary(2, (i, k) =>
      new Canvas(sr, 0.5, i + 3)
        .noise({ type: 'band', from: 620 + k * 80, to: 3400, bend: 0.08, q: 1.5, attack: 0.035, decay: 0.3, gain: 1.2 })
        .tone({ from: 210, to: 660, bend: 0.1, attack: 0.02, decay: 0.24, gain: 0.35, fm: [1, 1.4, 0.2] })
        .done(),
    ),
  overdriveOn: (sr) => [
    new Canvas(sr, 1.9, 31)
      .noise({ type: 'band', from: 260, to: 4800, bend: 0.28, q: 1.3, attack: 0.26, decay: 0.9, gain: 0.9 })
      .tone({ from: 73.4, to: 146.8, bend: 0.11, wave: 'saw', attack: 0.05, decay: 1.4, gain: 0.7 })
      .tone({ from: 110, to: 220, bend: 0.11, wave: 'saw', attack: 0.05, decay: 1.4, gain: 0.55 })
      .tone({ from: 146.8, to: 293.7, bend: 0.11, wave: 'saw', attack: 0.05, decay: 1.4, gain: 0.45 })
      .tone({ at: 0.24, from: 120, to: 38, bend: 0.08, decay: 0.7, gain: 1.5 })
      .drive(1.5)
      .tone({ at: 0.24, from: 1174.7, decay: 1.1, gain: 0.16, fm: [2, 1.6, 0.6] })
      .done(),
  ],
  overdriveOff: (sr) => [
    new Canvas(sr, 1.1, 32)
      .tone({ from: 293.7, to: 73.4, bend: 0.22, wave: 'saw', decay: 0.8, gain: 0.7 })
      .tone({ from: 220, to: 55, bend: 0.22, wave: 'saw', decay: 0.8, gain: 0.6 })
      .noise({ type: 'low', from: 3000, to: 200, bend: 0.2, decay: 0.7, gain: 0.5 })
      .done(),
  ],

  // -------------------------------------------------------------- enemy weapons
  enemyShot: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.22, i + 40)
        .tone({ from: 560 + k * 60, to: 190, bend: 0.045, decay: 0.14, fm: [0.5, 1.8, 0.1] })
        .noise({ type: 'band', from: 1500, to: 600, decay: 0.05, gain: 0.4 })
        .done(),
    ),
  enemyShotBig: (sr) =>
    vary(2, (i, k) =>
      new Canvas(sr, 0.5, i + 44)
        .tone({ from: 330 + k * 30, to: 74, bend: 0.07, decay: 0.36, gain: 1.1, fm: [1.41, 2.6, 0.2] })
        .noise({ type: 'low', from: 2300, to: 280, bend: 0.06, decay: 0.24, gain: 0.8 })
        .drive(1.5)
        .done(),
    ),
  dart: (sr) => [
    new Canvas(sr, 0.7, 48)
      .tone({ from: 340, to: 1250, bend: 0.2, attack: 0.06, decay: 0.42, wave: 'saw', gain: 0.45, wobble: [34, 60] })
      .noise({ type: 'band', from: 900, to: 3000, bend: 0.2, q: 2, attack: 0.08, decay: 0.42, gain: 0.8 })
      .done(),
  ],
  beamWarn: (sr) => [
    new Canvas(sr, 1.3, 50)
      .tone({
        from: 110,
        to: 720,
        bend: 0.75,
        attack: 0.5,
        hold: 0.32,
        decay: 0.24,
        wave: 'saw',
        gain: 0.4,
        wobble: [18, 35],
      })
      .tone({ from: 220, to: 1440, bend: 0.75, attack: 0.6, hold: 0.22, decay: 0.24, gain: 0.5 })
      .noise({ type: 'band', from: 400, to: 3800, bend: 0.6, q: 3, attack: 0.7, hold: 0.12, decay: 0.24, gain: 0.7 })
      .done(),
  ],
  beamFire: (sr) => [
    new Canvas(sr, 1.7, 52)
      .tone({ from: 460, to: 62, bend: 0.06, decay: 1.2, wave: 'saw', gain: 0.9 })
      .tone({ from: 63, to: 58, decay: 1.4, wave: 'saw', gain: 0.8, wobble: [21, 40] })
      .noise({ type: 'low', from: 6800, to: 900, bend: 0.14, hold: 0.25, decay: 0.9, gain: 1 })
      .drive(2.4)
      .done(),
  ],

  // -------------------------------------------------------------- impacts
  hitHull: (sr) =>
    vary(4, (i, k) =>
      new Canvas(sr, 0.11, i + 60)
        .tone({ from: 1650 + k * 240, to: 780, bend: 0.02, decay: 0.055, fm: [2.76, 1.7, 0.04] })
        .noise({ type: 'band', from: 3000, to: 1300, decay: 0.03, gain: 0.8 })
        .done(),
    ),
  hitArmor: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.26, i + 66)
        .tone({ from: 2850 + k * 260, to: 2500, bend: 0.1, decay: 0.17, gain: 0.6, fm: [1.62, 1.2, 0.12] })
        .noise({ type: 'high', from: 5000, decay: 0.014, gain: 0.8 })
        .done(),
    ),
  hitShield: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.2, i + 70)
        .tone({ from: 1050 + k * 130, to: 1500, bend: 0.08, decay: 0.12, fm: [3.5, 1.9, 0.08] })
        .noise({ type: 'band', from: 5200, q: 2, decay: 0.05, gain: 0.4 })
        .done(),
    ),
  hitRock: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.14, i + 74)
        .noise({ type: 'band', from: 1050 + k * 160, to: 420, bend: 0.03, q: 1.3, decay: 0.07, gain: 1.2 })
        .tone({ from: 260, to: 120, bend: 0.02, decay: 0.06, gain: 0.6 })
        .done(),
    ),
  shieldBreak: (sr) => [
    new Canvas(sr, 1.1, 80)
      .noise({ type: 'high', from: 2700, decay: 0.12, gain: 0.8 })
      .tone({ from: 2093, decay: 0.55, gain: 0.35, fm: [1.41, 2.5, 0.3] })
      .tone({ at: 0.02, from: 2793, decay: 0.42, gain: 0.3, fm: [2.76, 2, 0.24] })
      .tone({ at: 0.05, from: 1567, to: 1100, bend: 0.3, decay: 0.6, gain: 0.3, fm: [3.3, 1.5, 0.3] })
      .noise({ at: 0.04, type: 'band', from: 4600, q: 2.5, decay: 0.8, gain: 1.4, sparse: 0.98 })
      .done(),
  ],
  killSmall: (sr) => vary(4, (i) => explosion(sr, 0.1 + i * 0.05, i + 90)),
  killMedium: (sr) => vary(3, (i) => explosion(sr, 0.45 + i * 0.08, i + 100)),
  killBig: (sr) => vary(2, (i) => explosion(sr, 0.95 + i * 0.15, i + 110)),
  bossBlast: (sr) => vary(3, (i) => explosion(sr, 0.75 + i * 0.2, i + 120)),
  bossGone: (sr) => [
    new Canvas(sr, 5.4, 130)
      .tone({ from: 160, to: 24, bend: 0.5, decay: 3.4, gain: 1.8 })
      .noise({ type: 'low', from: 7000, to: 110, bend: 0.5, decay: 3.2, gain: 1.8 })
      .drive(2.6)
      .noise({ at: 0.1, type: 'band', from: 2200, to: 500, bend: 1.2, q: 1.3, decay: 3, gain: 1.5, sparse: 0.96 })
      .noise({ at: 0.5, type: 'low', from: 260, to: 70, bend: 1.4, decay: 4, gain: 0.8 })
      .done(0.95),
  ],
  rockBreak: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.75, i + 140)
        .noise({ type: 'low', from: 1900 + k * 300, to: 240, bend: 0.06, decay: 0.3, gain: 1.4 })
        .noise({ at: 0.02, type: 'band', from: 900, to: 380, bend: 0.2, q: 1.2, decay: 0.5, gain: 1.8, sparse: 0.95 })
        .tone({ from: 130, to: 48, bend: 0.05, decay: 0.24, gain: 0.8 })
        .drive(1.4)
        .done(),
    ),
  mineBlast: (sr) => [
    new Canvas(sr, 1.3, 150)
      .tone({ from: 880, to: 180, bend: 0.03, decay: 0.12, gain: 0.6, fm: [1.5, 2, 0.1] })
      .noise({ type: 'low', from: 4200, to: 190, bend: 0.1, decay: 0.8, gain: 1.6 })
      .tone({ from: 170, to: 36, bend: 0.08, decay: 0.7, gain: 1.4 })
      .drive(2)
      .done(),
  ],

  // -------------------------------------------------------------- the player's ship
  shieldHit: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.5, i + 160)
        .tone({ from: 430 + k * 40, to: 155, bend: 0.07, decay: 0.32, fm: [2.5, 3.2, 0.16] })
        .noise({ type: 'band', from: 3300, to: 1000, bend: 0.08, q: 1.8, decay: 0.24, gain: 0.8 })
        .tone({ from: 120, to: 52, bend: 0.03, decay: 0.2, gain: 0.8 })
        .done(),
    ),
  shieldDown: (sr) => [
    new Canvas(sr, 1.3, 166)
      .tone({ from: 740, to: 92, bend: 0.2, decay: 0.8, wave: 'square', gain: 0.4 })
      .tone({ from: 1480, to: 184, bend: 0.2, decay: 0.7, gain: 0.5, fm: [1.41, 2, 0.6] })
      .noise({ type: 'band', from: 3500, to: 600, bend: 0.25, q: 1.6, decay: 0.7, gain: 0.8 })
      .done(),
  ],
  shieldFull: (sr) => [jingle(sr, [74, 81, 86], 0.075, 0.5, 0.95)],
  hullHit: (sr) =>
    vary(2, (i) =>
      new Canvas(sr, 0.95, i + 170)
        .noise({ type: 'low', from: 3600, to: 260, bend: 0.07, decay: 0.42, gain: 1.6 })
        .tone({ from: 160, to: 40, bend: 0.06, decay: 0.42, gain: 1.3 })
        .drive(2.1)
        .tone({ from: 412, decay: 0.5, gain: 0.34, fm: [1.78, 3, 0.4] })
        .tone({ from: 623, decay: 0.36, gain: 0.24, fm: [2.31, 2.5, 0.3] })
        .done(),
    ),
  playerDeath: (sr) => [
    new Canvas(sr, 3.2, 175)
      .noise({ type: 'low', from: 6200, to: 130, bend: 0.26, decay: 1.9, gain: 1.7 })
      .tone({ from: 150, to: 27, bend: 0.22, decay: 1.8, gain: 1.6 })
      .drive(2.3)
      .noise({ at: 0.05, type: 'band', from: 2400, to: 600, bend: 0.8, q: 1.4, decay: 2, gain: 1.4, sparse: 0.965 })
      .tone({ at: 0.12, from: 392, to: 49, bend: 0.7, decay: 1.9, wave: 'saw', gain: 0.18 })
      .done(),
  ],
  respawn: (sr) => [
    new Canvas(sr, 1.4, 178)
      .noise({ type: 'band', from: 400, to: 4200, bend: 0.4, q: 1.8, attack: 0.55, decay: 0.55, gain: 0.7 })
      .tone({ from: 146.8, to: 587.3, bend: 0.3, attack: 0.4, decay: 0.7, gain: 0.5, fm: [1, 1.5, 0.9] })
      .tone({ at: 0.55, from: 1174.7, decay: 0.7, gain: 0.3, fm: [2, 1.2, 0.4] })
      .done(),
  ],
  graze: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.17, i + 182)
        .noise({ type: 'band', from: 2400 + k * 350, to: 6400, bend: 0.06, q: 3, attack: 0.02, decay: 0.1, gain: 1 })
        .tone({ from: 1760 + k * 200, to: 3000, bend: 0.08, attack: 0.01, decay: 0.08, gain: 0.25 })
        .done(),
    ),
  alarm: (sr) => [
    new Canvas(sr, 0.5)
      .tone({ from: 740, decay: 0.12, hold: 0.07, wave: 'triangle', gain: 0.7 })
      .tone({ at: 0.16, from: 622, decay: 0.16, hold: 0.07, wave: 'triangle', gain: 0.7 })
      .done(),
  ],

  // -------------------------------------------------------------- rewards. These follow the harmony of the music.
  ping: (sr) => [
    new Canvas(sr, 0.55)
      .tone({ from: 880, decay: 0.4, fm: [2, 0.9, 0.12] })
      .tone({ from: 1760, decay: 0.2, gain: 0.3 })
      .noise({ type: 'high', from: 6000, decay: 0.01, gain: 0.25 })
      .done(0.8),
  ],
  chime: (sr) => [
    new Canvas(sr, 1.5)
      .tone({ from: 880, decay: 1.2, fm: [3, 1.7, 0.35] })
      .tone({ from: 883, decay: 1.1, gain: 0.5 })
      .tone({ from: 1760, decay: 0.6, gain: 0.25 })
      .done(0.8),
  ],
  powerUp: (sr) => [
    new Canvas(sr, 1.1, 190)
      .tone({ from: 293.7, to: 880, bend: 0.13, attack: 0.02, decay: 0.6, wave: 'saw', gain: 0.28 })
      .tone({ from: 440, to: 1318.5, bend: 0.13, attack: 0.02, decay: 0.6, gain: 0.5, fm: [1, 1.6, 0.5] })
      .noise({ type: 'band', from: 900, to: 6000, bend: 0.2, q: 1.8, attack: 0.05, decay: 0.45, gain: 0.45 })
      .done(),
  ],
  gates: (sr) => [
    new Canvas(sr, 2.6, 194)
      .noise({ type: 'band', from: 420, to: 4600, bend: 0.55, q: 1.7, attack: 0.7, decay: 1.3, gain: 0.8 })
      .noise({ at: 0.3, type: 'band', from: 5200, q: 2, attack: 0.4, decay: 1.5, gain: 1, sparse: 0.975 })
      .tone({ from: 146.8, attack: 0.5, hold: 0.3, decay: 1.5, wave: 'saw', gain: 0.24 })
      .tone({ from: 220, attack: 0.5, hold: 0.3, decay: 1.5, wave: 'saw', gain: 0.2 })
      .tone({ at: 0.55, from: 587.3, decay: 1.5, gain: 0.34, fm: [2, 1.5, 0.7] })
      .tone({ at: 0.7, from: 880, decay: 1.4, gain: 0.3, fm: [2, 1.5, 0.7] })
      .tone({ at: 0.85, from: 1174.7, decay: 1.4, gain: 0.26, fm: [2, 1.4, 0.7] })
      .done(),
  ],
  power: (sr) => [
    new Canvas(sr, 1.9, 196)
      .tone({ from: 73.4, to: 146.8, bend: 0.07, wave: 'saw', attack: 0.01, decay: 1, gain: 0.5 })
      .tone({ from: 110, to: 220, bend: 0.07, wave: 'saw', attack: 0.01, decay: 1, gain: 0.42 })
      .tone({ from: 146.8, to: 293.7, bend: 0.07, wave: 'saw', attack: 0.01, decay: 1, gain: 0.36 })
      .tone({ from: 150, to: 48, bend: 0.05, decay: 0.45, gain: 1.2 })
      .noise({ type: 'band', from: 700, to: 6800, bend: 0.16, q: 1.5, attack: 0.03, decay: 0.7, gain: 0.7 })
      .drive(1.3)
      .tone({ at: 0.12, from: 1174.7, decay: 1.1, gain: 0.22, fm: [2, 1.7, 0.6] })
      .done(),
  ],
  fusion: (sr) => [
    new Canvas(sr, 3.6, 197)
      .noise({ type: 'band', from: 240, to: 5200, bend: 0.3, q: 1.3, attack: 0.34, decay: 1.2, gain: 1 })
      .tone({ at: 0.34, from: 130, to: 34, bend: 0.12, decay: 1.4, gain: 1.7 })
      .tone({ at: 0.34, from: 73.4, attack: 0.01, hold: 0.5, decay: 2, wave: 'saw', gain: 0.6 })
      .tone({ at: 0.34, from: 110, attack: 0.01, hold: 0.5, decay: 2, wave: 'saw', gain: 0.5 })
      .tone({ at: 0.34, from: 184.9, attack: 0.01, hold: 0.5, decay: 2, wave: 'saw', gain: 0.4 })
      .noise({ at: 0.34, type: 'low', from: 6200, to: 200, bend: 0.3, decay: 1.4, gain: 1 })
      .drive(1.9)
      .tone({ at: 0.36, from: 587.3, decay: 2, gain: 0.26, fm: [2, 1.8, 1] })
      .tone({ at: 0.48, from: 740, decay: 2, gain: 0.24, fm: [2, 1.8, 1] })
      .tone({ at: 0.6, from: 880, decay: 2, gain: 0.24, fm: [2, 1.8, 1] })
      .tone({ at: 0.72, from: 1174.7, decay: 2.1, gain: 0.24, fm: [2, 1.8, 1] })
      .noise({ at: 0.5, type: 'band', from: 5600, q: 2, decay: 1.9, gain: 0.9, sparse: 0.98 })
      .done(0.95),
  ],
  gulp: (sr) =>
    vary(2, (i, k) =>
      new Canvas(sr, 0.22, i + 244)
        .tone({ from: 540 + k * 50, to: 170, bend: 0.03, decay: 0.07, gain: 0.9 })
        .tone({ at: 0.055, from: 190, to: 700, bend: 0.03, attack: 0.008, decay: 0.09, gain: 0.7 })
        .done(),
    ),
  mirror: (sr) => [
    new Canvas(sr, 0.95, 247)
      .tone({ from: 1174.7, to: 2349, bend: 0.05, decay: 0.45, gain: 0.6, fm: [1.41, 1.6, 0.3] })
      .noise({ type: 'band', from: 2600, to: 7600, bend: 0.08, q: 1.8, attack: 0.01, decay: 0.32, gain: 1 })
      .tone({ from: 240, to: 90, bend: 0.04, decay: 0.2, gain: 0.8 })
      .echo(0.085, 0.42)
      .done(),
  ],
  // Ice that grows along both sides of the arena
  glassUp: (sr) => [
    new Canvas(sr, 1.5, 252)
      .noise({
        type: 'band',
        from: 1500,
        to: 6800,
        bend: 0.35,
        q: 2.2,
        attack: 0.18,
        decay: 0.7,
        gain: 0.8,
        sparse: 0.9,
      })
      .tone({ from: 880, to: 1318.5, bend: 0.3, attack: 0.12, decay: 0.8, gain: 0.45, fm: [2.76, 1.3, 0.5] })
      .tone({ at: 0.34, from: 1975.5, decay: 0.7, gain: 0.3, fm: [2.76, 0.9, 0.3] })
      .tone({ from: 110, to: 70, bend: 0.2, attack: 0.05, decay: 0.5, gain: 0.7 })
      .echo(0.11, 0.4)
      .done(),
  ],
  clink: (sr) =>
    vary(3, (i, k) =>
      new Canvas(sr, 0.3, i + 254)
        .tone({ from: 2900 + k * 340, decay: 0.12, gain: 0.8, fm: [2.76, 1.4, 0.05] })
        .tone({ from: 4700 + k * 500, decay: 0.06, gain: 0.35 })
        .noise({ type: 'high', from: 5200, decay: 0.012, gain: 0.7 })
        .done(),
    ),
  rebirth: (sr) => [
    new Canvas(sr, 3, 248)
      .tone({ from: 105, to: 42, bend: 0.05, decay: 0.24, gain: 1.7 })
      .tone({ at: 0.2, from: 95, to: 38, bend: 0.05, decay: 0.3, gain: 1.4 })
      .tone({ at: 0.72, from: 110, to: 42, bend: 0.05, decay: 0.24, gain: 1.7 })
      .tone({ at: 0.92, from: 98, to: 38, bend: 0.05, decay: 0.34, gain: 1.4 })
      .drive(1.5)
      .noise({ type: 'band', from: 300, to: 5200, bend: 0.8, q: 1.5, attack: 0.95, decay: 0.9, gain: 0.7 })
      .tone({ at: 0.92, from: 293.7, attack: 0.02, decay: 1.6, gain: 0.35, fm: [2, 1.6, 0.8] })
      .tone({ at: 1, from: 440, decay: 1.6, gain: 0.3, fm: [2, 1.6, 0.8] })
      .tone({ at: 1.08, from: 587.3, decay: 1.6, gain: 0.3, fm: [2, 1.6, 0.8] })
      .done(),
  ],
  reflex: (sr) => [
    new Canvas(sr, 0.9, 249)
      .noise({ type: 'band', from: 4600, to: 380, bend: 0.17, q: 2, attack: 0.012, decay: 0.55, gain: 1.1 })
      .tone({ from: 1174.7, to: 293.7, bend: 0.14, decay: 0.5, gain: 0.4, fm: [1, 1.5, 0.4] })
      .done(),
  ],
  multiplierLost: (sr) => [
    new Canvas(sr, 0.7)
      .tone({ from: 440, to: 208, bend: 0.12, decay: 0.45, wave: 'triangle', gain: 0.8 })
      .tone({ from: 330, to: 155, bend: 0.12, decay: 0.45, gain: 0.5 })
      .done(),
  ],
  extraLife: (sr) => [jingle(sr, [74, 78, 81, 86, 90, 93], 0.085, 0.75, 1.6)],
  ready: (sr) => [jingle(sr, [81, 86, 93], 0.09, 0.8, 1.2)],
  achievement: (sr) => [jingle(sr, [74, 81, 86, 88, 93], 0.1, 1.1, 1.9)],

  // -------------------------------------------------------------- course of the fight
  wave: (sr) => [
    new Canvas(sr, 1.8, 200)
      .tone({ from: 98, to: 49, bend: 0.12, decay: 1.2, gain: 1 })
      .noise({ type: 'low', from: 900, to: 120, bend: 0.2, decay: 0.8, gain: 0.5 })
      .tone({ from: 587.3, decay: 1.1, gain: 0.2, fm: [2, 1.4, 0.5] })
      .done(),
  ],
  // Two dark notes that lean against each other: here is somebody new.
  meet: (sr) => [
    new Canvas(sr, 1.5, 250)
      .tone({ from: 82.4, to: 73.4, bend: 0.3, attack: 0.03, decay: 0.9, wave: 'saw', gain: 0.6 })
      .tone({ from: 116.5, to: 110, bend: 0.3, attack: 0.03, decay: 0.9, wave: 'saw', gain: 0.45 })
      .drive(1.4)
      .noise({ type: 'low', from: 1800, to: 160, bend: 0.25, decay: 0.7, gain: 0.5 })
      .tone({ at: 0.02, from: 466.2, decay: 0.7, gain: 0.3, fm: [2, 1.8, 0.4] })
      .tone({ at: 0.16, from: 440, decay: 0.9, gain: 0.3, fm: [2, 1.8, 0.4] })
      .done(),
  ],
  radio: (sr) => [
    new Canvas(sr, 0.34, 204)
      .noise({ type: 'band', from: 2100, q: 1.4, hold: 0.07, decay: 0.1, gain: 0.75 })
      .tone({ at: 0.04, from: 1318.5, hold: 0.04, decay: 0.05, wave: 'triangle', gain: 0.35 })
      .tone({ at: 0.13, from: 1760, hold: 0.04, decay: 0.07, wave: 'triangle', gain: 0.35 })
      .done(),
  ],
  siren: (sr) => {
    const c = new Canvas(sr, 4.9, 206);
    // Two long blasts of a horn, then everything rises towards the fight.
    for (const at of [0, 1.35]) {
      c.tone({ at, from: 143, to: 196, bend: 0.12, attack: 0.05, hold: 0.55, decay: 0.45, wave: 'saw', gain: 0.8 })
        .tone({ at, from: 144.4, to: 207.6, bend: 0.12, attack: 0.05, hold: 0.55, decay: 0.45, wave: 'saw', gain: 0.8 })
        .tone({ at, from: 71, to: 98, bend: 0.12, attack: 0.05, hold: 0.55, decay: 0.45, wave: 'saw', gain: 0.7 });
    }
    return [
      c
        .drive(1.6)
        .noise({ at: 2, type: 'band', from: 180, to: 5200, bend: 1.7, q: 1.5, attack: 2.4, decay: 0.24, gain: 1.4 })
        .tone({
          at: 2,
          from: 55,
          to: 440,
          bend: 2.1,
          attack: 2.4,
          decay: 0.24,
          wave: 'saw',
          gain: 0.45,
          wobble: [11, 40],
        })
        .tone({ at: 1.2, from: 36.7, attack: 1.2, hold: 1.6, decay: 0.8, gain: 1, wobble: [5, 30] })
        .done(),
    ];
  },
  bossPhase: (sr) => [
    new Canvas(sr, 2.4, 210)
      .tone({
        from: 92,
        to: 41,
        bend: 0.5,
        attack: 0.04,
        hold: 0.4,
        decay: 1.4,
        wave: 'saw',
        gain: 1,
        wobble: [27, 90],
      })
      .tone({
        from: 131,
        to: 58,
        bend: 0.5,
        attack: 0.04,
        hold: 0.4,
        decay: 1.4,
        wave: 'saw',
        gain: 0.8,
        wobble: [33, 70],
      })
      .noise({ type: 'low', from: 2600, to: 240, bend: 0.4, attack: 0.03, decay: 1.5, gain: 1 })
      .drive(2.4)
      .done(),
  ],
  warp: (sr) => [
    new Canvas(sr, 2.6, 214)
      .noise({ type: 'band', from: 240, to: 3400, bend: 0.8, q: 1.1, attack: 0.9, decay: 1.5, gain: 1.2 })
      .tone({ from: 55, to: 220, bend: 0.7, attack: 0.9, decay: 1.4, wave: 'saw', gain: 0.35 })
      .tone({ from: 60, to: 34, bend: 0.8, attack: 0.05, decay: 1.8, gain: 0.8 })
      .done(),
  ],

  // -------------------------------------------------------------- menus
  hover: (sr) => [new Canvas(sr, 0.06).tone({ from: 1318.5, to: 1480, decay: 0.035, gain: 0.8 }).done(0.5)],
  click: (sr) => [
    new Canvas(sr, 0.22)
      .tone({ from: 587.3, to: 880, bend: 0.018, decay: 0.13, fm: [2, 0.8, 0.05] })
      .noise({ type: 'band', from: 3200, decay: 0.012, gain: 0.5 })
      .done(0.7),
  ],
  back: (sr) => [
    new Canvas(sr, 0.2).tone({ from: 740, to: 440, bend: 0.03, decay: 0.12, fm: [2, 0.6, 0.05] }).done(0.6),
  ],
  start: (sr) => [
    new Canvas(sr, 1.7, 220)
      .tone({ from: 73.4, decay: 1.2, wave: 'saw', gain: 0.45 })
      .tone({ from: 110, decay: 1.2, wave: 'saw', gain: 0.35 })
      .tone({ from: 130, to: 40, bend: 0.06, decay: 0.7, gain: 1.2 })
      .drive(1.3)
      .tone({ from: 587.3, decay: 1.2, gain: 0.3, fm: [2, 1.6, 0.5] })
      .tone({ at: 0.09, from: 880, decay: 1.2, gain: 0.3, fm: [2, 1.6, 0.5] })
      .done(),
  ],
  buy: (sr) => [jingle(sr, [74, 81, 86], 0.055, 0.45, 0.8)],
  error: (sr) => [
    new Canvas(sr, 0.32)
      .tone({ from: 196, decay: 0.1, hold: 0.04, wave: 'square', gain: 0.5 })
      .tone({ at: 0.11, from: 156, decay: 0.12, hold: 0.04, wave: 'square', gain: 0.5 })
      .done(0.6),
  ],
  tick: (sr) => [new Canvas(sr, 0.05).tone({ from: 1760, decay: 0.02, gain: 0.8 }).done(0.5)],
  stamp: (sr) => [
    new Canvas(sr, 1.2, 226)
      .noise({ type: 'low', from: 3000, to: 200, bend: 0.03, decay: 0.24, gain: 1.4 })
      .tone({ from: 150, to: 46, bend: 0.04, decay: 0.4, gain: 1.3 })
      .drive(1.8)
      .tone({ from: 1174.7, decay: 0.9, gain: 0.16, fm: [2, 1.5, 0.4] })
      .done(),
  ],
  shutter: (sr) => [
    new Canvas(sr, 0.2, 228)
      .noise({ type: 'band', from: 3600, decay: 0.02, gain: 1 })
      .noise({ at: 0.07, type: 'band', from: 2600, decay: 0.03, gain: 0.9 })
      .done(0.7),
  ],
} satisfies Record<string, Recipe>;

export type SfxId = keyof typeof RECIPES;

/** Sounds that keep running. */
export const LOOPS = {
  engine: (sr: number) =>
    new Canvas(sr, 2.6, 300)
      .noise({ type: 'low', from: 210, q: 0.8, hold: 3, decay: 1, gain: 2.2 })
      .noise({ type: 'band', from: 720, q: 0.7, hold: 3, decay: 1, gain: 0.45 })
      .tone({ from: 55, hold: 3, decay: 1, gain: 0.32, wave: 'saw' })
      .loop(0.6, 0.7),
  lance: (sr: number) =>
    new Canvas(sr, 1.6, 302)
      .tone({ from: 146.8, hold: 3, decay: 1, gain: 0.5, wave: 'saw', wobble: [5, 14] })
      .tone({ from: 220.6, hold: 3, decay: 1, gain: 0.4, wave: 'saw', wobble: [7.3, 12] })
      .tone({ from: 587.3, hold: 3, decay: 1, gain: 0.3, fm: [3, 1.2, 99] })
      .noise({ type: 'band', from: 2600, q: 1.2, hold: 3, decay: 1, gain: 0.45 })
      .loop(0.4, 0.7),
} satisfies Record<string, (sr: number) => Float32Array>;

export type LoopId = keyof typeof LOOPS;
