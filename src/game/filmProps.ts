import { Group, Mesh, Raycaster, Vector3 } from 'three';
import { SunDisc } from '@/render/backdrop/sun';
import { retire } from '@/render/gl/retire';
import { Kit, oval, type V3 } from '@/render/kit';
import { createHullMaterial } from '@/render/materials/hull';
import { P } from '@/render/models/paints';
import { places } from '@/render/models/places';

/** Things that only the films need. */

/** How far away the disc of the sun is drawn. */
const FAR = 1900;

/** A light in the sky, close enough to stand in front of the backdrop. */
export class Star {
  private readonly disc = new SunDisc();

  get mesh(): Mesh {
    return this.disc.mesh;
  }

  /** `degrees` is the radius of the bright disc, seen from the camera at `eye`. */
  shine(at: Vector3, eye: Vector3, degrees: number, color: number, power: number, time: number): void {
    const { disc, mesh } = this;
    disc.set({ yaw: 0, pitch: 0, size: degrees, color, power });
    mesh.position.copy(at);
    mesh.scale.multiplyScalar(at.distanceTo(eye) / FAR);
    mesh.lookAt(eye);
    mesh.visible = power > 0;
    disc.update(time, 1);
  }

  dispose(): void {
    this.disc.mesh.geometry.dispose();
    retire(this.disc.mesh.material);
  }
}

const COAT = P.petrol;
const WOOL = P.flame;

const boots = (k: Kit, z: number): void => {
  k.both((s) => k.slab(0.1, 0.11, 0.2, P.dark, [s * 0.085, 0.055, z], [0, s * -0.12, 0], 0.8));
};

/** From the hips upwards. `lean` tips it back, `gaze` lifts the head. */
const torso = (k: Kit, hip: number, lean: number, gaze: number): void => {
  k.group([0, hip, 0], [lean, 0, 0], () => {
    k.group([0, 0, 0], [-Math.PI / 2, 0, 0], () => {
      k.loft(
        [
          oval(-0.04, 0, 0.165, 0.12, 0.14),
          oval(0.12, 0, 0.15, 0.11, 0.13),
          oval(0.3, 0, 0.175, 0.105, 0.12),
          oval(0.41, 0, 0.17, 0.1, 0.105),
          oval(0.47, 0, 0.09, 0.075, 0.075),
        ],
        COAT,
        { crease: 0.9 },
      );
    });
    k.hoop(0.075, 0.042, WOOL, [0, 0.485, 0], [0, 0, 0], 20);
    k.group([0, 0.5, 0], [gaze, 0, 0], () => {
      k.ball(0.088, P.boneShade, [0, 0.1, -0.012], [0.92, 1.08, 1]);
      k.ball(0.1, WOOL, [0, 0.145, 0.012], [0.98, 0.8, 1.02]);
      k.ball(0.03, P.bone, [0, 0.238, 0.02]);
    });
  });
};

const arm = (k: Kit, side: number, way: V3[]): void => {
  k.sweep(
    way.map(([x, y, z]): V3 => [x * side, y, z]),
    (t) => 0.056 - t * 0.012,
    (t) => 0.056 - t * 0.012,
    COAT,
    { shape: 'tube', crease: 0.9 },
  );
  const hand = way[way.length - 1]!;
  k.ball(0.042, WOOL, [hand[0] * side, hand[1], hand[2]], 1, undefined, 10);
};

const chair = (k: Kit): void => {
  k.slab(0.46, 0.035, 0.42, P.amber, [0, 0.36, 0], [0.06, 0, 0], 1);
  k.slab(0.46, 0.44, 0.035, P.amber, [0, 0.62, 0.235], [0.24, 0, 0], 1);
  k.both((s) => {
    k.tube(0.017, 0.017, 0.6, P.steel, [s * 0.23, 0.2, 0], [0.72, 0, 0], 8);
    k.tube(0.017, 0.017, 0.92, P.steel, [s * 0.235, 0.45, 0.16], [-1.24, 0, 0], 8);
  });
};

const model = (build: (k: Kit) => void): Mesh => {
  const k = new Kit();
  build(k);
  const mesh = new Mesh(k.build(), createHullMaterial({ panelScale: 1.7 }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

/** Halden, looking towards -z. Small, with a warm hat. */
const sitting = (): Mesh =>
  model((k) => {
    chair(k);
    torso(k, 0.42, 0.3, 0.42);
    k.both((s) => {
      k.sweep(
        [
          [s * 0.085, 0.43, 0.02],
          [s * 0.1, 0.45, -0.3],
          [s * 0.095, 0.4, -0.38],
          [s * 0.09, 0.1, -0.37],
        ],
        (t) => 0.078 - t * 0.022,
        (t) => 0.078 - t * 0.022,
        P.mech,
        { shape: 'tube', crease: 0.9 },
      );
      arm(k, s, [
        [0.165, 0.79, 0.12],
        [0.235, 0.6, 0.06],
        [0.16, 0.53, -0.14],
        [0.06, 0.56, -0.24],
      ]);
    });
    // Something warm to hold on to.
    k.tube(0.045, 0.045, 0.1, P.bone, [0, 0.6, -0.27], [Math.PI / 2, 0, 0], 14);
    boots(k, -0.41);
  });

const standing = (): Mesh =>
  model((k) => {
    torso(k, 0.5, 0.03, 0.34);
    k.both((s) => {
      k.tube(0.062, 0.075, 0.44, P.mech, [s * 0.082, 0.31, 0], [Math.PI / 2, 0, 0], 12);
    });
    arm(k, -1, [
      [0.16, 0.89, 0],
      [0.23, 0.68, 0.03],
      [0.2, 0.47, -0.04],
    ]);
    // One hand is up, to greet.
    arm(k, 1, [
      [0.16, 0.89, 0],
      [0.27, 0.93, -0.04],
      [0.3, 1.17, -0.08],
    ]);
    boots(k, -0.03);
  });

/** In front of Halden's house: a chair that was carried outside, and the one who sits in it. */
export class Yard {
  readonly group = new Group();
  private readonly seated = sitting();
  private readonly up = standing();
  private readonly empty = model(chair);
  private readonly ray = new Raycaster();
  private readonly ground = places().observatory;
  private readonly heights = new Map<string, number>();

  constructor() {
    this.group.add(this.seated, this.up, this.empty);
  }

  /** Height of the snow at a place, seen from the house. */
  private height(x: number, z: number): number {
    const key = `${x} ${z}`;
    const known = this.heights.get(key) ?? this.measure(x, z);
    this.heights.set(key, known);
    return known;
  }

  private measure(x: number, z: number): number {
    const { ground, ray } = this;
    const { position, rotation } = ground;
    const [at, turn] = [position.clone(), rotation.clone()];
    position.set(0, 0, 0);
    rotation.set(0, 0, 0);
    ground.updateMatrixWorld(true);
    ray.set(new Vector3(x, 20, z), new Vector3(0, -1, 0));
    // The snow itself is the first thing in the group, everything else stands on it.
    const y = ray.intersectObject(ground.children[0]!)[0]?.point.y ?? 0;
    position.copy(at);
    rotation.copy(turn);
    ground.updateMatrixWorld(true);
    return y;
  }

  /** The chair stands at this place and looks this way. Whoever got up is a step next to it. */
  seat(x: number, z: number, turn: number): void {
    for (const mesh of [this.seated, this.empty]) {
      mesh.position.set(x, this.height(x, z), z);
      mesh.rotation.y = turn;
    }
  }

  stand(x: number, z: number, turn: number): void {
    this.up.position.set(x, this.height(x, z), z);
    this.up.rotation.y = turn;
  }

  set awake(on: boolean) {
    this.seated.visible = !on;
    this.up.visible = this.empty.visible = on;
  }

  dispose(): void {
    for (const mesh of [this.seated, this.up, this.empty]) {
      mesh.geometry.dispose();
      for (const m of [mesh.material].flat()) m.dispose();
    }
  }
}
