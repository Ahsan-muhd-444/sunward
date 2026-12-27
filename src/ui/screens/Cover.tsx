import { useEffect, useState } from 'react';
import { app } from '@/game/app';
import { useStore } from '@/game/store';
import s from './Cover.module.css';

/**
 * A dark disc with a burning rim that moves across the picture, like an eclipse, whenever the scene changes.
 * `thin` makes it a tiny bit see-through. Nobody can tell, but the browser has to draw what is behind it.
 */
export const Cover = ({ thin }: { thin: boolean }) => {
  const closed = useStore(app.state, (a) => a.covered || a.lost || a.screen === 'loading');
  const [place, setPlace] = useState<'right' | 'over' | 'left'>(closed ? 'over' : 'right');

  useEffect(() => {
    if (closed) setPlace('over');
    else setPlace((p) => (p === 'over' ? 'left' : p));
  }, [closed]);

  return (
    <div
      className={`${s.disc} ${s[place]}`}
      style={{ opacity: thin ? 0.999 : undefined }}
      onTransitionEnd={() => setPlace((p) => (p === 'left' ? 'right' : p))}
    />
  );
};
