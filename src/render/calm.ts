import type { IUniform } from 'three';
import { lerp, smoothstep } from '@/core/math';
import { INTRO_TIME, OUTRO_TIME } from '@/sim/config';
import type { World } from '@/sim/world';

/**
 * During a fight the background steps back, like behind a dark visor: sky, planets, clouds and dust lose
 * light and colour, and loose rocks sink out of sight. What is bright can hurt, what is dim cannot.
 */
export const calmShared = {
  uCalm: { value: 0 },
  /** Bright places need more of it than dark ones. 1 is normal. */
  uDim: { value: 1 },
} satisfies Record<string, IUniform>;

/** For the shaders of the background. Bright spots lose the most, so nothing back there outshines the fight. */
export const CALM = /* glsl */ `
uniform float uCalm, uDim;
vec3 calm(vec3 c) {
  float l = dot(c, vec3(.2126, .7152, .0722));
  return mix(c, mix(vec3(l), c, .72), uCalm) / (1. + uCalm * uDim * (1.05 + 3.2 * l));
}
`;

/** How far the background steps back at this moment: 0 in menus and films, 1 in a fight. */
export const calmFor = (w: World): number => {
  if (w.config.mode === 'demo') return 0;
  switch (w.phase) {
    case 'intro':
      return smoothstep(0.42, 1, w.phaseT / INTRO_TIME);
    case 'outro':
      return 1 - smoothstep(0.05, 0.5, w.phaseT / OUTRO_TIME);
    case 'complete':
      return 0;
    default:
      return 1;
  }
};

/** What is left of it in photo mode. */
const PHOTO = 0.2;

/** The same for sky, planets and clouds alone. `photo` goes to 1 while the player takes a picture of the frozen fight. */
export const skyCalm = (w: World, photo: number): number => calmFor(w) * lerp(1, PHOTO, photo);
