/** Runs the synth on the audio thread, where nothing the game does can interrupt it. */
import { SynthCore, type SynthCommand } from './synth/core';

declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare const registerProcessor: (name: string, processor: new () => AudioWorkletProcessor) => void;

class SynthProcessor extends AudioWorkletProcessor {
  private readonly core = new SynthCore(sampleRate);

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<SynthCommand>) => this.core.command(e.data);
    this.core.onChord = (c) => this.port.postMessage({ root: c.root, tones: c.tones });
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0]!;
    if (left) this.core.process(left, right ?? left, left.length);
    return true;
  }
}

registerProcessor('sunward-synth', SynthProcessor);
