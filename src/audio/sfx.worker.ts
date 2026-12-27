/** Calculates all sounds on another processor core, while the graphics are being prepared on this one. */
import { LOOPS, RECIPES, SFX_RATE, type LoopId, type SfxId } from './sfx/recipes';

/** One finished sound, in all its versions. */
export type SoundMessage = { id: SfxId; versions: Float32Array[] } | { loop: LoopId; data: Float32Array };

const send = (message: SoundMessage, data: Float32Array[]): void => {
  (self as unknown as Worker).postMessage(
    message,
    data.map((d) => d.buffer as ArrayBuffer),
  );
};

for (const [id, make] of Object.entries(RECIPES) as [SfxId, (rate: number) => Float32Array[]][]) {
  const versions = make(SFX_RATE);
  send({ id, versions }, versions);
}
for (const [loop, make] of Object.entries(LOOPS) as [LoopId, (rate: number) => Float32Array][]) {
  const data = make(SFX_RATE);
  send({ loop, data }, [data]);
}
