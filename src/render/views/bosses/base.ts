import {
  Group,
  InstancedBufferGeometry,
  InstancedMesh,
  Mesh,
  ShaderMaterial,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { angleDelta, lerp } from '@/core/math';
import type { Boss, BossPart } from '@/sim/types';
import { createEdge, edgeGeometry } from '../../gl/edge';
import { FAST_NOISE, noiseUniform } from '../../gl/noise';
import { retire } from '../../gl/retire';
import { createHullMaterial, HullMaterial } from '../../materials/hull';
import { bossPiece, type BossPieceId } from '../../models/bosses';
import type { Flames } from '../flames';

export const lerpAngle = (a: number, b: number, t: number): number => a + angleDelta(a, b) * t;

/** Bosses are hit all the time, so their flash is weaker than that of small enemies. */
export const HIT = 0.5;
/** And that of their large cores even more so, otherwise nothing is left of the fire but a white disc. */
export const SOFT = 0.35;
const at = new Vector3();
const back = new Vector3();
export const EMBER = [1, 0.3, 0.07] as const;
export const PALE = [1, 0.72, 0.36] as const;

/** One moving piece of a boss with its own damage, charge and hit flash. */
export class Piece extends Mesh {
  readonly look: HullMaterial;

  /** `line` is how bright its edge is. What hangs below the fight gets a weaker one, because nobody can hit it. */
  constructor(model: BossPieceId | BufferGeometry, parent: Object3D, line = 3, panelScale = 0.85) {
    const material = createHullMaterial({ panelScale, self: 0.12 });
    super(typeof model === 'string' ? bossPiece(model) : model, material);
    this.look = material;
    this.castShadow = true;
    this.receiveShadow = true;
    const edge = new Mesh(edgeGeometry(this.geometry), createEdge({ fx: material.fx, power: line }));
    edge.renderOrder = 1;
    this.add(edge);
    parent.add(this);
  }

  show(p: BossPart, extraCharge = 0): void {
    this.look.fx.set(p.flash * HIT, 1 - p.hp / p.maxHp, Math.max(p.charge, extraCharge), 0);
  }

  /** Puts the piece where the simulation has the part, in world space. */
  follow(p: BossPart, alpha: number): void {
    this.position.set(lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha), lerp(p.pz, p.z, alpha));
    this.rotation.y = lerpAngle(p.pangle, p.angle, alpha);
  }
}

export abstract class BossView {
  /** Pieces that move with the body. */
  protected readonly body = new Group();
  readonly group = new Group();
  /** What one sees of each part, by the name that the part has in the rules. */
  readonly pieces = new Map<string, Object3D>();
  /** The ship that the boss is after. Some of them look at it. */
  readonly prey = new Vector3(0, 0, 8);

  private readonly known = new Map<string, BossPart>();

  constructor(protected readonly size: number) {
    this.group.add(this.body);
    this.body.scale.setScalar(size);
  }

  /** A part by its name. A view shows the same boss for its whole life, so it only has to look once. */
  protected part(b: Boss, key: string): BossPart {
    let p = this.known.get(key);
    if (!p) this.known.set(key, (p = find(b, key)));
    return p;
  }

  /** A piece that the simulation moves on its own, in world space. */
  protected loose(model: BossPieceId | BufferGeometry): Piece {
    const piece = new Piece(model, this.group);
    piece.scale.setScalar(this.size);
    return piece;
  }

  /** Puts something that hangs on the body where the rules have the part. So it leans with the body and still fits. */
  protected ride(o: Object3D, p: BossPart, b: Boss, alpha: number): void {
    const turn = lerpAngle(b.pheading, b.heading, alpha) - Math.PI;
    const x = lerp(p.px - b.px, p.x - b.x, alpha) / this.size;
    const z = lerp(p.pz - b.pz, p.z - b.z, alpha) / this.size;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    o.position.set(x * c - z * s, lerp(p.py - b.py, p.y - b.y, alpha) / this.size, x * s + z * c);
  }

  /** Engine fire at a point of a piece. */
  protected burn(
    flames: Flames | null,
    from: Object3D,
    x: number,
    y: number,
    z: number,
    dir: number,
    length: number,
    radius: number,
    rgb: readonly [number, number, number],
  ): void {
    if (!flames || !from.visible) return;
    from.updateWorldMatrix(true, false);
    at.set(x, y, z).applyMatrix4(from.matrixWorld);
    back.set(0, 0, dir).transformDirection(from.matrixWorld);
    flames.add(
      at.x,
      at.y,
      at.z,
      back.x,
      back.y,
      back.z,
      length * this.size,
      radius * this.size,
      rgb[0],
      rgb[1],
      rgb[2],
      0.9,
    );
  }

  update(b: Boss, alpha: number, time: number, flames: Flames | null = null): void {
    this.body.position.set(lerp(b.px, b.x, alpha), lerp(b.py, b.y, alpha), lerp(b.pz, b.z, alpha));
    this.body.rotation.set(0, lerpAngle(b.pheading, b.heading, alpha) - Math.PI, lerp(b.pbank, b.bank, alpha), 'YXZ');
    this.animate(b, alpha, time, flames);
  }

  protected abstract animate(b: Boss, alpha: number, time: number, flames: Flames | null): void;

  dispose(): void {
    this.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      // The models are shared and stay. What belongs to this fight alone goes with it.
      if (o instanceof InstancedMesh) o.dispose();
      if (o.geometry instanceof InstancedBufferGeometry) o.geometry.dispose();
      if (o.material instanceof ShaderMaterial) retire(o.material);
      else (o.material as HullMaterial).dispose();
    });
  }
}

export const find = (b: Boss, key: string): BossPart => b.parts.find((p) => p.key === key)!;
export const openAt = (b: Boss, alpha: number): number => lerp(b.popen, b.open, alpha);
/** A part that is in the fight. */
export const alive = (p: BossPart): boolean => p.state === 'open' || p.state === 'armored';

const GLOW_VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vView;
void main() {
  vP = position;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const GLOW_FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vView;
uniform float uPower, uFlash, uTime;
${FAST_NOISE}
void main() {
  float ndv = clamp(dot(normalize(vN), normalize(vView)), 0., 1.);
  vec3 p = normalize(vP) * 2.4;
  vec3 w = vnoise4(p + uTime * .22).xyz - .5;
  float n = vfbm(p * 1.8 + w * 2.6 - uTime * .35);
  float veins = pow(1. - abs(vfbm(p * 3.1 + w * 3. + uTime * .2) * 2.28 - 1.), 5.);
  float heat = n * .9 + veins * .5 + ndv * .35;
  vec3 col = mix(vec3(.75, .06, .0), vec3(1., .32, .04), smoothstep(.25, .6, heat));
  col = mix(col, vec3(1., .74, .3), smoothstep(.55, .95, heat));
  col = mix(col, vec3(1., .96, .8), smoothstep(.9, 1.35, heat));
  col *= uPower * 3.2;
  col = mix(col, vec3(4.), uFlash * .5);
  gl_FragColor = vec4(col, 1.);
}
`;

/** Ball of boiling fire: the weak spot of a boss. */
export class CoreGlow {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor(radius: number, parent: Object3D) {
    this.material = new ShaderMaterial({
      name: 'core-glow',
      vertexShader: GLOW_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      uniforms: { uPower: { value: 1 }, uFlash: { value: 0 }, uTime: { value: 0 }, uNoise: noiseUniform },
    });
    this.mesh = new Mesh(bossPiece('eclipseCore'), this.material);
    this.mesh.scale.setScalar(radius / 2.15);
    if (radius < 2.2) this.mesh.scale.set((radius / 2.15) * 0.8, (radius / 2.15) * 0.55, (radius / 2.15) * 0.8);
    parent.add(this.mesh);
  }

  set(power: number, flash: number, time: number): void {
    this.material.uniforms.uPower!.value = power;
    this.material.uniforms.uFlash!.value = flash;
    this.material.uniforms.uTime!.value = time;
  }
}
