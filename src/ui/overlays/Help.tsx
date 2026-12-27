import { ENEMIES } from '@/content/enemies';
import { ENEMY_TIPS, FLIGHT_TIPS, PICKUP_TIPS } from '@/content/guide';
import { PICKUP_COLORS } from '@/content/pickups';
import { device } from '@/game/input';
import type { Action } from '@/game/settings';
import { useStore } from '@/game/store';
import type { EnemyId } from '@/sim/types';
import { Key } from '../common/controls';
import { Icon } from '../common/Icon';
import { useKeyNames } from '../common/keys';
import { Portrait } from '../common/Portrait';
import { Sheet } from '../common/Sheet';
import s from './Help.module.css';

const FOES: readonly EnemyId[] = ['mite', 'dart', 'hornet', 'weaver', 'sower', 'needle', 'bulwark', 'brood'];

const Control = ({ actions, name, text }: { actions: Action[]; name: string; text: string }) => {
  const keys = useKeyNames(actions);
  return (
    <li>
      <div className={s.keys}>
        {keys.map((k) => (
          <Key key={k}>{k}</Key>
        ))}
      </div>
      <b>{name}</b>
      <span>{text}</span>
    </li>
  );
};

export const Help = () => {
  const touch = useStore(device, (d) => d.current === 'touch');
  return (
    <Sheet title="How to fly">
      <div className={s.columns}>
        <section>
          <h2>Controls</h2>
          {touch ? (
            <p>Drag anywhere to fly. The ship fires on its own. Dash, Nova and Overdrive are under your right thumb.</p>
          ) : (
            <ul className={s.controls}>
              <Control
                actions={['up', 'left', 'down', 'right']}
                name="Fly"
                text="Keyboard, mouse or gamepad. Use whichever you like."
              />
              <Control actions={['fire']} name="Fire" text="Hold it down." />
              <Control actions={['dash']} name="Dash" text="A short jump. Nothing can hit you on the way." />
              <Control actions={['nova']} name="Nova" text="A blast that clears shots and hurts everything." />
              <Control actions={['overdrive']} name="Overdrive" text="The world slows down, your guns do not." />
              <Control actions={['camera']} name="Camera" text="Three views. Try them all." />
            </ul>
          )}
          <h2>Good to know</h2>
          <ul className={s.tips}>
            {FLIGHT_TIPS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
        <section>
          <h2>What you collect</h2>
          <ul className={s.pickups}>
            {PICKUP_TIPS.map((p) => (
              <li key={p.id}>
                <i style={{ color: `#${PICKUP_COLORS[p.id].toString(16).padStart(6, '0')}` }}>
                  <Icon id={p.icon} size="1.6rem" />
                </i>
                <div>
                  <b>{p.name}</b>
                  <span>{p.text}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className={s.wide}>
          <h2>What you meet</h2>
          <ul className={s.foes}>
            {FOES.map((id) => (
              <li key={id}>
                <Portrait name={`enemies/${id}`} />
                <b>{ENEMIES[id].name}</b>
                <span>{ENEMY_TIPS[id]}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Sheet>
  );
};
