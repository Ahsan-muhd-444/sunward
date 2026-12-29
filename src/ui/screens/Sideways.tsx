import { useEffect } from 'react';
import { app } from '@/game/app';
import { fillScreen, fullScreen } from '@/game/fullScreen';
import { useStore } from '@/game/store';
import s from './Sideways.module.css';

/** The arena is wide, so a phone that is held upright gets this note. The style sheet uses the same rule. */
const UPRIGHT = '(orientation: portrait) and (pointer: coarse) and (max-width: 700px)';

export const Sideways = () => {
  /** In full screen most phones turn the picture by themselves, even if turning is switched off in the phone. */
  const canTurn = useStore(fullScreen, (f) => f.allowed && !f.on);
  useEffect(() => {
    const query = matchMedia(UPRIGHT);
    const check = (): void => {
      if (query.matches) app.pause();
    };
    query.addEventListener('change', check);
    return () => query.removeEventListener('change', check);
  }, []);
  return (
    <div className={s.note} role="status" onClick={fillScreen}>
      <i className={s.phone} />
      <p>Turn your phone sideways{canTurn && ', or tap here'}</p>
    </div>
  );
};
