import type { LessonId } from '@/sim/types';

export interface LessonText {
  /** What to do, in eight words at most. */
  task: string;
  /** What it is good for. */
  why: string;
  /** Stands in place of `why` when the pilot needs longer. `{key}` is the key or button for it. */
  help: string;
  /** The same task on a touch screen, where there are no keys. */
  touch?: string;
}

/** Everything that the flight school in the first level says. */
export const LESSONS: Record<LessonId, LessonText> = {
  move: {
    task: 'Fly to the lights',
    why: 'A ship that keeps moving is hard to hit.',
    help: 'The arrow keys and the mouse work too.',
    touch: 'Drag anywhere to fly to the lights',
  },
  fire: {
    task: 'Hold it to shoot the rocks',
    why: 'Everything with a red rim hurts you. Shoot it first.',
    help: 'Fly below a rock and keep holding {key}.',
    touch: 'Your guns fire alone. Aim at the rocks',
  },
  pickup: {
    task: 'Catch the gold light',
    why: 'Gold and mint are always good for you.',
    help: 'Touch it with the ship.',
  },
  dash: {
    task: 'Dash through the wall',
    why: 'During a dash nothing can hit you.',
    help: 'Fly up to it and press {key}.',
    touch: 'Tap the dash button to jump through',
  },
  shield: {
    task: 'That was your shield',
    why: 'It comes back when nothing hits you for a while.',
    help: 'It comes back when nothing hits you for a while.',
  },
  nova: {
    task: 'Too many? Fire a Nova',
    why: 'It wipes out every shot and hurts every ship.',
    help: 'Press {key}. This one is free.',
    touch: 'Too many? Tap the Nova button',
  },
  overdrive: {
    task: 'Start Overdrive',
    why: 'The enemy slows down, and points count double.',
    help: 'Press {key}. Near misses fill the bar again.',
    touch: 'Tap the button to start Overdrive',
  },
  gates: {
    task: 'Fly through one gate',
    why: 'Its power stays on your ship for good.',
    help: 'Take the one that you like. None of them is bad.',
  },
};

export const LESSON_ORDER = Object.keys(LESSONS) as LessonId[];
