import { GOALS } from '@/content/goals';
import { has, type Medals as Won } from '@/game/medals';
import type { SectorId } from '@/sim/types';
import s from './Medals.module.css';

/** A small sun for each medal. It shines when it is won. */
export const Medals = ({ sector, won }: { sector: SectorId; won: Won }) => (
  <ul className={s.medals} aria-label="Medals">
    {['Win.', 'Lose no ship.', GOALS[sector].text].map((text, i) => (
      <li key={text} aria-label={text} data-on={has(won, i) ? '' : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="5.6" />
          {Array.from({ length: 8 }, (_, n) => (
            <path key={n} d="M12 0.8L13.5 4.2H10.5Z" transform={`rotate(${n * 45} 12 12)`} />
          ))}
        </svg>
        <span>{text}</span>
      </li>
    ))}
  </ul>
);
