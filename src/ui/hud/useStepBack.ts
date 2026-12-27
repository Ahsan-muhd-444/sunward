import { useRef, type RefObject } from 'react';
import { app } from '@/game/app';
import { covers, findShip, type Box, type Circle } from '@/game/spot';
import { useFrame } from '../common/useFrame';

/** Seconds until a part comes back. Without a pause it would flicker while the ship flies along its edge. */
const PAUSE = 0.4;
/** Seconds after which a part is measured again, because its text may have changed. */
const MEASURE = 0.5;

/**
 * Put the result on a part of the display as its `ref`. While the player steers the ship behind that part, it gets the
 * attribute `data-back`, and the style sheet makes it see-through. `circle` is for parts that do not fill their box.
 */
export const useStepBack = <T extends HTMLElement>(circle?: Circle): RefObject<T | null> => {
  const ref = useRef<T>(null);
  const state = useRef({ box: null as Box | null, of: null as T | null, width: 0, height: 0, age: 0, free: PAUSE });
  const ship = useRef<Box>({ left: 0, top: 0, right: 0, bottom: 0 });
  useFrame((dt) => {
    const el = ref.current;
    const world = app.session?.world;
    if (!el || !world || !app.engine) return;
    const now = state.current;
    const { camera, width, height } = app.engine.stage;
    now.age += dt;
    if (!now.box || now.of !== el || now.width !== width || now.height !== height || now.age > MEASURE) {
      now.box = el.getBoundingClientRect();
      now.of = el;
      now.width = width;
      now.height = height;
      now.age = 0;
    }
    const { phase, player } = world;
    findShip(ship.current, camera, player.x, player.z, width, height);
    const covered = phase === 'fight' && player.alive && covers(now.box, ship.current, circle);
    now.free = covered ? 0 : now.free + dt;
    el.toggleAttribute('data-back', now.free < PAUSE);
  });
  return ref;
};
