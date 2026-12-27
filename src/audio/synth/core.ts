import { SONGS } from '../songs';
import { renderDrums, type DrumId } from './drums';
import { Echo, Master, Reverb } from './effects';
import { compile, type Fader, type Score, type SongId, type TrackId } from './song';
import { Tables } from './tables';
import type { Chord } from './theory';
import { BLOCK, saturate, Voice, type Patch } from './voice';

export type SynthCommand =
  /** `wait: 'bar'` holds the change back until the next bar line, so it always lands on the beat. */
  | { type: 'play'; song: SongId; fadeOut: number; fadeIn: number; wait: 'now' | 'bar' }
  | { type: 'stop'; fade: number }
  /** 0 calm, 1 wild. Decides which instruments play. */
  | { type: 'heat'; value: number };

const FADERS: Record<TrackId | DrumId, Fader> = {
  pad: { from: 0, to: 0 },
  bell: { from: 0, to: 0 },
  arp: { from: 0, to: 0.18 },
  bass: { from: 0.08, to: 0.24 },
  lead: { from: 0.42, to: 0.58 },
  stab: { from: 0.5, to: 0.68 },
  kick: { from: 0.26, to: 0.4 },
  kickHard: { from: 0.26, to: 0.4 },
  snare: { from: 0.34, to: 0.48 },
  clap: { from: 0.46, to: 0.6 },
  hat: { from: 0.2, to: 0.34 },
  open: { from: 0.44, to: 0.6 },
  shaker: { from: 0.14, to: 0.3 },
  rim: { from: 0.22, to: 0.36 },
  tom: { from: 0.52, to: 0.7 },
  tomLow: { from: 0.4, to: 0.6 },
  metal: { from: 0.3, to: 0.5 },
  anvil: { from: 0.28, to: 0.46 },
  crash: { from: 0.32, to: 0.5 },
  boom: { from: 0, to: 0.1 },
  reverse: { from: 0.3, to: 0.5 },
};

/** Loudness, position and amount of room for each drum. */
const DRUM_MIX: Record<DrumId, { gain: number; pan: number; room: number }> = {
  kick: { gain: 0.62, pan: 0, room: 0 },
  kickHard: { gain: 0.6, pan: 0, room: 0.02 },
  snare: { gain: 0.4, pan: 0.04, room: 0.16 },
  clap: { gain: 0.3, pan: -0.08, room: 0.22 },
  hat: { gain: 0.17, pan: 0.24, room: 0.02 },
  open: { gain: 0.16, pan: 0.24, room: 0.05 },
  shaker: { gain: 0.2, pan: -0.32, room: 0.04 },
  rim: { gain: 0.2, pan: -0.26, room: 0.2 },
  tom: { gain: 0.42, pan: 0.2, room: 0.2 },
  tomLow: { gain: 0.46, pan: -0.18, room: 0.2 },
  metal: { gain: 0.16, pan: 0.36, room: 0.34 },
  anvil: { gain: 0.2, pan: -0.3, room: 0.42 },
  crash: { gain: 0.22, pan: -0.12, room: 0.2 },
  boom: { gain: 0.5, pan: 0, room: 0.2 },
  reverse: { gain: 0.24, pan: 0.1, room: 0.2 },
};

const POLYPHONY: Record<TrackId, number> = { pad: 10, bass: 2, arp: 6, lead: 3, stab: 6, bell: 5 };

const ramp = (f: Fader, heat: number): number => {
  if (f.to <= f.from) return heat >= f.from ? 1 : 0;
  const t = Math.max(0, Math.min(1, (heat - f.from) / (f.to - f.from)));
  return t * t * (3 - 2 * t);
};

interface Track {
  id: TrackId;
  patch: Patch;
  voices: Voice[];
  level: number;
  last: number | null;
  /** Step at which the last note ends, to know whether the next one should slide. */
  until: number;
}

interface Hit {
  data: Float32Array;
  /** Negative while the sound still waits for its start. */
  at: number;
  left: number;
  right: number;
  room: number;
}

const trackL = new Float32Array(BLOCK);
const trackR = new Float32Array(BLOCK);

/** Plays one score: starts notes at the right time and mixes the instruments. */
class Player {
  readonly tracks = new Map<TrackId, Track>();
  readonly hits: Hit[] = [];
  /** Volume of the whole song while fading in or out. */
  fade: number;
  private fadeTo = 1;
  private fadeStep: number;
  private readonly stepLength: number;
  private wait = 0;
  private step = 0;
  /** Steps since the start, does not jump back when the song repeats. */
  private count = 0;
  private duckT = 1;
  private random = 77;
  ended = false;

  constructor(
    readonly score: Score,
    private readonly sampleRate: number,
    bank: Tables,
    private readonly drums: Record<DrumId, Float32Array>,
    private readonly onChord: (c: Chord) => void,
    fadeIn: number,
  ) {
    this.stepLength = ((60 / score.song.bpm) * sampleRate) / 4;
    this.fade = fadeIn > 0 ? 0 : 1;
    this.fadeStep = fadeIn > 0 ? 1 / (fadeIn * sampleRate) : 1;
    for (const [id, patch] of Object.entries(score.song.patches) as [TrackId, Patch][]) {
      const voices = Array.from({ length: POLYPHONY[id] }, () => new Voice(sampleRate, bank));
      this.tracks.set(id, { id, patch, voices, level: 0, last: null, until: -1 });
    }
  }

  /** Dotted eighth notes. */
  get echoTime(): number {
    return this.stepLength * 3;
  }

  get atBar(): boolean {
    return this.wait <= 0 && this.step % 16 === 0;
  }

  /** 1 at the hit of the kick drum, then quickly back to 0. */
  private get duck(): number {
    const t = this.duckT;
    return t < 0.008 ? t / 0.008 : Math.exp(-(t - 0.008) / 0.105);
  }

  leave(seconds: number): void {
    this.fadeTo = 0;
    this.fadeStep = 1 / (Math.max(0.01, seconds) * this.sampleRate);
  }

  private faderOf(id: TrackId | DrumId): Fader {
    return this.score.song.faders?.[id] ?? FADERS[id];
  }

  private next(): number {
    this.random = (Math.imul(this.random, 1664525) + 1013904223) | 0;
    return this.random / 4294967296 + 0.5;
  }

  private trigger(heat: number): void {
    const { score, step, stepLength } = this;
    const c = score.chords[step];
    if (c) this.onChord(c);
    for (const e of score.notes[step]!) {
      const track = this.tracks.get(e.track)!;
      if (ramp(this.faderOf(e.track), heat) < 0.02 && track.level < 0.02) continue;
      this.play(track, e.midi, e.velocity * (0.94 + this.next() * 0.1), e.length);
    }
    for (const e of score.drums[step]!) {
      const level = ramp(this.faderOf(e.id), heat) * (score.song.levels?.[e.id] ?? 1);
      if (level < 0.02) continue;
      if (e.id === 'kick' || e.id === 'kickHard') this.duckT = 0;
      const mix = DRUM_MIX[e.id];
      const gain = mix.gain * (score.song.gain ?? 1) * level * e.velocity * (0.92 + this.next() * 0.12);
      const data = this.drums[e.id];
      this.hits.push({
        data,
        // A reversed cymbal has to end exactly on the next bar line.
        at: e.id === 'reverse' ? Math.round(data.length - stepLength * 16) : 0,
        left: gain * Math.cos(((mix.pan + 1) * Math.PI) / 4) * 1.41,
        right: gain * Math.sin(((mix.pan + 1) * Math.PI) / 4) * 1.41,
        room: mix.room,
      });
      if (this.hits.length > 28) this.hits.shift();
    }
  }

  private play(track: Track, midi: number, velocity: number, length: number): void {
    let voice = track.voices[0]!;
    for (const v of track.voices) {
      if (!v.active) {
        voice = v;
        break;
      }
      if (v.age > voice.age) voice = v;
    }
    const joined = track.last !== null && track.until >= this.count;
    voice.start(track.patch, midi, velocity, length * this.stepLength * 0.96, joined ? track.last : null);
    track.last = midi;
    track.until = this.count + length;
  }

  render(
    dryL: Float32Array,
    dryR: Float32Array,
    roomL: Float32Array,
    roomR: Float32Array,
    echoL: Float32Array,
    echoR: Float32Array,
    n: number,
    heat: number,
  ): void {
    const { score } = this;
    while (this.wait <= 0 && !this.ended) {
      this.trigger(heat);
      const swing = (score.song.swing ?? 0) * this.stepLength;
      this.wait += this.stepLength + (this.count % 2 === 0 ? swing : -swing);
      this.count++;
      this.step++;
      if (this.step >= score.steps) {
        if (score.song.loop) this.step = 0;
        else this.ended = true;
      }
    }
    this.wait -= n;

    const seconds = n / this.sampleRate;
    this.duckT += seconds;
    const { duck } = this;
    const from = this.fade;
    const change = this.fadeStep * n;
    this.fade = this.fadeTo > from ? Math.min(this.fadeTo, from + change) : Math.max(this.fadeTo, from - change);
    const slope = (this.fade - from) / n;

    for (const track of this.tracks.values()) {
      const p = track.patch;
      const target = ramp(this.faderOf(track.id), heat);
      // Instruments never jump in, they are faded over about a second.
      track.level += (target - track.level) * (1 - Math.exp(-seconds / 0.45));
      let sounding = false;
      trackL.fill(0);
      trackR.fill(0);
      for (const v of track.voices) {
        if (!v.active) continue;
        sounding = true;
        v.render(trackL, trackR, n, (heat - 0.5) * 2);
      }
      if (!sounding) continue;
      const gain = p.gain * (score.song.gain ?? 1) * track.level * (1 - p.duck * duck);
      const gl = gain * Math.min(1, 1 - p.pan);
      const gr = gain * Math.min(1, 1 + p.pan);
      for (let i = 0; i < n; i++) {
        const f = from + slope * i;
        const l = trackL[i]! * gl * f;
        const r = trackR[i]! * gr * f;
        dryL[i]! += l;
        dryR[i]! += r;
        roomL[i]! += l * p.reverb;
        roomR[i]! += r * p.reverb;
        echoL[i]! += l * p.delay;
        echoR[i]! += r * p.delay;
      }
    }

    for (let h = this.hits.length - 1; h >= 0; h--) {
      const hit = this.hits[h]!;
      const { data } = hit;
      const start = hit.at < 0 ? Math.min(n, -hit.at) : 0;
      const end = Math.min(n, data.length - hit.at);
      for (let i = start; i < end; i++) {
        const v = data[hit.at + i]! * (from + slope * i);
        const l = v * hit.left;
        const r = v * hit.right;
        dryL[i]! += l;
        dryR[i]! += r;
        roomL[i]! += l * hit.room;
        roomR[i]! += r * hit.room;
      }
      hit.at += n;
      if (hit.at >= data.length) this.hits.splice(h, 1);
    }
  }

  /** Nothing left to hear. */
  get silent(): boolean {
    if (this.fadeTo === 0 && this.fade <= 0) return true;
    if (!this.ended || this.hits.length > 0) return false;
    for (const t of this.tracks.values()) for (const v of t.voices) if (v.active) return false;
    return true;
  }

  get leaving(): boolean {
    return this.fadeTo === 0;
  }
}

/**
 * The whole band: plays songs, mixes them and adds the room.
 * It only knows numbers, no browser features, so the tests can listen to it as well.
 */
export class SynthCore {
  heat = 0.3;
  onChord: (c: Chord) => void = () => {};
  private readonly bank: Tables;
  private readonly drums: Record<DrumId, Float32Array>;
  private readonly reverb: Reverb;
  private readonly echo: Echo;
  private readonly master: Master;
  private readonly scores = new Map<SongId, Score>();
  private players: Player[] = [];
  private queued: Extract<SynthCommand, { type: 'play' }> | null = null;
  private readonly buffers = Array.from({ length: 8 }, () => new Float32Array(BLOCK));

  constructor(private readonly sampleRate: number) {
    this.bank = new Tables(sampleRate);
    this.drums = renderDrums(sampleRate);
    this.reverb = new Reverb(sampleRate);
    this.echo = new Echo(sampleRate);
    this.master = new Master(sampleRate);
  }

  get playing(): SongId | null {
    const p = this.players.find((x) => !x.leaving);
    return p ? p.score.song.id : null;
  }

  command(c: SynthCommand): void {
    if (c.type === 'heat') this.heat = Math.max(0, Math.min(1, c.value));
    else if (c.type === 'stop') {
      this.queued = null;
      for (const p of this.players) p.leave(c.fade);
    } else if (c.wait === 'bar' && this.players.some((p) => !p.leaving)) this.queued = c;
    else this.start(c);
  }

  private start(c: Extract<SynthCommand, { type: 'play' }>): void {
    this.queued = null;
    for (const p of this.players) if (!p.leaving) p.leave(c.fadeOut);
    let score = this.scores.get(c.song);
    if (!score) {
      score = compile(SONGS[c.song]);
      this.scores.set(c.song, score);
    }
    const player = new Player(
      score,
      this.sampleRate,
      this.bank,
      this.drums,
      (chord) => {
        if (!player.leaving) this.onChord(chord);
      },
      c.fadeIn,
    );
    this.echo.time = player.echoTime;
    this.players.push(player);
  }

  /** Fills both channels with `n` samples. */
  process(outL: Float32Array, outR: Float32Array, n = outL.length): void {
    const [dryL, dryR, roomL, roomR, echoL, echoR, wetL, wetR] = this.buffers as [
      Float32Array,
      Float32Array,
      Float32Array,
      Float32Array,
      Float32Array,
      Float32Array,
      Float32Array,
      Float32Array,
    ];
    for (let at = 0; at < n; at += BLOCK) {
      const size = Math.min(BLOCK, n - at);
      for (const b of this.buffers) b.fill(0);
      if (this.queued && this.players.some((p) => !p.leaving && p.atBar)) this.start(this.queued);
      for (const p of this.players) p.render(dryL, dryR, roomL, roomR, echoL, echoR, size, this.heat);
      if (this.players.some((p) => p.silent)) this.players = this.players.filter((p) => !p.silent);

      this.echo.process(echoL, echoR, wetL, wetR, size);
      for (let i = 0; i < size; i++) {
        roomL[i]! += wetL[i]! * 0.3;
        roomR[i]! += wetR[i]! * 0.3;
      }
      this.reverb.process(roomL, roomR, wetL, wetR, size);
      for (let i = 0; i < size; i++) {
        dryL[i]! += wetL[i]!;
        dryR[i]! += wetR[i]!;
      }
      this.master.process(dryL, dryR, size);
      for (let i = 0; i < size; i++) {
        outL[at + i] = saturate(dryL[i]!);
        outR[at + i] = saturate(dryR[i]!);
      }
    }
  }
}
