import { describe, expect, it } from 'vitest';
import { guessQuality, shortGpuName } from '@/render/gpu';

const CARDS: [reported: string, shown: string, quality: string, touch?: boolean][] = [
  [
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 2050 (0x000025AD) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'NVIDIA GeForce RTX 2050',
    'high',
  ],
  [
    'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'AMD Radeon Graphics',
    'medium',
  ],
  ['ANGLE (AMD, AMD Radeon RX 6700 XT (0x000073DF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon RX 6700 XT', 'high'],
  [
    'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Intel UHD Graphics 620',
    'low',
  ],
  [
    'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A0) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Intel Iris Xe Graphics',
    'medium',
  ],
  [
    'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Intel Arc A770 Graphics',
    'high',
  ],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'Apple M2', 'high'],
  ['ANGLE (NVIDIA Corporation, NVIDIA GeForce GTX 1060/PCIe/SSE2, OpenGL 4.5.0)', 'NVIDIA GeForce GTX 1060', 'high'],
  ['Adreno (TM) 740', 'Adreno 740', 'low', true],
  ['Mali-G78', 'Mali-G78', 'low', true],
  ['Apple GPU', 'Apple GPU', 'low', true],
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', '', 'low'],
  ['', '', 'medium'],
];

describe('graphics cards', () => {
  it.each(CARDS)('%s', (reported, shown, quality, touch) => {
    expect(guessQuality(reported, touch)).toBe(quality);
    if (shown) expect(shortGpuName(reported)).toBe(shown);
  });
});
