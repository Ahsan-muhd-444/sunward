import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DIFFICULTIES, DIFFICULTY_ORDER, ENEMIES } from '@/content/enemies';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { BRIEFINGS } from '@/content/story';
import { app } from '@/game/app';
import { endlessOpen, nextSector, profile, sectorOpen, type Profile } from '@/game/profile';
import { useStore } from '@/game/store';
import type { SectorId } from '@/sim/types';
import { Button } from '../common/Button';
import { Choice } from '../common/controls';
import { clock, thousands } from '../common/format';
import { Icon } from '../common/Icon';
import { picture } from '../common/pictures';
import { Portrait } from '../common/Portrait';
import { sfx } from '../common/sfx';
import { TopBar } from '../common/TopBar';
import s from './StarChart.module.css';

// The chart is drawn on 1600 x 600 units. The sun is half hidden behind the right edge.
const W = 1600;
const H = 600;
const SUN = { x: 1600, y: 262, r: 262 };

/** Distance from the sun, and the angle on the orbit in degrees. */
const ORBITS: Record<SectorId, [number, number]> = {
  rime: [1382, 2.6],
  tempest: [1118, -4.4],
  foundry: [868, 6],
  cinder: [626, -7],
  corona: [398, 13],
};

interface Point {
  x: number;
  y: number;
}

const place = (id: SectorId): Point => {
  const [r, deg] = ORBITS[id];
  const a = (deg * Math.PI) / 180;
  return { x: SUN.x - Math.cos(a) * r, y: SUN.y + Math.sin(a) * r };
};

const STOPS: Point[] = [{ x: -420, y: 60 }, ...SECTOR_ORDER.map(place), { x: SUN.x - SUN.r, y: SUN.y + 30 }];

/** A smooth curve through all stops, one piece for each leg of the trip. */
const LEGS = STOPS.slice(1).map((to, i) => {
  const from = STOPS[i]!;
  const before = STOPS[i - 1] ?? from;
  const after = STOPS[i + 2] ?? to;
  const k = 1 / 6;
  return `M${from.x} ${from.y}C${from.x + (to.x - before.x) * k} ${from.y + (to.y - before.y) * k} ${to.x - (after.x - from.x) * k} ${to.y - (after.y - from.y) * k} ${to.x} ${to.y}`;
});

/** The comet that flies through all sectors stands for endless mode. */
const COMET = { x: 772, y: 50 };

const at = (p: Point): CSSProperties => ({ left: `${(p.x / W) * 100}%`, top: `${(p.y / H) * 100}%` });

const clearedCount = (p: Profile): number => SECTOR_ORDER.filter((id) => p.sectors[id]?.cleared).length;

/** How much of the shell was broken when the chart was open the last time. */
let shownBefore: number | null = null;

/** The sun. For every sector that is cleared, a part of the black shell is gone. */
const Sun = ({ free }: { free: number }) => {
  const [shown, setShown] = useState(shownBefore ?? free);
  useEffect(() => {
    shownBefore = free;
    if (shown === free) return undefined;
    const id = setTimeout(() => {
      setShown(free);
      sfx('shieldBreak', 0.8);
    }, 900);
    return () => clearTimeout(id);
  }, [free, shown]);
  return (
    <div className={s.sun} style={{ '--free': shown } as CSSProperties}>
      <i className={s.glow} />
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <img key={n} src={picture(`sun/${n}`)} alt="" data-on={n === shown ? '' : undefined} draggable={false} />
      ))}
    </div>
  );
};

const Chart = ({
  p,
  sector,
  endless,
  onLaunch,
}: {
  p: Profile;
  sector: SectorId;
  endless: boolean;
  onLaunch: () => void;
}) => {
  const next = nextSector(p);
  const comet = endlessOpen(p);
  return (
    <div className={s.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="trip" gradientUnits="userSpaceOnUse" x1="0" x2={W} y1="0" y2="0">
            <stop offset="0" stopColor="#a9e3e6" />
            <stop offset=".45" stopColor="#ffd98a" />
            <stop offset="1" stopColor="#f2542d" />
          </linearGradient>
        </defs>
        {SECTOR_ORDER.map((id) => (
          <circle
            key={id}
            cx={SUN.x}
            cy={SUN.y}
            r={ORBITS[id][0]}
            className={s.orbit}
            data-on={!endless && id === sector ? '' : undefined}
          />
        ))}
        <path
          d={`M${W} 128C1330 24 1040 4 ${COMET.x} ${COMET.y}C560 86 320 40 40 -70`}
          className={s.cometPath}
          data-on={endless ? '' : undefined}
        />
        {LEGS.map((d, i) => {
          const id = SECTOR_ORDER[i];
          const flown = id ? sectorOpen(p, id) : p.finished;
          return <path key={d} d={d} className={flown ? s.flown : s.ahead} />;
        })}
      </svg>
      <Sun free={clearedCount(p)} />
      {SECTOR_ORDER.map((id) => {
        const def = SECTORS[id];
        const open = sectorOpen(p, id);
        const record = p.sectors[id];
        const on = !endless && id === sector;
        return (
          <button
            key={id}
            type="button"
            className={s.stop}
            style={at(place(id))}
            data-on={on ? '' : undefined}
            data-locked={open ? undefined : ''}
            data-first={on ? '' : undefined}
            aria-pressed={on}
            aria-label={open ? def.name : `${def.name}, locked`}
            onFocus={() => {
              if (!on) sfx('hover');
              app.choose(id);
            }}
            onClick={() => {
              if (on) return;
              sfx('click');
              app.choose(id);
            }}
            onDoubleClick={() => open && onLaunch()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && on && open) {
                e.preventDefault();
                onLaunch();
              }
            }}
          >
            <span className={s.lens}>
              <img src={picture(`sectors/${id}`)} alt="" draggable={false} />
              {!open && <Icon id="lock" size="1.9rem" />}
            </span>
            <span className={s.label}>{def.name}</span>
            {record?.cleared ? (
              <span className={s.rank} data-rank={record.rank}>
                {record.rank}
              </span>
            ) : (
              id === next && <span className={s.here}>You are here</span>
            )}
          </button>
        );
      })}
      <button
        type="button"
        className={`${s.stop} ${s.comet}`}
        style={at(COMET)}
        data-on={endless ? '' : undefined}
        data-locked={comet ? undefined : ''}
        data-first={endless ? '' : undefined}
        aria-pressed={endless}
        aria-label={comet ? 'Endless' : 'Endless, locked'}
        onFocus={() => {
          if (!endless) sfx('hover', 1.2);
          app.choose(sector, true);
        }}
        onClick={() => app.choose(sector, true)}
        onDoubleClick={() => comet && onLaunch()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && endless && comet) {
            e.preventDefault();
            onLaunch();
          }
        }}
      >
        <i className={s.head} />
        <span className={s.label}>Endless</span>
        {!comet && <Icon id="lock" size="1rem" />}
      </button>
    </div>
  );
};

/** What waits in the sector: story, boss and new enemies. */
const Briefing = ({ p, sector, endless }: { p: Profile; sector: SectorId; endless: boolean }) => {
  const def = SECTORS[sector];
  const open = endless ? endlessOpen(p) : sectorOpen(p, sector);
  const gate = endless ? SECTORS.rime.name : SECTORS[SECTOR_ORDER[Math.max(0, SECTOR_ORDER.indexOf(sector) - 1)]!].name;
  if (endless) {
    return (
      <>
        <section className={s.story} key="endless">
          <h2>Endless</h2>
          <p className={s.where}>The long way around</p>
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
        <p className={s.where}>{def.place}</p>
        {open ? (
          BRIEFINGS[sector].lines.map((line) => <p key={line}>{line}</p>)
        ) : (
          <>
            <p>{def.text}</p>
            <p>Clear {gate} to open the way.</p>
          </>
        )}
        {sector === 'corona' && p.finished && (
          <div className={s.film}>
            <Button onPick={() => app.openEnding()}>Watch the ending again</Button>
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

/** Choice of the next flight. The way to the sun runs from left to right. */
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
      <Chart p={p} sector={sector} endless={endless} onLaunch={launch} />
      <TopBar title="Star chart">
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
