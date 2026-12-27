import type { QualityId } from './quality';

/** Name of the graphics card as the browser reports it, or an empty text. */
export const gpuName = (gl: WebGL2RenderingContext): string => {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
};

/** The part of the name a person would say: 'NVIDIA GeForce RTX 2050' without the driver details. */
export const shortGpuName = (name: string): string =>
  name
    .replace(/^ANGLE \((?:[^,]*, )?/, '')
    .replace(/^ANGLE Metal Renderer: /, '')
    .replace(/\((R|TM)\)/gi, '')
    .replace(/ ?\(0x[0-9a-f]+\)/i, '')
    .replace(/ ?(Direct3D|OpenGL|Vulkan|vs_\d|, ).*$/, '')
    .replace(/\/PCIe.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * A good starting quality for a graphics card. The resolution adapts while playing,
 * so this only has to be roughly right.
 */
export const guessQuality = (name: string, touch = false): QualityId => {
  const n = name.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(n)) return 'low';
  if (/adreno|mali|powervr|xclipse|videocore/.test(n) || (touch && /apple/.test(n))) return 'low';
  if (/geforce|rtx|gtx|quadro|radeon rx|radeon pro|radeon\(tm\) rx|arc\(tm\)|intel arc/.test(n)) return 'high';
  if (/apple m\d/.test(n)) return 'high';
  if (/apple/.test(n)) return 'medium';
  // Graphics built into the processor.
  if (/radeon|iris|xe graphics/.test(n)) return 'medium';
  if (/intel/.test(n)) return 'low';
  return 'medium';
};
