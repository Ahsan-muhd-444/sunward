import { AdditiveBlending, Color, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { CALM, calmShared } from '../calm';
import { FAST_NOISE, noiseUniform } from '../gl/noise';

const VERTEX = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;

const FRAGMENT = /* glsl */ `
varying vec2 vP;
uniform vec3 uColor;
uniform float uPower, uDisc, uTime;
${CALM}
${FAST_NOISE}
void main() {
  float r = length(vP);
  float disc = smoothstep(uDisc, uDisc * .94, r);
  float d = max(r, uDisc) / uDisc;
  float ang = atan(vP.y, vP.x);
  float rays = vfbm(vec3(cos(ang) * 6., sin(ang) * 6., uTime * .04)) * 1.4;
  // The disc keeps a clear edge, the light around it drops off quickly.
  float halo = pow(d, -1.55) * .045 + pow(d, -3.1) * (.08 + rays * .62);
  halo *= smoothstep(1., .25, r);
  vec3 warm = mix(uColor, uColor * uColor * vec3(1., .7, .42), smoothstep(uDisc, uDisc * 5., r));
  vec3 col = mix(uColor, vec3(1.), .4) * disc * uPower * .62 + warm * halo * uPower * .32;
  gl_FragColor = vec4(calm(col), 1.);
}
`;

/** The distant sun: a small blinding disc with a wide corona around it. */
export class SunDisc {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  /** Direction in the backdrop's own space. */
  readonly dir = new Vector3();
  private power = 1;

  constructor() {
    this.mesh = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        name: 'sun-glare',
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uColor: { value: new Color() },
          uPower: { value: 1 },
          uDisc: { value: 0.05 },
          uTime: { value: 0 },
          uNoise: noiseUniform,
          ...calmShared,
        },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -80;
  }

  set(sun: { yaw: number; pitch: number; size: number; color: number; power: number }): void {
    const yaw = (sun.yaw * Math.PI) / 180;
    const pitch = (sun.pitch * Math.PI) / 180;
    this.dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const distance = 1900;
    const disc = Math.tan((sun.size * Math.PI) / 180) * distance;
    const extent = Math.max(disc * 9, distance * 0.36);
    this.mesh.position.copy(this.dir).multiplyScalar(distance);
    this.mesh.scale.setScalar(extent);
    this.mesh.lookAt(0, 0, 0);
    const u = this.mesh.material.uniforms;
    u.uColor!.value.set(sun.color);
    this.power = sun.power;
    u.uDisc!.value = disc / extent;
  }

  /** `light` is 1 normally and close to 0 while the sun is dark. */
  update(time: number, light: number): void {
    const u = this.mesh.material.uniforms;
    u.uTime!.value = time;
    u.uPower!.value = this.power * light;
  }
}
