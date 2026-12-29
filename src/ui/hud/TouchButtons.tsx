import type { IconId } from '@/content/icons';
import { sunSign } from '@/content/powers';
import { app } from '@/game/app';
import { hud } from '@/game/hud';
import { device } from '@/game/input';
import { useStore } from '@/game/store';
import { Icon } from '../common/Icon';
import s from './TouchButtons.module.css';
import { useStepBack } from './useStepBack';

interface SpecialProps {
  id: 'dash' | 'nova' | 'overdrive';
  name: string;
  icon?: IconId;
  lit: boolean;
}

const Special = ({ id, name, icon = id, lit }: SpecialProps) => {
  const box = useStepBack<HTMLButtonElement>({ circle: [0.5, 0.5, 0.5] });
  // The flight school is talking about this button.
  const wanted = useStore(hud, (h) => h.lesson?.id === id && !h.lesson.done);
  return (
    <button
      ref={box}
      type="button"
      className={`${s.button} ${s[id]}`}
      data-lit={lit ? '' : undefined}
      data-wanted={wanted ? '' : undefined}
      data-keep=""
      aria-label={name}
      onPointerDown={() => app.engine?.input.press(id)}
    >
      <Icon id={icon} size="2.1em" />
      <span data-long={name.length > 9 ? '' : undefined}>{name}</span>
    </button>
  );
};

/** Three buttons on the arc that the right thumb describes. */
export const TouchButtons = () => {
  const touch = useStore(device, (d) => d.current === 'touch');
  const nova = useStore(hud, (h) => h.nova > 0);
  const sun = sunSign(useStore(hud, (h) => h.sun));
  const ready = useStore(hud, (h) => h.overdriveReady);
  if (!touch) return null;
  return (
    <div className={s.buttons}>
      <Special id="overdrive" name="Overdrive" lit={ready} />
      <Special id="dash" name="Dash" lit />
      <Special id="nova" name={sun.name} icon={sun.icon} lit={nova} />
    </div>
  );
};
