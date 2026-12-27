import { useEffect, useRef } from 'react';
import { app } from '@/game/app';

/**
 * Runs a function after every frame of the game. It writes to the page directly, so React has
 * nothing to do while the player is flying.
 */
export const useFrame = (run: (dt: number) => void): void => {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    const frames = app.engine?.afterFrame;
    if (!frames) return undefined;
    const step = (dt: number): void => latest.current(dt);
    frames.add(step);
    return () => {
      frames.delete(step);
    };
  }, []);
};
