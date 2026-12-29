import type { ReactNode } from 'react';
import { LESSONS } from '@/content/lessons';
import { app } from '@/game/app';
import { hud, type LessonCard } from '@/game/hud';
import { device } from '@/game/input';
import { useStore } from '@/game/store';
import { Key } from '../common/controls';
import { Icon } from '../common/Icon';
import { useKeyNames } from '../common/keys';
import s from './Messages.module.css';
import { LESSON_KEYS } from './School';
import { useStepBack } from './useStepBack';

/** Things just picked up or lost, above the weapons. */
export const Notes = () => {
  const notes = useStore(hud, (h) => h.notes);
  const award = useStore(app.state, (a) => a.awards.length > 0);
  const later = useStore(hud, (h) => h.meeting !== null || h.lesson !== null);
  return (
    <ul className={s.notes} data-keep="" data-few={award ? '' : undefined} data-later={later ? '' : undefined}>
      {notes.map((n) => (
        <li key={n.key} data-tone={n.tone}>
          <div>
            <b>{n.title}</b>
            {n.text && <span>{n.text}</span>}
          </div>
          <Icon id={n.icon} size="1.9em" />
        </li>
      ))}
    </ul>
  );
};

/**
 * Uncovers something from one side. A window slides over it while the content slides the other way
 * and so seems to stand still. Moving finished pictures costs the graphics card almost nothing.
 */
const Wipe = ({ from, children }: { from: 'left' | 'right'; children: ReactNode }) => (
  <div className={s.wipe} data-from={from}>
    <div>{children}</div>
  </div>
);

/** The name of the place at the start, and what happens on the way. */
export const Title = () => {
  const banner = useStore(hud, (h) => h.banner);
  const film = useStore(hud, (h) => h.film);
  if (!banner) return null;
  return (
    <div key={banner.key} className={s.title} data-small={film ? undefined : ''}>
      <Wipe from="right">
        <strong>{banner.title}</strong>
        {banner.text && <span>{banner.text}</span>}
      </Wipe>
    </div>
  );
};

/** Name card while the boss flies in. Until it has been beaten once, it also says how that is done. */
export const Entrance = () => {
  const boss = useStore(hud, (h) => h.boss);
  const on = useStore(hud, (h) => h.bossEntrance);
  if (!boss || !on) return null;
  return (
    <div className={s.entrance} key={boss.id}>
      <Wipe from="left">
        <strong>{boss.name}</strong>
      </Wipe>
      <Wipe from="left">
        <span>{boss.title}</span>
      </Wipe>
      {boss.answer && (
        <Wipe from="left">
          <em>{boss.answer}</em>
        </Wipe>
      )}
    </div>
  );
};

/** Two red rims close in from the sides. */
export const Warning = () => {
  const on = useStore(hud, (h) => h.warning);
  if (!on) return null;
  return (
    <div className={s.warning} role="alert">
      <i />
      <i />
      <strong>Large contact ahead</strong>
    </div>
  );
};

/** Stands there every time, because a friend may be flying who has never seen a gate. */
const Choose = ({ first }: { first: boolean }) => {
  const current = useStore(device, (d) => d.current);
  const box = useStepBack<HTMLDivElement>({ plate: true });
  const other = { keys: 'or press 1, 2 or 3', mouse: 'or press 1, 2 or 3', touch: 'or tap a card', pad: '' }[current];
  return (
    <div ref={box} className={s.hint}>
      <p>
        <span>Fly through one gate</span>
        {other && <span>{other}</span>}
      </p>
      {first && (
        <p>
          <span>{LESSONS.gates.why}</span>
        </p>
      )}
    </div>
  );
};

/** Something new to read or to try out while the fight goes on. */
const Tell = ({ lesson }: { lesson: LessonCard }) => {
  const { id, done } = lesson;
  const action = LESSON_KEYS[id];
  const names = useKeyNames(action ? [action] : []);
  const box = useStepBack<HTMLDivElement>({ plate: true });
  return (
    <div ref={box} className={s.hint} data-tell="" data-done={done ? '' : undefined} role="status">
      <p>
        {names.map((n) => (
          <Key key={n}>{n}</Key>
        ))}
        <span>{LESSONS[id].task}</span>
      </p>
      <p>
        <span>{LESSONS[id].why}</span>
      </p>
    </div>
  );
};

/** Below the ship: what the gates want, and the lessons that need no pause. */
export const Hint = () => {
  const lesson = useStore(hud, (h) => h.lesson);
  const choosing = useStore(hud, (h) => h.offer !== null);
  if (choosing) return <Choose first={lesson?.id === 'gates'} />;
  // The gates are gone, or it is large enough to stand in the middle, see School.tsx.
  if (!lesson || lesson.still || lesson.id === 'gates') return null;
  return <Tell key={lesson.id} lesson={lesson} />;
};
