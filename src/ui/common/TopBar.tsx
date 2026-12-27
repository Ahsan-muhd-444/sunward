import type { ReactNode } from 'react';
import { app } from '@/game/app';
import { profile } from '@/game/profile';
import { useStore } from '@/game/store';
import { Button } from './Button';
import { thousands } from './format';
import { Icon } from './Icon';
import s from './TopBar.module.css';

export const Salvage = () => {
  const salvage = useStore(profile, (p) => p.salvage);
  return (
    <div className={s.salvage} title="Salvage. Spend it in the hangar.">
      <Icon id="salvage" size="1.5rem" />
      {thousands(salvage)}
    </div>
  );
};

/** Way back on the cold side, everything else on the side of the sun. */
export const TopBar = ({ title, children }: { title: string; children?: ReactNode }) => (
  <header className={s.bar}>
    <Button tone="back" icon="back" onPick={() => app.back()}>
      Back
    </Button>
    <h1 className={s.title}>{title}</h1>
    <div className={s.right}>
      <Salvage />
      {children}
    </div>
  </header>
);
