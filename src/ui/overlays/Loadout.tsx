import type { CSSProperties } from 'react';
import { FAMILY_COLORS, MAX_RANK, POWERS, readWeapon } from '@/content/powers';
import { isGolden, maxLevel, ownedPowers, rankOf } from '@/sim/cards';
import type { Player } from '@/sim/types';
import { Icon } from '../common/Icon';
import s from './Loadout.module.css';

const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** Filled steps for what the plane has, empty ones for what it can still get. */
const Pips = ({ on, of }: { on: number; of: number }) => (
  <span className={s.pips}>
    {Array.from({ length: of }, (_, i) => (
      <i key={i} data-on={i < on ? '' : undefined} />
    ))}
  </span>
);

/** Everything the plane carries, with one line for each thing about what it does. */
export const Loadout = ({
  p,
  rows = 6,
}: {
  p: Pick<Player, 'weapon' | 'level' | 'fused' | 'powers'>;
  /** How many entries the menu above it has. */
  rows?: number;
}) => {
  const powers = ownedPowers(p);
  const golden = isGolden(p);
  const weapon = readWeapon(p.weapon, golden);
  return (
    <section className={s.loadout} style={{ '--rows': rows } as CSSProperties} aria-label="Your plane">
      <div className={s.weapon} data-golden={golden ? '' : undefined}>
        <Icon id={p.weapon} size="2.4rem" />
        <div>
          <h2>{weapon.name}</h2>
          <Pips on={p.level} of={maxLevel(p)} />
          <p>{weapon.text}</p>
        </div>
      </div>
      {powers.length === 0 ? (
        <p className={s.none}>No powers yet. Fly through a gate of light to get one.</p>
      ) : (
        <ul>
          {powers.map((id) => {
            const { name, icon, ranks, family } = POWERS[id];
            const rank = rankOf(p, id);
            return (
              <li key={id} style={{ '--tint': hex(FAMILY_COLORS[family]) } as CSSProperties}>
                <Icon id={icon} size="1.9rem" />
                <b>{name}</b>
                <Pips on={rank} of={MAX_RANK} />
                <p>{ranks[rank - 1]}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
