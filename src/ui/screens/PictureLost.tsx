import { useEffect } from 'react';
import { app } from '@/game/app';
import { useStore } from '@/game/store';
import { Button } from '../common/Button';
import { Eclipse } from '../common/Eclipse';
import { focusFirst } from '../common/nav';
import s from './PictureLost.module.css';

/** The graphics card was reset, so there is no picture. Normally it is back after a few seconds. */
export const PictureLost = () => {
  const progress = useStore(app.state, (a) => a.progress);
  const late = useStore(app.state, (a) => a.problem === 'lost');
  const flying = useStore(app.state, (a) => a.screen === 'run');

  // Without a picture there is no gamepad either, but the Enter key works.
  useEffect(() => {
    if (late) focusFirst();
  }, [late]);

  return (
    <div className={s.screen} role="alert" data-layer="">
      <Eclipse progress={progress} />
      <h1 className={s.title}>The graphics card was reset</h1>
      {late ? (
        <>
          <p className={s.line}>
            The browser does not bring the picture back. Reload the page to go on.
            {flying ? ' Everything except this flight is saved.' : ' Everything is saved.'}
          </p>
          <Button tone="go" first onPick={() => location.reload()}>
            Reload the page
          </Button>
        </>
      ) : (
        <p className={s.line}>{flying ? 'Your flight is paused. ' : ''}The picture comes back in a few seconds.</p>
      )}
    </div>
  );
};
