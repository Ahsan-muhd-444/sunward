import { AUTHOR } from '@/content/credits';
import { SECTORS } from '@/content/sectors';
import { TWISTS } from '@/content/twists';
import { app } from '@/game/app';
import { nextGoal } from '@/game/medals';
import { profile } from '@/game/profile';
import { useStore } from '@/game/store';
import { ArcMenu, type ArcItem } from '../common/ArcMenu';
import { Corner } from '../common/Corner';
import { Wordmark } from '../common/Wordmark';
import s from './Title.module.css';

export const Title = () => {
  const p = useStore(profile, (x) => x);
  const fresh = p.totals.runs === 0;
  const { daily } = app;

  const items: ArcItem[] = [
    {
      id: 'play',
      label: fresh ? 'Start' : 'Continue',
      hint: nextGoal(p),
      onPick: () => app.openMap(),
      sound: 'start',
    },
    ...(daily
      ? [
          {
            id: 'daily',
            label: 'Flight of the day',
            hint: `${SECTORS[daily.sector].name}, ${TWISTS[daily.twist].name}`,
            onPick: () => app.launchDaily(),
            sound: 'start' as const,
          },
        ]
      : []),
    { id: 'hangar', label: 'Hangar', hint: `${p.salvage} salvage`, onPick: () => app.openHangar() },
    { id: 'records', label: 'Records', hint: 'Scores and achievements', onPick: () => app.openRecords() },
    { id: 'help', label: 'How to fly', onPick: () => app.openOverlay('help') },
    { id: 'settings', label: 'Settings', onPick: () => app.openOverlay('settings') },
  ];

  return (
    <main className={s.screen} data-layer="">
      <div className={s.name}>
        <Wordmark size="min(8.4rem, 17cqw)" animate />
      </div>
      <div className={s.menu}>
        <ArcMenu items={items} />
      </div>
      {AUTHOR && <p className={s.author}>A game by {AUTHOR}</p>}
      <Corner />
    </main>
  );
};
