import type { ShaderMaterial } from 'three';

const kept = new Map<string, ShaderMaterial>();

/**
 * Use this instead of `material.dispose()` for things that come back later, such as planets.
 *
 * three.js deletes a shader when the last material that used it is gone, and the next planet of the same
 * kind has to wait until the browser has built it again. That stops the picture for a moment. So the first
 * material of every kind stays, and with it the shader.
 */
export const retire = (material: ShaderMaterial): void => {
  const key = `${material.vertexShader}${material.fragmentShader}${JSON.stringify(material.defines)}`;
  const first = kept.get(key);
  if (!first) kept.set(key, material);
  else if (first !== material) material.dispose();
};
