import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  ShaderMaterial,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';

/** Thickness of the edge as a part of the picture's height. Small screens get a thicker one. */
export const edgeWidth = (height: number): number => Math.max(2.6 / 1080, 1.7 / Math.max(300, height));

/** The stage sets them once per frame for all edges. */
export const edgeShared = {
  /** Thickness for a point one unit away from the camera. */
  uWidth: { value: 0 },
} satisfies Record<string, IUniform>;

const VERTEX = /* glsl */ `
attribute vec3 aOut;
#ifdef USE_INSTANCING
attribute vec4 iFx;
#else
uniform vec4 uFx;
#endif
uniform float uWidth, uBehind, uStone;
varying vec4 vFx;
varying float vFar;
void main() {
  mat4 m = modelViewMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
  vFx = iFx;
#else
  vFx = uFx;
#endif
  vec4 mv = m * vec4(position, 1.);
  // Equally thick on the screen, no matter how far away the thing is. Twice as thick around elite ships.
  mv.xyz += normalize(mat3(m) * aOut) * uWidth * (1. + vFx.w * (1. - uStone)) * -mv.z;
  vFar = smoothstep(48., 100., -mv.z);
  gl_Position = projectionMatrix * mv;
  // As if it was a little further away. Then the model hides the lines of its own folds.
  vec4 back = projectionMatrix * vec4(mv.xy, mv.z - uBehind * length(m[0].xyz), 1.);
  gl_Position.z = back.z / back.w * gl_Position.w;
}
`;

const FRAGMENT = /* glsl */ `
varying vec4 vFx;
varying float vFar;
uniform vec3 uColor;
uniform float uStone;
void main() {
  // Stone only flashes when it is hit. Ships also heat up before they shoot, which is a warning.
  float heat = max(vFx.x, vFx.z * (1. - uStone));
  vec3 color = mix(uColor, vec3(5.5, .5, .02), vFx.w * (1. - uStone));
  gl_FragColor = vec4(mix(color * (1. - .45 * vFar), vec3(5., 3.6, 2.9), heat * .8), 1.);
}
`;

/** The colour of danger, the same one that enemy shots have. */
export const DANGER = new Color(0xff2446);

/**
 * A bright line around everything that can hurt the player.
 *
 * The model is drawn a second time, a little thicker and only its back. Of that, nothing but the edge
 * looks out from behind the model.
 */
export const createEdge = (
  options: { fx?: Vector4; stone?: boolean; color?: Color; power?: number } = {},
): ShaderMaterial =>
  new ShaderMaterial({
    name: 'edge',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uWidth: edgeShared.uWidth,
      uColor: { value: (options.color ?? DANGER).clone().multiplyScalar(options.power ?? 3) },
      uStone: { value: options.stone ? 1 : 0 },
      uBehind: { value: options.stone ? 0.7 : 0.3 },
      uFx: { value: options.fx ?? new Vector4() },
    },
    side: BackSide,
  });

const cache = new WeakMap<BufferGeometry, BufferGeometry>();

/** Corners closer together than this are one corner. */
const SAME = 1 / 2000;

/**
 * Gives every place in space a number, and the same place always the same one.
 * A table made of plain numbers. A map with texts as keys took most of the time that a boss needs to be built.
 */
const createPlaces = (most: number) => {
  let size = 16;
  while (size < most * 2) size *= 2;
  /** The number of the corner plus one, 0 means free. */
  const slots = new Uint32Array(size);
  const keys = new Int32Array(most * 3);
  const list = new Float32Array(most * 3);
  let count = 0;
  return {
    find(x: number, y: number, z: number): number {
      const [a, b, c] = [Math.round(x / SAME), Math.round(y / SAME), Math.round(z / SAME)];
      let slot = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (size - 1);
      for (; slots[slot] !== 0; slot = (slot + 1) & (size - 1)) {
        const k = (slots[slot]! - 1) * 3;
        if (keys[k] === a && keys[k + 1] === b && keys[k + 2] === c) return slots[slot]! - 1;
      }
      keys.set([a, b, c], count * 3);
      list.set([x, y, z], count * 3);
      slots[slot] = count + 1;
      return count++;
    },
    /** All corners found so far, three numbers each. */
    corners: () => list.slice(0, count * 3),
  };
};

/**
 * The model for the edge: only corners and the direction in which each of them moves out.
 * Triangles that meet in a corner have to move together, otherwise the line has gaps.
 */
export const edgeGeometry = (source: BufferGeometry): BufferGeometry => {
  let g = cache.get(source);
  if (g) return g;
  const pos = source.getAttribute('position');
  const index = source.getIndex();
  const n = index ? index.count : pos.count;
  const corners = new Uint32Array(n);
  const known = createPlaces(n);
  for (let i = 0; i < n; i++) {
    const v = index ? index.getX(i) : i;
    corners[i] = known.find(pos.getX(v), pos.getY(v), pos.getZ(v));
  }
  const places = known.corners();
  const out = new Float32Array(places.length);
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < n; i += 3) {
    const [ia, ib, ic] = [corners[i]! * 3, corners[i + 1]! * 3, corners[i + 2]! * 3];
    a.fromArray(places, ia);
    b.fromArray(places, ib).sub(a);
    c.fromArray(places, ic).sub(a);
    // Large triangles count more.
    b.cross(c);
    for (const k of [ia, ib, ic]) {
      out[k]! += b.x;
      out[k + 1]! += b.y;
      out[k + 2]! += b.z;
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    a.fromArray(out, i);
    // Two sides of a thin plate cancel each other out. Then away from the middle is as good as anything.
    if (a.lengthSq() < 1e-14) a.fromArray(places, i);
    a.normalize().toArray(out, i);
  }
  g = new BufferGeometry();
  g.setIndex(new BufferAttribute(corners, 1));
  g.setAttribute('position', new BufferAttribute(places, 3));
  g.setAttribute('aOut', new BufferAttribute(out, 3));
  cache.set(source, g);
  return g;
};
