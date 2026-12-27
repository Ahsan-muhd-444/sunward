/** Pictures rendered from the game itself, see tools/portraits.ts. */
const files = import.meta.glob<string>('../../assets/**/*.webp', { eager: true, import: 'default' });

/** For example picture('bosses/harrow'). */
export const picture = (name: string): string => files[`../../assets/${name}.webp`] ?? '';
