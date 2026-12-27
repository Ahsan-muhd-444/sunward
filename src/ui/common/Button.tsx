import type { ReactNode } from 'react';
import type { SfxId } from '@/audio/sfx/recipes';
import type { IconId } from '@/content/icons';
import s from './Button.module.css';
import { Icon } from './Icon';
import { sfx } from './sfx';

export interface ButtonProps {
  children?: ReactNode;
  onPick: () => void;
  /** go: the main way on. plain: everything else. back: leads back. round: only an icon. */
  tone?: 'go' | 'plain' | 'back' | 'round';
  icon?: IconId;
  /** Gets the focus when the screen opens. */
  first?: boolean;
  disabled?: boolean;
  sound?: SfxId | null;
  /** For buttons without text. */
  label?: string;
  big?: boolean;
}

export const Button = ({ children, onPick, tone = 'plain', icon, first, disabled, sound, label, big }: ButtonProps) => (
  <button
    type="button"
    className={`${s.button} ${s[tone]} ${big ? s.big : ''}`}
    data-first={first ? '' : undefined}
    disabled={disabled}
    aria-label={label}
    title={label}
    onPointerEnter={(e) => e.pointerType === 'mouse' && sfx('hover')}
    onClick={() => {
      if (sound !== null) sfx(sound ?? (tone === 'back' ? 'back' : 'click'));
      onPick();
    }}
  >
    {icon && <Icon id={icon} />}
    {children !== undefined && <span>{children}</span>}
  </button>
);
