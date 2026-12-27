import type { CSSProperties } from 'react';
import { FAMILY_COLORS, POWERS } from '@/content/powers';
import { app } from '@/game/app';
import { hud } from '@/game/hud';
import { device } from '@/game/input';
import { settings } from '@/game/settings';
import { useStore } from '@/game/store';
import { Icon } from '../common/Icon';
import s from './Powers.module.css';

/** Everything the plane has picked up on the power road. */
export const Powers = () => {
  const powers = useStore(hud, (h) => h.powers);
  const lower = useStore(settings, (x) => x.showFps);
  const touch = useStore(device, (d) => d.current === 'touch');
  const news = useStore(hud, (h) => h.radio !== null);
  const award = useStore(app.state, (a) => a.awards.length > 0);
  return (
    <ul className={s.powers} data-lower={lower && !touch ? '' : undefined} data-taken={news || award ? '' : undefined}>
      {powers.map(({ id, rank }) => (
        <li
          key={`${id} ${rank}`}
          style={{ '--tint': `#${FAMILY_COLORS[POWERS[id].family].toString(16).padStart(6, '0')}` } as CSSProperties}
          aria-label={`${POWERS[id].name}, rank ${rank}`}
        >
          <Icon id={POWERS[id].icon} size="1.75em" />
          <span>
            {Array.from({ length: rank }, (_, i) => (
              <i key={i} />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
};
