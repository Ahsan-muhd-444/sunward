import { useRef } from 'react';
import { DIFFICULTIES, DIFFICULTY_ORDER, ENEMIES } from '@/content/enemies';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { BRIEFINGS } from '@/content/story';
import { app } from '@/game/app';
import { filmToWatch } from '@/game/ending';
import { endlessOpen, profile, sectorOpen, type Profile } from '@/game/profile';
import { useStore } from '@/game/store';
import type { SectorId } from '@/sim/types';
import { Button } from '../common/Button';
import { Choice } from '../common/controls';
import { clock, thousands } from '../common/format';
import { Portrait } from '../common/Portrait';
import { sfx } from '../common/sfx';
import { TopBar } from '../common/TopBar';
import { ChartSky } from './ChartSky';
import { chartOf } from './charts';
import s from './StarChart.module.css';

/** Steps on the scale of danger. */
const STEPS = 10;

/** One cut for every step, and the number for everybody who does not want to count. */
const Danger = ({ level }: { level: number }) => (
  <span className={s.danger}>
    <svg viewBox="0 0 100 15" preserveAspectRatio="none" role="img" aria-label={`Danger ${level} of ${STEPS}`}>
      {Array.from({ length: STEPS }, (_, i) => (
        <path key={i} d={`M${i * 10 + 3.4} 0h4L${i * 10 + 4} 15h-4z`} data-on={i < level ? '' : undefined} />
      ))}
    </svg>
    <span aria-hidden="true">
      Danger {level} of {STEPS}
    </span>
  </span>
);

/** What waits in the sector: story, boss and new enemies. */
const Briefing = ({ p, sector, endless }: { p: Profile; sector: SectorId; endless: boolean }) => {
  const def = SECTORS[sector];
  const open = endless ? endlessOpen(p) : sectorOpen(p, sector);
  const film = filmToWatch(p, sector);
  const gate = endless ? SECTORS.rime.name : SECTORS[SECTOR_ORDER[Math.max(0, SECTOR_ORDER.indexOf(sector) - 1)]!].name;
  if (endless) {
    return (
      <>
        <section className={s.story} key="endless">
          <h2>Endless</h2>
          <div className={s.where}>The long way around</div>
          <p>
            {open
              ? 'No plan and no finish line. The waves get harder, every fifth one brings a boss, and the sky changes after each of them.'
              : `Clear ${gate} first. Then you can fly here for as long as you last.`}
          </p>
        </section>
        <section className={s.foes}>
          <div className={s.numbers}>
            <div>
              <b>{p.endlessWave || 'None'}</b>
              <span>Best wave</span>
            </div>
            <div>
              <b>{thousands(p.endlessScore)}</b>
              <span>Best score</span>
            </div>
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      <section className={s.story} key={sector} data-film={film ?? undefined}>
        <h2>{def.name}</h2>
        <div className={s.where}>
          {def.place}
          <Danger level={def.index} />
        </div>
        {open ? (
          BRIEFINGS[sector].lines.map((line) => <p key={line}>{line}</p>)
        ) : (
          <>
            <p>{def.text}</p>
            <p>Clear {gate} to open the way.</p>
          </>
        )}
        {film && (
          <div className={s.film}>
            <Button onPick={() => app.openEnding(film)}>Watch the ending again</Button>
          </div>
        )}
      </section>
      <section className={s.foes} key={`${sector}-foes`} data-dark={open ? undefined : ''}>
        <figure className={s.boss}>
          <Portrait name={`bosses/${def.boss}`} />
          <figcaption>
            <b>{open ? def.bossName : 'Unknown'}</b>
            <span>{open ? def.bossTitle : 'No picture yet'}</span>
          </figcaption>
        </figure>
        <ul className={s.threats}>
          {def.threats.map((id) => (
            <li key={id}>
              <Portrait name={`enemies/${id}`} />
              {open ? ENEMIES[id].name : '?'}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
};

/** Choice of the next flight, on two charts: around the sun, and beyond it. */
export const StarChart = () => {
  const p = useStore(profile, (x) => x);
  const sector = useStore(app.state, (a) => a.sector);
  const endless = useStore(app.state, (a) => a.endless);
  const open = endless ? endlessOpen(p) : sectorOpen(p, sector);
  const record = endless ? undefined : p.sectors[sector];
  const launched = useRef(false);
  const launch = (): void => {
    if (launched.current || !open) return;
    launched.current = true;
    sfx('start');
    app.launch();
  };

  return (
    <main className={s.screen} data-layer="" aria-label="Star chart">
      <ChartSky p={p} sector={sector} endless={endless} onLaunch={launch} />
      <TopBar title={endless || chartOf(sector) === 'sun' ? 'Around the sun' : 'Beyond the sun'}>
        <Button icon="drone" onPick={() => app.openHangar()}>
          Hangar
        </Button>
      </TopBar>
      <div className={s.panel}>
        <Briefing p={p} sector={sector} endless={endless} />
        <section className={s.go}>
          <Choice
            bare
            name="Difficulty"
            value={p.difficulty}
            options={DIFFICULTY_ORDER.map((id) => ({
              id,
              label: DIFFICULTIES[id].name,
              locked: id === 'eclipse' && !p.finished,
            }))}
            onChange={(difficulty) => profile.set({ difficulty })}
          />
          <p className={s.hint}>{DIFFICULTIES[p.difficulty].text}</p>
          {record?.cleared && (
            <p className={s.best}>
              Best flight {thousands(record.score)} in {clock(record.time)}
            </p>
          )}
          <Button tone="go" big sound={null} disabled={!open} onPick={launch}>
            {open ? 'Launch' : 'Locked'}
          </Button>
        </section>
      </div>
    </main>
  );
};
