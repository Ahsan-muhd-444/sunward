import { hud } from '@/game/hud';
import { useStore } from '@/game/store';
import { Earned, Score, Vitals, Weapons } from './Corners';
import { Course } from './Course';
import { DashMark } from './DashMark';
import { Gates } from './Gates';
import s from './Hud.module.css';
import { Meeting } from './Meeting';
import { Entrance, Hint, Notes, Title, Warning } from './Messages';
import { Powers } from './Powers';
import { Radio } from './Radio';
import { School } from './School';
import { TouchButtons } from './TouchButtons';

/** Everything on top of the picture while flying. `hidden` is for the time a window is open. */
export const Hud = ({ hidden }: { hidden: boolean }) => {
  const shown = useStore(hud, (h) => h.shown);
  const film = useStore(hud, (h) => h.film);
  const choosing = useStore(hud, (h) => h.offer !== null);
  return (
    <div className={s.hud} data-hidden={hidden ? '' : undefined} data-choosing={choosing ? '' : undefined}>
      <div className={s.film} data-on={film ? '' : undefined} />
      <Warning />
      <DashMark />
      <div className={s.instruments} data-shown={shown ? '' : undefined}>
        <Score />
        <Course />
        <Earned />
        <Vitals />
        <Weapons />
        <Powers />
        <Notes />
        <Hint />
        <TouchButtons />
      </div>
      <Gates />
      <School />
      <Meeting />
      <Radio />
      <Title />
      <Entrance />
    </div>
  );
};
