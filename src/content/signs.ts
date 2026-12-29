import type { HazardId } from '@/sim/types';

/** Dangers that have no picture of their own get a drawn sign, as SVG paths on a 24 x 24 grid like the icons. */
export type SignId = HazardId | 'mine' | 'elite';

const disc = (x: number, y: number, r: number): string =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;
const bar = (x: number, y: number, w: number, h: number): string => `M${x} ${y}h${w}v${h}h${-w}z`;
/** A rope from the top to the bottom that swings to both sides. */
const rope = (x: number, w: number): string =>
  `M${x} 1c3 3.700 3 7.300 0 11s-3 7.300 0 11h${w}c-3-3.700-3-7.300 0-11s3-7.300 0-11z`;
const ROCK = 'M8.500 2 17 3.500 22 10.500 19.500 18 11.500 22 4 18.500 1.500 10z';
const spikes = (n: number, inner: number, outer: number): string =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / n) * Math.PI;
    const r = i % 2 ? inner : outer;
    return `${i ? 'L' : 'M'}${(12 + Math.sin(a) * r).toFixed(2)} ${(12 - Math.cos(a) * r).toFixed(2)}`;
  }).join('') + 'z';

export const SIGNS: Record<SignId, string> = {
  rock: `${ROCK}M9.700 5 5 11l1.700 5.700 5 2.300 5.500-2.700 1.700-5-3.500-5z`,
  comet: `${disc(7.5, 16.5, 5.5)}M9 9 14.500 1.500 12.300 9.900zM13.300 11 22.500 1.500 14.500 13zM14.200 14.500 22 9l-7.500 8z`,
  wall: `${bar(1, 8, 4.5, 8)}${bar(6.5, 8, 4.5, 8)}${bar(19, 8, 4, 8)}M15 2l3 4h-2v16h-2V6h-2z`,
  veil: `${rope(4, 2.4)}${rope(10.8, 2.4)}${rope(17.6, 2.4)}`,
  fuse: `${disc(4.5, 18, 3)}${disc(11, 13, 3)}${disc(17.5, 8, 3)}M20.500 1l.9 2.100L23.500 4l-2.100.9-.9 2.100-.9-2.100L17.500 4l2.100-.9z`,
  barrage: `${bar(3, 1.5, 3.4, 21)}${bar(10.3, 1.5, 3.4, 21)}${bar(17.6, 1.5, 3.4, 21)}`,
  traffic: 'M1.500 6h11V2.500L22.500 8l-10 5.500V10h-11zM22.500 14h-11v-3.500L1.500 16l10 5.500V18h11z',
  bolt: 'M13.500 1 4 14h6.300L8.500 23 20 9.500h-7z',
  press: `${bar(1.5, 2, 3, 20)}${bar(19.5, 2, 3, 20)}M6 10.500h2V7.500l3.500 4.500L8 16.500v-3H6zM18 10.500h-2V7.500L12.500 12l3.500 4.500v-3h2z`,
  sweep: `${disc(12, 4, 2.6)}M10.300 7.800 2 21l5.500 2L12.500 8.500zM15 16.500l1.500-3.300 6 5.300-7.800 2z`,
  thread: `${rope(3.2, 1.2)}${rope(8.6, 1.2)}${rope(14, 1.2)}${rope(19.4, 1.2)}`,
  beat: spikes(8, 3, 11.4),
  mirror: 'M18.500 1.500h3v21h-3zM2.500 3.500 4 2l12.500 10L4 22v-6l2.200 1.800L12.800 12z',
  stream:
    'M1.500 6.500c4-3.500 7 3 11.500-.2V3l9 4.500-9 4.500V9.300c-4.500 3.200-7.500-3.300-11.500.2zM1.500 15.500c4-3.500 7 3 11.500-.2V12.500l9 4.500-9 4.500V18.300c-4.500 3.200-7.500-3.300-11.500.2z',
  faller: `M12 1l5.500 6.500H14V11h-4V7.500H6.500z${disc(12, 17.5, 5)}`,
  mine: `${spikes(8, 7.6, 11.4)}${disc(12, 12, 3)}`,
  elite:
    'M12.500 1.500c.5 4 6 6.300 6 12.300a6.500 6.500 0 0 1-13 .2c0-3 1.500-5 3.200-6.700.2 2 .9 3 1.900 3.700C10.300 7.500 10.800 4.300 12.500 1.500zM12 13.500c-1.500 1.300-2.300 2.300-2.300 3.900a2.300 2.300 0 0 0 4.600 0c0-1.600-.8-2.600-2.300-3.900z',
};
