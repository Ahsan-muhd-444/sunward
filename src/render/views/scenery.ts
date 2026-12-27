import { Color, Group, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import type { MoteKind, SectorLook } from '../backdrop/looks';
import { CALM, calmShared } from '../calm';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { Instances } from '../gl/instances';
import { Quads } from '../gl/quads';
import { createHullMaterial } from '../materials/hull';
import { createRockMaterial } from '../materials/rock';
import { rockGeometry } from '../models/rocks';
import { scrapGeometry, type ScrapId } from '../models/scrap';
import { Motes } from './motes';

const CLOUD_VERTEX = /* glsl */ `
varying vec2 vQ;
varying vec2 vP;
varying vec4 vI;
void main() {
  vQ = position.xy;
  vI = q1;
  // Every cloud is turned another way, so no two look alike.
  float a = q1.x * 6.2832;
  vP = mat2(cos(a), sin(a), -sin(a), cos(a)) * (position.xy * vec2(2.3, 1.5)) + q1.x * 37.;
  vec4 mv = viewMatrix * vec4(q0.xyz, 1.);
  mv.xy += position.xy * q0.w * vec2(1.7, 1.);
  gl_Position = projectionMatrix * mv;
}
`;
const CLOUD_FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec2 vP;
varying vec4 vI; // seed, alpha, lightning, shape of the bolt
uniform vec3 uDark, uLit;
uniform float uTime;
${CALM}
${FAST_NOISE}
const mat2 TURN = mat2(.8, .6, -.6, .8);
/** Three layers of noise, each turned against the one before. Otherwise their grids add up to straight edges. */
float folds(vec2 p, float t) {
  vec2 p2 = TURN * p * 2.03 + 7.1;
  vec2 p3 = TURN * p2 * 2.02 + 3.7;
  return .5 * vnoise(vec3(p, t)) + .25 * vnoise(vec3(p2, t + 7.1)) + .125 * vnoise(vec3(p3, t + 3.7));
}
/** A line with sharp corners, -0.5 to 0.5. */
float jag(float y, float seed) {
  float i = floor(y);
  vec2 h = fract(sin(vec2(i, i + 1.) * 12.9898 + seed * 78.233) * 43758.5453);
  return mix(h.x, h.y, y - i) - .5;
}
void main() {
  float r = length(vQ);
  if (r > 1.) discard;
  vec4 w = vnoise4(vec3(TURN * vP * .8, uTime * .05 + vI.x));
  float n = folds(vP + (w.xy - .5) * 2.4, uTime * .07);
  float d = smoothstep(.3, .62, n + (1. - r) * .34 - .1) * smoothstep(1., .35, r);
  float top = smoothstep(-.5, .8, vQ.y + (w.z - .5) * 1.3 + (n - .43) * 1.6);
  vec3 col = mix(uDark, uLit, top);
  float a = d * vI.y;
  vec3 bolt = vec3(0.);
  if (vI.z > .01) {
    // A strike lights the cloud from inside. For a moment the bolt itself shows between the folds.
    float y = vQ.y + 2.;
    float line = vQ.x * 1.7 - jag(y * 2.3, vI.w) * 1.3 - jag(y * 7., vI.w + 3.) * .42 - jag(y * 21., vI.w + 7.) * .13;
    // A thinner branch leaves the bolt halfway down.
    float fork = line - max(0., .15 - vQ.y) * (vI.w > .5 ? .9 : -.9) - jag(y * 9., vI.w + 5.) * .3 * smoothstep(.15, -.1, vQ.y);
    float ends = smoothstep(.95, .4, abs(vQ.y));
    float glow = 1. - r;
    col += vec3(2.2, 2.9, 3.3) * vI.z * glow * glow * n * n * 7.;
    float core = exp(-abs(line) * 52.) + exp(-abs(fork) * 80.) * .45 * step(vQ.y, .15);
    bolt = (vec3(.34, .62, .8) * exp(-abs(line) * 7.) + vec3(7., 8.6, 9.4) * core) * ends * vI.z * smoothstep(.8, .35, n);
  }
  gl_FragColor = vec4(calm(col) * a + bolt * (1. - .92 * uCalm), a);
}
`;

interface Item {
  set: number;
  x: number;
  y: number;
  z: number;
  far: number;
  size: number;
  axis: Vector3;
  angle: number;
  spin: number;
  seed: number;
  flash: number;
  /** Every strike looks different. */
  bolt: number;
}

interface Theme {
  /** Models with their share of the total. */
  sets: { geometry: () => BufferGeometry; rock: boolean; share: number; size: [number, number]; y: [number, number] }[];
  count: number;
  clouds: number;
  cloudAlpha: number;
  cloudY: [number, number];
  cloudSize: [number, number];
  lightning: boolean;
  speed: number;
  /** Light things between the clouds. */
  motes?: MoteKind;
}

const rock = (variant: number, share: number, size: [number, number], y: [number, number]) => ({
  geometry: () => rockGeometry(variant, false),
  rock: true,
  share,
  size,
  y,
});
const scrap = (id: ScrapId, share: number, size: [number, number], y: [number, number]) => ({
  geometry: () => scrapGeometry(id),
  rock: false,
  share,
  size,
  y,
});

const THEMES: Record<SectorLook['scenery'], Theme> = {
  ice: {
    sets: [
      rock(0, 3, [0.5, 1.4], [-20, -40]),
      rock(3, 3, [0.7, 2.2], [-24, -50]),
      rock(5, 2, [1.5, 4.5], [-32, -62]),
      rock(6, 1, [4, 8.5], [-46, -74]),
    ],
    count: 120,
    clouds: 6,
    cloudAlpha: 0.13,
    cloudY: [-34, -60],
    cloudSize: [24, 44],
    lightning: false,
    speed: 27,
  },
  clouds: {
    sets: [rock(2, 1, [0.6, 2], [-18, -46])],
    count: 22,
    clouds: 22,
    cloudAlpha: 0.32,
    cloudY: [-17, -56],
    cloudSize: [15, 38],
    lightning: true,
    speed: 32,
  },
  scrap: {
    sets: [
      scrap('girder', 3, [0.8, 1.9], [-26, -54]),
      scrap('hullRib', 2, [0.9, 2.6], [-22, -58]),
      scrap('tank', 2, [0.6, 1.4], [-24, -50]),
      scrap('plate', 4, [0.6, 1.8], [-24, -54]),
      rock(1, 3, [0.6, 2.4], [-16, -50]),
    ],
    count: 84,
    clouds: 6,
    cloudAlpha: 0.16,
    cloudY: [-28, -56],
    cloudSize: [22, 40],
    lightning: false,
    speed: 27,
  },
  embers: {
    sets: [rock(4, 3, [0.5, 1.8], [-15, -40]), rock(7, 2, [1.4, 4.6], [-24, -56])],
    count: 64,
    clouds: 12,
    cloudAlpha: 0.26,
    cloudY: [-18, -50],
    cloudSize: [16, 34],
    lightning: false,
    speed: 30,
  },
  lattice: {
    sets: [
      scrap('frame', 3, [1.1, 2.4], [-24, -62]),
      scrap('shellPlate', 3, [0.7, 2], [-18, -56]),
      scrap('girder', 2, [0.8, 2], [-18, -50]),
    ],
    count: 40,
    clouds: 6,
    cloudAlpha: 0.16,
    cloudY: [-30, -60],
    cloudSize: [20, 40],
    lightning: false,
    speed: 34,
  },
  // Behind the sun nothing solid drifts past any more. The places there live from their light.
  threads: {
    sets: [],
    count: 0,
    clouds: 7,
    cloudAlpha: 0.13,
    cloudY: [-32, -60],
    cloudSize: [24, 44],
    lightning: false,
    speed: 26,
    motes: 'threads',
  },
  ash: {
    sets: [],
    count: 0,
    clouds: 5,
    cloudAlpha: 0.1,
    cloudY: [-34, -60],
    cloudSize: [24, 44],
    lightning: false,
    speed: 26,
    motes: 'ash',
  },
  spores: {
    sets: [],
    count: 0,
    clouds: 15,
    cloudAlpha: 0.24,
    cloudY: [-20, -58],
    cloudSize: [18, 40],
    lightning: false,
    speed: 24,
    motes: 'spores',
  },
  flakes: {
    sets: [],
    count: 0,
    clouds: 6,
    cloudAlpha: 0.1,
    cloudY: [-40, -62],
    cloudSize: [26, 46],
    lightning: false,
    speed: 25,
    motes: 'flakes',
  },
  sparks: {
    sets: [],
    count: 0,
    clouds: 8,
    cloudAlpha: 0.16,
    cloudY: [-26, -58],
    cloudSize: [20, 40],
    lightning: false,
    speed: 30,
    motes: 'sparks',
  },
};

/**
 * Loose rocks look exactly like the ones that hit the ship, and nobody should have to think about which is
 * which. When a fight begins everything solid sinks this deep and is gone.
 */
const SINK = 46;

const turn = new Quaternion();
const range = (r: [number, number]): number => r[0] + (r[1] - r[0]) * Math.random();

/**
 * Things that drift past far below the fight: ice, clouds, wreckage.
 * They run on a treadmill: whatever leaves behind the camera starts again beyond the horizon.
 */
export class Scenery {
  readonly group = new Group();
  private theme: Theme = THEMES.ice;
  private sets: Instances[] = [];
  private materials: Material[] = [];
  private items: Item[] = [];
  private clouds: Item[] = [];
  private readonly quads = new Quads(40, 2, {
    name: 'clouds',
    vertex: CLOUD_VERTEX,
    fragment: CLOUD_FRAGMENT,
    uniforms: {
      uDark: { value: new Color() },
      uLit: { value: new Color() },
      uTime: { value: 0 },
      uNoise: noiseUniform,
      ...calmShared,
    },
  });
  private motes: Motes | null = null;
  private nextFlash = 2;

  constructor() {
    this.quads.mesh.renderOrder = 5;
    this.group.add(this.quads.mesh);
  }

  setLook(look: SectorLook, density: number): void {
    this.clear();
    const theme = THEMES[look.scenery];
    this.theme = theme;
    const total = theme.sets.reduce((s, x) => s + x.share, 0);
    const rockMaterial = createRockMaterial(0.76);
    const hullMaterial = createHullMaterial({ panelScale: 0.9, haze: 0.66 });
    this.materials = [rockMaterial, hullMaterial];
    theme.sets.forEach((def, set) => {
      const n = Math.max(1, Math.round((theme.count * density * def.share) / total));
      const instances = new Instances(def.geometry(), def.rock ? rockMaterial : hullMaterial, n, {
        shadow: false,
        receive: false,
      });
      this.sets.push(instances);
      this.group.add(instances.mesh);
      for (let i = 0; i < n; i++) this.items.push(this.place({ set, size: range(def.size), y: range(def.y) }, true));
    });
    if (theme.motes) {
      this.motes = new Motes(theme.motes, look, density);
      this.group.add(this.motes.mesh);
    }
    const clouds = Math.round(theme.clouds * density);
    for (let i = 0; i < clouds; i++)
      this.clouds.push(this.place({ set: -1, size: range(theme.cloudSize), y: range(theme.cloudY) }, true));
    const u = this.quads.uniforms;
    u.uDark!.value.set(look.haze.color).lerp(new Color(look.sky.gasA), 0.5);
    u.uLit!.value.set(look.sky.gasC).lerp(new Color(look.key.color), 0.4).multiplyScalar(0.62);
  }

  private place(base: { set: number; size: number; y: number }, anywhere: boolean, item?: Item): Item {
    // Deep objects come into view further away.
    const depth = 24 - base.y;
    const far = 24 - depth / 0.27 - base.size * 4;
    const near = 34 + base.size * 3;
    const it = item ?? ({ axis: new Vector3() } as Item);
    const width = 40 + depth * 1.1;
    Object.assign(it, base);
    it.far = far;
    it.x = (Math.random() - 0.5) * 2 * width;
    it.z = anywhere ? far + (near - far) * Math.random() : far - Math.random() * 14;
    it.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    it.angle = Math.random() * 6.28;
    it.spin = (Math.random() - 0.5) * (1.1 / Math.sqrt(base.size));
    it.seed = Math.random();
    it.flash = 0;
    it.bolt = 0;
    return it;
  }

  /**
   * `speed` is 1 in normal flight, `soft` is for softer flashes. `calm` is 1 during a fight.
   * Returns a position when lightning strikes.
   */
  update(
    dt: number,
    speed: number,
    time: number,
    soft: boolean,
    calm: number,
  ): { x: number; y: number; z: number } | null {
    const { theme } = this;
    const v = theme.speed * speed * dt;
    let strike: { x: number; y: number; z: number } | null = null;
    for (const s of this.sets) s.begin();
    for (const it of this.items) {
      it.z += v;
      it.angle += it.spin * dt * speed;
      if (it.z > 34 + it.size * 3) {
        const def = theme.sets[it.set]!;
        this.place({ set: it.set, size: range(def.size), y: range(def.y) }, false, it);
      }
      const stone = theme.sets[it.set]!.rock;
      const grow = Math.min(1, (it.z - it.far + 14) / 22) * (1 - calm);
      if (grow <= 0) continue;
      const s = it.size * grow;
      const y = it.y - calm * SINK;
      turn.setFromAxisAngle(it.axis, it.angle);
      // The numbers mean different things: seed and size for rocks, charge and elite paint for metal.
      this.sets[it.set]!.add(it.x, y, it.z, turn, s, s, s, 0, 0, stone ? it.seed : 0, stone ? 1 : 0);
    }
    for (const s of this.sets) s.end();

    if (theme.lightning) {
      this.nextFlash -= dt * speed;
      if (this.nextFlash <= 0 && this.clouds.length > 0) {
        this.nextFlash = 1.4 + Math.random() * 4.5;
        const c = this.clouds[Math.floor(Math.random() * this.clouds.length)]!;
        c.flash = 1;
        c.bolt = Math.random();
        strike = { x: c.x, y: c.y, z: c.z };
      }
    }
    this.motes?.update(dt, speed, time, calm);
    this.quads.uniforms.uTime!.value = time % 1000;
    this.quads.begin();
    // Far clouds first, so near ones cover them.
    this.clouds.sort((a, b) => a.z - a.y - (b.z - b.y));
    for (const c of this.clouds) {
      c.z += v;
      c.flash = Math.max(0, c.flash - dt * 2.6);
      if (c.z > 40 + c.size) this.place({ set: -1, size: range(theme.cloudSize), y: range(theme.cloudY) }, false, c);
      const o = this.quads.push();
      if (o < 0) break;
      const fade = Math.min(1, Math.max(0, (c.z - c.far) / 50)) * Math.min(1, Math.max(0, (34 + c.size - c.z) / 24));
      const flicker = c.flash > 0 ? c.flash * (soft ? 0.25 : 0.55 + 0.45 * Math.sin(time * 90)) : 0;
      const alpha = theme.cloudAlpha * fade * (1 - 0.45 * calm);
      this.quads.data.set([c.x, c.y - calm * 6, c.z, c.size, c.seed, alpha, flicker * fade, c.bolt], o);
    }
    this.quads.end();
    return strike;
  }

  private clear(): void {
    for (const s of this.sets) {
      this.group.remove(s.mesh);
      s.dispose();
    }
    for (const m of this.materials) m.dispose();
    if (this.motes) {
      this.group.remove(this.motes.mesh);
      this.motes.dispose();
      this.motes = null;
    }
    this.sets = [];
    this.materials = [];
    this.items = [];
    this.clouds = [];
  }

  dispose(): void {
    this.clear();
    this.quads.dispose();
  }
}
