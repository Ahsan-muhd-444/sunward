/**
 * Lets the autopilot fly in the real game and measures how smooth it is.
 *
 *   node tools/flight.ts [sector] [seconds] [quality] [width] [height]
 *
 * GPU=low uses the graphics built into the processor. BOSS=1 jumps to the boss, WAVE=4 to a wave.
 * The jump itself keeps the browser busy and costs one slow picture shortly after it. To see a boss
 * arrive like in a real flight, use WAVE=10 and 45 seconds.
 * LESSON=1 shows the hints of the first flight. WATCH=1 also tells when something is drawn for the first time.
 * CSS='...' adds styles, for example to hide a part of the display and see what it costs.
 * TRACE=1 records what the browser itself does and lists the long tasks around every slow picture.
 * TRACE=pipelines lists only the drawing code that Chrome had to prepare during the flight.
 * SAVE=file.json keeps the time of every picture for tools/graph.ts.
 * Run nothing else at the same time, or the numbers are wrong.
 */
import { writeFileSync } from 'node:fs';
import { openBrowser } from './browser.ts';
import type { Saved } from './graph.ts';
import { seasoned } from './pilot.ts';

const [, , sector = 'rime', seconds = '20', quality = 'auto', width = '1920', height = '1080'] = process.argv;
const browser = await openBrowser();

interface Frame {
  /** Milliseconds since the last picture. */
  gap: number;
  /** Milliseconds of script for this picture. */
  work: number;
  t: number;
  events: string;
  programs: number;
}

interface TraceEvent {
  name: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  ph: string;
  args: Record<string, unknown>;
}

/** Reads a recording of Chrome. A long one does not fit into one string, but every event has its own line. */
const important = (file: Buffer): TraceEvent[] => {
  const list: TraceEvent[] = [];
  // The first line only opens the list. The last event is followed by things about the computer.
  for (let from = file.indexOf('\n') + 1, last = false; from > 0 && !last;) {
    const to = file.indexOf('\n', from);
    const line = file.toString('utf8', from, to < 0 ? file.length : to);
    last = to < 0 || line.endsWith('],"metadata":');
    const e = JSON.parse(line.replace(/(\],"metadata":|\]\}|,)$/, '')) as TraceEvent;
    if (e.ph === 'M' || (e.dur ?? 0) > 2500 || /^(flight|slow .*|createGraphicsPipeline)$/.test(e.name)) list.push(e);
    from = to + 1;
  }
  return list;
};

try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('ERROR', m.text().slice(0, 300)));
  await page.addInitScript(
    ([q, profile]) => {
      localStorage.setItem('sunward:settings', JSON.stringify({ quality: q }));
      localStorage.setItem('sunward:profile-3', JSON.stringify(profile));
    },
    [quality, process.env.LESSON === '1' ? {} : seasoned] as const,
  );
  await page.goto(process.env.URL ?? 'http://localhost:5173/');
  await page.waitForFunction('window.sunward && window.sunward.state.get().ready', null, { timeout: 60_000 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);

  const trace = process.env.TRACE !== undefined;
  const categories = [
    'blink.user_timing',
    'gpu',
    'viz',
    'cc',
    'blink',
    'devtools.timeline',
    'skia',
    'skia.shaders',
    'disabled-by-default-skia',
    'disabled-by-default-skia.shaders',
    'disabled-by-default-gpu.service',
    'disabled-by-default-skia.gpu',
    'gpu.angle',
    'toplevel',
  ];
  if (trace) await browser.startTracing(page, { categories });

  const r = await page.evaluate(
    async ([place, time, boss, watch, hide, wave]) => {
      const app = (window as unknown as { sunward: import('../src/game/app').App }).sunward;
      const { Bot } = (await import('/src/sim/bot.ts' as string)) as typeof import('../src/sim/bot');
      const engine = app.engine!;
      const bot = new Bot(1);
      engine.input.poll = () => bot.think(app.session!.world);
      document.hasFocus = () => true;
      app.launch({ mode: 'sector', sector: place as never, seed: 7 });
      await new Promise((done) => setTimeout(done, 1600));
      const { world } = app.session!;
      world.player.stats.lives = world.player.lives = 99;
      if (boss || wave > 0) {
        // Fast forward.
        const pilot = new Bot(1);
        for (let i = 0; i < 120 * 300 && (boss ? !world.boss : world.waveIndex < wave); i++) {
          world.step(pilot.think(world));
          if (i % 32 === 0) world.drainEvents();
        }
      }
      performance.mark('flight');
      if (hide) document.head.insertAdjacentHTML('beforeend', `<style>${hide}</style>`);
      const frames: Frame[] = [];
      let last = 0;
      let events = '';
      const { sound } = engine;
      const handle = sound.handle.bind(sound);
      let from = 0;
      const frame = app.session!.frame.bind(app.session!);
      app.session!.frame = (dt: number) => {
        from = performance.now();
        return frame(dt);
      };
      sound.handle = (list, w) => {
        events = [...new Set(list.map((e) => e.t))]
          .filter((t) => !['fire', 'hit', 'droneFire', 'launch', 'graze', 'enemyFire'].includes(t))
          .join(' ');
        handle(list, w);
      };
      const programs = (): number => engine.stage.renderer.info.programs?.length ?? 0;
      const known = new Set(engine.stage.renderer.info.programs?.map((x) => x.cacheKey));
      let size = '';
      // What the graphics card itself says about its work.
      const gpuTimes: number[] = [];
      const timer = (engine as unknown as { timer: { read: () => number | null } }).timer;
      const read = timer.read.bind(timer);
      timer.read = () => {
        const ms = read();
        if (ms !== null) gpuTimes.push(ms);
        return ms;
      };
      const drawn = new Set<number>();
      engine.afterFrame.add(() => {
        const now = document.timeline.currentTime as number;
        for (const x of engine.stage.renderer.info.programs ?? []) {
          if (known.has(x.cacheKey)) continue;
          known.add(x.cacheKey);
          const users = new Set<string>();
          for (const root of [engine.stage.scene, engine.stage.far]) {
            root.traverse((o) => {
              const m = (o as import('three').Mesh).material;
              for (const one of [m].flat()) {
                if (
                  one &&
                  (engine.stage.renderer.properties.get(one) as { currentProgram?: unknown }).currentProgram === x
                )
                  users.add(
                    `${o.parent?.name || o.parent?.type}>${o.name || o.type}:${one.type} order ${o.renderOrder}`,
                  );
              }
            });
          }
          events += ` NEW SHADER for ${[...users].join(', ') || 'something hidden'}`;
        }
        if (watch) {
          // Things that are drawn for the first time.
          for (const root of [engine.stage.scene, engine.stage.far]) {
            root.traverseVisible((o) => {
              const m = o as import('three').InstancedMesh;
              const geo = m.geometry as import('three').InstancedBufferGeometry | undefined;
              if (
                !geo ||
                drawn.has(o.id) ||
                (m.isInstancedMesh && m.count === 0) ||
                geo.instanceCount === 0 ||
                geo.drawRange.count === 0
              )
                return;
              drawn.add(o.id);
              events += ` FIRST ${o.parent?.name || ''}>${o.name || o.type} order ${o.renderOrder} ${(m.material as { type?: string }).type}`;
            });
          }
        }
        const s = `${engine.pacer.scale}/${engine.pacer.every}`;
        if (s !== size) events += ` SIZE ${s}`;
        size = s;
        if (last)
          frames.push({ gap: now - last, work: performance.now() - from, t: world.time, events, programs: programs() });
        if (last && now - last > 20) performance.mark(`slow ${(now - last).toFixed(0)}`);
        last = now;
      });
      await new Promise((done) => setTimeout(done, time as number));
      const p = engine.pacer;
      const { waveIndex, boss: enemy } = app.session!.world;
      return {
        ended: `in wave ${waveIndex}${enemy ? `, with the boss at ${Math.round((100 * enemy.hp) / enemy.maxHp)} %` : ''}`,
        frames,
        gpuTimes,
        gpu: engine.gpu,
        quality: engine.quality.name,
        refresh: p.refresh,
        every: p.every,
        scale: p.scale,
        size: `${engine.canvas.width}x${engine.canvas.height}`,
      };
    },
    [
      sector,
      Number(seconds) * 1000,
      process.env.BOSS === '1',
      process.env.WATCH === '1',
      process.env.CSS ?? '',
      Number(process.env.WAVE ?? 0),
    ] as const,
  );

  if (trace) {
    const traceEvents = important(await browser.stopTracing());
    const names = new Map<string, string>();
    for (const e of traceEvents)
      if (e.ph === 'M' && (e.name === 'process_name' || e.name === 'thread_name'))
        names.set(e.name === 'process_name' ? `${e.pid}` : `${e.pid}/${e.tid}`, String(e.args.name));
    // Chrome's own drawing code that was not prepared while the game was loading.
    const begin = traceEvents.find((e) => e.name === 'flight')!.ts;
    for (const e of traceEvents.filter((x) => x.name === 'createGraphicsPipeline').sort((a, b) => a.ts - b.ts)) {
      console.log(
        `  ${((e.ts - begin) / 1e6).toFixed(2).padStart(6)} s  ${((e.dur ?? 0) / 1000).toFixed(1).padStart(5)} ms  ${names.get(`${e.pid}/${e.tid}`)}  ${String(e.args.desc).slice(0, 230)}`,
      );
    }
    for (const m of process.env.TRACE === 'pipelines' ? [] : traceEvents.filter((e) => e.name.startsWith('slow '))) {
      const gap = Number(m.name.slice(5)) * 1000;
      console.log(`--- ${m.name} ms`);
      const around = traceEvents.filter(
        (e) => (e.dur ?? 0) > 2500 && e.ts < m.ts && e.ts + e.dur! > m.ts - gap - 25_000,
      );
      for (const e of around.sort((a, b) => a.ts - b.ts).slice(0, 40)) {
        const args = JSON.stringify(e.args);
        console.log(
          `  ${((e.ts - m.ts) / 1000).toFixed(1).padStart(7)} ms, takes ${(e.dur! / 1000).toFixed(1).padStart(5)}  ${names.get(`${e.pid}`)}/${names.get(`${e.pid}/${e.tid}`)}  ${e.name} ${args.length > 2 ? args.slice(0, 160) : ''}`,
        );
      }
    }
  }

  // The first second is the change of the scene.
  const frames = r.frames.slice(Math.round(r.frames.length / Number(seconds)));
  if (process.env.SAVE) {
    const gaps = frames.map((f) => Math.round(f.gap * 100) / 100);
    const boss = frames.findIndex((f) => f.events.includes('bossWarning'));
    const saved: Saved = {
      sector,
      size: r.size,
      refresh: r.refresh,
      gaps,
      boss: boss < 0 ? null : gaps.slice(0, boss).reduce((a, b) => a + b, 0) / 1000,
    };
    writeFileSync(process.env.SAVE, JSON.stringify(saved));
  }
  const sorted = (key: 'gap' | 'work'): number[] => frames.map((f) => f[key]).sort((a, b) => a - b);
  const at = (list: number[], part: number): string =>
    list[Math.min(list.length - 1, Math.floor(list.length * part))]!.toFixed(1).padStart(5);
  const gaps = sorted('gap');
  const work = sorted('work');
  const period = 1000 / r.refresh;
  const stays = frames.map((f) => Math.round(f.gap / period));
  const usual = [...stays].sort((a, b) => a - b)[Math.floor(stays.length / 2)]!;
  const even = stays.filter((s) => s === usual).length / stays.length;
  console.log(
    `${r.gpu}\n${sector}${process.env.BOSS === '1' ? ' boss' : ''}, ${r.quality}, ${r.size} (size ${r.scale}), screen ${r.refresh} Hz, a picture every ${r.every} refresh`,
  );
  console.log(`${frames.length} pictures, ended ${r.ended}`);
  console.log(
    `pictures per second ${((1000 * frames.length) / frames.reduce((s, f) => s + f.gap, 0)).toFixed(1)}, evenly spaced ${(even * 100).toFixed(1)} %`,
  );
  console.log(`time between pictures: middle ${at(gaps, 0.5)}  99% ${at(gaps, 0.99)}  longest ${at(gaps, 1)} ms`);
  console.log(`script per picture:    middle ${at(work, 0.5)}  99% ${at(work, 0.99)}  longest ${at(work, 1)} ms`);
  if (r.gpuTimes.length > 100) {
    const list = [...r.gpuTimes].sort((a, b) => a - b);
    // Compared with the usual time of the same moment, so a slow change does not count.
    const jumps = r.gpuTimes
      .map((ms, i) => ms / r.gpuTimes.slice(Math.max(0, i - 18), i + 18).sort((a, b) => a - b)[Math.min(i, 18)]!)
      .sort((a, b) => a - b);
    const x = (part: number): string => jumps[Math.floor((jumps.length - 1) * part)]!.toFixed(2);
    console.log(
      `graphics card:         middle ${at(list, 0.5)}  99% ${at(list, 0.99)}  longest ${at(list, 1)} ms, spread 75% x${x(0.75)}  90% x${x(0.9)}  97% x${x(0.97)}`,
    );
  }
  let programs = frames[0]!.programs;
  const slow = frames.filter((f) => {
    const more = f.programs > programs;
    programs = f.programs;
    return more || f.events.includes('SIZE') || f.events.includes('FIRST') || f.gap > (usual + 1.5) * period;
  });
  for (const f of slow.slice(0, process.env.WATCH === '1' ? 60 : 14))
    console.log(
      `   ${f.gap.toFixed(0)} ms (script ${f.work.toFixed(0)}) at ${f.t.toFixed(1)} s, ${f.programs} programs, ${f.events}`,
    );
} finally {
  await browser.close();
}
