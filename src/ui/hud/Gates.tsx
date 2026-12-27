import { useRef, type CSSProperties } from 'react';
import { FAMILY_COLORS, MAX_RANK } from '@/content/powers';
import { app } from '@/game/app';
import { hud, type GateCard, type Offer } from '@/game/hud';
import { device } from '@/game/input';
import { gateOfKey, settings } from '@/game/settings';
import { findGates, placeCards, type CardSpot } from '@/game/spot';
import { useStore } from '@/game/store';
import { GATE_R, GATE_X } from '@/sim/gates';
import { Key } from '../common/controls';
import { useFrame } from '../common/useFrame';
import s from './Gates.module.css';

const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
const KINDS = { fusion: 'Fusion', gift: 'Gift' } as const;
const GATES = [1, 2, 3] as const;

const Ranks = ({ had, rank }: { had: number; rank: number }) => (
  <span className={s.ranks} aria-label={`Rank ${rank} of ${MAX_RANK}`}>
    {Array.from({ length: MAX_RANK }, (_, i) => (
      <i key={i} data-had={i < had ? '' : undefined} data-more={i >= had && i < rank ? '' : undefined} />
    ))}
  </span>
);

const Plate = ({ card, keyName }: { card: GateCard; keyName: string | null }) => (
  <>
    <div className={s.plate}>
      <strong>{card.name}</strong>
      {card.look === 'fusion' || card.look === 'gift' ? (
        <span className={s.kind}>{KINDS[card.look]}</span>
      ) : (
        <Ranks had={card.had} rank={card.rank} />
      )}
      <p>{card.text}</p>
    </div>
    {keyName && (
      <span className={s.key}>
        <Key>{keyName}</Key>
      </span>
    )}
  </>
);

const Cards = ({ offer }: { offer: Offer }) => {
  const row = useRef<HTMLDivElement>(null);
  const spots = useRef<CardSpot[]>(GATE_X.map(() => ({ left: 0, top: 0, gateX: 0, gateY: 0 })));
  const room = useRef<HTMLElement>(null);
  const size = useRef({ width: 0, height: 0, em: 0, window: '', room: { left: 0, right: 0, top: 0 } });
  const kind = useStore(device, (d) => d.current);
  const keys = useStore(settings, (x) => x.keys);

  useFrame(() => {
    const world = app.session?.world;
    const el = row.current;
    if (!el || !world || !app.engine) return;
    const { camera, width, height } = app.engine.stage;
    const gates = world.offer;
    if (!gates) return;
    const now = size.current;
    const cards = el.children as HTMLCollectionOf<HTMLElement>;
    const window = `${width} ${height}`;
    if (now.window !== window && room.current) {
      now.window = window;
      now.room = room.current.getBoundingClientRect();
      now.width = cards[0]!.offsetWidth;
      now.height = Math.max(...GATE_X.map((_, i) => cards[i]!.offsetHeight));
      now.em = Number.parseFloat(getComputedStyle(el).fontSize);
    }
    // They stay where the gates will stop, so that nobody has to read moving words.
    findGates(spots.current, camera, Math.max(gates.z, gates.stop), width, height);
    placeCards(spots.current, now, now.em, now.room);
    const p = world.player;
    spots.current.forEach((spot, i) => {
      const card = cards[i]!;
      const line = cards[i + GATE_X.length]!;
      const foot = spot.top + now.height;
      const x = spot.left + now.width / 2;
      card.style.transform = `translate3d(${spot.left.toFixed(1)}px, ${(foot - card.offsetHeight).toFixed(1)}px, 0)`;
      const across = spot.gateX - x;
      const down = Math.max(0, spot.gateY - foot);
      const turn = Math.atan2(-across, down);
      const long = Math.hypot(across, down) / now.em;
      line.style.transform = `translate3d(${x.toFixed(1)}px, ${foot.toFixed(1)}px, 0) rotate(${turn.toFixed(4)}rad) scaleY(${long.toFixed(3)})`;
      card.toggleAttribute('data-near', Math.abs(p.x - GATE_X[i]!) < GATE_R);
    });
  });

  return (
    <div ref={row} className={s.row} data-taken={offer.taken === null ? undefined : ''}>
      {offer.cards.map((card, i) => {
        const code = `Digit${i + 1}`;
        const shown = (kind === 'keys' || kind === 'mouse') && gateOfKey(keys, code) > 0;
        return (
          <div
            key={i}
            className={s.card}
            style={{ '--tint': hex(FAMILY_COLORS[card.look]) } as CSSProperties}
            data-taken={offer.taken === i ? '' : undefined}
            onPointerDown={kind === 'touch' ? () => app.engine?.input.choose(GATES[i]!) : undefined}
          >
            <Plate card={card} keyName={shown ? String(i + 1) : null} />
          </div>
        );
      })}
      {offer.cards.map((card, i) => (
        <i key={`line ${i}`} className={s.line} style={{ '--tint': hex(FAMILY_COLORS[card.look]) } as CSSProperties} />
      ))}
      <i ref={room} className={s.room} />
    </div>
  );
};

/** What the three gates of light offer. The cards stand above them and point at them. */
export const Gates = () => {
  const offer = useStore(hud, (h) => h.offer);
  return offer && <Cards key={offer.key} offer={offer} />;
};
