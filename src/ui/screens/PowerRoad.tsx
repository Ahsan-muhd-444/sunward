import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { IconId } from '@/content/icons';
import { FAMILY_COLORS, FUSIONS, MAX_RANK, OPENS, POWER_ORDER, POWERS, readCard } from '@/content/powers';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { WEAPON_ORDER, WEAPONS } from '@/content/weapons';
import { app } from '@/game/app';
import { device } from '@/game/input';
import { profile, type Profile } from '@/game/profile';
import {
  obstacle,
  openFor,
  ranksOf,
  replaced,
  STATIONS,
  stations,
  swapCard,
  wholeRoad,
  type Obstacle,
  type Station,
} from '@/game/road';
import { useStore } from '@/game/store';
import { MAX_POWERS } from '@/sim/cards';
import type { Card, PowerId, SectorId, ShipId, WeaponId } from '@/sim/types';
import { Icon } from '../common/Icon';
import { More } from '../common/More';
import { picture } from '../common/pictures';
import { sfx } from '../common/sfx';
import { CHARTS, curve, type Point } from './charts';
import s from './PowerRoad.module.css';

interface Place {
  sector: SectorId;
  index: number;
}

/** What the box below the road explains. */
interface Note {
  title: string;
  text: string;
  /** What to do, or why it is not possible. */
  more?: string;
  icon?: IconId;
  look?: keyof typeof FAMILY_COLORS;
}

const START: Note = {
  title: 'Three gates in every level',
  text: 'What you take there stays on your plane for all levels after it. You can swap it here.',
};

const hex = (look: keyof typeof FAMILY_COLORS): string => `#${FAMILY_COLORS[look].toString(16).padStart(6, '0')}`;
const tint = (look: keyof typeof FAMILY_COLORS): CSSProperties => ({ '--tint': hex(look) }) as CSSProperties;

/** The level that has to be won before a weapon or a power can be used. */
const opener = (id: WeaponId | PowerId): SectorId | undefined =>
  SECTOR_ORDER.find((sector) => {
    const { weapons, powers } = OPENS[sector];
    return ([...weapons, ...powers] as string[]).includes(id);
  });

const cleared = (p: Profile, id: SectorId): '' | undefined => (p.sectors[id]?.cleared ? '' : undefined);

/** What a weapon becomes together with the right power. */
const melts = (id: WeaponId): string =>
  `With ${POWERS[FUSIONS[id].partner].name} it can melt into ${FUSIONS[id].name}.`;

const weaponNote = (id: WeaponId, open: boolean): Note => ({
  title: WEAPONS[id].name,
  text: WEAPONS[id].text,
  more: open ? melts(id) : `Win ${SECTORS[opener(id)!].name} to open it.`,
  icon: id,
});

const cardNote = (card: Card, rank: number, more: string): Note => ({
  ...readCard(card, rank),
  title: readCard(card, rank).name,
  more,
});

const Pips = ({ rank }: { rank: number }) => (
  <span className={s.pips}>
    {Array.from({ length: rank }, (_, i) => (
      <i key={i} />
    ))}
  </span>
);

// ------------------------------------------------------------------ first weapon

const Weapons = ({ p, ship, onShow }: { p: Profile; ship: ShipId; onShow: (note: Note) => void }) => {
  const chosen = p.weapons[ship];
  const open = openFor(p).weapons;
  return (
    <section>
      <h3>First weapon</h3>
      <div className={s.weapons} role="radiogroup" aria-label="First weapon">
        {WEAPON_ORDER.map((id) => {
          const locked = !open.includes(id);
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={id === chosen}
              aria-label={locked ? `${WEAPONS[id].name}, locked` : WEAPONS[id].name}
              data-locked={locked ? '' : undefined}
              onPointerEnter={(e) => {
                if (e.pointerType !== 'mouse') return;
                sfx('hover');
                onShow(weaponNote(id, !locked));
              }}
              onFocus={() => onShow(weaponNote(id, !locked))}
              onClick={() => {
                onShow(weaponNote(id, !locked));
                if (id === chosen) return;
                sfx(locked ? 'error' : 'click');
                if (locked) return;
                profile.set({ weapons: { ...p.weapons, [ship]: id } });
                app.dress();
              }}
            >
              <Icon id={id} size="1.8rem" />
              {locked && <Icon id="lock" size="0.95rem" />}
            </button>
          );
        })}
      </div>
    </section>
  );
};

// ------------------------------------------------------------------ road

/**
 * The road is a wave through all levels of a chart, with a hill for one level and a valley for the next one.
 * Three stations lead over each hill and through each valley, and the planet lies below or above them.
 */
const ACROSS = CHARTS.sun.length * STATIONS;
const STEPS = 3;
const WAVE = [1, 0, 1, 2, 3, 2];
const spot = (n: number): Point => ({ x: n + 0.5, y: WAVE[n % WAVE.length]! });

const at = ({ x, y }: Point): CSSProperties => ({ left: `${(x / ACROSS) * 100}%`, top: `${(y / STEPS) * 100}%` });

/** The pieces of the road. One leads to each station, and the last one leads on. Every step is 100 units wide. */
const ROAD = curve(
  [{ x: -1.4, y: 1.5 }, ...Array.from({ length: ACROSS }, (_, n) => spot(n)), { x: ACROSS + 0.9, y: 1.7 }].map(
    ({ x, y }) => ({ x: x * 100, y: y * 100 }),
  ),
);

const CHAPTERS = [
  { id: 'sun', name: 'Around the sun', from: '#a9e3e6', middle: '#ffd98a', to: '#f2542d' },
  { id: 'hole', name: 'Beyond the sun', from: '#ffb25c', middle: '#a9e3e6', to: '#ffd98a' },
] as const;

const Road = ({ p, fresh, onShow }: { p: Profile; fresh: readonly string[]; onShow: (note: Note) => void }) => {
  const touch = useStore(device, (d) => d.current === 'touch');
  const all = stations(p);
  const note = ({ sector, card, rank }: Station): Note => {
    const { name } = SECTORS[sector];
    if (!card) return { title: name, text: `Win ${name} to keep the powers that you find there.` };
    const ranks = card.kind === 'power' ? card.ranks : 0;
    return cardNote(card, rank - ranks, `From ${name}. ${touch ? 'Tap' : 'Press'} to swap it.`);
  };
  return CHAPTERS.map(({ id: chart, name, from, middle, to }) => {
    const levels = CHARTS[chart];
    const own = all.filter((x) => levels.includes(x.sector));
    const done = own.filter((x) => x.card).length;
    return (
      <section key={chart} className={s.chapter}>
        <h3>{name}</h3>
        <div className={s.wave}>
          <svg viewBox={`0 0 ${ACROSS * 100} ${STEPS * 100}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient
                id={`road-${chart}`}
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2={ACROSS * 100}
                y1="0"
                y2="0"
              >
                <stop offset="0" stopColor={from} />
                <stop offset=".5" stopColor={middle} />
                <stop offset="1" stopColor={to} />
              </linearGradient>
            </defs>
            <path d={ROAD.join('')} className={s.ahead} />
            {done > 0 && (
              <path
                d={ROAD.slice(0, done === ACROSS ? undefined : done).join('')}
                stroke={`url(#road-${chart})`}
                className={s.done}
              />
            )}
          </svg>
          {levels.map((id, i) => {
            const { x } = spot(i * STATIONS + 1);
            const valley = i % 2 === 1;
            const place = picture(`sectors/${id}`);
            return (
              <Fragment key={id}>
                <i className={s.planet} style={at({ x, y: valley ? 1.15 : 1.85 })} data-done={cleared(p, id)}>
                  {place && <img src={place} alt="" draggable={false} />}
                </i>
                <span className={s.level} style={at({ x, y: valley ? 0.25 : 2.75 })} data-done={cleared(p, id)}>
                  {SECTORS[id].name}
                </span>
              </Fragment>
            );
          })}
          {own.map((stop, n) => {
            const { sector, index, card, rank } = stop;
            const sign = card && readCard(card, 0);
            const id = `${sector} ${index}`;
            return (
              <button
                key={id}
                type="button"
                data-station={id}
                className={s.station}
                style={{ ...at(spot(n)), ...(sign && tint(sign.look)) }}
                data-ahead={card ? undefined : ''}
                aria-label={
                  sign ? `${sign.name}, from ${SECTORS[sector].name}. Swap it` : `${SECTORS[sector].name}, not won yet`
                }
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  sfx('hover');
                  onShow(note(stop));
                }}
                onFocus={() => onShow(note(stop))}
                onClick={() => {
                  onShow(note(stop));
                  sfx(card ? 'click' : 'tick');
                  if (card) app.state.set({ station: { sector, index } });
                }}
              >
                {sign && <Icon id={sign.icon} size="1.65rem" />}
                {rank > 0 && <Pips rank={rank} />}
                {fresh.includes(id) && <i className={s.flash} />}
              </button>
            );
          })}
        </div>
      </section>
    );
  });
};

// ------------------------------------------------------------------ choice for one station

const reason = (p: Profile, why: Obstacle, card: Card): string => {
  if (why === 'same') return 'This is what you have there now.';
  if (why === 'locked') return `Win ${SECTORS[opener(card.id as PowerId) ?? 'rime'].name} to open it.`;
  if (why === 'full') return 'You already have all three ranks.';
  if (why === 'crowded') return `A plane carries ${MAX_POWERS} different powers. Swap out one of those first.`;
  if (why === 'partner' && card.kind === 'fusion')
    return `First you need ${POWERS[FUSIONS[card.id].partner].name} on your road.`;
  if (why === 'fused') return 'Only one weapon can be melted.';
  const sun = wholeRoad(p).find((c) => c.kind === 'power' && POWERS[c.id].family === 'sun' && c.id !== 'overcharge');
  return `The Nova key has room for one power, and ${sun ? readCard(sun, 0).name : 'another one'} is there.`;
};

const Options = ({
  p,
  ship,
  at,
  onShow,
  onTake,
}: {
  p: Profile;
  ship: ShipId;
  at: Place;
  onShow: (note: Note) => void;
  onTake: (card: Card) => void;
}) => {
  const kind = useStore(device, (d) => d.current);
  const list = useRef<HTMLDivElement>(null);
  /** A finger cannot point without pressing. So its first tap only shows what a power does. */
  const [seen, setSeen] = useState<string | null>(null);
  const before = useRef<string | null>(null);
  const station = stations(p).find((x) => x.sector === at.sector && x.index === at.index);
  const here = station?.card;
  const luck = here?.kind === 'power' ? here.ranks : 1;
  const rest = wholeRoad(p).filter((c) => c !== here);
  const cards: Card[] = [
    { kind: 'fusion', id: p.weapons[ship] },
    ...POWER_ORDER.map((id): Card => ({ kind: 'power', id, ranks: 1 })),
  ];

  // Keys and gamepads go on where they have been.
  useEffect(() => {
    if (here) onShow(cardNote(here, station.rank - luck, 'This is what you have there now.'));
    if (kind === 'keys' || kind === 'pad') list.current?.querySelector<HTMLElement>('[data-now]')?.focus();
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section>
      <h3>
        {here ? readCard(here, 0).name : 'Power'}, {SECTORS[at.sector].name}
        <button
          type="button"
          className={s.cancel}
          onClick={() => {
            sfx('back');
            app.state.set({ station: null });
          }}
        >
          Keep it
        </button>
      </h3>
      <div ref={list} className={s.options}>
        {cards.map((card) => {
          const why = obstacle(p, at.sector, at.index, card);
          const had = card.kind === 'power' ? ranksOf(rest, card.id) : 0;
          const sign = readCard(card, 0);
          const id = `${card.kind} ${card.id}`;
          const now = why === 'same';
          const places = why ? 1 : replaced(p, at.sector, at.index, card);
          const all = places > 1 && here ? ` It replaces ${readCard(here, 0).name} at all ${places} stations.` : '';
          const take = `${kind === 'touch' ? 'Tap it again to take it.' : 'Press to take it.'}${all}`;
          // What the plane has when the card is there. With several places that is more than one rank.
          const road = why ? null : swapCard(p, at.sector, at.index, card);
          const rank = card.kind === 'power' && road ? ranksOf(wholeRoad({ ...p, road }), card.id) : had + luck;
          const text = cardNote(card, Math.min(MAX_RANK, rank) - 1, why ? reason(p, why, card) : take);
          const show = (): void => {
            onShow(text);
            setSeen(id);
          };
          return (
            <button
              key={id}
              type="button"
              className={s.option}
              style={tint(sign.look)}
              data-now={now ? '' : undefined}
              data-off={why && !now ? '' : undefined}
              aria-label={`${sign.name}${why ? `. ${reason(p, why, card)}` : ''}`}
              onPointerEnter={(e) => {
                if (e.pointerType !== 'mouse') return;
                sfx('hover');
                show();
              }}
              onPointerDown={() => (before.current = seen)}
              onFocus={show}
              onClick={() => {
                show();
                if (why) sfx(now ? 'tick' : 'error');
                else if (kind === 'touch' && before.current !== id) sfx('tick');
                else onTake(card);
              }}
            >
              <Icon id={why === 'locked' ? 'lock' : sign.icon} size={why === 'locked' ? '1.3rem' : '1.75rem'} />
              {why !== 'locked' && had > 0 && <Pips rank={had} />}
            </button>
          );
        })}
      </div>
    </section>
  );
};

/** `at` is the station that is being changed. */
export const RoadPage = ({ p, ship, at }: { p: Profile; ship: ShipId; at: Place | null }) => {
  const [note, setNote] = useState<Note>(START);
  /** The stations that have just changed. */
  const [fresh, setFresh] = useState<readonly string[]>([]);
  const kind = useStore(device, (d) => d.current);
  const page = useRef<HTMLDivElement>(null);
  const from = useRef<string | null>(null);

  // Keys and gamepads go on at the station that they came from.
  useEffect(() => {
    if (at) from.current = `${at.sector} ${at.index}`;
    else if (from.current && (kind === 'keys' || kind === 'pad'))
      page.current?.querySelector<HTMLElement>(`[data-station="${from.current}"]`)?.focus();
    // Only when the choice opens or closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  const take = (card: Card): void => {
    if (!at) return;
    const road = swapCard(p, at.sector, at.index, card);
    if (!road) return;
    const before = stations(p);
    const now = stations({ ...p, road });
    setFresh(now.filter((x, i) => x.card !== before[i]!.card).map((x) => `${x.sector} ${x.index}`));
    const rank = card.kind === 'power' ? ranksOf(wholeRoad({ ...p, road }), card.id) : 1;
    setNote(cardNote(card, Math.min(MAX_RANK, rank) - 1, 'It is on your plane now.'));
    sfx('buy');
    profile.set({ road });
    app.dress();
    app.state.set({ station: null });
  };

  return (
    <div ref={page} className={s.page}>
      <div className={s.first} data-away={at ? '' : undefined}>
        <Weapons p={p} ship={ship} onShow={setNote} />
      </div>
      {at ? (
        <Options key={`${at.sector} ${at.index}`} p={p} ship={ship} at={at} onShow={setNote} onTake={take} />
      ) : (
        <Road p={p} fresh={fresh} onShow={setNote} />
      )}
      <div className={s.shelf}>
        <More />
        <div className={s.note} style={note.look && tint(note.look)}>
          {note.icon && <Icon id={note.icon} size="2.6rem" />}
          <div>
            <h2>{note.title}</h2>
            <p>{note.text}</p>
            {note.more && <p>{note.more}</p>}
          </div>
        </div>
      </div>
    </div>
  );
};

/** Everything the plane has picked up on its way, and the place to change it. */
export const PowerRoad = ({ ship }: { ship: ShipId }) => {
  const p = useStore(profile, (x) => x);
  const at = useStore(app.state, (a) => a.station);
  return <RoadPage p={p} ship={ship} at={at} />;
};
