import { DIFFICULTIES } from '@/content/enemies';
import { THREATS } from '@/content/threats';
import { app } from '@/game/app';
import type { RunResult } from '@/game/results';
import { Button } from '../common/Button';
import { Foe } from '../common/Foe';
import s from './Loss.module.css';
import { Trip } from './Trip';

const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** What hit the ship. What took the last one stands first, with the answer to it. */
export const Hits = ({ r }: { r: RunResult }) => {
  const [killer, ...others] = r.hits;
  if (!killer) return null;
  const { name, answer } = THREATS[killer[0]];
  return (
    <section className={s.hits}>
      <h2>What hit you</h2>
      <div className={s.killer}>
        <Foe id={killer[0]} className={s.face} />
        <div>
          <b>{name}</b>
          <p>{answer}</p>
        </div>
      </div>
      {others.length > 0 && (
        <ul className={s.others}>
          {others.map(([id, n]) => (
            <li key={id}>
              <Foe id={id} className={s.small} />
              <span>
                {THREATS[id].name} {times(n)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/** How far it was, and after some losses the offer of an easier mode. */
export const Way = ({ r }: { r: RunResult }) => {
  const { easier } = r;
  return (
    <div className={s.way}>
      <Trip r={r} />
      {easier && (
        <div className={s.offer}>
          <p>
            <b>Too rough?</b> {DIFFICULTIES[easier].name} has the same story and the same ending.{' '}
            <span>{DIFFICULTIES[easier].text}</span>
          </p>
          <Button onPick={() => app.retry(easier)}>Go on in {DIFFICULTIES[easier].name}</Button>
        </div>
      )}
    </div>
  );
};

/** Help is never hidden. Whoever loses gets one more ship, and the game says so. */
export const reserveText = (r: RunResult): string =>
  r.reserve > 0
    ? `${r.reserve === 1 ? 'A spare ship is' : `${r.reserve} spare ships are`} waiting. You have ${r.ships} now.`
    : '';
