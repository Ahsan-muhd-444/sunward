import { useEffect, useState } from 'react';
import { settings } from '@/game/settings';
import { useStore } from '@/game/store';
import s from './Corner.module.css';
import { Icon } from './Icon';
import { sfx } from './sfx';

const GROW =
  'M3 3h7v2.400H5.400V10H3zM14 3h7v7h-2.400V5.400H14zM3 14h2.400v4.600H10V21H3zM18.600 14H21v7h-7v-2.400h4.600z';
const SHRINK =
  'M7.600 3H10v7H3V7.600h4.600zM14 3h2.400v4.600H21V10h-7zM3 14h7v7H7.600v-4.600H3zM14 14h7v2.400h-4.600V21H14z';

/** Sound and full screen, always at the same place. */
export const Corner = () => {
  const silent = useStore(settings, (x) => x.master === 0);
  const [full, setFull] = useState(document.fullscreenElement !== null);

  useEffect(() => {
    const update = (): void => setFull(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  return (
    <div className={s.corner}>
      <button
        type="button"
        aria-label={silent ? 'Turn sound on' : 'Turn sound off'}
        title={silent ? 'Turn sound on' : 'Turn sound off'}
        onClick={() => {
          settings.set({ master: silent ? 0.8 : 0 });
          sfx('click');
        }}
      >
        <Icon id={silent ? 'mute' : 'sound'} size="1.35rem" />
      </button>
      {document.fullscreenEnabled && (
        <button
          type="button"
          aria-label={full ? 'Leave full screen' : 'Full screen'}
          title={full ? 'Leave full screen' : 'Full screen'}
          onClick={() => {
            sfx('click');
            if (full) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={full ? SHRINK : GROW} />
          </svg>
        </button>
      )}
    </div>
  );
};
