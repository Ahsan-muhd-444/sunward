import workerCode from 'virtual:sfx-worker';
import workletCode from 'virtual:synth-worklet';
import type { SongId } from './synth/song';
import type { SynthCommand } from './synth/core';
import { chord, type Chord } from './synth/theory';
import { MIX } from './sfx/mix';
import { LOOPS, RECIPES, SFX_RATE, type LoopId, type SfxId } from './sfx/recipes';
import type { SoundMessage } from './sfx.worker';

export interface PlayOptions {
  /** -1 left, 1 right. */
  pan?: number;
  gain?: number;
  rate?: number;
  /** Seconds from now. */
  delay?: number;
  /** Menu sounds are not muffled while the game is paused. */
  ui?: boolean;
}

export interface MusicOptions {
  fadeOut?: number;
  fadeIn?: number;
  wait?: 'now' | 'bar';
}

interface Loop {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const buffer = (data: Float32Array): AudioBuffer => {
  const b = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: SFX_RATE });
  b.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
  return b;
};

/** A room made of noise that fades and gets darker, different for each ear. */
const roomBuffer = (seconds: number, sampleRate: number): AudioBuffer => {
  const n = Math.floor(seconds * sampleRate);
  const b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate });
  for (let ch = 0; ch < 2; ch++) {
    const data = b.getChannelData(ch);
    let low = 0;
    let seed = 91 + ch * 577;
    for (let i = 0; i < n; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const t = i / n;
      low += (seed / 2147483648 - low) * (0.62 - 0.5 * t);
      data[i] = low * (1 - t) ** 3.2 * Math.min(1, i / (sampleRate * 0.004));
    }
  }
  return b;
};

const TOTAL = Object.keys(RECIPES).length + Object.keys(LOOPS).length;

const scriptUrl = (code: string): string => URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));

/** Loads the synth into the audio thread. */
const addWorklet = async (ctx: AudioContext): Promise<void> => {
  const url = scriptUrl(workletCode);
  try {
    await ctx.audioWorklet.addModule(url);
  } catch {
    // Chrome does not accept that address when the game was opened as a file, but it does accept this one.
    await ctx.audioWorklet.addModule(`data:text/javascript;charset=utf-8,${encodeURIComponent(workletCode)}`);
  } finally {
    URL.revokeObjectURL(url);
  }
};

/** Plays sounds and music in the browser. What to play and when is decided in sound.ts. */
export class AudioPlayer {
  /** The chord the music is playing right now. */
  harmony: Chord = chord('Dm');
  private readonly sounds = new Map<SfxId, AudioBuffer[]>();
  private readonly loopData = new Map<LoopId, AudioBuffer>();
  private readonly loops = new Map<LoopId, Loop>();
  private readonly playing = new Map<SfxId, number>();
  private readonly lastAt = new Map<SfxId, number>();
  private readonly turn = new Map<SfxId, number>();

  private ctx: AudioContext | null = null;
  private built: Promise<void> | null = null;
  private started = false;
  private master!: GainNode;
  private musicVolume!: GainNode;
  private musicFilter!: BiquadFilterNode;
  private musicDuck!: GainNode;
  private sfxVolume!: GainNode;
  private sfxFilter!: BiquadFilterNode;
  private uiVolume!: GainNode;
  private room!: ConvolverNode;
  private meter!: AnalyserNode;
  private readonly wave = new Float32Array(1024);
  private send: ((c: SynthCommand) => void) | null = null;
  /** Commands that came in before the synth was ready. */
  private waiting: SynthCommand[] = [];
  private volumes = { master: 0.8, music: 0.7, sfx: 0.8 };
  private heat = -1;

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Calculates all sounds, on another core if possible. Reports the progress from 0 to 1. */
  async load(onProgress: (part: number) => void): Promise<void> {
    const keep = (m: SoundMessage): void => {
      if ('loop' in m) this.loopData.set(m.loop, buffer(m.data));
      else this.sounds.set(m.id, m.versions.map(buffer));
      onProgress((this.sounds.size + this.loopData.size) / TOTAL);
    };
    try {
      await this.loadInWorker(keep);
    } catch {
      // Without a worker, a few at a time, so the page can still draw.
      for (const [id, make] of Object.entries(RECIPES) as [SfxId, (rate: number) => Float32Array[]][]) {
        if (this.sounds.has(id)) continue;
        keep({ id, versions: make(SFX_RATE) });
        await new Promise((next) => setTimeout(next));
      }
      for (const [loop, make] of Object.entries(LOOPS) as [LoopId, (rate: number) => Float32Array][]) {
        if (!this.loopData.has(loop)) keep({ loop, data: make(SFX_RATE) });
      }
    }
  }

  private loadInWorker(keep: (m: SoundMessage) => void): Promise<void> {
    return new Promise((done, fail) => {
      const url = scriptUrl(workerCode);
      const worker = new Worker(url);
      const stop = (): void => {
        worker.terminate();
        URL.revokeObjectURL(url);
      };
      worker.onmessage = (e: MessageEvent<SoundMessage>) => {
        keep(e.data);
        if (this.sounds.size + this.loopData.size < TOTAL) return;
        stop();
        done();
      };
      worker.onerror = (e) => {
        e.preventDefault();
        stop();
        fail(new Error(e.message));
      };
    });
  }

  /**
   * Builds everything while the game is loading, because it takes a tenth of a second.
   * Call it after `load`. It stays silent until `start`.
   */
  prepare(): Promise<void> {
    return (this.built ??= this.build());
  }

  /** Browsers allow sound only after the first key or click. */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    // At once, or the browser no longer sees the connection to the click.
    if (this.ctx) this.wake(this.ctx);
    await this.prepare();
  }

  private wake(ctx: AudioContext): void {
    const resume = (): void => {
      if (ctx.state !== 'running') void ctx.resume();
    };
    resume();
    // The button of a gamepad opens the game, but browsers do not count it as a click. Then the sound
    // starts with the first real one. Phones also stop the sound during a call.
    for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, resume, true);
    for (const { source } of this.loops.values()) source.start();
  }

  private async build(): Promise<void> {
    let ctx: AudioContext;
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' });
    } catch {
      return; // No sound card. The game works without sound.
    }
    this.ctx = ctx;
    const limiter = new DynamicsCompressorNode(ctx, {
      threshold: -7,
      knee: 5,
      ratio: 10,
      attack: 0.002,
      release: 0.14,
    });
    this.master = new GainNode(ctx, { gain: 0 });
    this.meter = new AnalyserNode(ctx, { fftSize: 1024 });
    this.master.connect(limiter).connect(this.meter).connect(ctx.destination);

    this.musicFilter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.5 });
    this.musicDuck = new GainNode(ctx);
    this.musicVolume = new GainNode(ctx, { gain: 0 });
    this.musicFilter.connect(this.musicDuck).connect(this.musicVolume).connect(this.master);

    this.sfxFilter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.5 });
    this.sfxVolume = new GainNode(ctx, { gain: 0 });
    this.sfxFilter.connect(this.sfxVolume).connect(this.master);
    this.uiVolume = new GainNode(ctx, { gain: 0 });
    this.uiVolume.connect(this.master);

    this.room = new ConvolverNode(ctx, { buffer: roomBuffer(1.9, ctx.sampleRate) });
    this.room.connect(new GainNode(ctx, { gain: 0.9 })).connect(this.sfxFilter);

    for (const [id, data] of this.loopData) {
      const source = new AudioBufferSourceNode(ctx, { buffer: data, loop: true });
      const gain = new GainNode(ctx, { gain: 0 });
      source.connect(gain).connect(this.sfxFilter);
      this.loops.set(id, { source, gain });
    }
    this.setVolumes(this.volumes.master, this.volumes.music, this.volumes.sfx);
    // Somebody was faster than the loading.
    if (this.started) this.wake(ctx);
    await this.startSynth(ctx);
  }

  private async startSynth(ctx: AudioContext): Promise<void> {
    const onChord = (data: { root: number; tones: number[] }): void => {
      this.harmony = { name: '', root: data.root, bass: data.root, tones: data.tones };
    };
    try {
      await addWorklet(ctx);
      const node = new AudioWorkletNode(ctx, 'sunward-synth', { numberOfInputs: 0, outputChannelCount: [2] });
      node.port.onmessage = (e: MessageEvent<{ root: number; tones: number[] }>) => onChord(e.data);
      node.connect(this.musicFilter);
      this.send = (c) => node.port.postMessage(c);
    } catch (error) {
      // Old browsers: the same synth, but on the main thread.
      console.warn('Audio worklet not available, using the fallback.', error);
      const { SynthCore } = await import('./synth/core');
      const core = new SynthCore(ctx.sampleRate);
      core.onChord = (c) => onChord({ root: c.root, tones: [...c.tones] });
      const node = ctx.createScriptProcessor(2048, 0, 2);
      node.onaudioprocess = (e) => core.process(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1));
      node.connect(this.musicFilter);
      this.send = (c) => core.command(c);
    }
    for (const c of this.waiting) this.send(c);
    this.waiting = [];
  }

  /** Stops the sound while the tab is in the background. */
  sleep(on: boolean): void {
    const { ctx } = this;
    if (!ctx || !this.started) return;
    if (on) void ctx.suspend();
    else void ctx.resume();
  }

  /** Loudness of everything that is heard right now, 0..1. */
  level(): number {
    if (!this.running) return 0;
    this.meter.getFloatTimeDomainData(this.wave);
    let sum = 0;
    for (const v of this.wave) sum += v * v;
    return Math.sqrt(sum / this.wave.length);
  }

  // ---------------------------------------------------------------- mixing desk

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumes = { master, music, sfx };
    if (!this.ctx) return;
    // Squared, because ears do not hear in a straight line.
    this.glide(this.master.gain, master * master * 1.25, 0.03);
    this.glide(this.musicVolume.gain, music * music * 0.95, 0.03);
    this.glide(this.sfxVolume.gain, sfx * sfx * 1.15, 0.03);
    this.glide(this.uiVolume.gain, sfx * sfx * 1.15, 0.03);
  }

  private glide(param: AudioParam, value: number, time: number): void {
    const { ctx } = this;
    if (ctx) param.setTargetAtTime(value, ctx.currentTime, time);
  }

  /** Muffles the music. 1 is open, 0 sounds like it comes from the next room. */
  muffleMusic(open: number, time = 0.12): void {
    if (this.ctx) this.glide(this.musicFilter.frequency, 260 * (20000 / 260) ** open, time);
  }

  muffleSounds(open: number, time = 0.08): void {
    if (this.ctx) this.glide(this.sfxFilter.frequency, 160 * (20000 / 160) ** open, time);
  }

  /** Turns the music down for a moment, so a big explosion has room. */
  duck(level: number, seconds: number): void {
    const { ctx } = this;
    if (!ctx) return;
    const g = this.musicDuck.gain;
    const now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(level, now, 0.03);
    g.setTargetAtTime(1, now + seconds * 0.4, seconds * 0.3);
  }

  // ---------------------------------------------------------------- music

  private tell(c: SynthCommand): void {
    if (this.send) this.send(c);
    else {
      if (c.type === 'play') this.waiting = this.waiting.filter((x) => x.type === 'heat');
      this.waiting.push(c);
    }
  }

  music(song: SongId, o: MusicOptions = {}): void {
    this.tell({ type: 'play', song, fadeOut: o.fadeOut ?? 1.2, fadeIn: o.fadeIn ?? 0, wait: o.wait ?? 'now' });
  }

  stopMusic(fade: number): void {
    this.tell({ type: 'stop', fade });
  }

  setHeat(value: number): void {
    if (Math.abs(value - this.heat) < 0.012) return;
    this.heat = value;
    this.tell({ type: 'heat', value });
  }

  // ---------------------------------------------------------------- sounds

  play(id: SfxId, o: PlayOptions = {}): void {
    const { ctx } = this;
    const versions = this.sounds.get(id);
    if (!ctx || ctx.state !== 'running' || !versions) return;
    const mix = MIX[id];
    const at = ctx.currentTime + (o.delay ?? 0);
    const count = this.playing.get(id) ?? 0;
    if (count >= mix.max || at - (this.lastAt.get(id) ?? -9) < mix.gap) return;
    this.lastAt.set(id, at);
    this.playing.set(id, count + 1);

    const next =
      ((this.turn.get(id) ?? 0) + 1 + (versions.length > 2 && Math.random() < 0.4 ? 1 : 0)) % versions.length;
    this.turn.set(id, next);
    const rate = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * mix.loose);
    const source = new AudioBufferSourceNode(ctx, { buffer: versions[next]!, playbackRate: rate });
    const gain = new GainNode(ctx, { gain: mix.gain * (o.gain ?? 1) * (1 - Math.random() * mix.loose * 2) });
    const pan = new StereoPannerNode(ctx, { pan: Math.max(-1, Math.min(1, o.pan ?? 0)) });
    source
      .connect(gain)
      .connect(pan)
      .connect(o.ui ? this.uiVolume : this.sfxFilter);
    let send: GainNode | null = null;
    if (mix.room > 0 && !o.ui) {
      send = new GainNode(ctx, { gain: mix.room });
      pan.connect(send).connect(this.room);
    }
    source.onended = () => {
      this.playing.set(id, (this.playing.get(id) ?? 1) - 1);
      pan.disconnect();
      send?.disconnect();
    };
    source.start(at);
  }

  /** Sets volume and pitch of a sound that runs all the time. */
  loop(id: LoopId, gain: number, rate: number, time = 0.06): void {
    const l = this.loops.get(id);
    if (!l) return;
    this.glide(l.gain.gain, gain, time);
    this.glide(l.source.playbackRate, rate, time);
  }
}
