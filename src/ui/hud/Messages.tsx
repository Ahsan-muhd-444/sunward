import type { ReactNode } from 'react';
import { app } from '@/game/app';
import { hud } from '@/game/hud';
import { lesson, LESSON_TEXT } from '@/game/lesson';
import { device } from '@/game/input';
import { useStore } from '@/game/store';
import { Key } from '../common/controls';
import { Icon } from '../common/Icon';
import { useKeyNames } from '../common/keys';
import s from './Messages.module.css';
import { useStepBack } from './useStepBack';

/** Things just picked up or lost, above the weapons. */
export const Notes = () => {
  const notes = useStore(hud, (h) => h.notes);
  const award = useStore(app.state, (a) => a.awards.length > 0);
  return (
    <ul className={s.notes} data-few={award ? '' : undefined}>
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

/** Name card while the boss flies in. */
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
const Choose = () => {
  const current = useStore(device, (d) => d.current);
  const box = useStepBack<HTMLParagraphElement>({ plate: true });
  const other = { keys: 'or press 1, 2 or 3', mouse: 'or press 1, 2 or 3', touch: 'or tap a card', pad: '' }[current];
  return (
    <p ref={box} className={s.hint}>
      <span>Fly through one gate</span>
      {other && <span>{other}</span>}
    </p>
  );
};

/** Teaches the controls during the first flight. */
export const Hint = () => {
  const { step, done } = useStore(lesson, (l) => l);
  const touch = useStore(device, (d) => d.current === 'touch');
  const names = useKeyNames(step ? LESSON_TEXT[step].actions : []);
  const box = useStepBack<HTMLParagraphElement>({ plate: true });
  const choosing = useStore(hud, (h) => h.offer !== null);
  if (choosing) return <Choose />;
  if (!step) return null;
  return (
    <p key={step} ref={box} className={s.hint} data-done={done ? '' : undefined}>
      {names.map((n) => (
        <Key key={n}>{n}</Key>
      ))}
      <span>{touch && step === 'move' ? 'Drag anywhere to fly' : LESSON_TEXT[step].text}</span>
    </p>
  );
};
