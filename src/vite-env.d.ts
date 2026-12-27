/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Changes with every build. */
  readonly BUILD?: string;
}

declare module 'virtual:synth-worklet' {
  /** Bundled source of src/audio/synth.worklet.ts. */
  const code: string;
  export default code;
}

declare module 'virtual:sfx-worker' {
  /** Bundled source of src/audio/sfx.worker.ts. */
  const code: string;
  export default code;
}
