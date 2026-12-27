import { Color, FrontSide, IcosahedronGeometry, Quaternion, ShaderMaterial } from 'three';
import { FAST_NOISE, noiseUniform } from '../gl/noise';
import { Instances } from '../gl/instances';
import { ADDITIVE } from '../gl/quads';

const VERTEX = /* glsl */ `
attribute vec4 iFx; // power, hit strength, hit angle, tint (0 player, 1 enemy)
varying vec3 vN;
varying vec3 vP;
varying vec3 vView;
varying vec4 vFx;
void main() {
  vFx = iFx;
  vP = position;
  mat4 m = modelViewMatrix * instanceMatrix;
  vN = normalize(mat3(m) * normal);
  vec4 mv = m * vec4(position, 1.);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vView;
varying vec4 vFx;
uniform float uTime;
uniform vec3 uMint, uEmber;
${FAST_NOISE}
/** Distance to the edges of a honeycomb. */
float honey(vec2 p) {
  const vec2 s = vec2(1., 1.7320508);
  vec4 c = floor(vec4(p, p - vec2(.5, 1.)) / s.xyxy) + .5;
  vec4 h = vec4(p - c.xy * s, p - (c.zw + .5) * s);
  vec2 q = abs(dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw);
  return .5 - max(dot(q, s * .5), q.x);
}
void main() {
  vec3 n = normalize(vP);
  float ndv = clamp(dot(normalize(vN), normalize(vView)), 0., 1.);
  float edge = pow(1. - ndv, 2.6);
  // Wrap the honeycomb around the ball without a visible seam on top.
  vec2 uv = n.xz / (1. + abs(n.y)) * 5.2;
  float cell = smoothstep(.09, .02, honey(uv));
  float flow = vfbm(n * 2.4 + vec3(0., uTime * .35, uTime * .22));
  vec3 tint = mix(uMint, uEmber, vFx.w);
  // A hit sends a wave over the shield from the place where it landed.
  vec3 at = vec3(sin(vFx.z), .18, cos(vFx.z));
  float d = acos(clamp(dot(n, normalize(at)), -1., 1.));
  float age = 1. - vFx.y;
  float wave = exp(-pow((d - age * 3.) * 3.4, 2.)) * vFx.y;
  float spot = exp(-d * d * 3.2) * vFx.y * vFx.y;
  float a = vFx.x * (edge * (.55 + flow) + cell * .1 * (.3 + edge)) + wave * (.4 + cell * 1.2) + spot * (.6 + cell * 1.6) + vFx.y * edge * .8;
  gl_FragColor = vec4(tint * a * 1.9 + vec3(1.) * spot * .8, 1.);
}
`;

const upright = new Quaternion();

/** Energy shields of the player and the Bulwarks. */
export class ShieldView {
  private readonly material = new ShaderMaterial({
    name: 'shield',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uMint: { value: new Color(0x4fe8d8) },
      uEmber: { value: new Color(0xff5a24) },
      uNoise: noiseUniform,
    },
    side: FrontSide,
    ...ADDITIVE,
  });
  private readonly balls = new Instances(new IcosahedronGeometry(1, 12), this.material, 24, {
    shadow: false,
    receive: false,
  });

  get mesh() {
    return this.balls.mesh;
  }

  constructor() {
    this.balls.mesh.renderOrder = 22;
  }

  begin(time: number): void {
    this.material.uniforms.uTime!.value = time % 100;
    this.balls.begin();
  }

  add(
    x: number,
    y: number,
    z: number,
    radius: number,
    power: number,
    hit: number,
    angle: number,
    enemy: boolean,
  ): void {
    if (power <= 0.004 && hit <= 0.004) return;
    this.balls.add(x, y, z, upright, radius, radius * 0.72, radius, power, hit, angle, enemy ? 1 : 0);
  }

  end(): void {
    this.balls.end();
  }

  dispose(): void {
    this.balls.dispose();
    this.material.dispose();
  }
}
