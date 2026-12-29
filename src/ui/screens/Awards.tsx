import { useEffect, useRef } from 'react';
import { ACHIEVEMENT, type AchievementId } from '@/game/achievements';
import { app } from '@/game/app';
import { hud } from '@/game/hud';
import { device } from '@/game/input';
import { useStore } from '@/game/store';
import { Icon } from '../common/Icon';
import { sfx } from '../common/sfx';
import { useStepBack } from '../hud/useStepBack';
import s from './Awards.module.css';

const TIME = 4600;

/** Next to the result there is less room, and in flight a touch screen has its buttons where the card usually is. */
type Place = 'result' | 'touch';

export const AwardCard = ({ id, place }: { id: AchievementId; place?: Place }) => {
  const def = ACHIEVEMENT[id];
  const box = useStepBack<HTMLElement>({ plate: true });
  return (
    <aside ref={box} className={s.award} data-place={place} role="status">
      <i>
        <Icon id={def.icon} size="2.1em" />
      </i>
      <div>
        <b>{def.name}</b>
        <span>{def.text}</span>
      </div>
      <em>
        <Icon id="salvage" />
        {def.reward}
      </em>
    </aside>
  );
};

/** Shows new achievements one after the other. */
export const Awards = () => {
  const id = useStore(app.state, (a) => a.awards[0]);
  const covered = useStore(app.state, (a) => a.covered);
  const screen = useStore(app.state, (a) => a.screen);
  const paused = useStore(app.state, (a) => a.overlays.length > 0);
  const taken = useStore(hud, (h) => h.radio !== null || h.bossEntrance);
  const touch = useStore(device, (d) => d.current === 'touch') && screen === 'run';
  // There it shares its place with the radio and the name of the boss, and lets them go first.
  // Whoever has to choose or to learn something needs the whole picture.
  const busy = useStore(hud, (h) => h.offer !== null || h.lesson !== null) && screen === 'run';
  const on = id !== undefined && !covered && !busy && !(touch && (taken || paused));
  const heard = useRef<AchievementId>(undefined);

  useEffect(() => {
    if (!on) return undefined;
    if (heard.current !== id) sfx('achievement');
    heard.current = id;
    const timer = setTimeout(() => app.awardSeen(), TIME);
    return () => clearTimeout(timer);
  }, [id, on]);

  return on ? (
    <AwardCard key={id} id={id} place={screen === 'results' ? 'result' : touch ? 'touch' : undefined} />
  ) : null;
};
