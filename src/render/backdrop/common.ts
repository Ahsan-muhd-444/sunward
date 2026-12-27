import {
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  Points,
  RepeatWrapping,
  UnsignedByteType,
  WebGLRenderTarget,
  type BufferGeometry,
  type Object3D,
  type ShaderMaterial,
  type WebGLRenderer,
} from 'three';
import { retire } from '../gl/retire';
import { toward } from './looks';
import type { Sky } from './sky';

/** One thing in the sky that a level is remembered for. */
export interface Marvel {
  readonly group: Group;
  /** It is the light of its place itself, so the sky does not need its small sun. */
  readonly shines: boolean;
  /** 0 before the end of the last fight, 1 after it. */
  burst: number;
  /** Light that falls on the planets for a moment, 0..1. */
  readonly flash: number;
  /** `light` is 1 normally and close to 0 in the dark, `calm` is 1 during a fight. */
  update(time: number, light: number, calm: number): void;
  dispose(): void;
}

export interface MarvelParts {
  renderer: WebGLRenderer;
  /** Width of a painted planet in pixels, smaller at low quality. */
  width: number;
  sky: Sky;
}

/** Far behind the planets, but in front of the stars. */
const FAR = 1900;

/**
 * A flat picture that covers a large part of the sky. Everything on it is drawn by its shader.
 * Returns how far it reaches from its middle, in units of the size that is `degrees` wide.
 */
export const hang = (
  material: ShaderMaterial,
  yaw: number,
  pitch: number,
  degrees: number,
): { mesh: Mesh<PlaneGeometry, ShaderMaterial>; reach: number } => {
  const extent = Math.tan((52 * Math.PI) / 180) * FAR;
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.position.set(...toward(yaw, pitch)).multiplyScalar(FAR);
  mesh.lookAt(0, 0, 0);
  mesh.scale.setScalar(extent);
  mesh.frustumCulled = false;
  return { mesh, reach: extent / (Math.tan((degrees * Math.PI) / 180) * FAR) };
};

/** A picture that a shader paints once and that is read from many sides afterwards. */
export const canvas = (width: number, height: number, settings: object = {}): WebGLRenderTarget =>
  new WebGLRenderTarget(width, height, {
    type: UnsignedByteType,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    generateMipmaps: true,
    depthBuffer: false,
    anisotropy: 8,
    ...settings,
  });

/** Gives back the memory on the graphics card. `kept` belongs to somebody else. */
export const release = (root: Object3D, kept?: BufferGeometry): void => {
  root.traverse((o) => {
    if (!(o instanceof Mesh || o instanceof Points)) return;
    if (o.geometry !== kept) o.geometry.dispose();
    retire(o.material as ShaderMaterial);
  });
};
