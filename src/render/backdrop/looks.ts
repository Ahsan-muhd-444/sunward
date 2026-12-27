import type { SectorId } from '@/sim/types';

type RGB = number;
type V3 = [number, number, number];

export type PlanetKind = 'ice' | 'gas' | 'rust' | 'lava' | 'sun';

/** Light things that drift below the fight, one kind for every level behind the sun. */
export type MoteKind = 'threads' | 'ash' | 'spores' | 'flakes' | 'sparks';

/** The direction of a place in the sky that is given in degrees: right, up. */
export const toward = (yaw: number, pitch: number): V3 => {
  const [y, p] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180];
  return [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
};

export interface PlanetLook {
  kind: PlanetKind;
  /** Direction from the camera in degrees: right, up. */
  yaw: number;
  pitch: number;
  /** Apparent radius in degrees. Large values fill the screen. */
  size: number;
  /** Tilt of the axis in degrees. */
  tilt: V3;
  /** Turns per minute. */
  spin: number;
  colors: [RGB, RGB, RGB, RGB];
  atmosphere: RGB;
  atmosphereStrength: number;
  /** Thickness of the air layer relative to the radius. */
  atmosphereHeight: number;
  glow: number;
  ring?: { inner: number; outer: number; color: RGB; tilt: V3 };
  /** The shell around the sun: how much of it is closed, and how many beams are broken off, both 0..1. */
  shell?: { closed: number; broken: number };
  seed: number;
}

/**
 * The one thing that a place is remembered for. Each kind has a class of its own in this folder:
 * the pieces of the shell that leave through an aurora, a dead star that turns like a lighthouse,
 * a planet of cells, a sea of glass, and a black hole.
 */
export type MarvelKind = 'wake' | 'pulsar' | 'hive' | 'sea' | 'hole';

export interface MarvelLook {
  kind: MarvelKind;
  /** Direction from the camera in degrees: right, up. */
  yaw: number;
  pitch: number;
  /** Apparent radius in degrees. For the sea it is the height of the waves, 1 is normal. */
  size: number;
  /** How far we look down onto it, and how far it leans to the side. In degrees. */
  tilt: [number, number];
  /** From dark to bright. */
  colors: [RGB, RGB, RGB, RGB];
}

export interface SectorLook {
  sky: {
    deep: RGB;
    gasA: RGB;
    gasB: RGB;
    gasC: RGB;
    /** Overall brightness of the clouds. */
    strength: number;
    scale: number;
    warp: number;
    /** 0..1 how much dark dust cuts through. */
    dust: number;
    /** Adds (or removes) clouds in the direction of flight. */
    bias: number;
    seed: V3;
    stars: number;
    /** The faint stars that are painted into the sky, 1 is normal. */
    faint?: number;
    /** Soft veins that run through the clouds, 1 is strong. */
    veins?: number;
    /** Thick banks of cloud all around, with a gap towards the open sky. In degrees. */
    billows?: { yaw: number; pitch: number; size: number; power: number };
    /** A river of stars: the direction that its plane faces, half its width in degrees. */
    river?: { across: V3; width: number; color: RGB; power: number };
    /** The gas that an exploded star has thrown out, as a bubble around it. In degrees. */
    remnant?: { yaw: number; pitch: number; size: number; power: number };
    /** Light on the horizon of a sea: how high it stands, and how wide the ring of ice around the sun is, in degrees. */
    shore?: { pitch: number; power: number; halo: number };
  };
  sun: { yaw: number; pitch: number; size: number; color: RGB; power: number; shafts: number };
  /** Main light in world space (points towards the light). */
  key: { dir: V3; color: RGB; power: number };
  fill: { sky: RGB; ground: RGB; power: number };
  env: number;
  rim: { color: RGB; power: number };
  haze: { color: RGB; density: number };
  planets: PlanetLook[];
  marvel?: MarvelLook;
  rock: { base: RGB; light: RGB; vein: RGB; veinGlow: number; ice: number; metal: number };
  scenery: 'ice' | 'clouds' | 'scrap' | 'embers' | 'lattice' | MoteKind;
  /** How much light the background loses during a fight. 1 is normal, bright places need more. */
  dim: number;
  dust: { color: RGB; count: number };
  grade: { exposure: number; contrast: number; saturation: number; shadows: RGB; highlights: RGB; bloom: number };
}

/**
 * The art direction of each sector, in numbers.
 * The trip goes from cold and dark to hot and bright: blue-green ice, stormy cream and teal,
 * copper dust, glowing embers and finally the white gold of the sun.
 */
export const LOOKS: Record<SectorId, SectorLook> = {
  rime: {
    sky: {
      deep: 0x020a10,
      gasA: 0x0d4a5c,
      gasB: 0x1f8a8c,
      gasC: 0xb8e6d8,
      strength: 1.5,
      scale: 1.5,
      warp: 1.5,
      dust: 0.55,
      bias: 0.1,
      seed: [3.1, 7.7, 1.2],
      stars: 1,
    },
    sun: { yaw: 17, pitch: 17, size: 0.42, color: 0xfff0d2, power: 26, shafts: 0.45 },
    key: { dir: [0.42, 0.78, -0.46], color: 0xfff1dc, power: 3.3 },
    fill: { sky: 0x7fd0e0, ground: 0x123a4a, power: 0.55 },
    env: 0.85,
    rim: { color: 0x9fe8f0, power: 0.75 },
    haze: { color: 0x0b2c38, density: 0.0048 },
    planets: [
      {
        kind: 'ice',
        yaw: -24,
        pitch: -9,
        size: 19,
        tilt: [22, 0, -24],
        spin: 0.12,
        colors: [0x2b7f92, 0x8fd3d6, 0xe4f5ee, 0x3aa39a],
        atmosphere: 0x7fe6ee,
        atmosphereStrength: 1.15,
        atmosphereHeight: 0.035,
        glow: 0,
        ring: { inner: 1.35, outer: 2.35, color: 0xcfeef0, tilt: [-66, 17, 0] },
        seed: 11,
      },
    ],
    rock: { base: 0x7f95a1, light: 0xf2fbfc, vein: 0xff2438, veinGlow: 2.6, ice: 0.55, metal: 0.05 },
    scenery: 'ice',
    dim: 2.1,
    dust: { color: 0xbfeef5, count: 420 },
    grade: { exposure: 1.06, contrast: 1.05, saturation: 1.08, shadows: 0xe6f6ff, highlights: 0xfff8ee, bloom: 0.128 },
  },

  tempest: {
    sky: {
      deep: 0x030b10,
      gasA: 0x11404a,
      gasB: 0x2f6f70,
      gasC: 0xe6d3a0,
      strength: 0.95,
      scale: 1.25,
      warp: 1.8,
      dust: 0.6,
      bias: 0.14,
      seed: [9.4, 2.2, 6.1],
      stars: 0.75,
    },
    sun: { yaw: -19, pitch: 17.5, size: 0.62, color: 0xffe6b8, power: 24, shafts: 0.55 },
    key: { dir: [-0.5, 0.74, -0.44], color: 0xffe9c6, power: 3.4 },
    fill: { sky: 0x9fd6cf, ground: 0x4a4a30, power: 0.6 },
    env: 0.9,
    rim: { color: 0xffe2a8, power: 0.6 },
    haze: { color: 0x2c3a36, density: 0.0044 },
    planets: [
      {
        kind: 'gas',
        yaw: 9,
        pitch: -47,
        size: 52,
        tilt: [-66, 0, 15],
        spin: 0.22,
        colors: [0x123f49, 0x5d8f88, 0xf3e4bf, 0x9a5026],
        atmosphere: 0xffdf9e,
        atmosphereStrength: 0.95,
        atmosphereHeight: 0.022,
        glow: 1,
        seed: 23,
      },
    ],
    rock: { base: 0xa39a86, light: 0xf6eedb, vein: 0xff2438, veinGlow: 2.6, ice: 0, metal: 0.05 },
    scenery: 'clouds',
    dim: 1.6,
    dust: { color: 0xf4e2b8, count: 380 },
    grade: { exposure: 1.02, contrast: 1.06, saturation: 1.1, shadows: 0xe2f4f2, highlights: 0xfff5e2, bloom: 0.135 },
  },

  foundry: {
    sky: {
      deep: 0x0a0807,
      gasA: 0x4a2114,
      gasB: 0xa9552a,
      gasC: 0xffc489,
      strength: 1.35,
      scale: 1.7,
      warp: 1.35,
      dust: 0.72,
      bias: 0.3,
      seed: [1.7, 14.2, 5.5],
      stars: 0.65,
    },
    sun: { yaw: 21, pitch: 15.5, size: 0.85, color: 0xffcf96, power: 22, shafts: 0.6 },
    key: { dir: [0.62, 0.62, -0.48], color: 0xffd3a3, power: 3.5 },
    fill: { sky: 0x5fa3a8, ground: 0x5a2c16, power: 0.55 },
    env: 0.95,
    rim: { color: 0x7fd8d8, power: 0.55 },
    haze: { color: 0x3a1f14, density: 0.0058 },
    planets: [
      {
        kind: 'rust',
        yaw: -30,
        pitch: -5,
        size: 17,
        tilt: [8, 40, 12],
        spin: 0.1,
        colors: [0x3a1e14, 0x8a4526, 0xd19562, 0x1f2a2c],
        atmosphere: 0xff9a5a,
        atmosphereStrength: 0.7,
        atmosphereHeight: 0.03,
        glow: 1.6,
        seed: 37,
      },
    ],
    rock: { base: 0xa88c78, light: 0xf5dfc8, vein: 0xff2438, veinGlow: 2.6, ice: 0, metal: 0.1 },
    scenery: 'scrap',
    dim: 1.3,
    dust: { color: 0xffc794, count: 460 },
    grade: { exposure: 1.02, contrast: 1.08, saturation: 1.05, shadows: 0xddf0f0, highlights: 0xfff0dc, bloom: 0.135 },
  },

  cinder: {
    sky: {
      deep: 0x080404,
      gasA: 0x3a0f08,
      gasB: 0x8a2a10,
      gasC: 0xff9a4a,
      strength: 0.4,
      scale: 1.45,
      warp: 1.7,
      dust: 0.8,
      bias: 0.02,
      seed: [21.3, 4.4, 8.8],
      stars: 0.4,
    },
    sun: { yaw: 13, pitch: 18.5, size: 1.35, color: 0xffd9a0, power: 20, shafts: 0.55 },
    key: { dir: [-0.28, 0.74, -0.6], color: 0xffd2a0, power: 3.2 },
    fill: { sky: 0xff9a5c, ground: 0xc2320c, power: 0.75 },
    env: 1,
    rim: { color: 0xffb070, power: 0.8 },
    haze: { color: 0x3a120a, density: 0.0062 },
    planets: [
      {
        kind: 'lava',
        yaw: -12,
        pitch: -50,
        size: 54,
        tilt: [16, 0, -10],
        spin: 0.3,
        colors: [0x120b0a, 0x2c1712, 0x5a2a18, 0xff5a12],
        atmosphere: 0xff6a24,
        atmosphereStrength: 0.7,
        atmosphereHeight: 0.024,
        glow: 0.72,
        seed: 41,
      },
    ],
    rock: { base: 0xb2aaa4, light: 0xf8f3ed, vein: 0xff2430, veinGlow: 3, ice: 0, metal: 0 },
    scenery: 'embers',
    dim: 2,
    dust: { color: 0xffa050, count: 520 },
    grade: { exposure: 1, contrast: 1.1, saturation: 1.06, shadows: 0xffeae2, highlights: 0xfff2e0, bloom: 0.15 },
  },

  corona: {
    sky: {
      deep: 0x0c0603,
      gasA: 0x5a2606,
      gasB: 0xc8741c,
      gasC: 0xffe4a8,
      strength: 0.7,
      scale: 1.1,
      warp: 1.5,
      dust: 0.6,
      bias: 0,
      seed: [5.5, 31.1, 2.9],
      stars: 0.2,
    },
    sun: { yaw: 0, pitch: 7, size: 24, color: 0xffd890, power: 5.5, shafts: 0.35 },
    key: { dir: [0.1, 0.72, -0.7], color: 0xffe2b0, power: 3.8 },
    fill: { sky: 0xffc070, ground: 0x7a2a08, power: 0.85 },
    env: 1.15,
    rim: { color: 0xffd890, power: 1.15 },
    haze: { color: 0x5a2a0a, density: 0.0056 },
    planets: [
      {
        kind: 'sun',
        yaw: 0,
        pitch: 9,
        size: 24,
        tilt: [0, 0, 8],
        spin: 0.16,
        colors: [0x7a1c02, 0xff7a12, 0xffc04a, 0xfff2c4],
        atmosphere: 0xffb040,
        atmosphereStrength: 1.1,
        atmosphereHeight: 0.09,
        glow: 0.72,
        seed: 53,
      },
    ],
    rock: { base: 0xa3937c, light: 0xfff2da, vein: 0xff2430, veinGlow: 3, ice: 0, metal: 0 },
    scenery: 'lattice',
    dim: 2.6,
    dust: { color: 0xffdf9a, count: 560 },
    grade: { exposure: 0.92, contrast: 1.08, saturation: 1.04, shadows: 0xfff0e2, highlights: 0xfff6e6, bloom: 0.15 },
  },
  wake: {
    sky: {
      deep: 0x02080c,
      gasA: 0x07242c,
      gasB: 0x0f4c54,
      gasC: 0x6fc8b4,
      strength: 0.34,
      scale: 1.2,
      warp: 1.7,
      dust: 0.7,
      bias: 0,
      seed: [61.2, 7.7, 15.1],
      stars: 0.9,
    },
    sun: { yaw: 163, pitch: -9, size: 1.3, color: 0xffe2b4, power: 20, shafts: 0.6 },
    key: { dir: [0.42, 0.76, -0.5], color: 0xf2fff4, power: 3 },
    fill: { sky: 0x9ff0dc, ground: 0x123c40, power: 0.7 },
    env: 1,
    rim: { color: 0xb4ffe6, power: 0.8 },
    haze: { color: 0x0a2a28, density: 0.005 },
    planets: [],
    marvel: {
      kind: 'wake',
      yaw: 1,
      pitch: 11,
      size: 30,
      tilt: [0, 5],
      colors: [0x0a3f66, 0x149a8e, 0x3fe0a0, 0xd8fff0],
    },
    rock: { base: 0x8e9c98, light: 0xf0fbf6, vein: 0xff2438, veinGlow: 2.6, ice: 0.2, metal: 0.05 },
    scenery: 'threads',
    dim: 2,
    dust: { color: 0xbff5e0, count: 440 },
    grade: { exposure: 1.04, contrast: 1.06, saturation: 1.06, shadows: 0xe2f6ff, highlights: 0xfffaf0, bloom: 0.13 },
  },

  beacon: {
    sky: {
      deep: 0x04070d,
      gasA: 0x14202e,
      gasB: 0x3c5a72,
      gasC: 0xe2f2ff,
      strength: 0.4,
      scale: 1.3,
      warp: 1.5,
      dust: 0.7,
      bias: 0,
      seed: [12.4, 44.1, 3.3],
      stars: 0.8,
      remnant: { yaw: 7, pitch: 9, size: 30, power: 0.95 },
    },
    sun: { yaw: 7, pitch: 10, size: 0.4, color: 0xe6f4ff, power: 16, shafts: 0.5 },
    key: { dir: [0, 0.78, -0.62], color: 0xeaf5ff, power: 3.1 },
    fill: { sky: 0xaad0ea, ground: 0x1c2c3e, power: 0.7 },
    env: 1,
    rim: { color: 0xcfe8ff, power: 0.8 },
    haze: { color: 0x101c28, density: 0.005 },
    planets: [
      {
        kind: 'rust',
        yaw: 33,
        pitch: -20,
        size: 13,
        tilt: [8, 0, -12],
        spin: 0.4,
        colors: [0x101418, 0x2a333c, 0x5a6872, 0xc4d2dc],
        atmosphere: 0x9ccaf0,
        atmosphereStrength: 0.5,
        atmosphereHeight: 0.025,
        glow: 0,
        seed: 83,
      },
    ],
    marvel: {
      kind: 'pulsar',
      yaw: 7,
      pitch: 10,
      size: 24,
      tilt: [21, -17],
      colors: [0x4a5a68, 0x6f93b0, 0xbfe0f6, 0xf6fbff],
    },
    rock: { base: 0x93999f, light: 0xf4f8fb, vein: 0xff2438, veinGlow: 2.6, ice: 0, metal: 0.1 },
    scenery: 'ash',
    dim: 1.8,
    dust: { color: 0xcfe4f5, count: 420 },
    grade: { exposure: 1.04, contrast: 1.08, saturation: 1, shadows: 0xe4eeff, highlights: 0xfffaf2, bloom: 0.135 },
  },

  nest: {
    sky: {
      deep: 0x070803,
      gasA: 0x12200c,
      gasB: 0x4c6420,
      gasC: 0xf0c878,
      strength: 0.14,
      scale: 1.4,
      warp: 1.9,
      dust: 0.6,
      bias: 0.16,
      seed: [33.3, 9.1, 27.7],
      stars: 0.4,
      veins: 0.5,
      billows: { yaw: 2, pitch: 6, size: 47, power: 1 },
    },
    sun: { yaw: -37, pitch: 21, size: 0.6, color: 0xfff0b0, power: 13, shafts: 0.6 },
    key: { dir: [-0.36, 0.78, -0.5], color: 0xfff6d0, power: 3.1 },
    fill: { sky: 0xd8dc8a, ground: 0x3c4410, power: 0.75 },
    env: 1,
    rim: { color: 0xf0f0a0, power: 0.8 },
    haze: { color: 0x262c0a, density: 0.0058 },
    planets: [],
    marvel: {
      kind: 'hive',
      yaw: 25,
      pitch: 1,
      size: 22,
      tilt: [24, -16],
      colors: [0x0d0f04, 0x5c6218, 0xb07a24, 0xf0dfa6],
    },
    rock: { base: 0xa09a80, light: 0xfaf5dc, vein: 0xff2438, veinGlow: 2.6, ice: 0, metal: 0.02 },
    scenery: 'spores',
    dim: 1.9,
    dust: { color: 0xeee6a0, count: 480 },
    grade: { exposure: 1.02, contrast: 1.07, saturation: 1.05, shadows: 0xf2f4dc, highlights: 0xfff8e2, bloom: 0.135 },
  },

  glass: {
    sky: {
      deep: 0x04070a,
      gasA: 0x18252c,
      gasB: 0x4a626c,
      gasC: 0xe8f2f4,
      strength: 0.05,
      scale: 1.1,
      warp: 1.2,
      dust: 0.4,
      bias: 0,
      seed: [5.1, 18.8, 40.2],
      stars: 1.2,
      river: { across: [0.776, -0.561, -0.287], width: 9, color: 0xd2e6f0, power: 1.1 },
      shore: { pitch: 10, power: 1, halo: 14 },
    },
    sun: { yaw: 10, pitch: 17, size: 0.35, color: 0xfff8ec, power: 11, shafts: 0.4 },
    key: { dir: [0.2, 0.8, -0.56], color: 0xf4fbff, power: 3.1 },
    fill: { sky: 0xc6e2ea, ground: 0x203840, power: 0.75 },
    env: 1.1,
    rim: { color: 0xe0f6ff, power: 0.9 },
    haze: { color: 0x14242a, density: 0.0046 },
    planets: [],
    marvel: {
      kind: 'sea',
      yaw: 0,
      pitch: 10,
      size: 1,
      tilt: [0, 0],
      colors: [0x02070a, 0x143a44, 0xa8d4dc, 0xf4fbfc],
    },
    rock: { base: 0x94a0a4, light: 0xf6fcfe, vein: 0xff2438, veinGlow: 2.6, ice: 0.4, metal: 0 },
    scenery: 'flakes',
    dim: 2.1,
    dust: { color: 0xdaf0f6, count: 380 },
    grade: { exposure: 1.04, contrast: 1.08, saturation: 0.98, shadows: 0xe6f2ff, highlights: 0xfffcf6, bloom: 0.135 },
  },

  horizon: {
    sky: {
      deep: 0x030202,
      gasA: 0x1c0c06,
      gasB: 0x4a2814,
      gasC: 0xb88a5a,
      strength: 0.03,
      scale: 2.3,
      warp: 2.5,
      dust: 0.35,
      bias: 0,
      seed: [77.7, 1.9, 9.4],
      stars: 0.05,
      faint: 0.04,
    },
    sun: { yaw: 9, pitch: 9, size: 0.3, color: 0xffe0a0, power: 9, shafts: 0.6 },
    key: { dir: [0.1, 0.78, -0.62], color: 0xffe8c0, power: 3.1 },
    fill: { sky: 0xffce90, ground: 0x4a1c08, power: 0.75 },
    env: 1,
    rim: { color: 0xffd9a0, power: 0.9 },
    haze: { color: 0x1c0c04, density: 0.005 },
    planets: [],
    marvel: {
      kind: 'hole',
      yaw: 9,
      pitch: 9,
      size: 5.8,
      tilt: [11, -13],
      colors: [0x5c2408, 0xc8681c, 0xffc46a, 0xfff6e4],
    },
    rock: { base: 0xa39a92, light: 0xfff4e6, vein: 0xff2430, veinGlow: 3, ice: 0, metal: 0.03 },
    scenery: 'sparks',
    dim: 1.5,
    dust: { color: 0xffd9a0, count: 520 },
    grade: { exposure: 1, contrast: 1.1, saturation: 1.04, shadows: 0xffeee4, highlights: 0xfff6e6, bloom: 0.145 },
  },
};
