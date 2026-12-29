import { useRef } from 'react';
import { THREATS } from '@/content/threats';
import { app } from '@/game/app';
import { hud, type NameCard } from '@/game/hud';
import { findShip, findThreat, placeNote, type Box, type Mark } from '@/game/spot';
import { useStore } from '@/game/store';
import { useFrame } from '../common/useFrame';
import s from './Meeting.module.css';

const Card = ({ meeting }: { meeting: NameCard }) => {
  const { name, answer } = THREATS[meeting.id];
  const card = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLElement>(null);
  const line = useRef<HTMLElement>(null);
  const room = useRef<HTMLElement>(null);
  const mark = useRef<Mark>({ x: 0, y: 0, r: 0 });
  const ship = useRef<Box>({ left: 0, top: 0, right: 0, bottom: 0 });
  /** The card stays where it is. Nobody wants to run after the words. */
  const at = useRef<{ left: number; top: number; width: number; height: number; r: number; em: number } | null>(null);

  /** In another window it needs a new place. */
  const size = useRef('');

  useFrame(() => {
    const world = app.session?.world;
    const [note, circle, thread] = [card.current, ring.current, line.current];
    if (!world || !app.engine || !note || !circle || !thread || !room.current) return;
    const { camera, width, height } = app.engine.stage;
    if (size.current !== `${width} ${height}`) {
      size.current = `${width} ${height}`;
      at.current = null;
    }
    const m = mark.current;
    const found = findThreat(m, world, meeting, camera, width, height);
    circle.toggleAttribute('data-on', found);
    thread.toggleAttribute('data-on', found);
    if (!found) return;
    if (!at.current) {
      const card = { width: note.offsetWidth, height: note.offsetHeight };
      const spot = { left: 0, top: 0 };
      const em = Number.parseFloat(getComputedStyle(note).fontSize);
      findShip(ship.current, camera, world.player.x, world.player.z, width, height);
      const taken: Box[] = [ship.current];
      // The radio, the gauges, what was just collected and the buttons for a thumb.
      for (const part of document.querySelectorAll('[data-keep]'))
        if (getComputedStyle(part).visibility !== 'hidden') taken.push(part.getBoundingClientRect());
      placeNote(spot, m, card, em, room.current.getBoundingClientRect(), taken);
      at.current = { ...spot, ...card, r: m.r, em };
      note.style.transform = `translate3d(${spot.left.toFixed(1)}px, ${spot.top.toFixed(1)}px, 0)`;
      note.setAttribute('data-at', '');
      circle.style.width = circle.style.height = `${(m.r * 2).toFixed(1)}px`;
    }
    const { left, top, r, em } = at.current;
    circle.style.transform = `translate3d(${(m.x - r).toFixed(1)}px, ${(m.y - r).toFixed(1)}px, 0)`;
    // From the closest point of the card to the rim of the ring.
    const x = Math.min(left + at.current.width, Math.max(left, m.x));
    const y = Math.min(top + at.current.height, Math.max(top, m.y));
    const far = Math.hypot(m.x - x, m.y - y);
    const turn = Math.atan2(x - m.x, m.y - y);
    const long = Math.max(0, far - r) / em;
    thread.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${turn.toFixed(4)}rad) scaleY(${long.toFixed(3)})`;
  });

  return (
    <div className={s.meeting}>
      <i ref={room} className={s.room} />
      <i ref={line} className={s.line} />
      <i ref={ring} className={s.ring} />
      <div ref={card} className={s.card} role="status">
        <div>
          <strong>{name}</strong>
          <p>{answer}</p>
        </div>
      </div>
    </div>
  );
};

/** Who comes for the first time gets a ring around it, a thin line and a card with its name and the answer to it. */
export const Meeting = () => {
  const meeting = useStore(hud, (h) => h.meeting);
  return meeting && <Card key={meeting.id} meeting={meeting} />;
};
