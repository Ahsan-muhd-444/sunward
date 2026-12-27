import { hud } from '@/game/hud';
import { useStore } from '@/game/store';
import { Earned, Score, Vitals, Weapons } from './Corners';
import { Course } from './Course';
import s from './Hud.module.css';
import { Entrance, Hint, Notes, Title, Warning } from './Messages';
import { Radio } from './Radio';
import { TouchButtons } from './TouchButtons';

/** Everything on top of the picture while flying. `hidden` is for the time a window is open. */
export const Hud = ({ hidden }: { hidden: boolean }) => {
  const shown = useStore(hud, (h) => h.shown);
  const film = useStore(hud, (h) => h.film);
  return (
    <div className={s.hud} data-hidden={hidden ? '' : undefined}>
      <div className={s.film} data-on={film ? '' : undefined} />
      <Warning />
      <div className={s.instruments} data-shown={shown ? '' : undefined}>
        <Score />
        <Course />
        <Earned />
        <Vitals />
        <Weapons />
        <Notes />
        <Hint />
        <TouchButtons />
      </div>
      <Radio />
      <Title />
      <Entrance />
    </div>
  );
};
