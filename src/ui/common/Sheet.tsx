import type { ReactNode } from 'react';
import { app } from '@/game/app';
import { Button } from './Button';
import { More } from './More';
import s from './Sheet.module.css';
import { useMore } from './useMore';

/** A window that covers everything, with a way back on the left. */
export const Sheet = ({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) => {
  const list = useMore<HTMLDivElement>();
  return (
    <main className={s.sheet} data-layer="">
      <header className={s.head}>
        <Button tone="back" icon="back" first onPick={() => app.back()}>
          Back
        </Button>
        <h1>{title}</h1>
        {aside && <div className={s.aside}>{aside}</div>}
      </header>
      <div ref={list} className={s.body}>
        {children}
      </div>
      <More />
    </main>
  );
};
