import { useState, type CSSProperties } from 'react';
import type { SfxId } from '@/audio/sfx/recipes';
import s from './ArcMenu.module.css';
import { sfx } from './sfx';

export interface ArcItem {
  id: string;
  label: string;
  /** Small text next to the label while it is chosen. */
  hint?: string;
  onPick: () => void;
  sound?: SfxId;
}

/** A menu whose entries sit on an orbit. A small planet travels to the entry that is chosen. */
export const ArcMenu = ({ items, start = 0 }: { items: readonly ArcItem[]; start?: number }) => {
  const [at, setAt] = useState(start);
  return (
    <nav
      className={s.menu}
      data-many={items.length > 5 ? '' : undefined}
      style={{ '--n': items.length, '--at': at } as CSSProperties}
    >
      <i className={s.orbit} />
      <i className={s.planet} />
      {items.map((item, i) => (
        <button
          key={item.id}
          type="button"
          className={s.item}
          style={{ '--i': i } as CSSProperties}
          data-first={i === at ? '' : undefined}
          data-on={i === at ? '' : undefined}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') e.currentTarget.focus({ preventScroll: true });
          }}
          onFocus={() => {
            if (i !== at) sfx('hover', 1 - i * 0.04);
            setAt(i);
          }}
          onClick={() => {
            sfx(item.sound ?? 'click');
            item.onPick();
          }}
        >
          <span className={s.label}>{item.label}</span>
          {item.hint && <span className={s.hint}>{item.hint}</span>}
        </button>
      ))}
    </nav>
  );
};
