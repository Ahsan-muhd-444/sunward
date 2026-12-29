import { useRef } from 'react';
import { DIFFICULTIES, DIFFICULTY_ORDER, ENEMIES } from '@/content/enemies';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { BRIEFINGS } from '@/content/story';
import { app } from '@/game/app';
import { filmToWatch } from '@/game/ending';
import { letterToRead } from '@/game/letters';
import { endlessOpen, profile, resumeFor, sectorOpen, type Profile } from '@/game/profile';
import { checkpointName } from '@/game/resultTexts';
import type { RunSetup } from '@/game/runSetup';
import { useStore } from '@/game/store';
import type { SectorId } from '@/sim/types';
import { Button } from '../common/Button';
import { Choice } from '../common/controls';
import { clock, thousands } from '../common/format';
import { Medals } from '../common/Medals';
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
      <section className={s.story} key={sector}>
        <h2>{def.name}</h2>
        <div className={s.where}>
          {def.place}
          <Danger level={def.index} />
          {open && <span className={s.light}>Sunlight at home {BRIEFINGS[sector].light}%</span>}
        </div>
        {open ? (
          BRIEFINGS[sector].lines.map((line) => <p key={line}>{line}</p>)
        ) : (
          <>
            <p>{def.text}</p>
            <p>Clear {gate} to open the way.</p>
          </>
        )}
        {open && (
          <div className={s.won}>
            <Medals sector={sector} won={p.medals[sector]?.[p.difficulty] ?? 0} />
            {(film || letterToRead(p, sector)) && (
              <div className={s.film}>
                <Button onPick={() => app.openLetter(sector)}>Read the letter</Button>
                {film && <Button onPick={() => app.openEnding(film)}>Watch the ending again</Button>}
              </div>
            )}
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
  const from = endless ? null : resumeFor(p, sector);
  /** The first level is also the flight school. Whoever has left it can go back. */
  const school = !endless && sector === 'rime' && p.learned.length > 0;
  const launched = useRef(false);
  const launch = (setup?: Partial<RunSetup>): void => {
    if (launched.current || !open) return;
    launched.current = true;
    sfx('start');
    app.launch(setup);
  };
  const go = (): void => launch({ again: true });

  return (
    <main className={s.screen} data-layer="" aria-label="Star chart">
      <ChartSky p={p} sector={sector} endless={endless} onLaunch={go} />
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
            options={DIFFICULTY_ORDER.map((id) => ({ id, label: DIFFICULTIES[id].name }))}
            onChange={(difficulty) => profile.set({ difficulty })}
          />
          <p className={s.hint}>{DIFFICULTIES[p.difficulty].text}</p>
          {record?.cleared && (
            <p className={s.best}>
              Best flight {thousands(record.score)} in {clock(record.time)}
            </p>
          )}
          <Button tone="go" big sound={null} disabled={!open} onPick={go}>
            {from ? `Go on from ${checkpointName(sector, from.stage)}` : open ? 'Launch' : 'Locked'}
          </Button>
          {(from || school) && (
            <div className={s.other}>
              {from && (
                <Button sound={null} onPick={() => launch()}>
                  From the start
                </Button>
              )}
              {school && (
                <Button sound={null} onPick={() => launch({ school: true })}>
                  Flight school
                </Button>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
