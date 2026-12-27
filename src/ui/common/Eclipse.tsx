import type { CSSProperties } from 'react';
import s from './Eclipse.module.css';

/** A dark disc in front of the sun. The ring of light closes while `progress` goes from 0 to 1. */
export const Eclipse = ({ progress, ready }: { progress: number; ready?: boolean }) => (
  <div className={s.eclipse} data-ready={ready ? '' : undefined} style={{ '--p': progress } as CSSProperties}>
    <i className={s.corona} />
    <i className={s.ring} />
    <i className={s.moon} />
  </div>
);
