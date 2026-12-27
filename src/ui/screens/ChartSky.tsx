import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as Pull,
  type ReactNode,
  type RefObject,
} from 'react';
import { SECTORS } from '@/content/sectors';
import { app } from '@/game/app';
import { endlessOpen, nextSector, sectorOpen, type Profile } from '@/game/profile';
import type { SectorId } from '@/sim/types';
import { Icon } from '../common/Icon';
import { picture } from '../common/pictures';
import { sfx } from '../common/sfx';
import {
  brokenShell,
  chartOf,
  CHARTS,
  EDGE,
  goal,
  H,
  HOLE,
  LIGHT,
  line,
  orbitOf,
  RAYS,
  STOPS,
  SUN,
  waits,
  W,
  WAYS,
  type ChartId,
  type Point,
} from './charts';
import s from './ChartSky.module.css';

/** The comet that flies through all sectors stands for endless mode. */
const COMET: Point = { x: 772, y: 50 };

const at = (p: Point): CSSProperties => ({ left: `${(p.x / W) * 100}%`, top: `${(p.y / H) * 100}%` });

/** What the player saw the last time. News wait a moment, so that they happen in front of the player's eyes. */
const seen: { chart?: ChartId; sun?: number; hole?: number } = {};

const useNews = <K extends keyof typeof seen>(
  key: K,
  now: NonNullable<(typeof seen)[K]>,
  delay: number,
  sound?: () => void,
): NonNullable<(typeof seen)[K]> => {
  const [shown, setShown] = useState(() => (seen[key] as typeof now | undefined) ?? now);
  const opened = useRef(false);
  useEffect(() => {
    seen[key] = now;
    const wait = opened.current ? 0 : delay;
    opened.current = true;
    if (shown === now) return undefined;
    const id = setTimeout(() => {
      setShown(now);
      sound?.();
    }, wait);
    return () => clearTimeout(id);
  }, [key, now, shown, delay, sound]);
  return shown;
};

const crack = (): void => sfx('shieldBreak', 0.8);
const breathe = (): void => sfx('sunray', 0.6);

const Pictures = ({ names, shown }: { names: string[]; shown: number }) =>
  names.map((name, n) => {
    const src = picture(name);
    return src && <img key={name} src={src} alt="" data-on={n === shown ? '' : undefined} draggable={false} />;
  });

/** The sun. For every sector around it that is cleared, a part of the black shell is gone. */
const Sun = ({ free }: { free: number }) => {
  const shown = useNews('sun', free, 900, crack);
  return (
    <div className={s.sun} style={{ '--free': shown } as CSSProperties}>
      <i className={s.glow} />
      <Pictures names={[0, 1, 2, 3, 4, 5].map((n) => `sun/${n}`)} shown={shown} />
    </div>
  );
};

/** The hole at the end of the way: hungry, and after the last flight still. */
const Hole = ({ still }: { still: boolean }) => {
  const shown = useNews('hole', still ? 1 : 0, 900, breathe);
  return (
    <div className={s.hole}>
      <Pictures names={['hole/0', 'hole/1']} shown={shown} />
    </div>
  );
};

/** Orbits around the sun, and light that bends into the hole. */
const Lines = ({ p, lit }: { p: Profile; lit: SectorId | 'comet' }) => (
  <>
    <svg className={s.near} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="toSun" gradientUnits="userSpaceOnUse" x1="0" x2={W} y1="0" y2="0">
          <stop offset="0" stopColor="#a9e3e6" />
          <stop offset=".45" stopColor="#ffd98a" />
          <stop offset="1" stopColor="#f2542d" />
        </linearGradient>
        {/* The orbits fade out where the other chart begins. */}
        {[
          ['orbit', '#b5e8ea', 0.2],
          ['orbitOn', '#ffd98a', 0.6],
        ].map(([id, color, alpha]) => (
          <linearGradient key={id} id={id as string} gradientUnits="userSpaceOnUse" x1={W} x2={W + 460} y1="0" y2="0">
            <stop offset="0" stopColor={color as string} stopOpacity={alpha} />
            <stop offset="1" stopColor={color as string} stopOpacity="0" />
          </linearGradient>
        ))}
      </defs>
      {CHARTS.sun.map((id) => (
        <circle
          key={id}
          cx={SUN.x}
          cy={SUN.y}
          r={orbitOf(id)}
          className={s.orbit}
          data-on={id === lit ? '' : undefined}
        />
      ))}
      <path
        d={`M${W} 128C1330 24 1040 4 ${COMET.x} ${COMET.y}C560 86 320 40 40 -70`}
        className={s.cometPath}
        data-on={lit === 'comet' ? '' : undefined}
      />
      <Way p={p} chart="sun" />
    </svg>
    <svg className={s.far} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="toHole" gradientUnits="userSpaceOnUse" x1="200" x2={W} y1="0" y2="0">
          <stop offset="0" stopColor="#ffb25c" />
          <stop offset=".3" stopColor="#ffe3a6" />
          <stop offset=".75" stopColor="#a9e3e6" />
          <stop offset="1" stopColor="#ffd98a" />
        </linearGradient>
        {[
          ['light', '#b5e8ea', 0.16],
          ['lightOn', '#ffd98a', 0.75],
        ].map(([id, color, alpha]) => (
          <radialGradient key={id} id={id as string} gradientUnits="userSpaceOnUse" cx={HOLE.x} cy={HOLE.y} r="1600">
            <stop offset=".06" stopColor="#ffd98a" stopOpacity="0.9" />
            <stop offset=".22" stopColor={color as string} stopOpacity={0.3 + (alpha as number) / 2} />
            <stop offset=".8" stopColor={color as string} stopOpacity={alpha} />
            <stop offset="1" stopColor={color as string} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      {LIGHT.map((points) => (
        <path key={points[0]!.y} d={line(points)} className={s.light} />
      ))}
      {CHARTS.hole.map((id) => (
        <path key={id} d={line(RAYS[id]!)} className={s.light} data-on={id === lit ? '' : undefined} />
      ))}
      <Way p={p} chart="hole" />
    </svg>
  </>
);

const Way = ({ p, chart }: { p: Profile; chart: ChartId }) =>
  WAYS[chart].map((d, i) => {
    const id = CHARTS[chart][i];
    const flown = id ? sectorOpen(p, id) : chart === 'sun' ? p.finished : p.starsBack;
    return <path key={d} d={d} className={flown ? s.flown : s.ahead} data-chart={chart} />;
  });

/** Ticks of the scale around a picture. */
const TICKS = 50;

/** One tenth of the scale is lit for every step of danger, from the bottom upwards. */
const Danger = ({ level }: { level: number }) => (
  <svg className={s.danger} viewBox="0 0 100 100" aria-hidden="true">
    <circle
      cx="50"
      cy="50"
      r="48.1"
      pathLength={TICKS}
      strokeDasharray={`${'0.38 0.62 '.repeat((level * TICKS) / 10)}0 ${TICKS * 2}`}
      transform="rotate(89 50 50)"
    />
  </svg>
);

interface StopProps {
  p: Profile;
  id: SectorId;
  on: boolean;
  onLaunch: () => void;
}

/** A planet on the way: its picture in a telescope, its name and the best rank. */
const Stop = ({ p, id, on, onLaunch }: StopProps) => {
  const def = SECTORS[id];
  const open = sectorOpen(p, id);
  const record = p.sectors[id];
  const src = picture(`sectors/${id}`);
  return (
    <button
      type="button"
      className={s.stop}
      style={at(STOPS[id])}
      data-on={on ? '' : undefined}
      data-locked={open ? undefined : ''}
      data-first={on ? '' : undefined}
      data-edge={id === EDGE[chartOf(id)] ? '' : undefined}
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
        {src && <img src={src} alt="" draggable={false} />}
        {!open && <Icon id="lock" size="1.9rem" className={s.lock} />}
        <Danger level={def.index} />
      </span>
      <span className={s.label}>{def.name}</span>
      {record?.cleared ? (
        <span className={s.rank} data-rank={record.rank}>
          {record.rank}
        </span>
      ) : (
        id === nextSector(p) && <span className={s.here}>You are here</span>
      )}
    </button>
  );
};

const Comet = ({ p, on, onChoose, onLaunch }: Omit<StopProps, 'id'> & { onChoose: () => void }) => {
  const open = endlessOpen(p);
  return (
    <button
      type="button"
      className={`${s.stop} ${s.comet}`}
      style={at(COMET)}
      data-on={on ? '' : undefined}
      data-locked={open ? undefined : ''}
      data-first={on ? '' : undefined}
      aria-pressed={on}
      aria-label={open ? 'Endless' : 'Endless, locked'}
      onFocus={() => {
        if (!on) sfx('hover', 1.2);
        onChoose();
      }}
      onClick={onChoose}
      onDoubleClick={() => open && onLaunch()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && on && open) {
          e.preventDefault();
          onLaunch();
        }
      }}
    >
      <i className={s.head} />
      <span className={s.label}>Endless</span>
      {!open && <Icon id="lock" size="1rem" className={s.lock} />}
    </button>
  );
};

/**
 * Leads to the other chart, and stands on the sun, which both have in common. Whoever walks over it with the arrow keys
 * comes to the planet on the other side, and does not have to press anything.
 */
const Door = ({
  p,
  to,
  children,
  onOpen,
}: {
  p: Profile;
  to: ChartId;
  children: ReactNode;
  onOpen: (to: SectorId) => void;
}) => (
  <button
    type="button"
    className={s.door}
    data-to={to}
    data-waits={waits(p, to) ? '' : undefined}
    // A mouse button that goes down is not a step with the arrow keys.
    onMouseDown={(e) => e.preventDefault()}
    onPointerEnter={(e) => e.pointerType === 'mouse' && sfx('hover')}
    onFocus={(e) => {
      const from = e.relatedTarget;
      if (from instanceof HTMLElement && from.dataset.edge !== undefined) onOpen(EDGE[to]);
    }}
    onClick={() => onOpen(goal(p, to))}
  >
    <span>{children}</span>
    <Icon id={to === 'hole' ? 'next' : 'back'} />
  </button>
);

/** How far a finger has to go until it pulls the chart instead of pressing something, in pixels. */
const GRIP = 8;

/** The charts follow a finger or the mouse. A pull that goes far or fast enough turns to the other chart. */
const usePull = (sky: RefObject<HTMLDivElement | null>, shown: ChartId, turn: (to: ChartId) => void) => {
  const hold = useRef<{ x: number; y: number; at: number; pulls: boolean } | null>(null);
  const end = (e: Pull): void => {
    const from = hold.current;
    hold.current = null;
    const el = sky.current;
    if (!from?.pulls || !el) return;
    delete el.dataset.pulled;
    el.style.removeProperty('--pull');
    const way = (e.clientX - from.x) * (shown === 'sun' ? -1 : 1);
    const speed = way / Math.max(1, e.timeStamp - from.at);
    if (e.type === 'pointerup' && (way > innerWidth * 0.18 || (way > 30 && speed > 0.45)))
      turn(shown === 'sun' ? 'hole' : 'sun');
  };
  return {
    onPointerDown: (e: Pull): void => {
      if (e.isPrimary && e.button === 0) hold.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, pulls: false };
    },
    onPointerMove: (e: Pull): void => {
      const from = hold.current;
      const el = sky.current;
      if (!from || !el || !e.isPrimary) return;
      const dx = e.clientX - from.x;
      if (!from.pulls) {
        if (Math.abs(dx) < GRIP || Math.abs(dx) < Math.abs(e.clientY - from.y)) return;
        from.pulls = true;
        el.dataset.pulled = '';
        el.setPointerCapture(e.pointerId);
      }
      // There is nothing on the outer side of the charts, so they hardly give way.
      const free = shown === 'sun' ? dx < 0 : dx > 0;
      el.style.setProperty('--pull', `${free ? dx : dx * 0.12}px`);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
};

/**
 * The sky of the star chart. The way runs from left to right: from the cold edge to the sun, and on the second chart
 * from the sun to the black hole.
 */
export const ChartSky = ({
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
  const sky = useRef<HTMLDivElement>(null);
  const chart: ChartId = endless ? 'sun' : chartOf(sector);
  const view = useNews('chart', chart, 700, () => sfx('dash', 0.6));
  const open = (id: SectorId): void => app.choose(id);
  const pull = usePull(sky, chart, (to) => open(goal(p, to)));

  // The planet that is chosen on the other side gets the focus, because everything on this side is out of reach.
  const turned = useRef(chart);
  useEffect(() => {
    if (turned.current === chart) return;
    turned.current = chart;
    sky.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  }, [chart]);

  const stops = (of: ChartId): ReactNode =>
    CHARTS[of].map((id) => <Stop key={id} p={p} id={id} on={!endless && id === sector} onLaunch={onLaunch} />);
  return (
    <div ref={sky} className={s.sky} data-view={view} {...pull}>
      <Lines p={p} lit={endless ? 'comet' : sector} />
      <Hole still={p.starsBack} />
      <Sun free={brokenShell(p)} />
      <div className={s.near} inert={chart !== 'sun'} aria-hidden={chart !== 'sun'}>
        {stops('sun')}
        <Comet p={p} on={endless} onChoose={() => app.choose(sector, true)} onLaunch={onLaunch} />
        <Door p={p} to="hole" onOpen={open}>
          Beyond the sun
        </Door>
      </div>
      <div className={s.far} inert={chart !== 'hole'} aria-hidden={chart !== 'hole'}>
        <Door p={p} to="sun" onOpen={open}>
          Around the sun
        </Door>
        {stops('hole')}
      </div>
    </div>
  );
};
