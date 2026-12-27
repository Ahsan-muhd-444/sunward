import { describe, expect, it } from 'vitest';
import { ScriptRunner, type Script } from '@/core/script';

const DT = 1 / 120;
const run = (r: ScriptRunner, seconds: number, each: () => void = () => {}): void => {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    each();
    r.update(DT);
  }
};

describe('ScriptRunner', () => {
  it('waits for the time a script asks for', () => {
    const r = new ScriptRunner();
    const log: string[] = [];
    r.start(
      (function* (): Script {
        log.push('start');
        yield 0.5;
        log.push('end');
      })(),
    );
    run(r, 0.45);
    expect(log).toEqual(['start']);
    run(r, 0.1);
    expect(log).toEqual(['start', 'end']);
    expect(r.idle).toBe(true);
  });

  it('does not drift over many short waits', () => {
    const r = new ScriptRunner();
    let ticks = 0;
    r.start(
      (function* (): Script {
        for (;;) {
          ticks++;
          yield 0.013;
        }
      })(),
    );
    run(r, 13);
    expect(Math.abs(ticks - 1000)).toBeLessThanOrEqual(2);
  });

  it('waits for a condition', () => {
    const r = new ScriptRunner();
    let ready = false;
    let done = false;
    r.start(
      (function* (): Script {
        yield () => ready;
        done = true;
      })(),
    );
    run(r, 1);
    expect(done).toBe(false);
    ready = true;
    run(r, 2 * DT);
    expect(done).toBe(true);
  });

  it('stops scripts by name', () => {
    const r = new ScriptRunner();
    const count = { a: 0, b: 0 };
    const counter = function* (key: 'a' | 'b'): Script {
      for (;;) {
        count[key]++;
        yield 0.1;
      }
    };
    r.start(counter('a'), 'a');
    r.start(counter('b'), 'b');
    run(r, 0.5);
    r.stop('a');
    const before = count.a;
    run(r, 0.5);
    expect(count.a).toBe(before);
    expect(count.b).toBeGreaterThan(before);
    expect(r.running('a')).toBe(false);
    expect(r.running('b')).toBe(true);
    r.stopAll();
    expect(r.idle).toBe(true);
  });

  it('a script may start or stop others while it runs', () => {
    const r = new ScriptRunner();
    const log: string[] = [];
    r.start(
      (function* (): Script {
        r.start(
          (function* (): Script {
            log.push('child');
            yield 1;
            log.push('never');
          })(),
          'child',
        );
        yield 0.2;
        r.stopAll();
        log.push('parent');
      })(),
    );
    run(r, 3);
    expect(log).toEqual(['child', 'parent']);
  });

  it('reports a script that would freeze the game', () => {
    const r = new ScriptRunner();
    r.start(
      (function* (): Script {
        for (;;) yield 0;
      })(),
      'stuck',
    );
    expect(() => r.update(DT)).toThrow('Script "stuck" never waits');
  });
});
