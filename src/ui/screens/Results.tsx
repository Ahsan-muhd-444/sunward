import { useEffect, useState, type CSSProperties } from 'react';
import { DIFFICULTIES } from '@/content/enemies';
import type { IconId } from '@/content/icons';
import { FAMILY_COLORS, POWERS } from '@/content/powers';
import { SECTORS } from '@/content/sectors';
import { WEAPONS } from '@/content/weapons';
import { app } from '@/game/app';
import type { RankResult } from '@/game/rank';
import { wayOn, type RunResult, type Unlock } from '@/game/results';
import { goOn, headline, story } from '@/game/resultTexts';
import { useStore } from '@/game/store';
import type { Unlocked } from '@/sim/types';
import { Button } from '../common/Button';
import { clock, thousands } from '../common/format';
import { Icon } from '../common/Icon';
import { Medals } from '../common/Medals';
import { picture } from '../common/pictures';
import { sfx } from '../common/sfx';
import { useCountUp } from '../common/useCountUp';
import { Hits, reserveText, Way } from './Loss';
import s from './Results.module.css';

const LINE_AT = 500;
const LINE_STEP = 170;
const STAMP_AT = LINE_AT + LINE_STEP * 5 + 420;

/** The light around the dark disc grows with the points. Then the letter lands. */
const Rank = ({ result }: { result: RankResult }) => {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const ids = [
      setTimeout(() => setOn(true), 60),
      ...result.lines.map((_, i) => setTimeout(() => sfx('tick', 0.9 + i * 0.09), LINE_AT + i * LINE_STEP)),
      setTimeout(() => sfx('stamp'), STAMP_AT),
    ];
    return () => ids.forEach(clearTimeout);
  }, [result]);
  return (
    <div
      className={s.rank}
      style={{ '--p': on ? result.points / 100 : 0 } as CSSProperties}
      role="img"
      aria-label={`Rank ${result.rank}`}
    >
      <i className={s.corona} />
      <i className={s.rim} />
      <i className={s.moon} />
      <b data-rank={result.rank} style={{ animationDelay: `${STAMP_AT}ms` }}>
        {result.rank}
      </b>
    </div>
  );
};

const Lines = ({ result }: { result: RankResult }) => (
  <ul className={s.lines}>
    {result.lines.map((l, i) => (
      <li key={l.id} style={{ '--part': l.part, animationDelay: `${LINE_AT + i * LINE_STEP}ms` } as CSSProperties}>
        <span>{l.name}</span>
        <b>{l.value}</b>
        <i style={{ animationDelay: `${LINE_AT + i * LINE_STEP + 80}ms` }} />
      </li>
    ))}
  </ul>
);

const Salvage = ({ r }: { r: RunResult }) => {
  const total = r.salvage + r.bonus + r.first;
  const ref = useCountUp<HTMLElement>(total, (n) => thousands(n), r.rank ? STAMP_AT + 200 : 500);
  const parts = [
    `${thousands(r.salvage)} collected`,
    r.bonus > 0 && `${thousands(r.bonus)} for the rank`,
    r.first > 0 && `${thousands(r.first)} for the first win`,
  ].filter(Boolean);
  return (
    <div className={s.salvage}>
      <Icon id="salvage" size="2.6rem" />
      <b ref={ref}>0</b>
      <span>{parts.length > 1 ? parts.join(', ') : 'Salvage collected'}</span>
    </div>
  );
};

const unlockText = (u: Unlock): { title: string; text: string; image: string } => {
  if (u === 'endless')
    return { title: 'Endless is open', text: 'Find the comet on the star chart.', image: 'sectors/rime' };
  // The first one on the second chart.
  if (u === 'wake')
    return { title: 'The way goes on', text: 'Five more sectors wait beyond the sun.', image: 'sectors/wake' };
  return { title: `${SECTORS[u].name} is open`, text: SECTORS[u].place, image: `sectors/${u}` };
};

/** Weapons and powers that can stand in the gates from now on. */
const Gates = ({ opened }: { opened: Unlocked }) => {
  const signs = [
    ...opened.weapons.map((id) => ({ name: WEAPONS[id].name, icon: id as IconId, look: FAMILY_COLORS.gift })),
    ...opened.powers.map((id) => ({ ...POWERS[id], look: FAMILY_COLORS[POWERS[id].family] })),
  ];
  return (
    <>
      <div className={s.signs}>
        {signs.map(({ name, icon, look }) => (
          <i key={name} style={{ color: `#${look.toString(16).padStart(6, '0')}` }}>
            <Icon id={icon} size="1.9rem" />
          </i>
        ))}
      </div>
      <div>
        <b>New in the gates</b>
        <span>{signs.map((x) => x.name).join(', ')}</span>
      </div>
    </>
  );
};

const Unlocks = ({ list, opened }: { list: readonly Unlock[]; opened: Unlocked | null }) =>
  (list.length > 0 || opened) && (
    <ul className={s.unlocks}>
      {opened && (
        <li style={{ animationDelay: `${STAMP_AT + 350 + list.length * 220}ms`, order: 1 }}>
          <Gates opened={opened} />
        </li>
      )}
      {list.map((u, i) => {
        const t = unlockText(u);
        return (
          <li key={u} style={{ animationDelay: `${STAMP_AT + 350 + i * 220}ms` }}>
            <img src={picture(t.image) || undefined} alt="" draggable={false} />
            <div>
              <b>{t.title}</b>
              <span>{t.text}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );

export const Results = () => {
  const r = useStore(app.state, (a) => a.result);
  return r && <ResultPage r={r} />;
};

export const ResultPage = ({ r }: { r: RunResult }) => {
  const score = useCountUp<HTMLSpanElement>(r.score, (n) => thousands(n), 300, 1300);
  const won = r.cleared;
  return (
    <main className={s.screen} data-won={won ? '' : undefined} data-layer="">
      <header className={s.head}>
        <h1>{headline(r)}</h1>
        <p>{story(r)}</p>
      </header>
      <div className={s.main} data-lost={won ? undefined : ''}>
        {r.rank && <Rank result={r.rank} />}
        <div className={s.facts}>
          {!won && <Hits r={r} />}
          <div className={s.score}>
            <span ref={score}>0</span>
            {r.best && <em>New best</em>}
            {!r.best && r.place >= 0 && <em>Number {r.place + 1} on your list</em>}
          </div>
          <p className={s.how}>
            {DIFFICULTIES[r.difficulty].name}, {clock(r.time)}
          </p>
          {r.rank && <Lines result={r.rank} />}
          {won && r.mode === 'sector' && !r.daily && <Medals sector={r.sector} won={r.medals} />}
          <Salvage r={r} />
        </div>
        {!won && <Way r={r} />}
        <Unlocks list={r.unlocked} opened={r.opened} />
      </div>
      <footer className={s.actions}>
        {won ? (
          <>
            <Button icon="recharge" onPick={() => app.restart()}>
              Fly again
            </Button>
            <Button icon="drone" onPick={() => app.openHangar()}>
              Hangar
            </Button>
            <Button tone="go" big first onPick={() => app.openMap()}>
              {r.daily ? 'Star chart' : wayOn(r.sector)}
            </Button>
          </>
        ) : (
          <>
            <Button onPick={() => app.openMap()}>Star chart</Button>
            <Button icon="drone" onPick={() => app.openHangar()}>
              Hangar
            </Button>
            {r.checkpoint !== null && <Button onPick={() => app.restart()}>From the start</Button>}
            <p className={s.reserve}>{reserveText(r)}</p>
            <Button tone="go" big first sound="start" onPick={() => app.retry()}>
              {goOn(r)}
            </Button>
          </>
        )}
      </footer>
    </main>
  );
};
