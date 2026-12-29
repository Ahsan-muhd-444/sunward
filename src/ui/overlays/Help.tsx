import { FAMILY_TIPS, FLIGHT_TIPS, GATE_TIPS, PICKUP_TIPS } from '@/content/guide';
import { PICKUP_COLORS } from '@/content/pickups';
import { FAMILY_COLORS, FUSIONS, POWER_ORDER, POWERS } from '@/content/powers';
import { THREAT_ORDER, THREATS } from '@/content/threats';
import { WEAPON_ORDER, WEAPONS } from '@/content/weapons';
import { device } from '@/game/input';
import { profile } from '@/game/profile';
import type { Action } from '@/game/settings';
import { useStore } from '@/game/store';
import { Key } from '../common/controls';
import { Foe } from '../common/Foe';
import { Icon } from '../common/Icon';
import { useKeyNames } from '../common/keys';
import { Sheet } from '../common/Sheet';
import s from './Help.module.css';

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

const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** Everything a gate can give, sorted by kind. */
const Gates = () => (
  <section className={s.gates}>
    <h2>The three gates</h2>
    <ul className={s.tips}>
      {GATE_TIPS.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
    <div className={s.families}>
      {FAMILY_TIPS.map((family) => (
        <div key={family.id}>
          <h3 style={{ color: hex(FAMILY_COLORS[family.id]) }}>{family.name}</h3>
          <p>{family.text}</p>
          <ul className={s.powers}>
            {POWER_ORDER.filter((id) => POWERS[id].family === family.id).map((id) => (
              <li key={id}>
                <i style={{ color: hex(FAMILY_COLORS[family.id]) }}>
                  <Icon id={POWERS[id].icon} size="1.5rem" />
                </i>
                <div>
                  <b>{POWERS[id].name}</b>
                  <span>{POWERS[id].ranks[0]}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
    <h2>Weapons and their golden forms</h2>
    <ul className={s.fusions}>
      {WEAPON_ORDER.map((id) => {
        const { partner, name, text } = FUSIONS[id];
        return (
          <li key={id}>
            <div>
              <i>
                <Icon id={id} size="1.5rem" />
              </i>
              <i style={{ color: hex(FAMILY_COLORS[POWERS[partner].family]) }}>
                <Icon id={POWERS[partner].icon} size="1.5rem" />
              </i>
            </div>
            <b>{name}</b>
            <span>
              {WEAPONS[id].name} and {POWERS[partner].name}. {text}
            </span>
          </li>
        );
      })}
    </ul>
  </section>
);

/** Everything the pilot has met so far, with the answer to it. The rest stays a surprise. */
const Met = () => {
  const met = useStore(profile, (p) => p.met);
  const known = THREAT_ORDER.filter((id) => met.includes(id));
  const left = THREAT_ORDER.length - known.length;
  return (
    <>
      <ul className={s.foes}>
        {known.map((id) => (
          <li key={id}>
            <Foe id={id} className={s.face} />
            <div>
              <b>{THREATS[id].name}</b>
              <span>{THREATS[id].answer}</span>
            </div>
          </li>
        ))}
      </ul>
      {left > 0 && (
        <p>
          {known.length > 0 ? `${left} more are still out there. ` : ''}
          When something new comes, the fight slows down and its name appears. After that it stands here.
        </p>
      )}
    </>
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
              <Control actions={['dash']} name="Dash" text="A short jump. It goes through shots and walls of light." />
              <Control
                actions={['nova']}
                name="Nova"
                text="A blast that clears shots and hurts everything. Some powers turn it into something else."
              />
              <Control
                actions={['overdrive']}
                name="Overdrive"
                text="The world slows down, your guns do not, and points count double."
              />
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
                <i style={{ color: hex(PICKUP_COLORS[p.id]) }}>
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
          <Met />
        </section>
        <Gates />
      </div>
    </Sheet>
  );
};
