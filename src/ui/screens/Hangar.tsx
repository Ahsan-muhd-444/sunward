import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { IconId } from '@/content/icons';
import { SECTORS } from '@/content/sectors';
import { SHIP_ORDER, SHIPS, UPGRADE_ORDER, UPGRADES, upgradeCost, type UpgradeId } from '@/content/ships';
import { app } from '@/game/app';
import { device } from '@/game/input';
import { buyShip, buyUpgrade, endlessOpen, profile, refundUpgrades, sectorOpen } from '@/game/profile';
import { useStore } from '@/game/store';
import type { ShipId } from '@/sim/types';
import { Button } from '../common/Button';
import { thousands } from '../common/format';
import { Icon } from '../common/Icon';
import { More } from '../common/More';
import { Portrait } from '../common/Portrait';
import { sfx } from '../common/sfx';
import { TopBar } from '../common/TopBar';
import { useMore } from '../common/useMore';
import { PowerRoad } from './PowerRoad';
import s from './Hangar.module.css';

const UPGRADE_ICONS: Record<UpgradeId, IconId> = {
  hull: 'hull',
  shield: 'shield',
  regen: 'recharge',
  damage: 'target',
  rate: 'rate',
  missiles: 'missile',
  preheat: 'power',
  nova: 'nova',
  overdrive: 'overdrive',
  thrusters: 'dash',
  magnet: 'magnet',
};

const GROUPS = ['Defence', 'Weapons', 'Systems'] as const;
const BARS = [
  ['speed', 'Speed'],
  ['shield', 'Shield'],
  ['hull', 'Hull'],
  ['firepower', 'Firepower'],
] as const;

/** The level as a ring with one piece per step. */
const Ring = ({ level, max }: { level: number; max: number }) => {
  const r = 29;
  const gap = 9;
  const step = 360 / max;
  const at = (deg: number): string => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(32 + Math.cos(a) * r).toFixed(2)} ${(32 + Math.sin(a) * r).toFixed(2)}`;
  };
  return (
    <svg viewBox="0 0 64 64" className={s.ring} aria-hidden="true">
      {Array.from({ length: max }, (_, i) => (
        <path
          key={i}
          d={`M${at(i * step + gap / 2)}A${r} ${r} 0 ${step - gap > 180 ? 1 : 0} 1 ${at((i + 1) * step - gap / 2)}`}
          data-on={i < level ? '' : undefined}
        />
      ))}
    </svg>
  );
};

const Ship = ({ id }: { id: ShipId }) => {
  const p = useStore(profile, (x) => x);
  const def = SHIPS[id];
  const owned = p.owned.includes(id);
  const buy = (): void => {
    const patch = buyShip(p, id);
    if (!patch) {
      sfx('error');
      return;
    }
    sfx('buy');
    profile.set(patch);
    if (patch.owned!.length === SHIP_ORDER.length) app.award('fleet');
  };
  return (
    <section className={s.ship} key={id} data-locked={owned ? undefined : ''}>
      <h2>{def.name}</h2>
      <p className={s.role}>{def.role}</p>
      <p className={s.text}>{def.text}</p>
      <dl className={s.bars}>
        {BARS.map(([key, name]) => (
          <div key={key}>
            <dt>{name}</dt>
            <dd
              style={{ '--part': def.bars[key] } as CSSProperties}
              aria-label={`${Math.round(def.bars[key] * 100)} of 100`}
            />
          </div>
        ))}
      </dl>
      {!owned && (
        <Button tone="go" icon="salvage" sound={null} disabled={p.salvage < def.cost} onPick={buy}>
          {p.salvage < def.cost ? `Costs ${thousands(def.cost)}` : `Buy for ${thousands(def.cost)}`}
        </Button>
      )}
    </section>
  );
};

const Fleet = ({ viewing }: { viewing: ShipId }) => {
  const owned = useStore(profile, (p) => p.owned);
  return (
    <div className={s.fleet} role="radiogroup" aria-label="Ship">
      {SHIP_ORDER.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={id === viewing}
          // A small window hides the names below the pictures.
          aria-label={owned.includes(id) ? SHIPS[id].name : `${SHIPS[id].name}, not bought yet`}
          className={s.slot}
          data-first={id === viewing ? '' : undefined}
          data-locked={owned.includes(id) ? undefined : ''}
          onPointerEnter={(e) => e.pointerType === 'mouse' && sfx('hover')}
          onClick={() => {
            if (id === viewing) return;
            sfx('click');
            if (owned.includes(id)) profile.set({ ship: id });
            app.viewShip(id);
          }}
        >
          <Portrait name={`ships/${id}`} />
          <span>
            {SHIPS[id].name}
            {!owned.includes(id) && <Icon id="lock" size="0.9em" />}
          </span>
        </button>
      ))}
    </div>
  );
};

const BENCHES = [
  ['upgrades', 'Upgrades'],
  ['road', 'Power road'],
] as const;

/** Two workbenches: one for salvage, one for powers. */
const Benches = () => {
  const bench = useStore(app.state, (a) => a.bench);
  return (
    <div className={s.benches} role="tablist">
      {BENCHES.map(([id, name]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === bench}
          onPointerEnter={(e) => e.pointerType === 'mouse' && sfx('hover')}
          onClick={() => {
            if (id === bench) return;
            sfx('click');
            app.state.set({ bench: id, station: null });
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
};

/** What the upgrade does, now and after the next step. */
const Detail = ({ id, level, salvage, touch }: { id: UpgradeId; level: number; salvage: number; touch: boolean }) => {
  const def = UPGRADES[id];
  const missing = upgradeCost(id, level) - salvage;
  return (
    <>
      <h2>{def.name}</h2>
      <p>{def.text}</p>
      <dl>
        <div>
          <dt>Now</dt>
          <dd>{level > 0 ? def.effect(level) : 'Standard'}</dd>
        </div>
        {level < def.max && (
          <div className={s.next}>
            <dt>Next</dt>
            <dd>{def.effect(level + 1)}</dd>
          </div>
        )}
      </dl>
      {touch && level < def.max && (
        <p className={s.tap}>
          {missing > 0 ? `You need ${thousands(missing)} more salvage.` : 'Tap it again to buy it.'}
        </p>
      )}
    </>
  );
};

const Upgrades = () => {
  const p = useStore(profile, (x) => x);
  const touch = useStore(device, (d) => d.current === 'touch');
  const [shown, setShown] = useState<UpgradeId | null>(touch ? null : 'hull');
  /** What was shown when the finger came down. */
  const before = useRef<UpgradeId | null>(null);
  const [flash, setFlash] = useState<{ id: UpgradeId; key: number } | null>(null);
  const spent = Object.values(p.upgrades).some((l) => l > 0);

  const buy = (id: UpgradeId): void => {
    const patch = buyUpgrade(p, id);
    if (!patch) {
      sfx('error');
      return;
    }
    const now = patch.upgrades![id]!;
    sfx('buy', 0.94 + now * 0.05);
    setFlash({ id, key: Date.now() });
    profile.set(patch);
    if (now === UPGRADES[id].max) app.award('maxed');
  };

  return (
    <section className={s.upgrades}>
      {GROUPS.map((group) => (
        <div key={group} className={s.group}>
          <h3>{group}</h3>
          <div>
            {UPGRADE_ORDER.filter((id) => UPGRADES[id].group === group).map((id) => {
              const own = p.upgrades[id] ?? 0;
              const full = own >= UPGRADES[id].max;
              const cost = upgradeCost(id, own);
              return (
                <button
                  key={id}
                  type="button"
                  className={s.upgrade}
                  data-shown={id === shown ? '' : undefined}
                  data-full={full ? '' : undefined}
                  data-poor={!full && cost > p.salvage ? '' : undefined}
                  aria-label={`${UPGRADES[id].name}, level ${own} of ${UPGRADES[id].max}, ${full ? 'complete' : `next level costs ${cost}`}`}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== 'mouse') return;
                    sfx('hover');
                    setShown(id);
                  }}
                  onPointerDown={() => (before.current = shown)}
                  onFocus={(e) => {
                    setShown(id);
                    // The description must not cover the dial that it describes.
                    e.currentTarget.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                  }}
                  onClick={() => {
                    // A finger cannot point without pressing. So its first tap only shows what the upgrade does.
                    if (full || (touch && before.current !== id)) sfx('tick');
                    else buy(id);
                  }}
                >
                  <span className={s.dial}>
                    <Ring level={own} max={UPGRADES[id].max} />
                    <Icon id={UPGRADE_ICONS[id]} size="1.9rem" />
                    {flash?.id === id && <i key={flash.key} className={s.flash} />}
                  </span>
                  <span className={s.cost}>{full ? 'Full' : thousands(cost)}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className={s.shelf}>
        <More />
        <div className={s.detail}>
          {shown ? (
            <Detail id={shown} level={p.upgrades[shown] ?? 0} salvage={p.salvage} touch={touch} />
          ) : (
            <p>Tap an upgrade to see what it does. Tap it again to buy it.</p>
          )}
        </div>
      </div>
      {spent && (
        <button
          type="button"
          className={s.refund}
          onClick={() => {
            sfx('back');
            profile.set(refundUpgrades(p));
          }}
        >
          Take all upgrades out and get the salvage back
        </button>
      )}
    </section>
  );
};

export const Hangar = () => {
  const viewing = useStore(app.state, (a) => a.viewing);
  const sector = useStore(app.state, (a) => a.sector);
  const endless = useStore(app.state, (a) => a.endless);
  const owned = useStore(profile, (p) => p.owned.includes(viewing));
  const bench = useStore(app.state, (a) => a.bench);
  const open = useStore(profile, (p) => (endless ? endlessOpen(p) : sectorOpen(p, sector)));
  const at = useRef({ x: 0, y: 0, on: false });
  const table = useRef<HTMLDivElement>(null);
  const workshop = useMore<HTMLDivElement>();
  const launch = {
    tone: 'go',
    sound: 'start',
    disabled: !owned || !open,
    onPick: () => app.launch(),
  } as const;

  useLayoutEffect(() => {
    const place = (): void => {
      if (table.current) app.hangar?.fit(table.current.getBoundingClientRect(), window.innerWidth, window.innerHeight);
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, []);

  return (
    <main className={s.screen} data-layer="">
      <div
        ref={table}
        className={s.turntable}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          at.current = { x: e.clientX, y: e.clientY, on: true };
        }}
        onPointerMove={(e) => {
          const a = at.current;
          if (!a.on) return;
          app.hangar?.drag(e.clientX - a.x, e.clientY - a.y);
          a.x = e.clientX;
          a.y = e.clientY;
        }}
        onPointerUp={() => {
          at.current.on = false;
          app.hangar?.drop();
        }}
        onPointerCancel={() => {
          at.current.on = false;
          app.hangar?.drop();
        }}
      />
      <TopBar title="Hangar">
        {/* On a phone the button below would be out of sight. */}
        <span className={s.launch}>
          <Button {...launch}>{launch.disabled ? 'Locked' : 'Launch'}</Button>
        </span>
      </TopBar>
      <Ship id={viewing} />
      <Fleet viewing={viewing} />
      <div ref={workshop} className={s.panel}>
        <Benches />
        {bench === 'road' ? <PowerRoad ship={viewing} /> : <Upgrades />}
        <Button {...launch} big>
          {open
            ? `Launch to ${endless ? 'Endless' : SECTORS[sector].name}`
            : `${endless ? 'Endless' : SECTORS[sector].name} is locked`}
        </Button>
      </div>
    </main>
  );
};
