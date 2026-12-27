import { AdditiveBlending, BackSide, Color, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { CALM, calmShared } from '../calm';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { release, type Marvel } from './common';
import { toward, type SectorLook } from './looks';
import { AIR, SPHERE_VERTEX } from './planet';

const DEG = Math.PI / 180;
const DISTANCE = 1000;

const VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
varying vec3 vEye;
varying vec3 vSun;
uniform vec3 uSun;
${FAST_NOISE}
void main() {
  vObj = normalize(position);
  // It was built, not cast: nothing about it is perfectly round.
  float lump = vnoise(vObj * 2.1 + 5.) * .7 + vnoise(vObj * 4.7) * .3 - .5;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position * (1. + lump * .05), 1.);
  vWorld = w.xyz;
  // The way to the eye and to the sun, as the ball sees them.
  vEye = (cameraPosition - w.xyz) * mat3(modelMatrix);
  vSun = uSun * mat3(modelMatrix);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** How many cells lie between two corners of the icosahedron that the comb is built on. */
const SIDE = 16;

/**
 * A ball covered with 10 * SIDE² + 2 six-sided cells. They are found with a formula, so the walls are sharp at
 * every size. Inside of each cell the line of sight is followed to the wall or to the floor.
 */
const FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
varying vec3 vEye;
varying vec3 vSun;
uniform vec3 uSunColor, uDark, uOlive, uOchre, uPale, uHoney, uAir;
uniform float uTime, uPower;
${CALM}
${FAST_NOISE}
const float PHI = 1.6180339887, SIDE = ${SIDE.toFixed(1)}, DEEP = 2.3;

/** The middle of the cell that d belongs to, and the middle of the next one. */
void comb(vec3 d, out vec3 here, out vec3 next) {
  vec3 s = vec3(d.x < 0. ? -1. : 1., d.y < 0. ? -1. : 1., d.z < 0. ? -1. : 1.);
  vec3 a = abs(d);
  // One of the four faces of an icosahedron that touch this corner of space.
  vec4 k = vec4(dot(a, vec3(.57735)), dot(a, vec3(.35682, 0., .93417)), dot(a, vec3(0., .93417, .35682)), dot(a, vec3(.93417, .35682, 0.)));
  float best = max(max(k.x, k.y), max(k.z, k.w));
  vec3 A = vec3(0., 1., PHI), B = vec3(1., PHI, 0.), C = vec3(PHI, 0., 1.);
  if (best == k.y) B = vec3(0., -1., PHI);
  else if (best == k.z) C = vec3(-1., PHI, 0.);
  else if (best == k.w) A = vec3(PHI, 0., -1.);
  vec3 l = vec3(dot(a, cross(B, C)), dot(a, cross(C, A)), dot(a, cross(A, B)));
  vec3 x = l / (l.x + l.y + l.z) * SIDE, i = floor(x), f = x - i;
  vec3 o = f.x + f.y + f.z > 1.5 ? vec3(1.) : vec3(0.);
  mat3 face = mat3(A, B, C);
  vec3 p1 = normalize(face * (i + abs(o - vec3(1., 0., 0.))));
  vec3 p2 = normalize(face * (i + abs(o - vec3(0., 1., 0.))));
  vec3 p3 = normalize(face * (i + abs(o - vec3(0., 0., 1.))));
  vec3 e = vec3(dot(a, p1), dot(a, p2), dot(a, p3));
  if (e.y > e.x) { vec3 t = p1; p1 = p2; p2 = t; e.xy = e.yx; }
  if (e.z > e.x) { vec3 t = p1; p1 = p3; p3 = t; e.xz = e.zx; }
  here = p1 * s;
  next = (e.z > e.y ? p3 : p2) * s;
}

void main() {
  vec3 N = normalize(vObj);
  vec3 V = normalize(vEye);
  vec3 L = normalize(vSun);
  float ndv = max(dot(N, V), .06), ndl = dot(N, L);
  float px = length(fwidth(vObj)) * .6;

  vec4 slow = vnoise4(N * 2.6 + 9.);
  vec4 bend = vnoise4(N * 7. + 3.);
  vec3 here, next;
  vec3 d = normalize(N + (slow.xyz - .5) * .11 + (bend.xyz - .5) * .03);
  comb(d, here, next);
  vec3 across = here - next;
  float wide = length(across) * .5;
  float border = dot(d, across) / (wide * 2.);
  vec4 own = texelFetch(uNoise, ivec3(mod(floor(here * 40. + .5), 64.)), 0);
  float crowd = vnoise(here * 2.4 + 17.);

  // Where the sun stands low, light still falls through the thin walls.
  float day = smoothstep(-.18, .8, ndl);
  vec3 light = uSunColor * day + uAir * .05;
  float beat = .62 + .38 * sin(uTime * .8 - dot(here, vec3(3., 5., 2.)) + own.z * 1.6);

  // Paper, laid down in thin rings of different colours.
  float layers = vnoise(vec3(N * 9.) + vec3(0., border * 60., 0.));
  float fibre = vnoise(N * vec3(170., 60., 170.));
  vec3 paper = mix(uOlive, uOchre, smoothstep(.25, .75, slow.w * .6 + layers * .5));
  paper = mix(paper, uPale, smoothstep(.55, .95, layers * .7 + fibre * .35) * .55);
  float wall = (.0048 + .0034 * bend.w) * (1. + crowd * .5);
  float top = smoothstep(wall + px, max(wall - px, 0.), border);
  // Here and there the old world still lies open. The comb grows over it cell by cell.
  float claim = vnoise(here * 1.55 + 31.) * .8 + vnoise(here * 4.1 + 2.) * .2 + own.z * .05;
  bool wild = claim < .37;
  bool shore = !wild && vnoise(next * 1.55 + 31.) * .8 + vnoise(next * 4.1 + 2.) * .2 < .345;
  // Round edges: the wall falls away to both sides.
  vec3 out_ = normalize(d - here * dot(d, here) + 1e-5);
  vec3 lipN = normalize(N - out_ * smoothstep(0., wall, border) * .95);
  float lip = max(dot(lipN, L), 0.);
  vec3 col = paper * light * (.22 + 1.1 * lip) * (.72 + .5 * fibre);

  bool lid = own.x > .74 && crowd < .56;
  bool alive = !lid && own.y * .55 + crowd > .98;
  vec3 inner;
  vec3 ground = vec3(0.);
  if (wild) {
    vec4 h1 = vnoise4(N * 13. + slow.xyz * 3.), h2 = vnoise4(N * 37. + h1.xyz * 2.), h3 = vnoise4(N * 101.);
    vec3 rough = (h1.yzw - .5) * .9 + (h2.yzw - .5) * .8 + (h3.yzw - .5) * .6;
    vec3 n = normalize(N + rough * .55);
    float land = h1.x * .55 + h2.x * .3 + h3.x * .15;
    ground = mix(uDark * 1.6, uOlive * .55, smoothstep(.3, .62, land));
    ground = mix(ground, uOchre * .4, smoothstep(.55, .8, land)) * light * (.12 + 1.2 * max(dot(n, L), 0.));
    // The comb throws a shadow onto it.
    ground *= mix(1., .35, smoothstep(.02, .0, border) * step(.37, vnoise(next * 1.55 + 31.) * .8 + vnoise(next * 4.1 + 2.) * .2));
  }
  vec3 at = (d - here * dot(d, here)) / wide;
  float r = length(at);
  if (lid) {
    // Closed with silk that bulges a little. Its threads all run to the middle.
    vec3 capN = normalize(N + at * .85);
    float thread = vnoise(normalize(at + 1e-4) * 9. + own.xyz * 30. + r * 1.2);
    float silk = .74 + .34 * thread * smoothstep(.1, .5, r) - .34 * smoothstep(.62, 1.05, r);
    inner = mix(uOchre, uPale, .3 + .5 * own.z) * light * (.12 + .9 * max(dot(capN, L), 0.)) * silk;
    // Some of them glow from inside.
    inner += uHoney * (own.w > .55 ? .2 : .03) * beat * smoothstep(1., .1, r) * (.7 + .5 * thread);
  } else {
    // Follow the line of sight down into the cell. It is a tube with a floor.
    vec3 go = -(V - N * dot(V, N)) / ndv;
    float a = dot(go, go) + 1e-4, b = dot(at, go), c = min(dot(at, at) - .92, -.001);
    float down = (-b + sqrt(max(b * b - a * c, 0.))) / a;
    float floor_ = step(DEEP, down);
    down = min(down, DEEP);
    vec3 hit = at + go * down;
    // Light comes in through the opening, so it draws the shadow of the rim on the wall behind.
    vec3 lean = (L - N * ndl) / max(ndl, .12);
    float lit = smoothstep(1.12, .72, length(hit + lean * down)) * smoothstep(0., .2, ndl);
    vec3 side = mix(-hit, N, floor_);
    float rings = .7 + .5 * vnoise(vec3(down * 9. + own.w * 20., own.xy * 40.));
    inner = mix(uOlive, uOchre, .25 + .5 * own.z) * rings * (light * lit * (.25 + .8 * max(dot(side, L), 0.)) + light * .2 * exp(-down * 1.5));
    inner = mix(inner, uDark, .25 + .35 * down / DEEP);
    // Wax lets light through: even an empty cell is never quite black.
    inner += mix(uOchre, uHoney, .35) * light * (.03 + .1 * own.x * own.x) * exp(-abs(down - .9) * .9) * rings;
    if (alive) {
      // Something lives down there, curled up, in its own warm light.
      float glow = exp((down - DEEP) * 1.15);
      float ang = atan(dot(hit, normalize(cross(here, vec3(.31, .9, .2)))), dot(hit, normalize(vec3(.31, .9, .2) - here * dot(here, vec3(.31, .9, .2)))));
      ang += own.w * 6.28;
      float body = smoothstep(.2, .08, abs(length(hit) - .42)) * smoothstep(2.7, 2.1, abs(mod(ang, 6.2832) - 3.1416));
      inner += uHoney * glow * beat * (1.1 - .85 * body * floor_) * (.55 + own.w * .9) * 1.5;
      inner += uPale * body * floor_ * .12 * beat;
    }
  }
  float seen = smoothstep(.05, .018, px);
  vec3 mean = mix(uOlive, uOchre, .5) * light * (.1 + .4 * max(ndl, 0.));
  inner = mix(mean, inner, seen);
  col = mix(inner, col, top);
  // The light of the living cells shines through their walls.
  col += uHoney * top * (alive ? .28 * beat : 0.) * (.4 + fibre);

  if (wild) col = ground;
  else if (shore) col *= .8;

  // In a fight the pattern steps back, and only the ball remains.
  col = mix(col, mean * 1.2, uCalm * .78);

  // Warm haze over the edge of the ball.
  float rim = pow(1. - ndv, 3.2);
  col = mix(col, uAir * (.08 + .85 * smoothstep(-.35, .7, ndl)), rim * .8);
  gl_FragColor = vec4(calm(col * uPower), 1.);
}
`;

/** The planet that the Shroud has turned into a nest. Its cells are open, closed, or already alive. */
export class Hive implements Marvel {
  readonly group = new Group();
  readonly shines = false;
  readonly flash = 0;
  burst = 0;
  private readonly body: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly air: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly time = { value: 0 };
  private readonly power = { value: 1 };
  /** Direction of the light, in the sky and in the world. */
  private readonly light = new Vector3();
  private readonly sun = { value: new Vector3() };

  constructor(look: SectorLook) {
    const { size, yaw, pitch, tilt, colors } = look.marvel!;
    const radius = Math.sin(size * DEG) * DISTANCE;
    const [dark, olive, ochre, pale] = colors;
    // From the side of the sun, but far enough in front that we do not look at the night side.
    this.light.set(...toward(look.sun.yaw, look.sun.pitch));
    this.light.set(this.light.x * 2.6, this.light.y * 1.7 + 0.12, 0.5).normalize();
    const air = { value: new Color(look.rim.color) };
    this.body = new Mesh(
      new SphereGeometry(radius, 128, 96),
      new ShaderMaterial({
        name: 'hive',
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uSun: this.sun,
          uSunColor: { value: new Color(look.sun.color) },
          uDark: { value: new Color(dark) },
          uOlive: { value: new Color(olive) },
          uOchre: { value: new Color(ochre) },
          uPale: { value: new Color(pale) },
          uHoney: { value: new Color(0xffa638) },
          uAir: air,
          uTime: this.time,
          uPower: this.power,
          uNoise: noiseUniform,
          ...calmShared,
        },
      }),
    );
    this.body.rotation.set(tilt[0] * DEG, 0, tilt[1] * DEG, 'XZY');
    this.air = new Mesh(
      new SphereGeometry(radius * 1.24, 96, 64),
      new ShaderMaterial({
        name: 'air',
        vertexShader: SPHERE_VERTEX,
        fragmentShader: AIR,
        uniforms: {
          uCenter: { value: new Vector3() },
          uColor: air,
          uSunDir: this.sun,
          uRadius: { value: radius * 1.004 },
          uHeight: { value: 0.034 },
          uPower: { value: 0.5 },
          uSelf: { value: 0 },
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
    this.group.add(this.body, this.air);
    this.group.position.set(...toward(yaw, pitch)).multiplyScalar(DISTANCE);
  }

  update(time: number, light: number): void {
    this.time.value = time;
    this.power.value = light;
    this.body.rotation.y = time * 0.011;
    this.sun.value.copy(this.light).transformDirection(this.group.matrixWorld);
    this.group.getWorldPosition(this.air.material.uniforms.uCenter!.value as Vector3);
  }

  dispose(): void {
    release(this.group);
  }
}
