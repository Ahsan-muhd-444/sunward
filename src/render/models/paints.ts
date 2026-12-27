import type { Paint } from '../kit';

/**
 * Paints shared by the models. Player ships are cream, the Shroud wears the warning colours of a coral snake:
 * scarlet and chalk, with black in the gaps. No background has them, so its ships jump out everywhere.
 */
export const P = {
  bone: { color: 0xe9ddc4, metal: 0.12, rough: 0.38, panel: 0.95 },
  boneShade: { color: 0xb3a78f, metal: 0.2, rough: 0.5, panel: 1 },
  flame: { color: 0xe0481c, metal: 0.15, rough: 0.34, panel: 0.7 },
  amber: { color: 0xf0a02e, metal: 0.15, rough: 0.36, panel: 0.7 },
  petrol: { color: 0x0f5a66, metal: 0.3, rough: 0.36, panel: 0.8 },
  steel: { color: 0x79838a, metal: 0.95, rough: 0.33, panel: 0.5 },
  mech: { color: 0x3d464c, metal: 0.9, rough: 0.46, panel: 0.7 },
  dark: { color: 0x1a2024, metal: 0.7, rough: 0.52, panel: 0.6 },
  black: { color: 0x07090a, metal: 0.2, rough: 0.85, panel: 0 },
  copper: { color: 0xb8703c, metal: 1, rough: 0.28, panel: 0.15 },
  glass: { color: 0x0a2a30, metal: 0.95, rough: 0.05, panel: 0 },
  mint: { color: 0x6ff0d6, glow: 4.5 },
  mintSoft: { color: 0x6ff0d6, glow: 1.6 },
  redLamp: { color: 0xff3a2a, glow: 5 },
  whiteLamp: { color: 0xfff2d8, glow: 4 },

  scarlet: { color: 0xe8212e, metal: 0.1, rough: 0.34, panel: 0.45 },
  vermilion: { color: 0xff5a22, metal: 0.1, rough: 0.34, panel: 0.45 },
  chalk: { color: 0xf3ece2, metal: 0.05, rough: 0.42, panel: 0.5 },

  /** What the parts of the Shroud are made of. Each ship replaces the first three with its own coat. */
  shell: { color: 0x4a565d, metal: 0.9, rough: 0.3, panel: 0.5 },
  shellEdge: { color: 0xb9875a, metal: 1, rough: 0.28, panel: 0.1 },
  hide: { color: 0x4a565d, metal: 0.9, rough: 0.3, panel: 0.5 },
  bone2: { color: 0x59646b, metal: 0.88, rough: 0.4, panel: 0.8 },
  iron: { color: 0x262d31, metal: 0.8, rough: 0.5, panel: 0.8 },
  ember: { color: 0xff5a1c, glow: 5 },
  emberSoft: { color: 0xff4a14, glow: 2 },
  core: { color: 0xffa53a, glow: 7 },
  crimson: { color: 0xff2a36, glow: 5 },
} as const satisfies Record<string, Paint>;
