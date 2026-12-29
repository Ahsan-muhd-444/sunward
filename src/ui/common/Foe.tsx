import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { SIGNS } from '@/content/signs';
import type { ThreatId } from '@/sim/types';
import s from './Foe.module.css';
import { picture } from './pictures';

const BOSSES: readonly string[] = SECTOR_ORDER.map((id) => SECTORS[id].boss);

/** What somebody looks like: the model for ships and bosses, and a red sign for everything else. */
export const Foe = ({ id, className = '' }: { id: ThreatId; className?: string | undefined }) => (
  <span className={`${s.foe} ${className}`}>
    {id in SIGNS ? (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={SIGNS[id as keyof typeof SIGNS]} fillRule="evenodd" />
      </svg>
    ) : (
      <img src={picture(`${BOSSES.includes(id) ? 'bosses' : 'enemies'}/${id}`)} alt="" draggable={false} />
    )}
  </span>
);
