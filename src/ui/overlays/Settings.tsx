import { useEffect, useState } from 'react';
import { app } from '@/game/app';
import { ACTIONS, bindKey, DEFAULT_KEYS, settings, type KeySlot } from '@/game/settings';
import { useStore } from '@/game/store';
import { shortGpuName } from '@/render/gpu';
import { QUALITIES } from '@/render/quality';
import { Button } from '../common/Button';
import { Choice, Slider, Switch } from '../common/controls';
import { keyName } from '../common/keys';
import { sfx } from '../common/sfx';
import { Sheet } from '../common/Sheet';
import s from './Settings.module.css';

const KeyTable = () => {
  const keys = useStore(settings, (x) => x.keys);
  const [waiting, setWaiting] = useState<KeySlot | null>(null);

  useEffect(() => {
    if (!waiting) return undefined;
    // Listens before everything else, so the new key does not also press a button.
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code !== 'Escape' || waiting.action === 'pause')
        settings.set({ keys: bindKey(settings.get().keys, waiting, e.code) });
      sfx('click');
      setWaiting(null);
    };
    const cancel = (): void => setWaiting(null);
    addEventListener('keydown', onKey, true);
    addEventListener('pointerdown', cancel);
    return () => {
      removeEventListener('keydown', onKey, true);
      removeEventListener('pointerdown', cancel);
    };
  }, [waiting]);

  return (
    <div className={s.keys}>
      {ACTIONS.map(({ id, name }) => (
        <div key={id} className={s.bind}>
          <span>{name}</span>
          {([0, 1] as const).map((index) => {
            const active = waiting?.action === id && waiting.index === index;
            const code = keys[id][index];
            return (
              <button
                key={index}
                type="button"
                className={s.key}
                data-active={active ? '' : undefined}
                data-empty={code ? undefined : ''}
                aria-label={`${name}, ${index === 0 ? 'first' : 'second'} key: ${keyName(code)}`}
                onClick={() => {
                  sfx('tick');
                  setWaiting({ action: id, index });
                }}
              >
                {active ? 'Press a key' : code ? keyName(code) : 'Add'}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
};

export const Settings = () => {
  const o = useStore(settings, (x) => x);
  const set = settings.set.bind(settings);
  const chosen = app.engine?.quality.id ?? 'high';
  return (
    <Sheet
      title="Settings"
      aside={
        <Button
          onPick={() => {
            set({ keys: { ...DEFAULT_KEYS } });
          }}
        >
          Reset keys
        </Button>
      }
    >
      <div className={s.columns}>
        <section>
          <h2>Picture</h2>
          <Choice
            name="Quality"
            value={o.quality}
            options={[
              { id: 'auto', label: 'Auto' },
              { id: 'low', label: 'Low' },
              { id: 'medium', label: 'Medium' },
              { id: 'high', label: 'High' },
              { id: 'ultra', label: 'Ultra' },
            ]}
            onChange={(quality) => set({ quality })}
          />
          <p className={s.note}>
            Running on {QUALITIES[chosen].name} with {shortGpuName(app.engine?.gpu ?? '') || 'your graphics card'}.
          </p>
          <Choice
            name="Camera"
            value={o.camera}
            options={[
              { id: 'cinematic', label: 'Cinematic' },
              { id: 'arcade', label: 'Arcade' },
              { id: 'chase', label: 'Chase' },
            ]}
            onChange={(camera) => set({ camera })}
          />
          <Slider name="Camera shake" value={o.shake} onChange={(shake) => set({ shake })} />
          <Slider
            name="Size of the display"
            min={0.8}
            max={1.3}
            value={o.hudScale}
            onChange={(hudScale) => set({ hudScale })}
          />
          <Switch
            name="Steady frame rate"
            text="Adjusts resolution and rhythm to what your graphics card can do"
            on={o.adaptive}
            onChange={(adaptive) => set({ adaptive })}
          />
          <Switch
            name="Battery saver"
            text="Half the frame rate on fast screens"
            on={o.saver}
            onChange={(saver) => set({ saver })}
          />
          <Switch name="Show frame rate" on={o.showFps} onChange={(showFps) => set({ showFps })} />
        </section>
        <section>
          <h2>Sound</h2>
          <Slider name="Everything" value={o.master} onChange={(master) => set({ master })} />
          <Slider name="Music" value={o.music} onChange={(music) => set({ music })} />
          <Slider name="Effects" value={o.sfx} onChange={(v) => set({ sfx: v })} />
          <h2 className={s.second}>Comfort</h2>
          <Switch
            name="Fire on its own"
            text="You only steer"
            on={o.autoFire}
            onChange={(autoFire) => set({ autoFire })}
          />
          <Switch
            name="Clear enemy shots"
            text="A dark rim around every shot"
            on={o.clearShots}
            onChange={(clearShots) => set({ clearShots })}
          />
          <Switch
            name="Softer flashes"
            text="For eyes that do not like bright light"
            on={o.softFlashes}
            onChange={(softFlashes) => set({ softFlashes })}
          />
        </section>
        <section>
          <h2>Controls</h2>
          <Switch
            name="Steer with the mouse"
            text="The ship follows the pointer"
            on={o.mouse}
            onChange={(mouse) => set({ mouse })}
          />
          <Switch name="Gamepad rumble" on={o.rumble} onChange={(rumble) => set({ rumble })} />
          <KeyTable />
        </section>
      </div>
    </Sheet>
  );
};
