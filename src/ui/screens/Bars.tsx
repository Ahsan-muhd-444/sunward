import { useEffect } from 'react';
import { app } from '@/game/app';
import { bars, keepBars, letSwipe } from '@/game/bars';
import { useStore } from '@/game/store';
import { Button } from '../common/Button';
import s from './Bars.module.css';

/** Only on an iPhone, as long as the bars of the browser cover a part of the game. It never comes up in a flight. */
export const Bars = () => {
  const ask = useStore(bars, (b) => b.ask);
  const busy = useStore(
    app.state,
    (a) => a.screen === 'loading' || a.covered || (a.screen === 'run' && a.overlays.length === 0),
  );
  const open = ask !== null && !busy;
  useEffect(() => {
    letSwipe(open);
    return () => letSwipe(false);
  }, [open]);
  if (!open) return null;
  return (
    <div className={s.note}>
      {ask === 'swipe' ? (
        <>
          <i className={s.finger} />
          <p className={s.title}>Swipe up</p>
          <p>Then the bar at the top goes away, and the game gets the whole screen.</p>
        </>
      ) : (
        <>
          <p className={s.title}>Play on the whole screen</p>
          <p>Tap Share at the top, then “Add to Home Screen”. Start Sunward from there and the bar is gone.</p>
        </>
      )}
      <Button onPick={keepBars}>Play with the bar</Button>
    </div>
  );
};
