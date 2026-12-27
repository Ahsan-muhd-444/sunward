import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  HalfFloatType,
  Matrix3,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
  Vector4,
  type WebGLCubeRenderTarget,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { CALM, calmShared } from '../calm';
import { FAST_NOISE, NOISE, noiseUniform } from '../gl/noise';
import { FullscreenPass } from '../gl/pass';
import { canvas, release, type Marvel, type MarvelParts } from './common';
import { toward, type SectorLook } from './looks';

const DEG = Math.PI / 180;
/** How high we fly above the sea, how far it is from one repetition of the waves to the next, and our speed. */
const HEIGHT = 165;
const TILE = 1250;
const SPEED = 11;

/**
 * The waves of one night, painted once on a square that fits to itself on all sides.
 * rg is the slope, b the height and a the cracks.
 */
const WAVES = /* glsl */ `
out vec4 frag;
${NOISE}
/** Smooth noise that starts again after n cells. */
float loop(vec2 p, float n, int layer) {
  vec2 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define AT(right, up) texelFetch(uNoise, ivec3(ivec2(mod(i + vec2(right, up), n)), layer), 0).x
  return mix(mix(AT(0., 0.), AT(1., 0.), f.x), mix(AT(0., 1.), AT(1., 1.), f.x), f.y) * 2. - 1.;
}
/** Water throws up sharp crests and leaves wide valleys. k is how many waves there are on the square. */
float wave(vec2 p, vec2 k, float phase, float sharp) {
  return pow(1. - abs(sin((dot(p, k) + phase) * 3.14159265)), sharp);
}
float height(vec2 p) {
  vec2 bend = vec2(loop(p * 3., 3., 1), loop(p * 3., 3., 2)) * .055 + vec2(loop(p * 8., 8., 3), loop(p * 8., 8., 4)) * .021;
  vec2 q = p + bend + vec2(loop(p * 21., 21., 5), loop(p * 21., 21., 6)) * .0055;
  float swell = .5 + .5 * loop(p * 4. + .3, 4., 7);
  float other = .5 + .5 * loop(p * 5. + .7, 5., 8);
  float h = wave(q, vec2(1., 4.), .13, 1.7) * .5 * (.35 + swell);
  h += wave(q, vec2(-2., 5.), .61, 1.6) * .32 * (.3 + other);
  h += wave(q + bend * .6, vec2(3., 9.), .27, 1.5) * .15 * (.4 + swell);
  h += wave(q - bend * .5, vec2(-5., 12.), .8, 1.4) * .085 * (.4 + other);
  h += wave(q + bend, vec2(11., 19.), .4, 1.3) * .022 * swell;
  h += loop(p * 33., 33., 9) * .003;
  return h;
}
/** Two cells of ice meet where the distance to both middles is the same. */
float crack(vec2 p, float n, int layer) {
  p += vec2(loop(p * 2., n * 2., layer + 1), loop(p * 2., n * 2., layer + 2)) * .16;
  vec2 i = floor(p), f = p - i;
  float a = 9., b = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 r = g + texelFetch(uNoise, ivec3(ivec2(mod(i + g, n)), layer), 0).yz - f;
    float d = dot(r, r);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return sqrt(b) - sqrt(a);
}
void main() {
  const float E = 1. / 1024.;
  float h = height(vUv);
  vec2 slope = vec2(height(vUv + vec2(E, 0.)) - height(vUv - vec2(E, 0.)), height(vUv + vec2(0., E)) - height(vUv - vec2(0., E))) / (2. * E);
  float some = smoothstep(-.1, .3, loop(vUv * 6., 6., 20));
  float lines = smoothstep(.02, .0, crack(vUv * 9., 9., 24)) * some + smoothstep(.024, .0, crack(vUv * 23., 23., 28)) * (1. - some) * .5;
  frag = vec4(slope, h, clamp(lines, 0., 1.));
}
`;

const VERTEX = /* glsl */ `
uniform sampler2D uWaves;
uniform float uTime, uSwell;
varying vec3 vWay; // from the eye to the glass, and how far that is
varying float vNear;
varying vec2 vEye;
varying float vTall;
void main() {
  // Every point is given by the angle at which we look down on it. The last ones lie infinitely far away.
  vec3 eye = transpose(mat3(modelMatrix)) * (cameraPosition - modelMatrix[3].xyz);
  float high = max(eye.y + ${HEIGHT.toFixed(1)}, 20.);
  float s = sin(position.x), c = cos(position.x);
  vec2 way = vec2(sin(position.y), -cos(position.y)) * c * high;
  vec2 at = eye.xz + way / max(s, 1e-4);
  float gap = high * sqrt(position.z * (c + .15)) / pow(max(s, 1e-3), 1.5);
  float tall = uSwell * (.42 + 2.6 * smoothstep(120., 1100., abs(at.x + 60.)));
  float lod = max(0., log2(gap / ${(TILE / 1024).toFixed(3)}));
  float h = textureLod(uWaves, vec2(at.x, at.y - uTime * ${SPEED.toFixed(1)}) / ${TILE.toFixed(1)}, lod).b * tall;
  vec4 p = vec4(eye.x * s + way.x, (h - ${HEIGHT.toFixed(1)}) * s, eye.z * s + way.y, s);
  vWay = vec3(way.x, (h - high) * s, way.y);
  vNear = s;
  vEye = eye.xz;
  vTall = tall;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
  // The sea has no end, so it may not be cut off where the camera stops to see.
  gl_Position.z = gl_Position.w - 24. * s;
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uWaves;
uniform samplerCube uSky;
uniform mat3 uFrame;
uniform vec3 uStar, uStarColor, uDeep, uBody, uSilver, uPale;
uniform float uTime, uPower;
varying vec3 vWay;
varying float vNear;
varying vec2 vEye;
varying float vTall;
${CALM}
${FAST_NOISE}
void main() {
  float far = 1. / max(vNear, 1e-5);
  vec2 at = vEye + vWay.xz * far;
  at.y -= uTime * ${SPEED.toFixed(1)};
  vec4 big = texture2D(uWaves, at / ${TILE.toFixed(1)});
  vec2 turned = vec2(at.x * .8 - at.y * .6, at.x * .6 + at.y * .8);
  vec4 small = texture2D(uWaves, turned / ${(TILE / 5.3).toFixed(1)} + .37);
  vec2 slope = big.rg * vTall / ${TILE.toFixed(1)} + (mat2(.8, -.6, .6, .8) * small.rg) * ${((5.3 / TILE) * 0.5).toFixed(6)};
  vec3 V = -normalize(vWay);
  vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
  // Seen at a flat angle nobody sees the back of a wave.
  float nv = dot(N, V);
  N = normalize(N + V * max(.02 - nv, 0.));
  nv = max(dot(N, V), .02);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + .002;
  R = normalize(R);
  float mirror = mix(.075, 1., pow(1. - nv, 4.2));
  vec3 sky = textureCube(uSky, uFrame * R).rgb;

  float h = big.b;
  float facing = max(dot(R, uStar), 0.);
  float glitter = pow(facing, 1400.) * 26. + pow(facing, 160.) * 1.5 + pow(facing, 18.) * .075;
  // Thin crests let the light through, and glow like bottle glass.
  float thin = smoothstep(.38, 1., h);
  float through = thin * thin * (.3 + .7 * pow(max(dot(-V, uStar), 0.), 4.));
  // Snow that the last wind has left between the waves.
  float drift = smoothstep(.52, .76, vnoise(vec3(at * .0061, 3.)) * .7 + vnoise(vec3(at * .023, 8.)) * .3) * (1. - thin);
  float cracks = big.a * .16 + small.a * smoothstep(.35, .6, vnoise(vec3(at * .011, 5.))) * .5;

  vec3 glass = mix(uDeep, uBody, smoothstep(.0, .8, h)) * (.4 + .6 * nv);
  vec3 col = glass * (1. - mirror) + sky * mirror * 1.25 + uStarColor * glitter * (.25 + .75 * mirror);
  col += uSilver * through * .5 + uPale * cracks * (.12 + .3 * mirror + glitter * .2);
  col = mix(col, uSilver * (.7 + .6 * small.b) * (.035 + .16 * max(dot(N, uStar), 0.)), drift * .3);
  gl_FragColor = vec4(calm(max(col, 0.) * uPower), 1.);
}
`;

/** Half of the sea that we fly towards, in degrees to both sides. It gets smaller triangles than the rest. */
const FRONT = 64;

/**
 * Rings of points around the place below us. x is the angle down to them, y the direction, and z how much
 * room there is between them, as the product of the steps down and around.
 */
const disc = (rings: number, front: number, back: number): BufferGeometry => {
  const at: number[] = [];
  const index: number[] = [];
  const around = front + back;
  const side = (360 - 2 * FRONT) / back;
  const step = (2 * FRONT) / front;
  const height = (i: number): number => (Math.PI / 2) * (1 - i / rings) ** 2.2;
  for (let i = 0; i <= rings; i++) {
    const down = height(i);
    const gap = height(Math.max(0, i - 1)) - height(Math.max(1, i));
    for (let j = 0; j <= around; j++) {
      const inFront = j > 0 && j < front;
      const way = j <= front ? j * step - FRONT : FRONT + (j - front) * side;
      at.push(down, way * DEG, gap * (inFront ? step : side) * DEG);
    }
    if (i === rings) continue;
    for (let j = 0; j < around; j++) {
      const a = i * (around + 1) + j;
      const b = a + around + 1;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
};

/** A sea that froze in one night, with waves that never came down again. The sky stands in it a second time. */
export class GlassSea implements Marvel {
  readonly group = new Group();
  readonly shines = false;
  readonly flash = 0;
  burst = 0;
  private readonly waves: WebGLRenderTarget;
  private readonly sky: WebGLCubeRenderTarget;
  private readonly material: ShaderMaterial;
  private readonly mirror = new Vector4();
  private readonly shared: BufferGeometry;

  constructor(look: SectorLook, { renderer, width, sky }: MarvelParts) {
    const marvel = look.marvel!;
    const fine = width > 1500;
    const size = fine ? 1024 : 512;
    this.waves = canvas(size, size, { type: HalfFloatType, wrapT: RepeatWrapping, anisotropy: 2 });
    paintWaves(renderer, this.waves);
    this.sky = sky.reflection(256);
    const [deep, body, silver, pale] = marvel.colors;
    this.material = new ShaderMaterial({
      name: 'glass-sea',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uWaves: { value: this.waves.texture },
        uSwell: { value: marvel.size * 34 },
        uFrame: { value: new Matrix3() },
        uStar: { value: new Vector3() },
        uStarColor: { value: new Color(look.sun.color) },
        uDeep: { value: new Color(deep) },
        uBody: { value: new Color(body) },
        uSilver: { value: new Color(silver) },
        uPale: { value: new Color(pale) },
        uPower: { value: 1 },
        uNoise: noiseUniform,
        uSky: { value: this.sky.texture },
        ...calmShared,
      },
    });
    const sea = new Mesh(fine ? disc(150, 107, 105) : disc(90, 71, 60), this.material);
    sea.frustumCulled = false;
    sea.renderOrder = -101;
    sea.rotation.x = marvel.pitch * DEG;
    sea.updateMatrix();
    const u = this.material.uniforms;
    (u.uFrame!.value as Matrix3).setFromMatrix4(sea.matrix);
    // The star as the sea sees it, in its own frame.
    (u.uStar!.value as Vector3)
      .set(...toward(look.sun.yaw, look.sun.pitch))
      .applyMatrix3(new Matrix3().copy(u.uFrame!.value as Matrix3).transpose());

    this.mirror.set(0, Math.cos(marvel.pitch * DEG), Math.sin(marvel.pitch * DEG), 0.8);
    const twin = sky.stars.mirrored(this.mirror);
    twin.renderOrder = -50;
    this.shared = twin.geometry;
    this.group.add(sea, twin);
  }

  update(time: number, light: number): void {
    const u = this.material.uniforms;
    u.uTime!.value = time;
    u.uPower!.value = light;
  }

  dispose(): void {
    this.waves.dispose();
    this.sky.dispose();
    release(this.group, this.shared);
  }
}

let painter: FullscreenPass<Record<string, never>> | null = null;
const paintWaves = (renderer: WebGLRenderer, target: WebGLRenderTarget): void => {
  painter ??= new FullscreenPass(WAVES, {});
  painter.render(renderer, target);
};
