import type { CSSProperties } from 'react';
import { ENDLESS_BOSS_EVERY, SECTORS } from '@/content/sectors';
import type { RunResult } from '@/game/results';
import { thousands } from '../common/format';
import { Portrait } from '../common/Portrait';
import s from './Trip.module.css';

// The way to the sun as a rising curve on 900 x 300 units.
const W = 900;
const H = 300;
const STEPS = 60;

const point = (t: number): [number, number] => [26 + t * 744, 262 - 150 * t ** 1.7];
const curve = (from: number, to: number): string =>
  Array.from({ length: STEPS + 1 }, (_, i) => {
    const [x, y] = point(from + ((to - from) * i) / STEPS);
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join('');

const place = (t: number): CSSProperties => {
  const [x, y] = point(t);
  return { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` };
};

/** How far a flight came before it ended, and what it did on the way. */
export const Trip = ({ r }: { r: RunResult }) => {
  const endless = r.mode === 'endless';
  const def = SECTORS[r.sector];
  // Endless mode has no end, so the curve ends at the next boss after the best flight.
  const waves = endless
    ? Math.max(2, Math.ceil(Math.max(r.wave, r.bestWave) / ENDLESS_BOSS_EVERY)) * ENDLESS_BOSS_EVERY
    : def.waves;
  const at = (wave: number): number => (wave - 1) / (endless ? waves - 1 : waves);
  const met = r.bossLeft !== null && !endless;
  const here = met ? 0.9 : at(Math.max(1, r.wave));
  // Between the last wave before it and the first one after it.
  const back = r.checkpoint === null ? null : at((def.gates[r.checkpoint - 1] ?? waves) + 0.5);
  return (
    <section className={s.trip}>
      <div className={s.way}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <defs>
            <linearGradient id="flownWay" gradientUnits="userSpaceOnUse" x1="0" x2={W} y1="0" y2="0">
              <stop offset="0" stopColor="#a9e3e6" />
              <stop offset=".4" stopColor="#ffd98a" />
              <stop offset="1" stopColor="#f2542d" />
            </linearGradient>
          </defs>
          <path d={curve(0, 1)} className={s.ahead} />
          <path d={curve(0, here)} pathLength="1" className={s.flown} />
          {Array.from({ length: waves }, (_, i) => {
            const wave = i + 1;
            const [x, y] = point(at(wave));
            const big = endless && wave % ENDLESS_BOSS_EVERY === 0;
            return (
              <circle
                key={wave}
                cx={x}
                cy={y}
                r={big ? 9 : 5.5}
                className={s.wave}
                data-state={wave < r.wave || r.bossLeft !== null ? 'done' : wave === r.wave ? 'now' : undefined}
              />
            );
          })}
          {back !== null && <circle cx={point(back)[0]} cy={point(back)[1]} r={13} className={s.back} />}
        </svg>
        {back !== null && (
          <span className={s.from} style={place(back)}>
            You go on here
          </span>
        )}
        {r.bestWave > r.wave && (
          <span className={s.best} style={place(at(Math.min(waves, r.bestWave)))}>
            Best {r.bestWave}
          </span>
        )}
        {!endless && (
          <figure className={s.boss} data-met={met ? '' : undefined}>
            <Portrait name={`bosses/${def.boss}`} />
            {(r.bossLeft ?? r.bestLeft) !== null && (
              <i
                style={{ '--left': r.bossLeft ?? r.bestLeft, '--best': r.bestLeft } as CSSProperties}
                data-best={r.bossLeft !== null && r.bestLeft !== null ? '' : undefined}
                data-before={r.bossLeft === null ? '' : undefined}
              />
            )}
          </figure>
        )}
        <span className={s.ship} style={place(met ? 0.74 : here)}>
          <Portrait name={`ships/${r.ship}`} />
        </span>
      </div>
      <dl className={s.numbers}>
        <div>
          <dt>Destroyed</dt>
          <dd>{thousands(r.kills)}</dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>{Math.round(r.accuracy * 100)}%</dd>
        </div>
        <div>
          <dt>Best chain</dt>
          <dd>x{r.chain}</dd>
        </div>
        <div>
          <dt>Near misses</dt>
          <dd>{r.grazes}</dd>
        </div>
      </dl>
    </section>
  );
};
