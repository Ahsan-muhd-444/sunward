import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { createEdge } from '../../gl/edge';
import { Instances } from '../../gl/instances';
import { createHullMaterial } from '../../materials/hull';
import { bossPiece, type BossPieceId } from '../../models/bosses';

const UP = new Vector3(0, 1, 0);
const side = new Vector3();
const near = new Vector3();
const far = new Vector3();

/**
 * Puts the joints of an arm on a curve between two points, the first and the last one exactly on them.
 * `lift` is how high the elbow is, `sway` how far the arm swings to its side.
 */
export const bend = (joints: Vector3[], from: Vector3, to: Vector3, lift: number, sway: number): void => {
  side.subVectors(to, from).cross(UP);
  if (side.lengthSq() < 1e-9) side.set(1, 0, 0);
  side.normalize();
  near
    .lerpVectors(from, to, 0.24)
    .addScaledVector(UP, lift * 1.5)
    .addScaledVector(side, sway * 1.6);
  far
    .lerpVectors(from, to, 0.74)
    .addScaledVector(UP, lift * 1.1)
    .addScaledVector(side, -sway * 1.6);
  const n = joints.length - 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    joints[i]!.copy(from)
      .multiplyScalar(u * u * u)
      .addScaledVector(near, 3 * u * u * t)
      .addScaledVector(far, 3 * u * t * t)
      .addScaledVector(to, t * t * t);
  }
};

const forward = new Vector3();
const right = new Vector3();
const up = new Vector3();
const basis = new Matrix4();
const turn = new Quaternion();

/** The rotation that lets +z point along a direction and keeps the upper side up. */
export const facing = (direction: Vector3): Quaternion => {
  forward.copy(direction).normalize();
  right.crossVectors(UP, forward);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  up.crossVectors(forward, right);
  return turn.setFromRotationMatrix(basis.makeBasis(right, up, forward));
};

const step = new Vector3();

/**
 * Arms made of links. Every link goes from one joint to the next, so an arm never tears,
 * no matter how far it reaches. The model of a link is one unit long and starts at its joint.
 */
export class Limbs {
  private readonly links: Instances;
  private readonly joints: Vector3[];
  /** The direction in which the last arm that was added points at its end. */
  readonly tip = new Vector3(0, 0, 1);

  constructor(model: BossPieceId, count: number, n: number, parent: Object3D) {
    this.joints = Array.from({ length: n + 1 }, () => new Vector3());
    this.links = new Instances(bossPiece(model), createHullMaterial({ panelScale: 0.85, self: 0.12 }), count * n, {
      edge: createEdge(),
    });
    parent.add(this.links.mesh, this.links.edge!);
  }

  begin(): void {
    this.links.begin();
  }

  /** `thick` and `thin` are the widths at the shoulder and at the end. */
  add(
    from: Vector3,
    to: Vector3,
    lift: number,
    sway: number,
    thick: number,
    thin: number,
    flash: number,
    damage: number,
    charge: number,
  ): void {
    const { joints, links } = this;
    const n = joints.length - 1;
    bend(joints, from, to, lift, sway);
    for (let i = 0; i < n; i++) {
      const at = joints[i]!;
      step.subVectors(joints[i + 1]!, at);
      const width = thick + (thin - thick) * (i / Math.max(1, n - 1));
      links.add(at.x, at.y, at.z, facing(step), width, width, step.length(), flash, damage, charge);
    }
    this.tip.copy(step).normalize();
  }

  end(): void {
    this.links.end();
  }
}
