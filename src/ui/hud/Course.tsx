import { hud, live } from '@/game/hud';
import { useStore } from '@/game/store';
import s from './Course.module.css';
import { Dial, type Arc } from './Dial';

// The lower rim of a huge sun above the screen. The boss bar and the waves sit on it.
const W = 760;
const H = 74;
const R = 1300;
const MID = 62;
/** Degrees to the left and right of the lowest point. */
const REACH = 13.2;
const DOWN = 270;

const Rim = ({ arcs }: { arcs: readonly Arc[] }) => <Dial arcs={arcs} width={W} height={H} x={W / 2} y={MID - R} />;

const HEALTH: readonly Arc[] = [
  {
    r: R,
    from: DOWN - REACH,
    to: DOWN + REACH,
    width: 11,
    track: true,
    paint: '#ffd9c9',
    alpha: 0.75,
    read: () => live.bossTrail,
  },
  {
    r: R,
    from: DOWN - REACH,
    to: DOWN + REACH,
    width: 11,
    paint: {
      line: [70, 0, W - 70, 0],
      stops: [
        [0, '#ff2446'],
        [1, '#ff7a45'],
      ],
    },
    read: () => live.bossHp,
  },
];

/** One mark for each wave, and a sun for the boss at the end. */
const Waves = ({ wave, waves }: { wave: number; waves: number }) => {
  const step = (REACH * 1.24) / waves;
  const start = DOWN - (step * waves) / 2;
  const arcs = Array.from({ length: waves }, (_, i): Arc[] => {
    const now = i + 1 === wave;
    const place = { r: R, from: start + step * i + 0.12, to: start + step * (i + 1) - 0.12 };
    return [
      // A dark rim keeps the marks visible in front of the sun.
      { ...place, width: now ? 11 : 8.5, paint: 'rgb(4 13 16 / 0.42)' },
      { ...place, width: now ? 7 : 4.5, paint: now ? '#fff0cf' : i + 1 < wave ? '--sun-2' : 'rgb(242 230 206 / 0.4)' },
    ];
  }).flat();
  const a = ((start + step * waves + 0.75 - DOWN) * Math.PI) / 180;
  return (
    <>
      <Rim arcs={arcs} />
      <i
        className={s.goal}
        data-on={wave >= waves ? '' : undefined}
        style={{
          left: `${(50 + (Math.sin(a) * R * 100) / W).toFixed(2)}%`,
          top: `${((MID - R + Math.cos(a) * R) / 20).toFixed(2)}em`,
        }}
      />
    </>
  );
};

/** Top middle: how far the flight has come, or how much of the boss is left. */
export const Course = () => {
  const boss = useStore(hud, (h) => h.boss);
  const entrance = useStore(hud, (h) => h.bossEntrance);
  const wave = useStore(hud, (h) => h.wave);
  const waves = useStore(hud, (h) => h.waves);
  const endless = useStore(hud, (h) => h.endless);
  return (
    <section className={s.course}>
      {boss && !entrance ? (
        <div className={s.boss} key={boss.id}>
          <Rim arcs={HEALTH} />
          <div className={s.name}>
            {boss.name}
            <span className={s.phases}>
              {Array.from({ length: boss.phases }, (_, i) => (
                <i key={i} data-on={i + 1 >= boss.phase ? '' : undefined} />
              ))}
            </span>
          </div>
        </div>
      ) : endless ? (
        wave > 0 && (
          <div className={s.count} key={wave}>
            Wave {wave}
          </div>
        )
      ) : (
        waves > 0 && <Waves wave={wave} waves={waves} />
      )}
    </section>
  );
};
