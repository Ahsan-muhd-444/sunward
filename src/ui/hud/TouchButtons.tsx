import type { IconId } from '@/content/icons';
import { app } from '@/game/app';
import { hud } from '@/game/hud';
import { device } from '@/game/input';
import { useStore } from '@/game/store';
import { Icon } from '../common/Icon';
import s from './TouchButtons.module.css';
import { useStepBack } from './useStepBack';

const Special = ({ id, name, lit }: { id: 'dash' | 'nova' | 'overdrive'; name: string; lit: boolean }) => {
  const box = useStepBack<HTMLButtonElement>([0.5, 0.5, 0.5]);
  return (
    <button
      ref={box}
      type="button"
      className={`${s.button} ${s[id]}`}
      data-lit={lit ? '' : undefined}
      aria-label={name}
      onPointerDown={() => app.engine?.input.press(id)}
    >
      <Icon id={id satisfies IconId} size="2.1em" />
      {name}
    </button>
  );
};

/** Three buttons on the arc that the right thumb describes. */
export const TouchButtons = () => {
  const touch = useStore(device, (d) => d.current === 'touch');
  const nova = useStore(hud, (h) => h.nova > 0);
  const ready = useStore(hud, (h) => h.overdriveReady);
  if (!touch) return null;
  return (
    <div className={s.buttons}>
      <Special id="overdrive" name="Overdrive" lit={ready} />
      <Special id="dash" name="Dash" lit />
      <Special id="nova" name="Nova" lit={nova} />
    </div>
  );
};
