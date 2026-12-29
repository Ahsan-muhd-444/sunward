import { useState } from 'react';
import { SECTORS } from '@/content/sectors';
import { app } from '@/game/app';
import { checkpointName } from '@/game/resultTexts';
import { ArcMenu, type ArcItem } from '../common/ArcMenu';
import { clock, thousands } from '../common/format';
import { Loadout } from './Loadout';
import s from './Pause.module.css';

export const Pause = () => {
  /** Restarting and leaving need a second press, so nobody loses a flight by accident. */
  const [armed, setArmed] = useState<string | null>(null);
  const w = app.session?.world;
  if (!w) return null;
  const endless = w.config.mode === 'endless';
  const name = endless ? 'Endless' : SECTORS[w.config.sector].name;

  const { checkpoint } = app;

  const twice = (id: string, label: string, sure: string, hint: string, run: () => void): ArcItem => ({
    id,
    label: armed === id ? sure : label,
    hint: armed === id ? 'Press again' : hint,
    onPick: () => (armed === id ? run() : setArmed(id)),
  });

  const items: ArcItem[] = [
    { id: 'resume', label: 'Resume', onPick: () => app.closeOverlay() },
    { id: 'photo', label: 'Photo mode', hint: 'Fly the camera around the scene', onPick: () => app.openPhoto() },
    { id: 'help', label: 'How to fly', onPick: () => app.openOverlay('help') },
    { id: 'settings', label: 'Settings', onPick: () => app.openOverlay('settings') },
    ...(w.lessons.size > 0
      ? [{ id: 'skip', label: 'Skip lessons', hint: 'The enemy comes at once', onPick: () => app.skipLessons() }]
      : []),
    ...(checkpoint
      ? [
          twice(
            'again',
            `Back to ${checkpointName(w.config.sector, checkpoint.stage)}`,
            'Really go back?',
            'Start again from the last checkpoint',
            () => app.retry(),
          ),
        ]
      : []),
    twice('restart', 'Restart', 'Really restart?', 'Fly it again from the start', () => app.restart()),
    twice('leave', 'Leave flight', 'Really leave?', 'You keep your salvage', () => app.abandon()),
  ];

  return (
    <main className={s.screen} data-layer="">
      <div className={s.head}>
        <h1>Paused</h1>
        <p>
          {name}, wave {Math.max(1, w.waveIndex)}
          {endless ? '' : ` of ${SECTORS[w.config.sector].waves}`}
        </p>
      </div>
      <div className={s.menu} data-many={items.length > 6 ? '' : undefined}>
        <ArcMenu items={items} />
      </div>
      <Loadout p={w.player} rows={items.length} />
      <dl className={s.facts}>
        <div>
          <dt>Score</dt>
          <dd>{thousands(w.score.points)}</dd>
        </div>
        <div>
          <dt>Destroyed</dt>
          <dd>{thousands(w.stats.kills)}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{clock(w.stats.time)}</dd>
        </div>
      </dl>
    </main>
  );
};
