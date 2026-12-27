import { DIFFICULTIES } from '@/content/enemies';
import { SECTORS } from '@/content/sectors';
import { SHIPS } from '@/content/ships';
import { ACHIEVEMENTS, type AchievementDef } from '@/game/achievements';
import { app } from '@/game/app';
import { profile, type ScoreEntry } from '@/game/profile';
import { useStore } from '@/game/store';
import { Button } from '../common/Button';
import { day, duration, thousands } from '../common/format';
import { Icon } from '../common/Icon';
import { More } from '../common/More';
import { picture } from '../common/pictures';
import { TopBar } from '../common/TopBar';
import { useMore } from '../common/useMore';
import s from './Records.module.css';

const Scores = ({ list }: { list: readonly ScoreEntry[] }) => {
  if (list.length === 0) {
    return (
      <div className={s.empty}>
        <p>Your ten best flights will be listed here.</p>
        <Button tone="go" onPick={() => app.openMap()}>
          Fly the first one
        </Button>
      </div>
    );
  }
  return (
    <ol className={s.scores}>
      {list.map((e, i) => (
        <li key={`${e.at}-${i}`}>
          <span className={s.place}>{i + 1}</span>
          <b>{thousands(e.score)}</b>
          <span className={s.where}>
            {e.mode === 'endless' ? `Endless, wave ${e.wave}` : SECTORS[e.sector].name}
            <small>
              {SHIPS[e.ship].name}, {DIFFICULTIES[e.difficulty].name}, {day(e.at)}
            </small>
          </span>
          <span className={s.letter}>{e.rank}</span>
        </li>
      ))}
    </ol>
  );
};

/** The levels show the place itself, everything else has a sign. */
const Sign = ({ id, icon }: AchievementDef) => {
  const place = picture(`sectors/${id}`);
  return <i>{place ? <img src={place} alt="" draggable={false} /> : <Icon id={icon} size="1.7rem" />}</i>;
};

export const Records = () => {
  const p = useStore(profile, (x) => x);
  const { totals } = p;
  const got = ACHIEVEMENTS.filter((a) => p.achievements[a.id] !== undefined).length;
  const facts: [string, string][] = [
    ['Flights', thousands(totals.runs)],
    ['Time flown', duration(totals.time)],
    ['Ships lost', thousands(totals.deaths)],
    ['Salvage earned', thousands(totals.salvage)],
    ['Enemies destroyed', thousands(totals.kills)],
    ['Bosses beaten', thousands(totals.bosses)],
    ['Rocks broken', thousands(totals.rocks)],
    ['Near misses', thousands(totals.grazes)],
  ];
  const list = useMore<HTMLDivElement>();
  return (
    <main className={s.screen} data-layer="">
      <TopBar title="Records" />
      <div ref={list} className={s.columns}>
        <section>
          <h2>Best flights</h2>
          <Scores list={p.scores} />
        </section>
        <section>
          <h2>All flights</h2>
          <dl className={s.facts}>
            {facts.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2>
            Achievements{' '}
            <small>{got === 0 ? `${ACHIEVEMENTS.length} to find` : `${got} of ${ACHIEVEMENTS.length}`}</small>
          </h2>
          <ul className={s.awards}>
            {ACHIEVEMENTS.map((a) => {
              const at = p.achievements[a.id];
              return (
                <li key={a.id} data-on={at !== undefined ? '' : undefined}>
                  <Sign {...a} />
                  <div>
                    <b>{a.name}</b>
                    <span>{a.text}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <More />
    </main>
  );
};
