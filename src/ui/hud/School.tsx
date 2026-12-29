import { useRef } from 'react';
import { LESSONS } from '@/content/lessons';
import { app } from '@/game/app';
import { hud, type LessonCard } from '@/game/hud';
import { device } from '@/game/input';
import type { Action } from '@/game/settings';
import { useStore } from '@/game/store';
import type { LessonId, PlayerInput } from '@/sim/types';
import { useKeyNames } from '../common/keys';
import { useFrame } from '../common/useFrame';
import s from './School.module.css';

/** The keys that a lesson is about. */
export const LESSON_KEYS: Partial<Record<LessonId, Action>> = {
  fire: 'fire',
  dash: 'dash',
  nova: 'nova',
  overdrive: 'overdrive',
};

/** How the help text calls the key: by its name, or by the button on a touch screen. */
export const useHelp = (id: LessonId): string => {
  const action = LESSON_KEYS[id];
  const [name] = useKeyNames(action ? [action] : []);
  return LESSONS[id].help.replace('{key}', name ?? 'the button');
};

const isDown: Partial<Record<Action, (i: PlayerInput) => boolean>> = {
  up: (i) => i.moveZ < 0,
  down: (i) => i.moveZ > 0,
  left: (i) => i.moveX < 0,
  right: (i) => i.moveX > 0,
  fire: (i) => i.fire,
};

/** A key as large as it is on the desk. It lights up while the player holds it down. */
const Cap = ({ action }: { action: Action }) => {
  const [name] = useKeyNames([action]);
  const ref = useRef<HTMLElement>(null);
  useFrame(() => {
    const state = app.engine?.input.state;
    if (state) ref.current?.toggleAttribute('data-down', isDown[action]?.(state) ?? false);
  });
  return (
    name && (
      <kbd ref={ref} className={s.cap} data-key={action}>
        {name}
      </kbd>
    )
  );
};

const Caps = ({ id }: { id: LessonId }) => {
  const kind = useStore(device, (d) => d.current);
  if (kind === 'touch') return null;
  const action = LESSON_KEYS[id];
  if (action) return <Cap action={action} />;
  if (id !== 'move') return null;
  if (kind !== 'keys') return <Cap action="up" />;
  return (
    <div className={s.cross}>
      <Cap action="up" />
      <Cap action="left" />
      <Cap action="down" />
      <Cap action="right" />
    </div>
  );
};

const Task = ({ lesson }: { lesson: LessonCard }) => {
  const { id, done, late } = lesson;
  const { task, why, touch } = LESSONS[id];
  const finger = useStore(device, (d) => d.current === 'touch');
  const [pause] = useKeyNames(['pause']);
  const help = useHelp(id);
  return (
    <section className={s.task} data-done={done ? '' : undefined} role="status">
      <Caps id={id} />
      <div className={s.words}>
        <strong>{finger ? (touch ?? task) : task}</strong>
        <p key={late ? 'help' : 'why'} data-help={late ? '' : undefined}>
          {late ? help : why}
        </p>
        {id === 'move' && !done && (
          <small>You know all this? {finger ? 'Pause' : `Press ${pause}`} and skip the lessons.</small>
        )}
      </div>
    </section>
  );
};

/** Flight school: large words and large keys, while the enemy side stands still. */
export const School = () => {
  const lesson = useStore(hud, (h) => h.lesson);
  return lesson?.still && <Task key={lesson.id} lesson={lesson} />;
};
