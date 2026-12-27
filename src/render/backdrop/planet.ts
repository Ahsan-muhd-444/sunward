import {
  AdditiveBlending,
  BackSide,
  Color,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RepeatWrapping,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { CALM, calmShared } from '../calm';
import { FullscreenPass } from '../gl/pass';
import { FAST_NOISE, NOISE, noiseUniform } from '../gl/noise';
import { retire } from '../gl/retire';
import type { PlanetLook } from './looks';
import { SunShell } from './shell';

const DEG = Math.PI / 180;
const KIND: Record<PlanetLook['kind'], number> = { ice: 0, gas: 1, rust: 2, lava: 3, sun: 4 };

/** Paints the surface once. rgb is the colour, a is height (rock) or heat (lava). */
const SURFACE = /* glsl */ `
uniform vec3 uA, uB, uC, uD;
uniform float uSeed;
out vec4 frag;
${NOISE}
vec3 swirl(vec3 p, vec3 c, float r, float power) {
  float d = distance(p, c);
  float a = power * exp(-d * d / (r * r));
  vec3 k = normalize(c);
  return p * cos(a) + cross(k, p) * sin(a) + k * dot(k, p) * (1. - cos(a));
}
void main() {
  float lon = (vUv.x - .5) * 6.2831853, lat = (vUv.y - .5) * 3.14159265;
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), -cos(lat) * sin(lon));
  vec3 s = vec3(uSeed, uSeed * 1.7, -uSeed);
  vec3 col; float h = 0.;
#if KIND == 0
  // Ice giant: soft bands, thin haze, a few pale storms.
  float w = fbm(d * 2.2 + s, 5) * .16;
  float b = d.y + w;
  float bands = .5 + .5 * sin(b * 15. + fbm(vec3(d.x, b * 5., d.z) * 1.4 + s, 4) * 2.2);
  col = mix(uA, uB, smoothstep(.1, .9, bands));
  col = mix(col, uD, smoothstep(.45, .9, .5 + .5 * sin(b * 6. + 1.7)) * .5);
  float haze = fbm(vec3(d.x * 2., d.y * 16., d.z * 2.) + s + w * 9., 6);
  col = mix(col, uC, smoothstep(.02, .6, haze) * .6);
  col = mix(col, uC, smoothstep(.55, 1., abs(d.y)) * .5);
  h = .5;
#elif KIND == 1
  // Gas giant: turbulent bands with storms that pull them around.
  vec3 p = d;
  p = swirl(p, normalize(vec3(.6, -.22, -.75)), .3, 5.2);
  p = swirl(p, normalize(vec3(-.4, .32, -.85)), .17, -4.6);
  p = swirl(p, normalize(vec3(.15, -.55, -.8)), .13, 4.2);
  p = swirl(p, normalize(vec3(-.85, -.12, -.5)), .2, 4.8);
  p = swirl(p, normalize(vec3(.95, .2, .1)), .24, -5.);
  vec3 w1 = fbm3(vec3(p.x * 4., p.y * 12., p.z * 4.) + s, 6);
  vec3 w2 = fbm3(vec3(p.x * 9., p.y * 36., p.z * 9.) + w1 * 2.6 + s * 2., 7);
  float y = p.y + w1.x * .045 + w2.x * .016;
  // Irregular belts, taken from noise that only changes with latitude.
  float belt = noise(vec3(3.5, y * 13., s.x)) * .62 + noise(vec3(9.5, y * 31., s.x)) * .42 + noise(vec3(5.5, y * 78., s.x)) * .24;
  float other = noise(vec3(21.5, y * 9., s.x)) + w2.y * .35;
  belt += w2.z * .3;
  col = mix(uD, uB, smoothstep(-.62, -.12, belt));
  col = mix(col, uC, smoothstep(-.1, .5, belt));
  col = mix(col, uA, smoothstep(-.12, .42, other) * .8);
  // Bright streaks where the wind shears.
  col = mix(col, uC * 1.12, smoothstep(.16, .5, w2.x) * .5);
  col *= .72 + .5 * smoothstep(-.4, .4, w2.y);
  float b1 = smoothstep(-.1, .5, belt), t2 = w2.x;
  float eye = smoothstep(.23, .02, distance(d, normalize(vec3(.6, -.22, -.75))));
  col = mix(col, uD * 1.25, eye * .62);
  h = smoothstep(.1, .75, -t2 + .32) * (1. - b1);
#elif KIND == 2
  // Rusted moon: plains, craters and the furnaces of the Shroud on the night side.
  float base = fbm(d * 2.6 + s, 7);
  float rough = ridged(d * 5. + s, 6);
  h = base * .5 + rough * .32 + .3;
  for (int i = 0; i < 4; i++) {
    float sc = 3.4 * pow(1.95, float(i));
    float c = cells(d * sc + s + float(i) * 7.).x;
    float rim = smoothstep(.36, .3, c) - smoothstep(.3, .1, c) * 1.25;
    h += rim * .15 / (1. + float(i) * .55);
  }
  col = mix(uA, uB, smoothstep(.12, .62, h + base * .3));
  col = mix(col, uC, smoothstep(.55, .95, h));
  col = mix(col, uD, smoothstep(.12, .5, fbm(d * 1.6 + s * 3., 5)) * .6);
#elif KIND == 3
  // Burning world: dark plates that drift on glowing rock.
  vec3 q = d * 3.1 + s + fbm3(d * 3. + s, 6) * .8;
  vec2 c1 = cells(q), c2 = cells(q * 2.7 + 3.), c3 = cells(q * 7. + 9.);
  float crack = smoothstep(.13, .0, c1.y - c1.x);
  crack = max(crack, smoothstep(.09, .0, c2.y - c2.x) * .75 * smoothstep(-.35, .3, fbm(d * 4. + s, 4)));
  crack = max(crack, smoothstep(.07, .0, c3.y - c3.x) * .4 * smoothstep(-.1, .35, fbm(d * 5. + s + 9., 4)));
  float lake = smoothstep(.2, .42, fbm(d * 2.4 + s + 20., 7));
  float plate_ = fbm(d * 9. + s, 6) * .5 + .5;
  col = mix(uA, uB, plate_);
  col = mix(col, uC, smoothstep(.5, .9, plate_) * .55 * smoothstep(.0, .5, c1.x));
  h = clamp(max(crack, lake * pow(ridged(d * 11. + s, 5), 2.2) * 1.5), 0., 1.);
  col *= 1. - h * .5;
#else
  col = uB; h = 1.;
#endif
  frag = vec4(pow(max(col, 0.), vec3(1. / 2.2)), clamp(h, 0., 1.));
}
`;

export const SPHERE_VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
varying vec2 vUv2;
void main() {
  vObj = normalize(position);
  vUv2 = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const PLANET = /* glsl */ `
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
varying vec2 vUv2;
uniform sampler2D uMap;
uniform vec3 uSunDir, uSunColor, uAir, uHeat;
uniform float uAirPower, uGlow, uTime, uAmbient;
uniform vec2 uTexel;
${CALM}
${FAST_NOISE}
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vN);
  vec4 map = texture2D(uMap, vUv2);
  vec3 albedo = pow(map.rgb, vec3(2.2));
  float ndv = clamp(dot(N, V), 0., 1.);
#if KIND == 2 || KIND == 3
  // Relief from the height that is stored next to the colour.
  float hx = texture2D(uMap, vUv2 + vec2(uTexel.x * 1.5, 0.)).a - map.a;
  float hy = texture2D(uMap, vUv2 + vec2(0., uTexel.y * 1.5)).a - map.a;
  vec3 T = normalize(cross(vec3(0., 1., .001), N)), B = cross(N, T);
  N = normalize(N - (T * hx + B * hy) * (KIND == 2 ? 5.5 : -3.));
  albedo *= .82 + .36 * vnoise(vObj * 190.);
#else
  albedo *= .9 + .2 * vnoise(vec3(vObj.x * 60., vObj.y * 260., vObj.z * 60.));
#endif
  float ndl = dot(N, uSunDir);
  float day = smoothstep(-.12, .9, ndl);
  vec3 col = albedo * uSunColor * (day * 1.25 + uAmbient);
  // Air: warm at the border between day and night, bright at the edge of the disc.
  float dusk = smoothstep(-.3, .05, ndl) * smoothstep(.45, .05, ndl);
  col += albedo * uAir * dusk * .55;
  float edge = pow(1. - ndv, 3.6);
  col = mix(col, uAir * uAirPower * (.12 + 1.15 * smoothstep(-.35, .7, dot(normalize(vN), uSunDir))), edge * .85);
#if KIND == 1
  // Lightning inside the dark bands.
  vec3 cellId = floor(vObj * 7.);
  float slot = floor(uTime * 1.4 + fhash(cellId) * 9.);
  float hit = step(.93, fhash(cellId + slot * 1.7));
  float t = fract(uTime * 1.4 + fhash(cellId) * 9.);
  float bolt = hit * exp(-t * 9.) * (.6 + .4 * sin(t * 70.));
  float shape = smoothstep(.55, .0, distance(fract(vObj * 7.), vec3(.5))) * (.35 + vfbm(vObj * 60.));
  col += vec3(.75, .92, 1.) * bolt * shape * map.a * 9. * uGlow;
#elif KIND == 2
  float night = smoothstep(.12, -.2, dot(normalize(vN), uSunDir));
  vec3 g = vObj * 34.;
  float grid = smoothstep(.12, .0, min(abs(fract(g.x) - .5), abs(fract(g.y) - .5))) * step(.5, vnoise(vObj * 5. + 2.));
  col += uHeat * (grid * .55 + pow(vnoise(vObj * 80.), 9.) * 5.) * night * smoothstep(.45, .62, vnoise(vObj * 4.)) * uGlow;
#elif KIND == 3
  float beat = .82 + .18 * sin(uTime * .7 + vnoise(vObj * 6.) * 12.);
  // Dark flakes of crust float on the glowing rock, so it does not look like a soft smear.
  float crust = vfbm(vObj * 26. + vec3(0., uTime * .004, 0.)) * .62 + vfbm(vObj * 95.) * .38;
  float heat = pow(map.a, 1.5) * beat;
  heat *= mix(.28, 1.25, smoothstep(.34, .6, crust + heat * .16));
  col += (uHeat * heat * 1.5 + vec3(1., .42, .07) * pow(heat, 3.) * 1.7) * uGlow;
#endif
  gl_FragColor = vec4(calm(col), 1.);
}
`;

/** The living surface of the sun. Runs every frame, so it uses the cheap noise. */
const SUN = /* glsl */ `
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
uniform vec3 uA, uB, uC, uD;
uniform float uTime, uPower;
${CALM}
${FAST_NOISE}
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = clamp(dot(normalize(vN), V), 0., 1.);
  vec3 p = vObj;
  float t = uTime * .035;
  vec3 w1 = vnoise4(p * 3.1 + t).xyz - .5;
  vec3 w2 = vnoise4(p * 7.3 + w1 * 3.4 - t * 1.6).xyz - .5;
  float flow = vfbm(p * 5.2 + w1 * 3.6 + w2 * 1.6 + t);
  float fil = 1. - abs(vfbm(p * 9. + w2 * 3.8 + w1 * 2. - t * 1.4) * 2.28 - 1.);
  float fine = 1. - abs(vfbm(p * 24. + w2 * 6. + t * 3.) * 2.28 - 1.);
  float gran = vnoise(p * 60. + w2 * 7. + t * 8.);
  float heat = flow * 1.02 + pow(fil, 7.) * .3 + pow(fine, 4.) * .13 + (gran - .5) * .07 - .08;
  float spot = smoothstep(.36, .22, vfbm(p * 2.3 + 11.));
  heat *= 1. - spot * .72;
  vec3 col = mix(uA * .5, uA, smoothstep(.05, .28, heat));
  col = mix(col, uB, smoothstep(.24, .5, heat));
  col = mix(col, uC, smoothstep(.48, .72, heat));
  col = mix(col, uD * 1.6, smoothstep(.7, .95, heat));
  // The edge of the disc is cooler and redder, with a thin hot line at the very end.
  col *= mix(.34, 1.1, pow(ndv, .55));
  col += uB * pow(1. - ndv, 5.) * 1.6;
  gl_FragColor = vec4(calm(col * uPower), 1.);
}
`;

/** Glow of the air around the planet, based on how close the line of sight passes to it. */
export const AIR = /* glsl */ `
varying vec3 vWorld;
uniform vec3 uCenter, uColor, uSunDir;
uniform float uRadius, uHeight, uPower, uSelf, uTime;
${CALM}
${FAST_NOISE}
void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  vec3 oc = uCenter - cameraPosition;
  float along = dot(oc, d);
  vec3 closest = cameraPosition + d * along;
  vec3 out_ = closest - uCenter;
  float b = length(out_);
  float h = (b - uRadius) / uRadius;
  vec3 n = out_ / b;
  float a = exp(-max(h, 0.) / uHeight) * smoothstep(-uHeight * 1.2, 0., h);
#ifdef FLARES
  float ang = atan(n.y, n.x);
  float ray = vfbm(vec3(cos(ang) * 4., sin(ang) * 4., uTime * .05)) * 1.5;
  float ray2 = vfbm(vec3(cos(ang) * 13., sin(ang) * 13., uTime * .09 + 5.));
  a = exp(-max(h, 0.) / (uHeight * (.45 + ray * 1.5))) * smoothstep(-.02, 0., h) * (.55 + ray2 * 1.1);
  a += .22 * exp(-max(h, 0.) / (uHeight * 5.));
#endif
  float lit = mix(smoothstep(-.35, .75, dot(n, uSunDir)), 1., uSelf);
  gl_FragColor = vec4(calm(uColor * a * lit * uPower), 1.);
}
`;

const RING_VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec2 vPos;
void main() {
  vPos = position.xy;
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const RING = /* glsl */ `
varying vec3 vWorld;
varying vec2 vPos;
uniform vec3 uColor, uSunDir, uCenter, uSunColor;
uniform float uRadius, uInner, uOuter, uSeed;
${CALM}
${FAST_NOISE}
void main() {
  float r = length(vPos);
  float k = (r - uInner) / (uOuter - uInner);
  // Hundreds of ringlets. Fine ones fade out where they would flicker.
  float px = fwidth(k);
  float fine = smoothstep(.02, .002, px);
  float bands = .5 + (vnoise(vec3(k * 13., uSeed, 1.)) - .5) * .9 + (vnoise(vec3(k * 47., uSeed, 5.)) - .5) * .55 + (vnoise(vec3(k * 190., uSeed, 9.)) - .5) * .5 * fine;
  float gap = smoothstep(.0, .014 + px, abs(k - .62)) * smoothstep(.0, .007 + px, abs(k - .3));
  float a = smoothstep(0., .09, k) * smoothstep(1., .9, k) * mix(.12, 1., smoothstep(.2, .8, bands)) * gap;
  // The planet throws its shadow across the ring.
  vec3 toRing = vWorld - uCenter;
  float side = dot(toRing, uSunDir);
  float off = length(toRing - uSunDir * side);
  float shadow = side < 0. ? smoothstep(uRadius * .94, uRadius * 1.04, off) : 1.;
  vec3 V = normalize(cameraPosition - vWorld);
  float glare = pow(clamp(dot(-V, uSunDir), 0., 1.), 7.);
  vec3 tint = mix(uColor * vec3(.62, .8, .84), uColor, smoothstep(.25, .8, bands));
  gl_FragColor = vec4(calm(tint * uSunColor * (.34 + glare * 1.2) * shadow), a * .92);
}
`;

const DISTANCE = 1000;

type SurfaceUniforms = Record<'uA' | 'uB' | 'uC' | 'uD', { value: Color }> & { uSeed: { value: number } };
/** One painter for every kind of planet. They are kept, because every sector is visited more than once. */
const painters = new Map<number, FullscreenPass<SurfaceUniforms>>();
const paintSurface = (
  renderer: WebGLRenderer,
  target: WebGLRenderTarget,
  kind: number,
  [a, b, c, d]: readonly Color[],
  seed: number,
): void => {
  let pass = painters.get(kind);
  if (!pass) {
    pass = new FullscreenPass<SurfaceUniforms>(
      SURFACE,
      {
        uA: { value: new Color() },
        uB: { value: new Color() },
        uC: { value: new Color() },
        uD: { value: new Color() },
        uSeed: { value: 0 },
      },
      { KIND: kind },
    );
    painters.set(kind, pass);
  }
  const { uniforms: u } = pass;
  u.uA.value.copy(a!);
  u.uB.value.copy(b!);
  u.uC.value.copy(c!);
  u.uD.value.copy(d!);
  u.uSeed.value = seed;
  pass.render(renderer, target);
};

/** One planet (or the sun) with its air and rings. */
export class Planet {
  readonly group = new Group();
  private readonly body: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly air: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly surface: WebGLRenderTarget | null = null;
  private readonly time = { value: 0 };
  private readonly sunDir = new Vector3();
  private readonly shell: SunShell | null = null;
  private readonly isSun: boolean;

  constructor(
    renderer: WebGLRenderer,
    private readonly look: PlanetLook,
    sun: { dir: Vector3; color: Color },
    textureWidth: number,
  ) {
    const { colors } = look;
    const radius = Math.sin(look.size * DEG) * DISTANCE;
    const yaw = look.yaw * DEG;
    const pitch = look.pitch * DEG;
    this.group.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(DISTANCE);
    this.sunDir.copy(sun.dir);

    const isSun = look.kind === 'sun';
    this.isSun = isSun;
    const [a, b, c, d] = colors.map((hex) => new Color(hex)) as [Color, Color, Color, Color];
    let material: ShaderMaterial;
    if (isSun) {
      material = new ShaderMaterial({
        name: 'sun-disc',
        vertexShader: SPHERE_VERTEX,
        fragmentShader: SUN,
        uniforms: {
          uA: { value: a },
          uB: { value: b },
          uC: { value: c },
          uD: { value: d },
          uTime: this.time,
          uPower: { value: 2.1 * look.glow },
          uNoise: noiseUniform,
          ...calmShared,
        },
      });
    } else {
      const w = textureWidth;
      this.surface = new WebGLRenderTarget(w, w / 2, {
        type: UnsignedByteType,
        minFilter: LinearMipmapLinearFilter,
        magFilter: LinearFilter,
        wrapS: RepeatWrapping,
        generateMipmaps: true,
        depthBuffer: false,
        anisotropy: 8,
      });
      paintSurface(renderer, this.surface, KIND[look.kind], [a, b, c, d], look.seed);
      material = new ShaderMaterial({
        name: 'planet',
        vertexShader: SPHERE_VERTEX,
        fragmentShader: PLANET,
        defines: { KIND: KIND[look.kind] },
        uniforms: {
          uMap: { value: this.surface.texture },
          uTexel: { value: new Vector2(1 / w, 2 / w) },
          uSunDir: { value: this.sunDir },
          uSunColor: { value: sun.color },
          uAir: { value: new Color(look.atmosphere) },
          uAirPower: { value: look.atmosphereStrength },
          uHeat: { value: d },
          uGlow: { value: look.glow },
          uAmbient: { value: 0.035 },
          uTime: this.time,
          uNoise: noiseUniform,
          ...calmShared,
        },
      });
    }
    this.body = new Mesh(new SphereGeometry(radius, 128, 96), material);
    const tilt = look.tilt.map((v) => v * DEG) as [number, number, number];
    // Spin first, then tilt: the axis stays where it is.
    this.body.rotation.set(tilt[0], tilt[1], tilt[2], 'XZY');
    this.group.add(this.body);

    this.air = new Mesh(
      new SphereGeometry(radius * (1 + look.atmosphereHeight * (isSun ? 14 : 7)), 96, 64),
      new ShaderMaterial({
        name: 'air',
        vertexShader: SPHERE_VERTEX,
        fragmentShader: AIR,
        defines: isSun ? { FLARES: 1 } : {},
        uniforms: {
          uCenter: { value: new Vector3() },
          uColor: { value: new Color(look.atmosphere) },
          uSunDir: { value: this.sunDir },
          uRadius: { value: radius },
          uHeight: { value: look.atmosphereHeight },
          uPower: { value: look.atmosphereStrength },
          uSelf: { value: isSun ? 1 : 0 },
          uTime: this.time,
          uNoise: noiseUniform,
          ...calmShared,
        },
        side: BackSide,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.air.renderOrder = 2;
    this.group.add(this.air);

    if (isSun) {
      this.shell = new SunShell(radius * 1.16, colors[2], look.shell);
      this.group.add(this.shell.group);
    }

    if (look.ring) {
      const { inner, outer, color, tilt: rt } = look.ring;
      const ring = new Mesh(
        new RingGeometry(inner, outer, 256, 1),
        new ShaderMaterial({
          name: 'ring',
          vertexShader: RING_VERTEX,
          fragmentShader: RING,
          uniforms: {
            uColor: { value: new Color(color) },
            uSunColor: { value: sun.color },
            uSunDir: { value: this.sunDir },
            uCenter: { value: this.air.material.uniforms.uCenter!.value },
            uRadius: { value: radius },
            uInner: { value: inner },
            uOuter: { value: outer },
            uSeed: { value: look.seed },
            uNoise: noiseUniform,
            ...calmShared,
          },
          side: DoubleSide,
          transparent: true,
          depthWrite: false,
        }),
      );
      ring.scale.setScalar(radius);
      ring.rotation.set(...(rt.map((v) => v * DEG) as [number, number, number]));
      ring.renderOrder = 3;
      this.group.add(ring);
    }
  }

  /** Breaks the shell around the sun, from 0 to 1. The sun behind it gets brighter. */
  set burst(v: number) {
    if (!this.isSun || !this.shell) return;
    this.shell.burst = v;
    this.body.material.uniforms.uPower!.value = 2.1 * this.look.glow * (1 + v * 0.16);
    this.air.material.uniforms.uPower!.value = this.look.atmosphereStrength * (1 + v * 0.55);
  }

  /** `sunDir` is the direction to the sun in world space. */
  update(time: number, sunDir: Vector3): void {
    this.time.value = time;
    this.sunDir.copy(sunDir);
    this.body.rotation.y = this.look.tilt[1] * DEG + ((time * this.look.spin) / 60) * Math.PI * 2;
    const center = this.air.material.uniforms.uCenter!.value as Vector3;
    this.group.getWorldPosition(center);
    this.shell?.update(time, center);
  }

  dispose(): void {
    this.surface?.dispose();
    this.shell?.dispose();
    this.group.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        retire(o.material as ShaderMaterial);
      }
    });
  }
}
