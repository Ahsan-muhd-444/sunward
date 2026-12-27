import { clamp, easeOutBack, lerp } from '@/core/math';
import type { Boss, BossPart } from '@/sim/types';
import { beamAt, HOOKS, yokeAt } from '../../models/bosses/loom';
import { alive, BossView, CoreGlow, EMBER, HIT, openAt, PALE, Piece, SOFT } from './base';
import { Threads } from './threads';

const KEYS = ['spindle0', 'spindle1', 'spindle2', 'spindle3', 'spindle4', 'spindle5', 'spare0', 'spare1'] as const;
/** The place where each of them hangs. The spare ones use the hooks of the second and the fifth. */
const HOOK_OF = [0, 1, 2, 3, 4, 5, 1, 4] as const;

/** Threads between the yoke and the beam, and the hook of the spindle that holds them. -1 is the core. */
const WARP = Array.from({ length: 44 }, (_, i) => {
  const x = (i < 22 ? -1 : 1) * (2.1 + (i % 22) * 0.625);
  const [, y0, z0] = yokeAt(x);
  const [, y1, z1] = beamAt(x);
  return { x, y0, z0, y1: y1 + 0.7, z1, hook: HOOKS.findIndex((h) => Math.abs(h - x) < 2.11) };
});

/** A weaving loom from edge to edge. Whoever breaks a spindle cuts its threads. */
export class LoomView extends BossView {
  private readonly beam = new Piece('loomBeam', this.body);
  private readonly core = new CoreGlow(2.45, this.body);
  /** Two halves that hide the core: the right one and the left one. */
  private readonly shuttle = [1, -1].map((side) => {
    const half = new Piece('loomShuttle', this.body);
    half.scale.x = side;
    return half;
  });
  private readonly spindles = KEYS.map((key) => {
    const piece = new Piece('loomSpindle', this.body);
    this.pieces.set(key, piece);
    return piece;
  });
  /** How far each spindle is folded out, 0 to 1. Below 0 nobody has looked yet. */
  private readonly out = KEYS.map(() => -1);
  /** Who holds the threads of each hook. */
  private readonly holders: (BossPart | null)[] = HOOKS.map(() => null);
  private readonly threads = new Threads(80, this.body);
  private last = 0;

  constructor(size: number) {
    super(size);
    this.pieces.set('core', this.core.mesh);
  }

  protected animate(b: Boss, alpha: number, time: number): void {
    const dt = clamp(time - this.last, 0, 0.1);
    this.last = time;
    const core = this.part(b, 'core');
    const open = openAt(b, alpha);
    this.beam.look.fx.set(core.flash * 0.1, clamp(1 - b.hp / b.maxHp, 0, 1) * 0.75, b.rage * 0.3, 0);

    const { mesh } = this.core;
    this.ride(mesh, core, b, alpha);
    mesh.visible = core.state !== 'dead';
    this.core.set(0.3 + open * 0.5 + core.charge * 0.5 + b.rage * 0.12, core.flash * SOFT, time);
    for (let i = 0; i < 2; i++) {
      const half = this.shuttle[i]!;
      const s = i === 0 ? 1 : -1;
      const shake = core.charge * 0.05 * Math.sin(time * 61 + i * 2);
      half.position.set(mesh.position.x + s * (open * 2.75 + shake), open * 0.15, mesh.position.z);
      half.rotation.y = s * open * 0.55;
      half.look.fx.set(core.flash * HIT, 0, core.charge * 0.8, 0);
    }

    this.holders.fill(null);
    for (let i = 0; i < KEYS.length; i++) this.hang(i, this.part(b, KEYS[i]!), b, alpha, dt);
    this.weave(b, core, open, time);
  }

  private hang(i: number, p: BossPart, b: Boss, alpha: number, dt: number): void {
    const piece = this.spindles[i]!;
    const before = this.out[i]!;
    piece.visible = alive(p);
    if (piece.visible) this.holders[HOOK_OF[i]!] = p;
    // A spare one swings out of the beam. The others hang there from the beginning.
    this.out[i] = !piece.visible ? 0 : before < 0 ? 1 : Math.min(1, Math.max(before, 0.12) + dt * 2.6);
    const k = easeOutBack(this.out[i]!);
    this.ride(piece, p, b, alpha);
    piece.scale.setScalar(lerp(0.3, 1, k));
    piece.position.y += (1 - k) * 1.9;
    piece.rotation.y = lerp(p.pangle, p.angle, alpha);
    piece.show(p, b.rage * 0.25);
  }

  /** All threads that are still held by something. */
  private weave(b: Boss, core: BossPart, open: number, time: number): void {
    const { threads, holders } = this;
    const { rage } = b;
    threads.begin(time);
    for (const t of WARP) {
      const p = t.hook < 0 ? core : holders[t.hook];
      if (!p || p.state === 'dead') continue;
      const heat = p.charge;
      const power = 2.1 + heat * 4 + rage * 1.2;
      threads.add(t.x, t.y0, t.z0, t.x, t.y1, t.z1, 0.17, EMBER, power, 0.35 + heat, 0.8 + heat);
    }
    for (let i = 0; i < HOOKS.length; i++) {
      const p = holders[i];
      if (!p) continue;
      const x = HOOKS[i]!;
      const power = 1.5 + p.charge * 4;
      const speed = 0.5 + p.charge * 1.4;
      // From the spindle to its neighbours: the net that it is weaving
      const next = i + 1 < HOOKS.length && i !== 2 ? holders[i + 1] : null;
      if (next) threads.add(x + 1.1, -0.1, 1.6, HOOKS[i + 1]! - 1.1, -0.1, 1.6, 0.2, PALE, power, speed, 1);
      if (i === 2 || i === 3) {
        const s = i === 2 ? -1 : 1;
        threads.add(x - s * 1.1, -0.1, 1.6, s * (4.4 + open * 1.6), 0, 0.8 - open, 0.2, PALE, power, speed, 1);
      }
    }
    threads.end();
  }
}
