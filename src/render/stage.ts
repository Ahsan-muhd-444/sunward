import {
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Matrix4,
  NoToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  Euler,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { lerp } from '@/core/math';
import type { SectorId } from '@/sim/types';
import { LOOKS, type SectorLook } from './backdrop/looks';
import { createMarvel, type Marvel } from './backdrop/marvel';
import { Planet } from './backdrop/planet';
import { Sky } from './backdrop/sky';
import { SunDisc } from './backdrop/sun';
import { calmShared } from './calm';
import { edgeShared, edgeWidth } from './gl/edge';
import { hullShared } from './materials/hull';
import { PostPipeline } from './post';
import type { QualityDef } from './quality';

const DEG = Math.PI / 180;
const UP = new Vector3(0, 1, 0);
const WHITE = new Color(1, 1, 1);
/** How much brighter a planet gets while the beam of the dead star lies on it. */
const FLASH = 2.4;

/** Size of the area that receives shadows. */
const SHADOW_HALF = 27;

/**
 * Owns the renderer, the cameras, the light and the backdrop.
 *
 * A frame is drawn in layers: first the far backdrop (sky, sun, planets) with a camera that only
 * turns, then the fight on top of it, then a small picture with screen distortion,
 * and at the end the post-processing chain.
 */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly far = new Scene();
  readonly warp = new Scene();
  readonly camera = new PerspectiveCamera(46, 16 / 9, 0.5, 420);
  readonly post: PostPipeline;
  readonly key = new DirectionalLight(0xffffff, 3);
  readonly fill = new HemisphereLight(0xffffff, 0x222222, 0.5);
  look: SectorLook = LOOKS.rime;
  lookId: SectorId | null = null;
  time = 0;
  /** 1 during a fight: everything behind it steps back. */
  calm = 0;

  private readonly farCamera = new PerspectiveCamera(46, 16 / 9, 1, 4000);
  /** Everything far away. Turned so that the composition fits the camera angle. */
  private readonly backdrop = new Group();
  private readonly sky: Sky;
  private readonly sun = new SunDisc();
  private planets: Planet[] = [];
  private marvel: Marvel | null = null;
  private quality: QualityDef;
  private readonly sunWorld = new Vector3();
  private readonly planetLight = new Vector3();
  private readonly tmp = new Vector3();
  private readonly turn = new Quaternion();
  private readonly turnBack = new Quaternion();
  /** The window in pixels. During a flight read its size here, because asking the browser makes it measure the page. */
  width = 1280;
  height = 720;
  private scale = 1;

  constructor(canvas: HTMLCanvasElement, quality: QualityDef) {
    this.quality = quality;
    const renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer = renderer;
    renderer.toneMapping = NoToneMapping;
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 1);
    renderer.info.autoReset = false;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.setPixelRatio(1);
    this.post = new PostPipeline(renderer, quality);

    this.sky = new Sky(renderer, quality.sky);
    this.backdrop.add(this.sky.mesh, this.sky.stars.mesh, this.sun.mesh);
    this.far.add(this.backdrop);

    const { shadow } = this.key;
    shadow.camera.left = -SHADOW_HALF;
    shadow.camera.right = SHADOW_HALF;
    shadow.camera.top = SHADOW_HALF;
    shadow.camera.bottom = -SHADOW_HALF;
    shadow.camera.near = 1;
    shadow.camera.far = 130;
    shadow.bias = -0.0004;
    shadow.normalBias = 0.03;
    this.scene.add(this.key, this.key.target, this.fill);
    this.scene.fog = new FogExp2(0x000000, 0.005);
    this.applyShadowQuality();
  }

  private applyShadowQuality(): void {
    const { shadow } = this.quality;
    this.renderer.shadowMap.enabled = shadow > 0;
    this.key.castShadow = shadow > 0;
    if (shadow > 0) {
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
      this.key.shadow.mapSize.set(shadow, shadow);
    }
  }

  setQuality(quality: QualityDef): void {
    this.quality = quality;
    this.post.setQuality(quality);
    this.applyShadowQuality();
    this.resize(this.width, this.height);
    // Planet textures depend on the quality.
    const id = this.lookId;
    if (id) {
      this.lookId = null;
      this.setLook(id, this.viewPitch, this.viewYaw);
    }
  }

  private viewPitch = -40;
  private viewYaw = 0;
  /** The light on the planets, without and with the beam that passes over them. */
  private readonly planetDay = new Color();
  private readonly planetSun = new Color();
  private free = 0;
  private light = 1;

  /**
   * 0 while the shell is around the sun, 1 when it is gone. Between them it falls apart.
   * Behind the last level it is the light that the black hole gives back.
   */
  get sunFree(): number {
    return this.free;
  }

  set sunFree(v: number) {
    if (v === this.free) return;
    this.free = v;
    for (const p of this.planets) p.burst = v;
    if (this.marvel) this.marvel.burst = v;
    this.applyLight();
  }

  /** 1 normally. 0 is a sky without a single star, and 2 is a sky with all the stars that have come back. */
  get starlight(): number {
    return this.sky.starlight;
  }

  set starlight(v: number) {
    if (v !== this.sky.starlight) this.sky.starlight = v;
  }

  /** 1 normally. Close to 0 it is night, even where the sun should shine. */
  set daylight(v: number) {
    if (v === this.light) return;
    this.light = v;
    this.applyLight();
  }

  private applyLight(): void {
    const { look, light } = this;
    const near = this.marvel?.shines || look.planets.some((p) => p.kind === 'sun') ? 1 + this.free * 0.25 : 1;
    this.key.intensity = look.key.power * lerp(0.03, 1, light) * near;
    this.fill.intensity = look.fill.power * lerp(0.3, 1, light);
    this.scene.environmentIntensity = look.env * lerp(0.25, 1, light);
    this.planetDay
      .set(look.sun.color)
      .lerp(WHITE, 0.35)
      .multiplyScalar(lerp(0.03, 1, light));
    this.planetSun.copy(this.planetDay);
    this.post.grade.exposure = look.grade.exposure * lerp(0.34, 1, light);
  }

  /**
   * Changes sky, planets, light and colours to those of a sector.
   * `viewPitch` is the normal camera angle in degrees, so the planets sit where they were composed.
   * `viewYaw` turns the whole sky, 180 puts the sun behind the ship.
   */
  setLook(id: SectorId, viewPitch = this.viewPitch, viewYaw = 0): void {
    if (this.lookId === id && this.viewPitch === viewPitch && this.viewYaw === viewYaw) return;
    const sameLook = this.lookId === id;
    this.lookId = id;
    this.viewPitch = viewPitch;
    this.viewYaw = viewYaw;
    const look = LOOKS[id];
    this.look = look;
    this.turn.setFromEuler(new Euler(viewPitch * DEG, viewYaw * DEG, 0, 'YXZ'));
    this.turnBack.copy(this.turn).invert();
    this.backdrop.quaternion.copy(this.turn);
    this.backdrop.updateMatrixWorld(true);
    this.scene.environment = this.sky.paint(look, new Matrix4().makeRotationFromQuaternion(this.turn));

    this.sun.set(look.sun);
    // The light in the air is warmer than the disc itself.
    const { sunColor } = this.post.state;
    sunColor.set(look.sun.color);
    sunColor.multiply(sunColor);
    if (!sameLook) {
      for (const p of this.planets) {
        this.backdrop.remove(p.group);
        p.dispose();
      }
      this.planets = look.planets.map(
        (def) => new Planet(this.renderer, def, { dir: this.sunWorld, color: this.planetSun }, this.quality.planet),
      );
      for (const p of this.planets) {
        this.backdrop.add(p.group);
        p.burst = this.free;
      }
      if (this.marvel) {
        this.backdrop.remove(this.marvel.group);
        this.marvel.dispose();
      }
      this.marvel = createMarvel(look, { renderer: this.renderer, width: this.quality.planet, sky: this.sky });
      if (this.marvel) {
        this.backdrop.add(this.marvel.group);
        this.marvel.burst = this.free;
      }
    }
    this.sun.mesh.visible = !this.marvel?.shines && !look.planets.some((p) => p.kind === 'sun');

    this.key.color.set(look.key.color);
    this.tmp
      .set(...look.key.dir)
      .normalize()
      .applyAxisAngle(UP, viewYaw * DEG);
    this.key.position.copy(this.tmp).multiplyScalar(60);
    this.key.target.position.set(0, 0, -12);
    this.key.position.add(this.key.target.position);
    this.fill.color.set(look.fill.sky);
    this.fill.groundColor.set(look.fill.ground);
    const fog = this.scene.fog as FogExp2;
    fog.color.set(look.haze.color);
    fog.density = look.haze.density;
    hullShared.uRimColor!.value.set(look.rim.color);
    hullShared.uRim!.value = look.rim.power;

    const { grade } = this.post;
    grade.contrast = look.grade.contrast;
    grade.saturation = look.grade.saturation;
    grade.shadows.set(look.grade.shadows);
    grade.highlights.set(look.grade.highlights);
    grade.bloom = look.grade.bloom;
    this.applyLight();
  }

  /**
   * `scale` is the adaptive resolution, 1 is the full quality resolution. Smaller than 1 draws the scene
   * into a part of the same memory, larger than 1 is for photos.
   */
  resize(width: number, height: number, scale = this.scale): void {
    this.width = Math.max(16, width);
    this.height = Math.max(16, height);
    this.scale = scale;
    const device = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
    const ratio = Math.min(device, this.quality.pixelRatio) * Math.max(1, scale);
    const w = Math.round(this.width * ratio);
    const h = Math.round(this.height * ratio);
    const { domElement } = this.renderer;
    // Setting the size empties the canvas, even when it stays the same.
    if (domElement.width !== w || domElement.height !== h) this.renderer.setSize(w, h, false);
    this.post.resize(w, h, Math.min(1, scale));
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  /** Height of the 3D picture in pixels. */
  get pixelHeight(): number {
    return this.post.pixelHeight;
  }

  /** Direction to the sun in world space. */
  get sunDirection(): Vector3 {
    return this.sunWorld;
  }

  update(dt: number): void {
    this.time += dt;
    hullShared.uTime!.value = this.time % 1000;
    calmShared.uCalm.value = this.calm;
    calmShared.uDim.value = this.look.dim;
    const { camera, farCamera, post, look } = this;
    edgeShared.uWidth.value = (edgeWidth(this.height) * 2) / camera.projectionMatrix.elements[5];
    camera.updateMatrixWorld();
    farCamera.fov = camera.fov;
    farCamera.aspect = camera.aspect;
    farCamera.quaternion.copy(camera.quaternion);
    // A little parallax so the planets are not glued to the screen.
    farCamera.position.set(camera.position.x * 1.6, (camera.position.y - 26) * 1.2, 0);
    farCamera.updateProjectionMatrix();
    farCamera.updateMatrixWorld();

    this.sky.update(this.time, this.pixelHeight);
    this.sun.update(this.time, this.light);
    this.sky.mesh.position.copy(farCamera.position).applyQuaternion(this.turnBack);
    this.sunWorld.copy(this.sun.dir).applyQuaternion(this.turn).normalize();
    // Planets get their light from the side of the sun, but pulled towards the viewer.
    // With the true angle we would only see their night side.
    this.planetLight
      .copy(this.sun.dir)
      .multiply(this.tmp.set(2.6, 1.7, 0))
      .add(this.tmp.set(0, 0.12, 0.62))
      .normalize()
      .applyQuaternion(this.turn);
    if (this.marvel) {
      this.marvel.update(this.time, this.light, this.calm);
      this.planetSun.copy(this.planetDay).multiplyScalar(1 + this.marvel.flash * FLASH);
    }
    for (const p of this.planets) p.update(this.time, this.planetLight);

    // Position of the sun on screen, for the light shafts.
    const s = this.tmp.copy(this.sunWorld).multiplyScalar(1900).project(farCamera);
    const inFront = s.z < 1 && s.z > -1;
    const off = Math.max(Math.abs(s.x), Math.abs(s.y));
    // No light comes out of the black hole until it gives back what it has swallowed.
    const shine = look.marvel?.kind === 'hole' ? this.free : 1;
    const shafts = look.sun.shafts * shine * this.light * (1 - 0.75 * this.calm);
    const strength = inFront ? shafts * Math.max(0, Math.min(1, (1.9 - off) / 0.8)) : 0;
    post.state.sun.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, strength);
    post.state.time = this.time;
  }

  render(): void {
    const { renderer, post } = this;
    renderer.info.reset();
    renderer.setRenderTarget(post.sceneTarget);
    renderer.clear(true, true, true);
    renderer.render(this.far, this.farCamera);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    post.renderWarp(this.warp, this.camera);
    post.render(null);
  }

  dispose(): void {
    for (const p of this.planets) p.dispose();
    this.marvel?.dispose();
    this.renderer.dispose();
  }
}
