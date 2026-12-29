import { useRef } from 'react';
import { SPEAKERS } from '@/content/story';
import { hud, type RadioCard } from '@/game/hud';
import { useStore } from '@/game/store';
import { useFrame } from '../common/useFrame';
import s from './Radio.module.css';
import { useStepBack } from './useStepBack';

/** Letters per second. */
const SPEED = 46;

const Card = ({ card }: { card: RadioCard }) => {
  /** On a low phone there is no room for a lesson or a name card and the radio at the same time. */
  const still = useStore(hud, (h) => h.lesson !== null || h.meeting !== null);
  const line = useRef<HTMLParagraphElement>(null);
  const box = useStepBack<HTMLElement>({ plate: true });
  const state = useRef({ time: 0, shown: 0 });
  useFrame((dt) => {
    const t = state.current;
    if (t.shown >= card.text.length || !line.current) return;
    t.time += dt;
    const n = Math.min(card.text.length, Math.floor(t.time * SPEED));
    if (n === t.shown) return;
    t.shown = n;
    line.current.textContent = card.text.slice(0, n);
    if (n === card.text.length) box.current?.removeAttribute('data-talking');
  });
  const who = SPEAKERS[card.who];
  return (
    <aside
      ref={box}
      className={s.card}
      data-later={still ? '' : undefined}
      data-who={card.who}
      data-keep=""
      data-talking=""
    >
      <header>
        <b>{who.name}</b>
        <span>{who.role}</span>
        <i className={s.wave}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <i key={n} style={{ animationDelay: `${(n * 137) % 410}ms` }} />
          ))}
        </i>
      </header>
      {/* The full text keeps the card at its final size while the letters appear. */}
      <div className={s.text}>
        <p aria-hidden="true">{card.text}</p>
        <p ref={line} />
      </div>
    </aside>
  );
};

export const Radio = () => {
  const card = useStore(hud, (h) => h.radio);
  return card && <Card key={card.key} card={card} />;
};
