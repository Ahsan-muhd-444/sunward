import { Vector3, type PerspectiveCamera } from 'three';
import { clamp, clamp01, damp, easeInOutCubic, easeOutCubic, lerp, smoothstep } from '@/core/math';
import { ARENA, BOSS_INTRO_TIME, INTRO_TIME, OUTRO_TIME } from '@/sim/config';
import type { World } from '@/sim/world';

export type CameraMode = 'cinematic' | 'arcade' | 'chase';

interface View {
  height: number;
  back: number;
  lookZ: number;
  fov: number;
  /** How much of the sideways movement of the ship the camera takes over. */
  follow: number;
  followZ: number;
  /** Angle in degrees that the backdrop is composed for. */
  pitch: number;
}

export const VIEWS: Record<CameraMode, View> = {
  cinematic: { height: 21.2, back: 18.8, lookZ: -8.4, fov: 46, follow: 0.42, followZ: 0.16, pitch: -38 },
  arcade: { height: 31, back: 17.5, lookZ: -9.5, fov: 46, follow: 0.18, followZ: 0.05, pitch: -48 },
  chase: { height: 8.6, back: 14.5, lookZ: -22, fov: 58, follow: 0.82, followZ: 0.55, pitch: -14 },
};

/** A camera position given from outside: menus, hangar and photo mode. */
export interface Pose {
  pos: Vector3;
  look: Vector3;
  fov: number;
  roll: number;
  /** 0..1, how much of it replaces the game camera. */
  weight: number;
}

export const createPose = (): Pose => ({
  pos: new Vector3(0, 6, 12),
  look: new Vector3(),
  fov: 40,
  roll: 0,
  weight: 1,
});

/** The film is composed for a wide picture. In a narrow window it needs a wider lens. */
const filmLens = (fov: number, aspect: number): number => {
  const wider = clamp(1.5 / aspect, 1, 1.5);
  return (Math.atan(Math.tan((fov * Math.PI) / 360) * wider) * 360) / Math.PI;
};

/** Smooth random movement from a few sine waves. */
const wobble = (t: number, seed: number): number =>
  Math.sin(t * 1.0 + seed) * 0.5 + Math.sin(t * 2.3 + seed * 1.7) * 0.3 + Math.sin(t * 4.1 + seed * 2.9) * 0.2;

/** Decides where the camera is: follows the fight, shakes, and films the big moments. */
export class CameraRig {
  mode: CameraMode = 'cinematic';
  /** 0..1 from the settings. */
  shakeScale = 1;
  pose: Pose | null = null;
  private trauma = 0;
  private time = 0;
  private x = 0;
  private z = 0;
  private roll = 0;
  private kick = 0;
  private readonly pos = new Vector3(0, 21, 18);
  private readonly look = new Vector3(0, 0, -8);
  private readonly shotPos = new Vector3();
  private readonly shotLook = new Vector3();
  private shotWeight = 0;
  private readonly finalPos = new Vector3();
  private readonly finalLook = new Vector3();

  shake(amount: number): void {
    this.trauma = Math.min(1.5, this.trauma + amount);
  }

  reset(): void {
    this.trauma = 0;
    this.x = 0;
    this.z = 0;
    this.roll = 0;
    this.shotWeight = 0;
  }

  update(camera: PerspectiveCamera, w: World, alpha: number, realDt: number): void {
    const view = VIEWS[this.mode];
    const p = w.player;
    this.time += realDt;
    const px = lerp(p.px, p.x, alpha);
    const pz = clamp(lerp(p.pz, p.z, alpha), ARENA.minZ, ARENA.maxZ);
    this.x = damp(this.x, px * view.follow, 6.5, realDt);
    this.z = damp(this.z, (pz - 1) * view.followZ, 4, realDt);

    // On narrow screens the camera moves back until the whole field fits.
    const need = (ARENA.halfW * (1 - view.follow * 0.6) + 1.6) / Math.max(0.3, camera.aspect);
    const depth = Math.hypot(view.height, view.back - 1);
    const have = Math.tan((view.fov * Math.PI) / 360) * depth;
    const zoom = clamp(need / have, 1, 2.6);

    this.pos.set(this.x, view.height * zoom, view.lookZ + (view.back - view.lookZ) * zoom + this.z);
    this.look.set(this.x * 0.86, 0, view.lookZ + this.z * 0.8);

    const speed = clamp01(Math.abs(p.vx) / p.stats.speed) * Math.sign(p.vx);
    this.roll = damp(this.roll, -speed * 0.02 * (this.mode === 'chase' ? 2.4 : 1), 5, realDt);
    const boost = p.overdriveT > 0 ? 1 : 0;
    this.kick = damp(this.kick, boost * 4.5 + (p.dashSpin > 0 ? 2.4 : 0), 7, realDt);

    let fov = view.fov + this.kick;
    // Fades between the normal view and the film camera.
    this.shotWeight = clamp01(this.film(w, alpha));
    this.finalPos.lerpVectors(this.pos, this.shotPos, this.shotWeight);
    this.finalLook.lerpVectors(this.look, this.shotLook, this.shotWeight);
    fov = lerp(fov, filmLens(this.shotFov, camera.aspect), this.shotWeight);

    // Shake: strong at first, gone quickly.
    this.trauma = Math.max(0, this.trauma - realDt * (1.15 + this.trauma * 0.9));
    const s = Math.min(1, this.trauma) ** 2 * this.shakeScale;
    const t = this.time * 27;
    const near = this.finalPos.distanceTo(this.finalLook) / 34;
    this.finalPos.x += wobble(t, 1.3) * s * 1.15 * near + wobble(this.time * 0.6, 4) * 0.12;
    this.finalPos.y += wobble(t, 5.1) * s * 1.0 * near + wobble(this.time * 0.5, 9) * 0.1;
    this.finalLook.x += wobble(t * 1.1, 8.7) * s * 0.75 * near;
    this.finalLook.z += wobble(t * 0.9, 2.2) * s * 0.75 * near;

    let roll = this.roll * (1 - this.shotWeight) + wobble(t * 1.2, 3.3) * s * 0.035;
    const { pose } = this;
    if (pose && pose.weight > 0) {
      this.finalPos.lerp(pose.pos, pose.weight);
      this.finalLook.lerp(pose.look, pose.weight);
      fov = lerp(fov, pose.fov, pose.weight);
      roll = lerp(roll, pose.roll, pose.weight);
    }

    camera.position.copy(this.finalPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.finalLook);
    camera.rotateZ(roll);
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  private shotFov = 46;

  /** Places the film camera for the current scene. Returns how much of it to use, 0..1. */
  private film(w: World, alpha: number): number {
    const t = w.phaseT;
    const p = w.player;
    const x = lerp(p.px, p.x, alpha);
    const z = lerp(p.pz, p.z, alpha);
    if (w.config.mode === 'demo') return 0;

    if (w.phase === 'intro') {
      // Starts right behind the engines and climbs into the normal view.
      const k = clamp01(t / INTRO_TIME);
      this.shotPos.set(x + lerp(6.4, 1.5, k), lerp(1.7, 7.5, easeInOutCubic(k)), z + lerp(7.5, 14, k));
      this.shotLook.set(x * 0.6, lerp(0.3, 0, k), z - lerp(5, 17, k));
      this.shotFov = lerp(54, 48, k);
      return 1 - smoothstep(0.42, 1, k);
    }

    const b = w.boss;
    if (w.phase === 'boss' && b) {
      const k = clamp01(t / BOSS_INTRO_TIME);
      const by = lerp(b.py, b.y, alpha);
      const bz = lerp(b.pz, b.z, alpha);
      const bx = lerp(b.px, b.x, alpha);
      // Low and wide: the boss should look enormous.
      const a = lerp(0.62, -0.34, easeInOutCubic(k));
      const d = lerp(30, 24, easeOutCubic(k));
      const cz = Math.max(bz, -46);
      this.shotPos.set(bx * 0.5 + Math.sin(a) * d, lerp(4.5, 9.5, k), cz + Math.cos(a) * d);
      this.shotLook.set(bx * 0.8, by * 0.75 + 1.2, bz);
      this.shotFov = lerp(44, 50, k);
      return smoothstep(0, 0.1, k) * (1 - smoothstep(0.8, 1, k));
    }
    if (b && b.state === 'dying') {
      const k = clamp01(b.stateT / 1.4);
      this.shotPos.set(b.x * 0.55, 15.5, b.z + 25);
      this.shotLook.set(b.x * 0.9, b.y * 0.6, b.z + 1.5);
      this.shotFov = 42;
      return easeInOutCubic(k) * 0.62;
    }

    if (w.phase === 'outro') {
      const k = clamp01((t - OUTRO_TIME * 0.26) / (OUTRO_TIME * 0.3));
      const go = clamp01((t - OUTRO_TIME * 0.55) / (OUTRO_TIME * 0.45));
      this.shotPos.set(lerp(x, x * 0.6, k) + 2.4, lerp(8, 3.4, easeInOutCubic(k)), 2 + lerp(17, 12, k));
      this.shotLook.set(x * 0.6, lerp(0, 2.6, go), Math.max(z - 12, -120));
      this.shotFov = lerp(48, 66, go * go);
      return easeInOutCubic(k);
    }
    return 0;
  }
}
