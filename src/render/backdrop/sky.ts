import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CubeCamera,
  HalfFloatType,
  LinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  PMREMGenerator,
  Points,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLCubeRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { Rng } from '@/core/rng';
import { NOISE, noiseUniform } from '../gl/noise';
import type { SectorLook } from './looks';

const BOX_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.);
  gl_Position = p.xyww;
}
`;

/** Painted once per sector into a cube map, so it can afford a lot of noise per pixel. */
const NEBULA = /* glsl */ `
varying vec3 vDir;
uniform vec3 uDeep, uGasA, uGasB, uGasC, uSeed, uLight;
uniform vec4 uShape; // scale, warp, strength, dust
uniform float uBias;
${NOISE}
float cloud(vec3 p, out vec3 flow) {
  flow = fbm3(p, 6);
  vec3 s = fbm3(p + uShape.y * flow + 1.7, 5);
  return fbm(p + uShape.y * s, 8);
}
void main() {
  vec3 d = normalize(vDir);
  vec3 p = d * uShape.x + uSeed;
  vec3 flow, tmp;
  float f = cloud(p, flow);
  // Sampling once more towards the light gives the clouds a lit and a dark side.
  float lit = clamp((f - cloud(p + uLight * .1, tmp)) * 3.6 + .5, 0., 1.);
  float large = fbm(d * .8 + uSeed * 1.7, 3) + uBias * (.55 - .45 * d.z);
  float mask = smoothstep(-.34, .3, large + f * .3);
  float gas = smoothstep(-.26, .4, f + large * .3) * mask;
  float wisps = pow(ridged(p * 1.7 + flow * 1.9, 6), 4.);
  float dustLane = smoothstep(.02, .34, fbm(p * 1.25 + flow * 2.3 + 31., 7)) * uShape.w;

  vec3 col = uDeep * (1.2 + 1.2 * large);
  vec3 body = mix(uGasA, uGasB, smoothstep(.25, .9, gas + flow.x * .5));
  col += body * gas * (.3 + 1.5 * lit) * uShape.z;
  col += uGasC * pow(gas, 4.) * (.12 + lit * lit) * .8 * uShape.z;
  col += mix(uGasB, uGasC, .35) * wisps * mask * (.25 + lit) * .7 * uShape.z;
  col *= 1. - dustLane * (.45 + .5 * mask);

  // Faint stars that belong to the background, thinner where the dust is.
  vec3 sp = d * 210.;
  vec3 cell = floor(sp);
  vec4 rnd = rand4(cell);
  float star = smoothstep(.34, .0, length(fract(sp) - .5 - (rnd.xyz - .5) * .4)) * step(.966, rnd.w);
  col += mix(vec3(1., .82, .62), vec3(.72, .88, 1.), rnd.x) * star * (rnd.w - .96) * 7. * (1. - dustLane * .8);
  gl_FragColor = vec4(max(col, 0.), 1.);
}
`;

const SKY = /* glsl */ `
varying vec3 vDir;
uniform samplerCube uSky;
void main() { gl_FragColor = vec4(textureCube(uSky, vDir).rgb, 1.); }
`;

/** What the metal reflects: the sky, plus soft lights placed like in a photo studio. */
const STUDIO = /* glsl */ `
varying vec3 vDir;
uniform samplerCube uSky;
uniform mat3 uSkyTurn;
uniform vec3 uKeyDir, uKey, uTop, uBottom, uRimLight;
void main() {
  vec3 d = normalize(vDir);
  vec3 col = textureCube(uSky, uSkyTurn * d).rgb * 1.6;
  col += mix(uBottom, uTop, smoothstep(-.6, .75, d.y)) * .32;
  float key = dot(d, uKeyDir);
  col += uKey * (smoothstep(.8, .97, key) * 5.5 + smoothstep(.2, .95, key) * .4);
  // Long light strips. They slide over the hull when the ship banks.
  col += uTop * smoothstep(.09, .0, abs(d.x + .55 * d.y - .12)) * smoothstep(.1, .7, d.y) * 1.8;
  col += uRimLight * smoothstep(.12, .0, abs(d.y - .1)) * smoothstep(.2, .9, d.z) * 1.6;
  gl_FragColor = vec4(col, 1.);
}
`;

const STAR_VERTEX = /* glsl */ `
attribute vec4 aStar; // color, size
uniform float uScale;
uniform float uTime;
varying vec3 vCol;
void main() {
  vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.);
  gl_Position = p.xyww;
  float twinkle = .82 + .18 * sin(uTime * (1.5 + aStar.w) + position.x * 91.);
  gl_PointSize = max(1.4, aStar.w * uScale);
  vCol = aStar.rgb * twinkle;
}
`;
const STAR_FRAGMENT = /* glsl */ `
varying vec3 vCol;
uniform float uPower;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float a = exp(-r * r * 5.);
  if (a < .01) discard;
  gl_FragColor = vec4(vCol * a * uPower, 1.);
}
`;

const cubeTarget = (size: number): WebGLCubeRenderTarget =>
  new WebGLCubeRenderTarget(size, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
  });

const boxMaterial = (name: string, fragment: string, uniforms: ShaderMaterial['uniforms']): ShaderMaterial =>
  new ShaderMaterial({
    name,
    vertexShader: BOX_VERTEX,
    fragmentShader: fragment,
    uniforms,
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });

/** Nebula, stars and the reflections that come from them. */
export class Sky {
  readonly mesh: Mesh<BoxGeometry, ShaderMaterial>;
  readonly stars: Points<BufferGeometry, ShaderMaterial>;
  private readonly cube: WebGLCubeRenderTarget;
  private readonly studioCube = cubeTarget(256);
  private readonly bakeScene = new Scene();
  private readonly bakeMesh: Mesh<BoxGeometry, ShaderMaterial>;
  private readonly studio: ShaderMaterial;
  private readonly pmrem: PMREMGenerator;
  private environment: { texture: Texture; dispose: () => void } | null = null;

  constructor(
    private readonly renderer: WebGLRenderer,
    size: number,
  ) {
    this.cube = cubeTarget(size);
    this.pmrem = new PMREMGenerator(renderer);
    const box = new BoxGeometry(2, 2, 2);
    this.mesh = new Mesh(box, boxMaterial('sky', SKY, { uSky: { value: this.cube.texture } }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
    this.bakeMesh = new Mesh(
      box,
      boxMaterial('nebula', NEBULA, {
        uDeep: { value: new Color() },
        uGasA: { value: new Color() },
        uGasB: { value: new Color() },
        uGasC: { value: new Color() },
        uSeed: { value: new Vector3() },
        uLight: { value: new Vector3() },
        uShape: { value: new Vector4() },
        uBias: { value: 0 },
        uNoise: noiseUniform,
      }),
    );
    this.bakeMesh.frustumCulled = false;
    this.bakeScene.add(this.bakeMesh);
    this.studio = boxMaterial('studio', STUDIO, {
      uSky: { value: this.cube.texture },
      uSkyTurn: { value: new Matrix3() },
      uKeyDir: { value: new Vector3() },
      uKey: { value: new Color() },
      uTop: { value: new Color() },
      uBottom: { value: new Color() },
      uRimLight: { value: new Color() },
    });
    this.stars = createStars();
  }

  /** Paints the sky for a sector. `turn` is the rotation of the backdrop in the world. */
  paint(look: SectorLook, turn: Matrix4): Texture {
    const { sky, sun } = look;
    const nebula = this.bakeMesh.material;
    const u = nebula.uniforms;
    u.uDeep!.value.set(sky.deep);
    u.uGasA!.value.set(sky.gasA);
    u.uGasB!.value.set(sky.gasB);
    u.uGasC!.value.set(sky.gasC);
    u.uSeed!.value.set(...sky.seed);
    u.uShape!.value.set(sky.scale, sky.warp, sky.strength, sky.dust);
    u.uBias!.value = sky.bias;
    const yaw = (sun.yaw * Math.PI) / 180;
    const pitch = (sun.pitch * Math.PI) / 180;
    u.uLight!.value.set(Math.sin(yaw), Math.sin(pitch), -Math.cos(yaw)).normalize();
    this.shoot(this.cube, nebula);

    const s = this.studio.uniforms;
    s.uSkyTurn!.value.setFromMatrix4(turn.clone().invert());
    s.uKeyDir!.value.set(...look.key.dir).normalize();
    s.uKey!.value.set(look.key.color);
    s.uTop!.value.set(look.fill.sky);
    s.uBottom!.value.set(look.fill.ground);
    s.uRimLight!.value.set(look.rim.color);
    this.shoot(this.studioCube, this.studio);
    this.bakeMesh.material = nebula;

    this.environment?.dispose();
    this.environment = this.pmrem.fromCubemap(this.studioCube.texture);
    this.stars.material.uniforms.uPower!.value = sky.stars * 2.6;
    return this.environment.texture;
  }

  private shoot(target: WebGLCubeRenderTarget, material: ShaderMaterial): void {
    this.bakeMesh.material = material;
    new CubeCamera(0.1, 10, target).update(this.renderer, this.bakeScene);
  }

  update(time: number, pixelHeight: number): void {
    const u = this.stars.material.uniforms;
    u.uTime!.value = time;
    u.uScale!.value = pixelHeight / 1080;
  }
}

const createStars = (): Points<BufferGeometry, ShaderMaterial> => {
  const rng = new Rng(77);
  const n = 2600;
  const pos = new Float32Array(n * 3);
  const star = new Float32Array(n * 4);
  const c = new Color();
  for (let i = 0; i < n; i++) {
    const u = rng.range(-1, 1);
    const a = rng.range(0, Math.PI * 2);
    const s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * s, u, Math.sin(a) * s], i * 3);
    // Most stars are faint, a few are bright.
    const m = rng.next() ** 7;
    const temperature = rng.next();
    c.setHSL(temperature < 0.4 ? 0.08 : 0.55, 0.35 + rng.next() * 0.4, 0.82);
    const power = 0.22 + m * 3.4;
    star.set([c.r * power, c.g * power, c.b * power, 1.7 + m * 5.5], i * 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aStar', new BufferAttribute(star, 4));
  const points = new Points(
    g,
    new ShaderMaterial({
      name: 'stars',
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      uniforms: { uScale: { value: 1 }, uTime: { value: 0 }, uPower: { value: 1 } },
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = -90;
  return points;
};
