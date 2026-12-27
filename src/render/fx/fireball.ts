import { LinearFilter, UnsignedByteType, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { NOISE } from '../gl/noise';
import { FullscreenPass } from '../gl/pass';

/**
 * An explosion, calculated once while loading and then played like a film.
 *
 * For each of the 64 frames a ray is sent through a boiling ball of gas for every pixel.
 * red: heat, green: light on the smoke, alpha: how solid it is.
 */
const BAKE = /* glsl */ `
uniform float uSeed;
out vec4 frag;
${NOISE}
float gas(vec3 p, float t, out float heat) {
  float R = mix(.2, .8, 1. - pow(1. - t, 3.));
  float r = length(p);
  vec3 q = p / R;
  vec3 w = fbm3(q * 1.5 + uSeed + vec3(0., -t * .9, t * .4), 4);
  float n = fbm(q * 2.2 + w * 2.3 + uSeed * 3., 6);
  float body = 1. - r / R;
  float d = body + n * 1.25 - .06;
  // Later the cloud gets holes and thins out.
  d -= smoothstep(.3, 1., t) * (.42 + .85 * smoothstep(-.2, .5, w.x));
  heat = 1.32 - t * 2.5 + body * .75 + n * 1.35;
  return clamp(d * 3.4, 0., 1.) * smoothstep(.98, .8, r);
}
void main() {
  vec2 g = vUv * 8.;
  vec2 cell = floor(g);
  float frame = cell.x + (7. - cell.y) * 8.;
  float t = (frame + .5) / 64.;
  vec2 uv = (g - cell) * 2. - 1.;
  vec3 light = normalize(vec3(.35, .8, .5));
  const int N = 34;
  float a = 0., heatSum = 0., shadeSum = 0.;
  for (int i = 0; i < N; i++) {
    float z = 1. - (float(i) + .5) / float(N) * 2.;
    vec3 p = vec3(uv, z);
    if (dot(p, p) > 1.) continue;
    float heat, h2_;
    float d = gas(p, t, heat);
    if (d < .01) continue;
    float da = (1. - a) * (1. - exp(-d * .42));
    float toward = gas(p + light * .16, t, h2_);
    heatSum += clamp(heat, 0., 1.) * da;
    shadeSum += clamp(1. - toward * .85, 0., 1.) * da;
    a += da;
    if (a > .985) break;
  }
  a *= smoothstep(1., .86, t);
  frag = vec4(heatSum * smoothstep(1., .86, t), shadeSum * smoothstep(1., .86, t), 0., a);
}
`;

export class FireballFilm {
  private readonly pass = new FullscreenPass(BAKE, { uSeed: { value: 4.7 } });
  private readonly target: WebGLRenderTarget;

  constructor(size: number) {
    this.target = new WebGLRenderTarget(size, size, {
      type: UnsignedByteType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      generateMipmaps: false,
    });
  }

  get texture(): Texture {
    return this.target.texture;
  }

  paint(renderer: WebGLRenderer): void {
    this.pass.render(renderer, this.target);
  }
}
