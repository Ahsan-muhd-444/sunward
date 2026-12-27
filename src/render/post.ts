import {
  Color,
  HalfFloatType,
  LinearFilter,
  RGBAFormat,
  RGBFormat,
  UnsignedInt101111Type,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FullscreenPass } from './gl/pass';

export interface Grade {
  exposure: number;
  contrast: number;
  saturation: number;
  /** Tint of dark and bright areas. */
  shadows: Color;
  highlights: Color;
  bloom: number;
}

export interface PostQuality {
  samples: number;
  bloomLevels: number;
  shafts: boolean;
  distortion: boolean;
  fxaa: boolean;
  /** Stores light with 11 bits per colour instead of 16. */
  compact: boolean;
}

/** Values the game changes every frame. */
export interface PostState {
  time: number;
  /** Sun position on screen (0..1) and strength of the light shafts. */
  sun: Vector3;
  sunColor: Color;
  /** 0..1 radial blur towards the middle, for warp and dash. */
  radial: number;
  aberration: number;
  vignette: number;
  vignetteColor: Color;
  /** 0..1 full screen flash. */
  flash: number;
  flashColor: Color;
  /** 0..1 look of Overdrive: cooler, sharper, less colour. */
  overdrive: number;
  /** 0..1 fade to black. */
  fade: number;
  grain: number;
}

/**
 * Reads a layer of which only a part is in use. The limits keep old pixels from outside that part away.
 *
 * `textureLod` instead of `texture` matters a lot: Direct3D does not allow the normal version inside an
 * `if`, so the compiler runs both sides of it, for example a blur with 60 reads that is switched off.
 */
const PICK = /* glsl */ `
vec2 inside(vec2 uv, vec4 part) { return min(uv * part.xy, part.zw); }
vec3 pick(sampler2D t, vec2 uv, vec4 part) { return textureLod(t, inside(uv, part), 0.).rgb; }
`;

const DOWN = /* glsl */ `
uniform sampler2D uTex;
uniform vec4 uPart;
uniform vec2 uTexel;
uniform float uFirst;
out vec4 frag;
${PICK}
vec3 s(vec2 o) { return pick(uTex, vUv + o * uTexel, uPart); }
float karis(vec3 c) { return 1. / (1. + max(c.r, max(c.g, c.b)) * .25); }
void main() {
  // 13 samples in 5 overlapping groups. Weighting the first level by brightness stops fireflies.
  vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2));
  vec3 d = s(vec2(-2, 0)), e = s(vec2(0, 0)), f = s(vec2(2, 0));
  vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2));
  vec3 j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
  if (uFirst > .5) {
    vec3 q0 = (j + k + l + m) * .25, q1 = (a + b + d + e) * .25, q2 = (b + c + e + f) * .25, q3 = (d + e + g + h) * .25, q4 = (e + f + h + i) * .25;
    float w0 = .5 * karis(q0), w1 = .125 * karis(q1), w2 = .125 * karis(q2), w3 = .125 * karis(q3), w4 = .125 * karis(q4);
    vec3 r = (q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4) / (w0 + w1 + w2 + w3 + w4);
    frag = vec4(min(r, vec3(60.)), 1.);
  } else {
    frag = vec4(e * .125 + (a + c + g + i) * .03125 + (b + d + f + h) * .0625 + (j + k + l + m) * .125, 1.);
  }
}
`;

const UP = /* glsl */ `
uniform sampler2D uTex;
uniform sampler2D uBase;
uniform vec4 uPart, uBasePart;
uniform vec2 uTexel;
uniform float uMix;
out vec4 frag;
${PICK}
vec3 s(float x, float y) { return pick(uTex, vUv + vec2(x, y) * uTexel, uPart); }
void main() {
  vec3 c = s(0., 0.) * 4.;
  c += (s(1., 0.) + s(-1., 0.) + s(0., 1.) + s(0., -1.)) * 2.;
  c += s(1., 1.) + s(-1., -1.) + s(1., -1.) + s(-1., 1.);
  frag = vec4(mix(pick(uBase, vUv, uBasePart), c / 16., uMix), 1.);
}
`;

/**
 * Light shafts: a blur along the line to the sun. Two passes with 12 samples each give the same
 * result as 144 samples, so no noise is needed to hide steps.
 */
const SHAFTS = /* glsl */ `
uniform sampler2D uTex;
uniform vec4 uPart;
uniform vec3 uSun, uTint;
uniform float uReach, uFirst, uAspect;
out vec4 frag;
${PICK}
void main() {
  const int N = 12;
  vec2 d = (uSun.xy - vUv) * uReach / float(N);
  vec3 sum = vec3(0.);
  float w = 1., total = 0.;
  for (int i = 0; i < N; i++) {
    vec2 uv = vUv + d * float(i);
    vec3 c = textureLod(uTex, inside(uv, uPart), 0.).rgb;
    // Only the sun makes shafts. Without this, every bullet would cast rays as well.
    if (uFirst > .5) {
      float bright = clamp(dot(c, vec3(.3333)) - 1.2, 0., 4.5);
      c = uTint * bright * smoothstep(.34, .08, length((uv - uSun.xy) * vec2(uAspect, 1.)));
    }
    sum += c * w;
    total += w;
    w *= uFirst > .5 ? .86 : .99;
  }
  frag = vec4(sum / total * (uFirst > .5 ? uSun.z : 1.), 1.);
}
`;

const COMPOSITE = /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uShafts;
uniform sampler2D uWarp;
uniform vec4 uScenePart, uBloomPart, uShaftsPart, uWarpPart;
uniform float uTime, uBloomMix, uExposure, uContrast, uSaturation, uRadial, uAberration, uVignette, uFlash, uOverdrive, uFade, uGrain, uShaftMix;
uniform vec3 uShadows, uHighlights, uVignetteColor, uFlashColor;
out vec4 frag;
${PICK}

// ACES filmic curve, fitted by Stephen Hill.
vec3 aces(vec3 c) {
  c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c;
  vec3 a = c * (c + .0245786) - .000090537;
  vec3 b = c * (.983729 * c + .4329510) + .238081;
  c = a / b;
  return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
}
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec3 read(vec2 uv) {
  return mix(pick(uScene, uv, uScenePart), pick(uBloom, uv, uBloomPart), uBloomMix);
}

void main() {
  vec2 uv = vUv;
  vec2 mid = uv - .5;
  float r2 = dot(mid, mid);
#ifdef WARP
  uv += textureLod(uWarp, inside(vUv, uWarpPart), 0.).rg;
#endif
  vec3 col;
  float split = uAberration * (r2 * 2.2 + .05);
  if (uRadial > .002) {
    col = vec3(0.);
    float jitter = rnd(gl_FragCoord.xy + fract(uTime));
    const int N = 10;
    for (int i = 0; i < N; i++) {
      float k = (float(i) + jitter) / float(N);
      vec2 o = mid * k * uRadial * .32;
      col += vec3(read(uv - o - mid * split).r, read(uv - o).g, read(uv - o + mid * split).b);
    }
    col /= float(N);
  } else if (split > .0004) {
    col = vec3(read(uv - mid * split).r, read(uv).g, read(uv + mid * split).b);
  } else {
    col = read(uv);
  }
#ifdef SHAFTS_ON
  col += pick(uShafts, uv, uShaftsPart) * uShaftMix;
#endif
  col = max(col, 0.) * uExposure;

  // Grade in linear light: tint shadows and highlights separately.
  float l = dot(col, vec3(.2126, .7152, .0722));
  float hi = smoothstep(.02, .9, l);
  col *= mix(uShadows, uHighlights, hi);
  // Overdrive takes the colour out of everything but danger, which stays as red as always.
  float red = smoothstep(.45, .7, (col.r - max(col.g, col.b)) / max(col.r, 1e-4));
  float cold = uOverdrive * (1. - red);
  float sat = uSaturation * mix(1., .55, cold * .8);
  col = max(mix(vec3(l), col, sat), 0.);
  col = mix(col, col * vec3(.72, 1.06, 1.14), cold * .75);

  float vig = smoothstep(.08, .62, r2 * (1. + uOverdrive * .5));
  col *= 1. - vig * uVignette * .72;
  col += uVignetteColor * vig;
  col = mix(col, uFlashColor * 3., uFlash);

  col = aces(col);
  col = pow(col, vec3(1. / 2.2));
  col = mix(vec3(.5), col, uContrast);
  col += (rnd(gl_FragCoord.xy * .7 + fract(uTime * 7.13) * 100.) - .5) * uGrain;
  col *= 1. - uFade;
  frag = vec4(clamp(col, 0., 1.), 1.);
}
`;

/** Smooths edges. The result has the size of the screen, whatever size the picture had. */
const FXAA = /* glsl */ `
uniform sampler2D uTex;
uniform vec4 uPart;
uniform vec2 uTexel;
out vec4 frag;
${PICK}
vec3 at(vec2 uv) { return pick(uTex, uv, uPart); }
float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
void main() {
  vec3 m = at(vUv);
  float nw = luma(at(vUv + vec2(-1, -1) * uTexel)), ne = luma(at(vUv + vec2(1, -1) * uTexel));
  float sw = luma(at(vUv + vec2(-1, 1) * uTexel)), se = luma(at(vUv + vec2(1, 1) * uTexel));
  float c = luma(m);
  float lo = min(c, min(min(nw, ne), min(sw, se))), hi = max(c, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(.045, hi * .11)) { frag = vec4(m, 1.); return; }
  vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float reduce = max((nw + ne + sw + se) * .03125, .0078125);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -8., 8.) * uTexel;
  vec3 a = .5 * (at(vUv + dir * (1. / 3. - .5)) + at(vUv + dir * (2. / 3. - .5)));
  vec3 b = a * .5 + .25 * (at(vUv - dir * .5) + at(vUv + dir * .5));
  float lb = luma(b);
  frag = vec4(lb < lo || lb > hi ? a : b, 1.);
}
`;

/**
 * Light is stored with more range than a screen can show. The small format needs half the memory
 * bandwidth, which is what graphics chips inside a processor are short of.
 */
const target = (small: boolean, samples = 0, depth = false): WebGLRenderTarget =>
  new WebGLRenderTarget(1, 1, {
    type: small ? UnsignedInt101111Type : HalfFloatType,
    format: small ? RGBFormat : RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: depth,
    samples,
    generateMipmaps: false,
  });

/**
 * A picture of which only a part is used. Drawing the scene smaller costs nothing this way. Asking the
 * graphics driver for new memory at every change would stop the picture for a moment.
 */
class Layer {
  /** Size of the part, and the centre of its last pixel. Both compared to the whole picture. */
  readonly part = new Vector4(1, 1, 1, 1);
  width = 1;
  height = 1;

  constructor(readonly target: WebGLRenderTarget) {}

  get texture(): Texture {
    return this.target.texture;
  }

  fit(fullWidth: number, fullHeight: number, scale: number): void {
    const { target } = this;
    const w = (this.width = Math.max(1, Math.round(fullWidth * scale)));
    const h = (this.height = Math.max(1, Math.round(fullHeight * scale)));
    target.setSize(fullWidth, fullHeight);
    target.viewport.set(0, 0, w, h);
    target.scissor.set(0, 0, w, h);
    target.scissorTest = scale < 1;
    this.part.set(w / fullWidth, h / fullHeight, (w - 0.5) / fullWidth, (h - 0.5) / fullHeight);
  }

  dispose(): void {
    this.target.dispose();
  }
}

/**
 * Everything that happens to the picture after the 3D scene is drawn:
 * bloom, light shafts, heat and shockwave distortion, colour grading, tone mapping and FXAA.
 */
export class PostPipeline {
  readonly state: PostState = {
    time: 0,
    sun: new Vector3(0.5, 0.5, 0),
    sunColor: new Color(1, 1, 1),
    radial: 0,
    aberration: 0.0035,
    vignette: 0.55,
    vignetteColor: new Color(0, 0, 0),
    flash: 0,
    flashColor: new Color(1, 0.95, 0.85),
    overdrive: 0,
    fade: 0,
    grain: 0.013,
  };
  readonly grade: Grade = {
    exposure: 1,
    contrast: 1.04,
    saturation: 1.08,
    shadows: new Color(1, 1, 1),
    highlights: new Color(1, 1, 1),
    bloom: 0.085,
  };

  private scene = new Layer(target(false, 4, true));
  /** Holds offsets, which can be negative. */
  private readonly warp = new Layer(target(false));
  private shafts = new Layer(target(false));
  private shaftsTmp = new Layer(target(false));
  private compact = false;
  private readonly ldr = new Layer(
    new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }),
  );
  private down: Layer[] = [];
  private up: Layer[] = [];
  private quality: PostQuality;
  private width = 1;
  private height = 1;
  private scale = 1;

  private readonly downPass = new FullscreenPass(DOWN, {
    uTex: { value: null as unknown },
    uPart: { value: null as unknown },
    uTexel: { value: new Vector2() },
    uFirst: { value: 0 },
  });
  private readonly upPass = new FullscreenPass(UP, {
    uTex: { value: null as unknown },
    uPart: { value: null as unknown },
    uBase: { value: null as unknown },
    uBasePart: { value: null as unknown },
    uTexel: { value: new Vector2() },
    uMix: { value: 0.6 },
  });
  private readonly shaftPass = new FullscreenPass(SHAFTS, {
    uTex: { value: null as unknown },
    uPart: { value: null as unknown },
    uSun: { value: new Vector3() },
    uTint: { value: new Color() },
    uReach: { value: 1 },
    uFirst: { value: 1 },
    uAspect: { value: 1.78 },
  });
  private readonly fxaaPass = new FullscreenPass(FXAA, {
    uTex: { value: null as unknown },
    uPart: { value: null as unknown },
    uTexel: { value: new Vector2() },
  });
  private readonly composite = new FullscreenPass(COMPOSITE, {
    uScene: { value: null as unknown },
    uBloom: { value: null as unknown },
    uShafts: { value: null as unknown },
    uWarp: { value: null as unknown },
    uScenePart: { value: null as unknown },
    uBloomPart: { value: null as unknown },
    uShaftsPart: { value: null as unknown },
    uWarpPart: { value: null as unknown },
    uTime: { value: 0 },
    uBloomMix: { value: 0 },
    uShaftMix: { value: 1 },
    uExposure: { value: 1 },
    uContrast: { value: 1 },
    uSaturation: { value: 1 },
    uRadial: { value: 0 },
    uAberration: { value: 0 },
    uVignette: { value: 0 },
    uVignetteColor: { value: new Color() },
    uFlash: { value: 0 },
    uFlashColor: { value: new Color() },
    uOverdrive: { value: 0 },
    uFade: { value: 0 },
    uGrain: { value: 0 },
    uShadows: { value: new Color() },
    uHighlights: { value: new Color() },
  });
  private readonly clear = new Color(0, 0, 0);
  private readonly oldClear = new Vector4();

  constructor(
    private readonly renderer: WebGLRenderer,
    quality: PostQuality,
  ) {
    this.quality = quality;
    this.setQuality(quality);
  }

  /** The target the 3D scene has to be drawn into. */
  get sceneTarget(): WebGLRenderTarget {
    return this.scene.target;
  }

  /** Height of the 3D picture in pixels. */
  get pixelHeight(): number {
    return this.scene.height;
  }

  setQuality(q: PostQuality): void {
    this.quality = q;
    const max = this.renderer.capabilities.maxSamples;
    if (this.scene.target.samples !== Math.min(q.samples, max) || this.compact !== q.compact) {
      this.compact = q.compact;
      for (const t of [this.scene, this.shafts, this.shaftsTmp]) t.dispose();
      this.scene = new Layer(target(q.compact, Math.min(q.samples, max), true));
      this.shafts = new Layer(target(q.compact));
      this.shaftsTmp = new Layer(target(q.compact));
    }
    for (const t of [...this.down, ...this.up]) t.dispose();
    this.down = Array.from({ length: q.bloomLevels }, () => new Layer(target(q.compact)));
    this.up = Array.from({ length: q.bloomLevels - 1 }, () => new Layer(target(q.compact)));
    const defines = this.composite.material.defines!;
    delete defines.WARP;
    delete defines.SHAFTS_ON;
    if (q.distortion) defines.WARP = 1;
    if (q.shafts) defines.SHAFTS_ON = 1;
    this.composite.material.needsUpdate = true;
    this.resize(this.width, this.height, this.scale);
  }

  /** `width` and `height` are the pixels on the screen, `scale` is how much of that is drawn in 3D. */
  resize(width: number, height: number, scale = 1): void {
    this.width = Math.max(8, width);
    this.height = Math.max(8, height);
    this.scale = scale;
    /** `k` times half the size. */
    const fit = (layer: Layer, k: number): void =>
      layer.fit(Math.max(2, Math.floor(this.width / 2 ** k)), Math.max(2, Math.floor(this.height / 2 ** k)), scale);
    fit(this.scene, 0);
    fit(this.ldr, 0);
    fit(this.warp, 1);
    fit(this.shafts, 2);
    fit(this.shaftsTmp, 2);
    this.down.forEach((t, i) => fit(t, i + 1));
    this.up.forEach((t, i) => fit(t, i + 1));
  }

  /** Draws the distortion scene. Its colours are screen offsets, not light. */
  renderWarp(scene: Scene, camera: Camera): void {
    if (!this.quality.distortion) return;
    const { renderer } = this;
    renderer.getClearColor(this.clear);
    this.oldClear.set(this.clear.r, this.clear.g, this.clear.b, renderer.getClearAlpha());
    renderer.setRenderTarget(this.warp.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    if (scene.children.some((c) => c.visible)) renderer.render(scene, camera);
    renderer.setClearColor(this.clear.setRGB(this.oldClear.x, this.oldClear.y, this.oldClear.z), this.oldClear.w);
  }

  render(output: WebGLRenderTarget | null = null): void {
    const { renderer, down, up, state, grade } = this;

    // Bloom: shrink step by step, then add the levels back together while growing.
    let source = this.scene;
    down.forEach((t, i) => {
      const u = this.downPass.uniforms;
      u.uTex.value = source.texture;
      u.uPart.value = source.part;
      u.uTexel.value.set(1 / source.width, 1 / source.height);
      u.uFirst.value = i === 0 ? 1 : 0;
      this.downPass.render(renderer, t.target);
      source = t;
    });
    for (let i = up.length - 1; i >= 0; i--) {
      const small = i === up.length - 1 ? down[i + 1]! : up[i + 1]!;
      const u = this.upPass.uniforms;
      u.uTex.value = small.texture;
      u.uPart.value = small.part;
      u.uBase.value = down[i]!.texture;
      u.uBasePart.value = down[i]!.part;
      u.uTexel.value.set(1 / small.width, 1 / small.height);
      u.uMix.value = 0.62;
      this.upPass.render(renderer, up[i]!.target);
    }

    const shaftsOn = this.quality.shafts && state.sun.z > 0.001;
    if (shaftsOn) {
      const u = this.shaftPass.uniforms;
      const small = down[Math.min(1, down.length - 1)]!;
      u.uTex.value = small.texture;
      u.uPart.value = small.part;
      u.uSun.value.copy(state.sun);
      u.uTint.value.copy(state.sunColor);
      u.uReach.value = 0.9;
      u.uAspect.value = this.width / this.height;
      u.uFirst.value = 1;
      this.shaftPass.render(renderer, this.shaftsTmp.target);
      u.uTex.value = this.shaftsTmp.texture;
      u.uPart.value = this.shaftsTmp.part;
      u.uReach.value = 0.9 / 12;
      u.uFirst.value = 0;
      this.shaftPass.render(renderer, this.shafts.target);
    }

    const u = this.composite.uniforms;
    u.uScene.value = this.scene.texture;
    u.uBloom.value = up[0]!.texture;
    u.uShafts.value = this.shafts.texture;
    u.uShaftMix.value = shaftsOn ? 1 : 0;
    u.uWarp.value = this.warp.texture;
    u.uScenePart.value = this.scene.part;
    u.uBloomPart.value = up[0]!.part;
    u.uShaftsPart.value = this.shafts.part;
    u.uWarpPart.value = this.warp.part;
    u.uTime.value = state.time % 100;
    u.uBloomMix.value = grade.bloom;
    u.uExposure.value = grade.exposure;
    u.uContrast.value = grade.contrast;
    u.uSaturation.value = grade.saturation;
    u.uShadows.value.copy(grade.shadows);
    u.uHighlights.value.copy(grade.highlights);
    u.uRadial.value = state.radial;
    u.uAberration.value = state.aberration;
    u.uVignette.value = state.vignette;
    u.uVignetteColor.value.copy(state.vignetteColor);
    u.uFlash.value = state.flash;
    u.uFlashColor.value.copy(state.flashColor);
    u.uOverdrive.value = state.overdrive;
    u.uFade.value = state.fade;
    u.uGrain.value = state.grain;
    if (this.quality.fxaa) {
      this.composite.render(renderer, this.ldr.target);
      this.fxaaPass.uniforms.uTex.value = this.ldr.texture;
      this.fxaaPass.uniforms.uPart.value = this.ldr.part;
      this.fxaaPass.uniforms.uTexel.value.set(1 / this.ldr.width, 1 / this.ldr.height);
      this.fxaaPass.render(renderer, output);
    } else {
      this.composite.render(renderer, output);
    }
  }
}
