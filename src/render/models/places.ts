import {
  BufferAttribute,
  BufferGeometry,
  Euler,
  Group,
  Mesh,
  Quaternion,
  Raycaster,
  ShaderMaterial,
  Vector3,
} from 'three';
import { Rng } from '@/core/rng';
import { Instances } from '../gl/instances';
import { Kit, type V3 } from '../kit';
import { createHullMaterial } from '../materials/hull';
import { createRockMaterial } from '../materials/rock';
import { P } from './paints';
import { rockGeometry } from './rocks';

/** Places where people live. They are only seen in the ending. */

interface Window {
  at: V3;
  /** Direction the window looks to, around the y axis. */
  turn: number;
  tilt: number;
  w: number;
  h: number;
}

const WINDOW_VERTEX = /* glsl */ `
attribute float aSeed;
varying float vSeed;
varying vec3 vN;
varying vec3 vView;
void main() {
  vSeed = aSeed;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const WINDOW_FRAGMENT = /* glsl */ `
varying float vSeed;
varying vec3 vN;
varying vec3 vView;
uniform float uOn, uTime;
void main() {
  // Every window has its own moment. The lamp flickers once and stays on.
  float t = (uOn - vSeed * .9) * 16.;
  float on = smoothstep(0., .25, t) * (1. - .75 * step(.4, t) * step(t, .7));
  vec3 warm = mix(vec3(1., .56, .2), vec3(1., .82, .5), fract(vSeed * 7.7));
  float facing = clamp(dot(normalize(vN), normalize(vView)), 0., 1.);
  vec3 col = vec3(.012, .022, .026) + warm * on * (2.4 + 1.6 * fract(vSeed * 3.3)) * (.45 + .55 * facing);
  gl_FragColor = vec4(col, 1.);
}
`;

/** All windows as one mesh, each with a random moment to light up. */
const windowsMesh = (list: Window[], seed: number): Mesh<BufferGeometry, ShaderMaterial> => {
  const rng = new Rng(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const seeds: number[] = [];
  const index: number[] = [];
  for (const { at, turn, tilt, w, h } of list) {
    const n: V3 = [Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)];
    const side: V3 = [Math.cos(turn), 0, -Math.sin(turn)];
    const up: V3 = [-Math.sin(turn) * Math.sin(tilt), Math.cos(tilt), -Math.cos(turn) * Math.sin(tilt)];
    const start = pos.length / 3;
    const s = rng.next();
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      for (let k = 0; k < 3; k++) pos.push(at[k]! + n[k]! * 0.012 + side[k]! * a * w * 0.5 + up[k]! * b * h * 0.5);
      nor.push(...n);
      seeds.push(s);
    }
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aSeed', new BufferAttribute(new Float32Array(seeds), 1));
  g.setIndex(index);
  return new Mesh(
    g,
    new ShaderMaterial({
      name: 'windows',
      vertexShader: WINDOW_VERTEX,
      fragmentShader: WINDOW_FRAGMENT,
      uniforms: { uOn: { value: 0 }, uTime: { value: 0 } },
    }),
  );
};

const RING = 7;

const stationGeometry = (): BufferGeometry => {
  const k = new Kit();
  // Hub: a stack of drums around the axis. The kit builds along z, so everything is tipped up.
  k.group([0, 0, 0], [-Math.PI / 2, 0, 0], () => {
    k.lathe(
      [
        [0.2, -5.4],
        [0.55, -5.2],
        [0.6, -4.2],
        [1.25, -3.9],
        [1.35, -2.7],
        [0.95, -2.4],
        [0.95, -1.5],
        [1.75, -1.2],
        [1.9, -0.6],
        [1.9, 0.6],
        [1.75, 1.2],
        [0.95, 1.5],
        [0.95, 2.6],
        [1.5, 2.9],
        [1.5, 4.0],
        [0.8, 4.4],
        [0.4, 5.6],
        [0.1, 5.8],
      ],
      P.bone,
      [0, 0, 0],
      [0, 0, 0],
      28,
    );
    for (const z of [-3.3, 0, 3.45]) k.hoop(z === 0 ? 1.93 : 1.45, 0.11, P.flame, [0, 0, z], [Math.PI / 2, 0, 0], 40);
    for (const z of [-2, 2.05]) k.hoop(1.02, 0.09, P.copper, [0, 0, z], [Math.PI / 2, 0, 0], 32);
    k.tube(0.04, 0.09, 3.2, P.steel, [0, 0, 7.2]);
    k.tube(0.03, 0.05, 1.6, P.steel, [0.32, 0, 6.2]);
    k.ball(0.1, P.redLamp, [0, 0, 8.85]);
  });
  // The big wheel people live in.
  k.lathe(
    [
      [RING - 0.62, -0.42],
      [RING - 0.2, -0.62],
      [RING + 0.42, -0.62],
      [RING + 0.66, -0.36],
      [RING + 0.66, 0.36],
      [RING + 0.42, 0.62],
      [RING - 0.2, 0.62],
      [RING - 0.62, 0.42],
      [RING - 0.62, -0.42],
    ],
    P.bone,
    [0, 0, 0],
    [-Math.PI / 2, 0, 0],
    72,
    0.4,
  );
  k.hoop(RING + 0.1, 0.68, P.petrol, [0, 0, 0], [0, 0.1, 0], 14, 0.5, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.group([Math.sin(a) * RING, 0, Math.cos(a) * RING], [0, a, 0], () => {
      k.slab(0.95, 1.5, 1.5, i % 2 ? P.boneShade : P.bone, [0, 0, 0], [0, 0, 0], 0.86);
      k.slab(0.5, 0.24, 0.8, i % 4 === 0 ? P.flame : P.mech, [0, 0.82, 0]);
      k.greeble({ x: [-0.4, 0.4], z: [-0.55, 0.55], y: 0.74 }, 9, [0.08, 0.26], P.mech, 30 + i);
    });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    k.group([0, 0, 0], [0, a, 0], () => {
      k.tube(0.24, 0.24, RING - 2.1, P.steel, [0, 0, RING / 2 + 0.6]);
      k.both((s) => k.tube(0.05, 0.05, RING - 2.1, P.copper, [s * 0.34, 0.2, RING / 2 + 0.6]));
      for (let j = 0; j < 4; j++) k.slab(0.8, 0.5, 0.16, P.mech, [0, 0, 2.6 + j * 1.05]);
    });
  }
  // Solar wings that had nothing to do for nine days.
  k.both((s) => {
    k.tube(0.1, 0.1, 5, P.steel, [s * 2.6, -3.3, 0], [0, Math.PI / 2, 0]);
    for (let i = 0; i < 3; i++) {
      k.box(1.5, 0.05, 3.6, P.glass, [s * (2.6 + i * 1.62), -3.3, 0], [0.5, 0, 0]);
      k.box(1.56, 0.03, 0.06, P.copper, [s * (2.6 + i * 1.62), -3.26, 0], [0.5, 0, 0]);
    }
  });
  return k.build();
};

const stationWindows = (): Window[] => {
  const list: Window[] = [];
  const count = 132;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    // Leave out the places behind the big blocks.
    if (Math.abs((((i / count) * 8 + 0.5) % 1) - 0.5) < 0.11) continue;
    for (const y of [-0.17, 0.17])
      list.push({
        at: [Math.sin(a) * (RING + 0.66), y, Math.cos(a) * (RING + 0.66)],
        turn: a,
        tilt: 0,
        w: 0.2,
        h: 0.15,
      });
    if (i % 2)
      list.push({
        at: [Math.sin(a) * (RING + 0.1), 0.62, Math.cos(a) * (RING + 0.1)],
        turn: a,
        tilt: Math.PI / 2,
        w: 0.2,
        h: 0.34,
      });
  }
  for (const [y, r, n] of [
    [0.3, 1.9, 22],
    [-0.3, 1.9, 22],
    [3.35, 1.5, 16],
    [-3.1, 1.34, 14],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      list.push({ at: [Math.sin(a) * r, y, Math.cos(a) * r], turn: a, tilt: 0, w: 0.2, h: 0.24 });
    }
  }
  return list;
};

/** `ground` gives the height of the snow at a place. */
const observatoryGeometry = (ground: (x: number, z: number) => number): BufferGeometry => {
  const k = new Kit();
  // Round house with a dome. The slit is open and the telescope looks at the sun.
  k.lathe(
    [
      [2.6, -1.2],
      [2.6, 0],
      [2.42, 0.02],
      [2.42, 0.3],
      [2.3, 0.34],
      [2.3, 1.75],
      [2.46, 1.85],
      [2.46, 2.1],
      [2.2, 2.16],
      [0.1, 2.16],
    ],
    P.bone,
    [0, 0, 0],
    [-Math.PI / 2, 0, 0],
    40,
    0.4,
  );
  k.hoop(2.36, 0.07, P.copper, [0, 1.96, 0], [0, 0, 0], 48);
  k.hoop(2.36, 0.05, P.flame, [0, 0.62, 0], [0, 0, 0], 48);
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    if (Math.cos(a - 0.35) > 0.93) continue;
    k.slab(0.16, 1.5, 0.12, P.boneShade, [Math.sin(a) * 2.33, 1.05, Math.cos(a) * 2.33], [0, a, 0]);
  }
  // The dome is turned to the sun. It has two halves that meet at the back, with the telescope between them.
  k.group([0, 0, 0], [0, -0.86, 0], () => {
    const slit = 0.2;
    for (const side of [1, -1]) {
      const rings: V3[][] = [];
      for (let i = 0; i <= 18; i++) {
        const a = slit + (i / 18) * (Math.PI - slit);
        const ring: V3[] = [];
        for (let j = 0; j <= 14; j++) {
          const e = (j / 14) * Math.PI * 0.5;
          ring.push([
            Math.sin(a) * Math.cos(e) * 2.24 * side,
            2.12 + Math.sin(e) * 2.05,
            -Math.cos(a) * Math.cos(e) * 2.24,
          ]);
        }
        for (let j = 14; j >= 0; j--) {
          const e = (j / 14) * Math.PI * 0.5;
          ring.push([
            Math.sin(a) * Math.cos(e) * 2.06 * side,
            2.12 + Math.sin(e) * 1.88,
            -Math.cos(a) * Math.cos(e) * 2.06,
          ]);
        }
        rings.push(ring);
      }
      k.loft(rings, P.petrol, { crease: 0.5 });
    }
    k.group([0, 2.75, 0.1], [0.5, 0, 0], () => {
      k.tube(0.34, 0.3, 4, P.bone, [0, 0, -2], [0, 0, 0], 24);
      k.hoop(0.36, 0.05, P.copper, [0, 0, -2.6], [Math.PI / 2, 0, 0], 28);
      k.tube(0.42, 0.4, 0.62, P.flame, [0, 0, -4.1], [0, 0, 0], 24);
      k.tube(0.33, 0.33, 0.04, P.glass, [0, 0, -4.42], [0, 0, 0], 24);
      k.tube(0.08, 0.08, 1.3, P.mech, [0.38, 0.22, -2.2], [0, 0, 0], 12);
      k.tube(0.16, 0.2, 0.9, P.mech, [0, 0, 0.4]);
    });
  });
  // Doorway with its light.
  k.group([0, 0, 0], [0, 0.35, 0], () => {
    k.slab(1.25, 1.75, 0.5, P.boneShade, [0, 0.86, 2.24]);
    k.box(0.72, 1.3, 0.1, { color: 0xffa850, glow: 1.9 }, [0, 0.72, 2.47]);
    k.box(0.72, 1.3, 0.06, P.flame, [0.66, 0.72, 2.78], [0, -1.15, 0]);
    k.box(1.2, 0.6, 0.8, P.boneShade, [0, -0.24, 2.85]);
    k.box(1.2, 0.6, 0.4, P.boneShade, [0, -0.4, 3.4]);
  });
  // Dish, mast and the things that collect around a house in thirty years.
  k.group([-3.7, ground(-3.7, 0.6), 0.6], [0, 0.5, 0], () => {
    k.tube(0.07, 0.1, 2.5, P.steel, [0, 0.65, 0], [Math.PI / 2, 0, 0], 8);
    k.lathe(
      [
        [0.05, 0.3],
        [0.5, 0.22],
        [0.92, 0],
        [0.95, 0.04],
        [0.5, 0.28],
        [0.05, 0.38],
      ],
      P.bone,
      [0, 2.05, 0],
      [0.75, 0, 0],
      24,
    );
    k.tube(0.02, 0.02, 0.8, P.copper, [0, 2.3, -0.35], [0.75, 0, 0], 6);
  });
  k.tube(0.03, 0.05, 6, P.steel, [-2.5, 2.4, -2.4], [Math.PI / 2, 0, 0], 8);
  k.ball(0.07, P.redLamp, [-2.5, 5.45, -2.4]);
  k.group([2.85, ground(2.85, 1.5), 1.5], [0, 0.4, 0], () => {
    k.slab(0.72, 0.62, 0.62, P.amber, [0, 0.24, 0], [0, 0, 0], 0.94);
    k.slab(0.5, 0.4, 0.5, P.petrol, [-0.06, 0.74, -0.03], [0, -0.3, 0], 0.94);
  });
  k.slab(0.55, 0.46, 0.5, P.boneShade, [3.7, ground(3.7, 0.9) + 0.17, 0.9], [0, -0.3, 0], 0.94);
  return k.build();
};

export interface Station {
  readonly group: Group;
  /** How many of the windows are lit, 0..1. */
  lights: number;
}

/** A station with a wheel to live in. The windows are dark at first. */
const createStation = (): Station => {
  const group = new Group();
  const hull = createHullMaterial({ panelScale: 1.5 });
  const body = new Mesh(stationGeometry(), hull);
  body.castShadow = body.receiveShadow = true;
  const windows = windowsMesh(stationWindows(), 12);
  group.add(body, windows);
  return {
    group,
    get lights() {
      return windows.material.uniforms.uOn!.value as number;
    },
    set lights(v) {
      windows.material.uniforms.uOn!.value = v;
    },
  };
};

/** Halden's house on a piece of ice, with the door open. */
const createObservatory = (): Group => {
  const group = new Group();
  // Everything stands on the snow, so its height is measured first.
  const probe = new Mesh(rockGeometry(6, true));
  probe.scale.set(15, 5.4, 12);
  probe.position.set(0, -5, 0.5);
  probe.updateMatrixWorld();
  const ray = new Raycaster();
  const down = new Vector3(0, -1, 0);
  const height = (x: number, z: number): number => {
    ray.set(new Vector3(x, 20, z), down);
    return ray.intersectObject(probe)[0]?.point.y ?? -1;
  };
  const hull = createHullMaterial({ panelScale: 1.7 });
  const house = new Mesh(observatoryGeometry(height), hull);
  house.castShadow = house.receiveShadow = true;
  const stone = createRockMaterial();
  const turn = new Quaternion();
  const ground = new Instances(rockGeometry(6, true), stone, 1, { shadow: false, receive: true });
  ground.begin();
  ground.add(
    probe.position.x,
    probe.position.y,
    probe.position.z,
    turn,
    probe.scale.x,
    probe.scale.y,
    probe.scale.z,
    0,
    0,
    0.3,
    1,
  );
  ground.end();
  // Loose stones around the house.
  const rng = new Rng(77);
  const stones = new Instances(rockGeometry(2, false), stone, 18, { shadow: true, receive: true });
  stones.begin();
  for (let i = 0; i < 18; i++) {
    // Nobody leaves a stone in front of the door.
    const a = 0.95 + rng.range(0, Math.PI * 2 - 1.2);
    const r = rng.range(5, 10);
    const size = rng.range(0.2, 0.9);
    turn.setFromEuler(new Euler(rng.range(0, 6), rng.range(0, 6), 0));
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r * 0.8;
    stones.add(x, height(x, z) - size * 0.1, z, turn, size * 1.3, size, size * 1.1, 0, 0, rng.next(), 1);
  }
  stones.end();
  group.add(ground.mesh, stones.mesh);
  group.add(house);
  return group;
};

export interface Places {
  readonly station: Station;
  readonly observatory: Group;
}

let built: Places | null = null;

/** Both places are built once, while the game loads, and kept for the last film. */
export const places = (): Places => (built ??= { station: createStation(), observatory: createObservatory() });
