import { useEffect } from 'react';
import { app } from '@/game/app';
import s from './Sideways.module.css';

/** The arena is wide, so a phone that is held upright gets this note. The style sheet uses the same rule. */
const UPRIGHT = '(orientation: portrait) and (pointer: coarse) and (max-width: 700px)';

export const Sideways = () => {
  useEffect(() => {
    const query = matchMedia(UPRIGHT);
    const check = (): void => {
      if (query.matches) app.pause();
    };
    query.addEventListener('change', check);
    return () => query.removeEventListener('change', check);
  }, []);
  return (
    <div className={s.note} role="status">
      <i className={s.phone} />
      <p>Turn your phone sideways</p>
    </div>
  );
};
