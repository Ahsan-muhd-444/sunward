import { useEffect, useRef } from 'react';
import { AUTHOR } from '@/content/credits';
import { FAREWELL } from '@/content/story';
import { app } from '@/game/app';
import { ending } from '@/game/ending';
import { profile } from '@/game/profile';
import { useStore } from '@/game/store';
import { Button } from '../common/Button';
import { duration, thousands } from '../common/format';
import { focusFirst } from '../common/nav';
import { Wordmark } from '../common/Wordmark';
import s from './Ending.module.css';

export const Credits = () => {
  const totals = useStore(profile, (p) => p.totals);
  const { thanks, next } = FAREWELL[useStore(ending, (e) => e.film)];
  return (
    <section className={s.credits}>
      <Wordmark size="var(--title)" animate />
      {AUTHOR && <p className={s.author}>A game by {AUTHOR}</p>}
      <p className={s.thanks}>{thanks}</p>
      <p className={s.facts}>
        You were in the cockpit for {duration(totals.time)}, destroyed <span>{thousands(totals.kills)} enemies</span>{' '}
        and lost {thousands(totals.deaths)} {totals.deaths === 1 ? 'ship' : 'ships'} on the way.
      </p>
      {next ? (
        <p className={s.next}>{next}</p>
      ) : (
        <p className={s.facts}>Every model, sky, sound and song in this game is made by its own code.</p>
      )}
      <Button tone="go" big first onPick={() => app.finishEnding()}>
        Continue
      </Button>
    </section>
  );
};

/** The films after the two last bosses. The picture is drawn by the ending scene, this adds the words. */
export const Ending = () => {
  const line = useStore(ending, (e) => e.line);
  const credits = useStore(ending, (e) => e.credits);
  // The text stays on the page while it fades out.
  const last = useRef('');
  if (line) last.current = line;

  useEffect(() => {
    if (credits) focusFirst();
  }, [credits]);

  return (
    <main className={s.screen} data-layer="" data-credits={credits ? '' : undefined}>
      <div className={s.shade} data-on={line ? '' : undefined} />
      <div className={s.bars} />
      <p className={s.line} data-on={line ? '' : undefined} aria-live="polite">
        {last.current}
      </p>
      {credits ? (
        <Credits />
      ) : (
        <div className={s.skip}>
          <button type="button" data-first="" onClick={() => app.finishEnding()}>
            Skip
          </button>
        </div>
      )}
    </main>
  );
};
