import { useEffect } from 'react';
import { app } from '@/game/app';
import { gamepad } from '@/game/gamepad';
import { device } from '@/game/input';
import { useStore } from '@/game/store';
import { Eclipse } from '../common/Eclipse';
import { Wordmark } from '../common/Wordmark';
import s from './Loading.module.css';

const PROBLEMS = {
  webgl:
    'Your browser cannot show 3D graphics. Turn on hardware acceleration in its settings, or open the game in Chrome, Edge or Firefox.',
  lost: 'The graphics card was reset while the game was loading. Reload the page to try again.',
  blocked:
    'The graphics card was reset more than once, so your browser has switched off 3D graphics for two minutes. Reload the page after that.',
};

/** An eclipse that ends: the ring of light closes while the game is getting ready. */
export const Loading = () => {
  const progress = useStore(app.state, (a) => a.progress);
  const ready = useStore(app.state, (a) => a.ready);
  const problem = useStore(app.state, (a) => a.problem);
  const touch = useStore(device, (d) => d.current === 'touch');

  useEffect(() => {
    if (!ready) return undefined;
    const enter = (e: Event): void => {
      if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.altKey)) return;
      app.enter();
    };
    addEventListener('keydown', enter);
    addEventListener('pointerup', enter);
    // A gamepad button does not count as a click for the browser, but it opens the game all the same.
    let raf = 0;
    const lookAtGamepads = (): void => {
      raf = requestAnimationFrame(lookAtGamepads);
      if (gamepad()?.buttons.some((b) => b.pressed)) app.enter();
    };
    lookAtGamepads();
    return () => {
      removeEventListener('keydown', enter);
      removeEventListener('pointerup', enter);
      cancelAnimationFrame(raf);
    };
  }, [ready]);

  return (
    <main className={s.screen} data-ready={ready ? '' : undefined}>
      <Eclipse progress={progress} ready={ready} />
      <div className={s.name}>
        <Wordmark size="4.6rem" />
      </div>
      {problem ? (
        <p className={s.problem}>{PROBLEMS[problem]}</p>
      ) : (
        <p className={s.line} role="status">
          {ready ? (touch ? 'Tap to start' : 'Press any key') : 'Warming up the engines'}
        </p>
      )}
    </main>
  );
};
