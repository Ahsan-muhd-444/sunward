import type { WebGLProgram, WebGLRenderer } from 'three';

/** three.js can ask without waiting whether a shader is finished. The type definitions do not know that yet. */
type Program = WebGLProgram & { isReady?: () => boolean };

/**
 * Lets the browser build many shaders at the same time.
 *
 * Normally a shader is built when something is drawn with it for the first time, and the page stands still
 * until it is finished. For 50 shaders in a row that is several seconds. If the browser gets the whole list
 * first, it uses all cores of the processor, and the page can do something else in the meantime.
 */
export class ShadersAhead {
  private readonly programs = new Set<Program>();

  constructor(private readonly renderer: WebGLRenderer) {}

  /** Runs drawing code without drawing: three.js only asks for the shaders that it would need. */
  ask(drawing: () => void): void {
    const { renderer, programs } = this;
    const { render } = renderer;
    renderer.render = (scene, camera) => void renderer.compile(scene, camera);
    try {
      drawing();
    } finally {
      renderer.render = render;
    }
    for (const program of (renderer.info.programs ?? []) as Program[]) {
      if (programs.has(program)) continue;
      programs.add(program);
      // A planet is thrown away when the next sector comes, and three.js would delete its shader as well.
      program.usedTimes++;
    }
  }

  /** The part of the shaders that is finished, from 0 to 1. */
  get done(): number {
    let ready = 0;
    for (const program of this.programs) if (program.isReady?.() ?? true) ready++;
    return this.programs.size > 0 ? ready / this.programs.size : 1;
  }
}
