import { useRef, type RefObject } from 'react';
import { app } from '@/game/app';
import { covers, dangerBehind, findShip, type Box, type Circle } from '@/game/spot';
import { useFrame } from '../common/useFrame';

/** Seconds until a part comes back. Without a pause it would flicker while the ship flies along its edge. */
const PAUSE = 0.4;
/** Seconds after which a part is measured again, because its text may have changed. */
const MEASURE = 0.5;

interface Shape {
  /** For parts that do not fill their box. */
  circle?: Circle;
  /** It has a dark plate that would hide what is behind it. So it also steps back from everything dangerous. */
  plate?: boolean;
}

type Reason = 'ship' | 'danger';

/**
 * Put the result on a part of the display as its `ref`. While the player steers the ship behind that part, it gets the
 * attribute `data-back`, and the style sheet makes it see-through. The value of the attribute says why.
 */
export const useStepBack = <T extends HTMLElement>({ circle, plate }: Shape = {}): RefObject<T | null> => {
  const ref = useRef<T>(null);
  const state = useRef({
    box: null as Box | null,
    of: null as T | null,
    width: 0,
    height: 0,
    age: 0,
    free: PAUSE,
    why: 'ship' as Reason,
  });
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
    const why: Reason | null =
      phase !== 'fight' || !player.alive
        ? null
        : covers(now.box, ship.current, circle)
          ? 'ship'
          : plate && dangerBehind(now.box, world, camera, width, height)
            ? 'danger'
            : null;
    now.free = why ? 0 : now.free + dt;
    now.why = why ?? now.why;
    const back = now.free < PAUSE ? now.why : null;
    if (back === el.getAttribute('data-back')) return;
    if (back) el.setAttribute('data-back', back);
    else el.removeAttribute('data-back');
  });
  return ref;
};
