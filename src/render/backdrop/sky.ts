import {
  BackSide,
  BoxGeometry,
  Color,
  CubeCamera,
  HalfFloatType,
  LinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  PMREMGenerator,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLCubeRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { CALM, calmShared } from '../calm';
import { NOISE, noiseUniform } from '../gl/noise';
import { retire } from '../gl/retire';
import { toward, type SectorLook } from './looks';
import { Stars } from './stars';

const BOX_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.);
  gl_Position = p.xyww;
}
`;

/**
 * Painted once per sector into a cube map, so it can afford a lot of noise per pixel.
 * Faint stars go into the fourth number, warm ones above zero and cold ones below, so that they can go out.
 */
const NEBULA = /* glsl */ `
varying vec3 vDir;
uniform vec3 uDeep, uGasA, uGasB, uGasC, uSeed, uLight;
uniform vec4 uShape; // scale, warp, strength, dust
uniform float uBias, uVeins, uRiverPower, uRemnantPower, uHalo;
uniform vec4 uLens; // direction of something heavy, and how far it bends the light
uniform vec4 uRiver; // direction that the plane of the river faces, width
uniform vec4 uRemnant; // direction of the star that exploded, radius of its shell
uniform vec4 uShore; // direction away from the sea, brightness of its horizon
uniform vec3 uRiverColor, uKeyColor;
uniform vec4 uClearing; // where the bank of clouds is open, and how wide in radians
uniform float uBillows;
${NOISE}
float cloud(vec3 p, out vec3 flow) {
  flow = fbm3(p, 6);
  vec3 s = fbm3(p + uShape.y * flow + 1.7, 5);
  return fbm(p + uShape.y * s, 8);
}
/** Round heads of cloud with deep folds between them. */
float heads(vec3 p) {
  float s = 0., a = .62;
  for (int i = 0; i < 6; i++) { s += a * abs(noise(p)); a *= .5; p = OCT * p * 2.05 + 3.3; }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 stream = vec3(0.);
  if (uLens.w > 0.) {
    // Around something heavy we see what lies behind it, pushed outwards.
    float c = dot(d, uLens.xyz);
    float b = acos(clamp(c, -1., 1.));
    float a = b - uLens.w * .25 / max(b, .03);
    // Everything out there is already on its way in, on long curves.
    vec3 side = normalize(d - uLens.xyz * c + 1e-5);
    // Thin gas, drawn out into threads along its way.
    vec3 right = normalize(cross(uLens.xyz, vec3(0., 1., 0.)));
    float turn = atan(dot(side, cross(right, uLens.xyz)), dot(side, right)) - 1.7 * log(b + .02);
    vec3 way = vec3(cos(turn), sin(turn), log(b + .02) * .16);
    float wide = fbm(way * 2.6 + uSeed, 6) + .25 * fbm(way * vec3(2.6, 2.6, 9.) + 5., 3);
    float thin = pow(ridged(way * vec3(9., 9., 14.) + uSeed * 1.7 + wide * .6, 5), 3.);
    float near = (.09 + exp(-b * .95)) * smoothstep(3.05, 2.1, b);
    stream = (uGasB * smoothstep(-.1, .55, wide) * .34 + mix(uGasB, uGasC, .5) * thin * smoothstep(-.2, .4, wide) * .5) * near;
    float whirl = .55 / (b * b * 1.6 + .16);
    side = side * cos(whirl) + cross(uLens.xyz, side) * sin(whirl);
    d = uLens.xyz * cos(a) + side * sin(a);
  }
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
  if (uBillows > 0.) {
    // Two banks of thick cloud that we have flown into. The sun shines through a gap.
    float gap = smoothstep(1., .3, acos(clamp(dot(d, uClearing.xyz), -1., 1.)) / uClearing.w);
    float sun = acos(clamp(dot(d, uLight), -1., 1.));
    for (int i = 0; i < 2; i++) {
      float front = float(i);
      vec3 q = d * mix(3.1, 1.9, front) + uSeed * (1.3 + front) + flow * .35;
      float h = heads(q), toSun = heads(q + uLight * .11);
      float cover = fbm(d * (1.5 - .5 * front) + uSeed * (2.1 + front), 3) * 1.1 + h * .85 - .1 - .1 * front - d.y * .16 - gap * mix(.55, .95, front);
      float a = smoothstep(.0, .2, cover);
      float light = clamp((h - toSun) * 2.6 + .42, 0., 1.);
      float fold = smoothstep(.0, .3, h);
      // Thin edges let the sun through, and the more the closer they are to it.
      float edge = a * (1. - smoothstep(.1, .42, cover)) * (.25 + 2.2 * exp(-sun * 2.6));
      vec3 c = mix(uGasA, uGasB, light * fold) * (.35 + .65 * fold);
      c += uGasC * (light * light * fold * .42 + edge * .5) * (.45 + 1.3 * exp(-sun * 1.5));
      c = mix(c, mix(uGasA, uGasB, .5) * .8, (1. - front) * .3);
      col = mix(col, c * uBillows, a * .96);
    }
  }
  if (uVeins > 0.) {
    // Soft threads that split up and meet again, like the veins of a leaf that light falls through.
    vec3 q = d * uShape.x * 1.5 + uSeed * 1.3 + flow * .7;
    float thick = pow(clamp(1. - abs(noise(q) + .5 * noise(q * 1.9 + 7.)) * 1.5, 0., 1.), 7.);
    float thin = pow(clamp(1. - abs(noise(q * 2.7 + 3.) + .5 * noise(q * 5.1 + 11.)) * 1.5, 0., 1.), 6.);
    float near = smoothstep(-.15, .5, large + f * .5 + .2);
    col += (mix(uGasB, uGasC, .55) * thick * .75 + mix(uGasB, uGasC, .3) * thin * .3) * near * uVeins;
  }
  col *= 1. - dustLane * (.45 + .5 * mask);
  col += stream;

  float crowd = 0.;
  if (uRiverPower > 0.) {
    // A galaxy seen from inside: a river of stars with banks of dark dust in the middle.
    float off = dot(d, uRiver.xyz) + (flow.x * .5 + flow.y * .25) * uRiver.w;
    crowd = exp(-off * off / (uRiver.w * uRiver.w));
    float grain = fbm(d * 5.5 + uSeed * 2.1, 7);
    float bank = smoothstep(-.05, .3, fbm(d * 3.1 + uSeed + 13. + flow * .4, 7) + crowd * .16 - .06);
    float core = exp(-off * off / (uRiver.w * uRiver.w * .16));
    // Seen from here the stars run together into powder.
    float powder = clamp(.62 + fbm(d * 34. + flow, 5) * 1.15, 0., 1.5);
    vec3 light = uRiverColor * (crowd * crowd * (.28 + grain * .85) + core * .48 * (.6 + grain)) * powder;
    col += max(light, 0.) * (1. - bank * core * .94) * (1. - bank * .45) * uRiverPower;
  }
  if (uRemnantPower > 0.) {
    // What an exploded star has thrown out: a torn bubble of threads, bright where we look along its skin.
    float a = acos(clamp(dot(d, uRemnant.xyz), -1., 1.)) / uRemnant.w;
    float ragged = a + flow.x * .22 + tmp.y * .1;
    float skin = exp(-pow((ragged - 1.) * 7., 2.)) + .32 * exp(-pow((ragged - .78) * 6., 2.));
    float inside = smoothstep(1.05, .2, ragged) * .1;
    float strands = pow(ridged(d * 7. + flow * 1.6 + uSeed, 6), 3.);
    float fine = pow(ridged(d * 17. + flow * 3. + uSeed * 1.7, 5), 3.);
    float parts = smoothstep(-.32, .3, fbm(d * 2.1 + uSeed * 3.1, 4));
    // Where the threads are thin, colder gas shows.
    vec3 thread = mix(uGasB, uGasC, clamp(strands * 1.5 - .15, 0., 1.));
    col += thread * (skin * (strands * 1.7 + fine * strands * 2.4 + fine * .45) + inside * (.4 + strands)) * parts * uRemnantPower;
    col += uGasB * skin * smoothstep(-.3, .5, flow.z + .2) * .16 * parts * uRemnantPower;
  }
  if (uShore.w > 0.) {
    // Thin mist lies on the sea and holds the last light.
    float up = max(dot(d, uShore.xyz), 0.);
    vec3 mist = mix(uGasB, uGasC, .45) * (exp(-up * 21.) * .62 + exp(-up * 5.) * .16) * (.75 + .5 * f);
    // Needles of ice float in the air. They draw a ring around the sun, with two brighter places beside it
    // and a pillar of light above and below.
    float off = acos(clamp(dot(d, uLight), -1., 1.));
    vec3 right = normalize(cross(uLight, uShore.xyz));
    vec2 from = vec2(dot(d, right), dot(d, uShore.xyz) - dot(uLight, uShore.xyz));
    float grain = .8 + .4 * noise(d * 60.);
    float ring = smoothstep(uHalo - .016, uHalo + .003, off) * exp(-max(off - uHalo, 0.) * 26.);
    float inside = 1. - .22 * smoothstep(uHalo, uHalo * .75, off) * smoothstep(0., uHalo * .5, off);
    // The two mock suns are warm on the side of the real one, and a pale tail points away from it.
    float side = abs(from.x) - uHalo - .008;
    float spot = exp(-from.y * from.y * 3400. - side * side * (side < 0. ? 6200. : 2100.));
    float tail = exp(-from.y * from.y * 11000.) * smoothstep(-.01, .02, side) * exp(-max(side, 0.) * 15.);
    float dogs = spot * .75 + tail * .22;
    vec3 split = mix(vec3(1., .74, .5), vec3(.93, .98, 1.), smoothstep(-.014, .012, min(off - uHalo, side + .02)));
    float pillar = exp(-from.x * from.x * 9000.) * exp(-abs(from.y) * 13.);
    float glare = exp(-off * 7.) * .22;
    mist = mist * inside + mix(uGasC, uKeyColor, .55) * (split * (ring * .17 * grain + dogs) + pillar * .22 + glare) * step(0., dot(d, uLight));
    col += mist * uShore.w;
  }

  // Faint stars that belong to the background, thinner where the dust is.
  vec3 sp = d * 210.;
  vec3 cell = floor(sp);
  vec4 rnd = rand4(cell);
  float star = smoothstep(.34, .0, length(fract(sp) - .5 - (rnd.xyz - .5) * .4)) * step(.966 - crowd * .07, rnd.w);
  star *= max(rnd.w - .96 + crowd * .07, 0.) * 7. * (1. - dustLane * .8);
  gl_FragColor = vec4(max(col, 0.), rnd.x < .5 ? star : -star);
}
`;

const SKY = /* glsl */ `
varying vec3 vDir;
uniform samplerCube uSky;
uniform float uFaint;
${CALM}
void main() {
  vec4 s = textureCube(uSky, vDir);
  vec3 stars = vec3(.93, .84, .72) * max(s.a, 0.) + vec3(.78, .87, .95) * max(-s.a, 0.);
  gl_FragColor = vec4(calm(s.rgb + stars * uFaint), 1.);
}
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

/** How far the black hole pushes the stars away, compared with the radius of its black ball. */
const BEND = 3.6;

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
  readonly stars = new Stars();
  private readonly cube: WebGLCubeRenderTarget;
  private readonly studioCube = cubeTarget(256);
  private readonly bakeScene = new Scene();
  private readonly bakeMesh: Mesh<BoxGeometry, ShaderMaterial>;
  private readonly studio: ShaderMaterial;
  private readonly pmrem: PMREMGenerator;
  private environment: { texture: Texture; dispose: () => void } | null = null;
  private faint = 1;

  constructor(
    private readonly renderer: WebGLRenderer,
    size: number,
  ) {
    this.cube = cubeTarget(size);
    this.pmrem = new PMREMGenerator(renderer);
    const box = new BoxGeometry(2, 2, 2);
    this.mesh = new Mesh(
      box,
      boxMaterial('sky', SKY, { uSky: { value: this.cube.texture }, uFaint: { value: 1 }, ...calmShared }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
    // A sea is drawn first, and then nobody paints the sky behind it.
    this.mesh.material.depthTest = true;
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
        uVeins: { value: 0 },
        uBillows: { value: 0 },
        uClearing: { value: new Vector4(0, 0, -1, 1) },
        uLens: this.stars.mesh.material.uniforms.uLens!,
        uRiver: { value: new Vector4() },
        uRiverColor: { value: new Color() },
        uRiverPower: { value: 0 },
        uRemnant: { value: new Vector4(0, 0, -1, 1) },
        uRemnantPower: { value: 0 },
        uShore: { value: new Vector4() },
        uHalo: { value: 0.3 },
        uKeyColor: { value: new Color() },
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
  }

  /** A small picture of the painted sky without stars, for a sea that shows it once more. It belongs to who asks. */
  reflection(size: number): WebGLCubeRenderTarget {
    const target = cubeTarget(size);
    const plain = boxMaterial('sky', SKY, {
      uSky: { value: this.cube.texture },
      uFaint: { value: 0 },
      uCalm: { value: 0 },
      uDim: { value: 1 },
    });
    const { material } = this.bakeMesh;
    this.shoot(target, plain);
    this.bakeMesh.material = material;
    retire(plain);
    return target;
  }

  get starlight(): number {
    return this.stars.starlight;
  }

  /** 1 normally, 0 without a single star, 2 with all the stars that have come back. */
  set starlight(v: number) {
    this.stars.starlight = v;
    this.mesh.material.uniforms.uFaint!.value = Math.min(1, v) * this.faint + Math.max(0, v - 1) * (1.7 - this.faint);
  }

  /** Something heavy bends the light of everything behind it. */
  bend({ marvel }: SectorLook): void {
    const lens = this.stars.mesh.material.uniforms.uLens!.value as Vector4;
    const heavy = marvel?.kind === 'hole';
    if (heavy) lens.set(...toward(marvel.yaw, marvel.pitch), 0);
    lens.w = heavy ? (((marvel.size * Math.PI) / 180) * BEND) ** 2 : 0;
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
    u.uVeins!.value = sky.veins ?? 0;
    const { billows, river, remnant, shore } = sky;
    u.uBillows!.value = billows?.power ?? 0;
    if (billows) u.uClearing!.value.set(...toward(billows.yaw, billows.pitch), (billows.size * Math.PI) / 180);
    u.uRiverPower!.value = river?.power ?? 0;
    if (river) {
      u.uRiver!.value.set(...river.across, 0).normalize();
      u.uRiver!.value.w = Math.sin((river.width * Math.PI) / 180);
      u.uRiverColor!.value.set(river.color);
    }
    u.uRemnantPower!.value = remnant?.power ?? 0;
    if (remnant) u.uRemnant!.value.set(...toward(remnant.yaw, remnant.pitch), (remnant.size * Math.PI) / 180);
    const slope = ((shore?.pitch ?? 0) * Math.PI) / 180;
    u.uShore!.value.set(0, Math.cos(slope), Math.sin(slope), shore?.power ?? 0);
    u.uHalo!.value = ((shore?.halo ?? 0) * Math.PI) / 180;
    u.uKeyColor!.value.set(sun.color);
    this.bend(look);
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
    this.stars.power = sky.stars;
    this.faint = sky.faint ?? 1;
    this.starlight = this.stars.starlight;
    return this.environment.texture;
  }

  private shoot(target: WebGLCubeRenderTarget, material: ShaderMaterial): void {
    this.bakeMesh.material = material;
    new CubeCamera(0.1, 10, target).update(this.renderer, this.bakeScene);
  }

  update(time: number, pixelHeight: number): void {
    this.stars.update(time, pixelHeight);
  }
}
