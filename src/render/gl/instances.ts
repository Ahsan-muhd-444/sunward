import {
  BufferGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { edgeGeometry } from './edge';

/** Same vertices, but with room for its own per-instance data. */
export const shareGeometry = (source: BufferGeometry): BufferGeometry => {
  const g = new BufferGeometry();
  g.setIndex(source.index);
  for (const [name, attribute] of Object.entries(source.attributes)) g.setAttribute(name, attribute);
  return g;
};

const position = new Vector3();
const scale = new Vector3();
const matrix = new Matrix4();

/**
 * Many copies of one model in one draw call.
 * Filled again every frame: begin(), add() for each copy, end().
 */
export class Instances {
  readonly mesh: InstancedMesh;
  /** The bright line around dangerous things. Uses the same places as the models. */
  readonly edge: InstancedMesh | null = null;
  private readonly fx: InstancedBufferAttribute;
  private n = 0;

  constructor(
    geometry: BufferGeometry,
    material: Material,
    capacity: number,
    options: { shadow?: boolean; receive?: boolean; edge?: Material } = {},
  ) {
    const g = shareGeometry(geometry);
    this.fx = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.fx.setUsage(35048); // DynamicDrawUsage
    g.setAttribute('iFx', this.fx);
    this.mesh = new InstancedMesh(g, material, capacity);
    this.mesh.instanceMatrix.setUsage(35048);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = options.shadow ?? true;
    this.mesh.receiveShadow = options.receive ?? true;
    this.mesh.count = 0;
    this.mesh.visible = false;
    if (options.edge) {
      const line = shareGeometry(edgeGeometry(geometry));
      line.setAttribute('iFx', this.fx);
      const edge = new InstancedMesh(line, options.edge, 1);
      edge.instanceMatrix = this.mesh.instanceMatrix;
      edge.frustumCulled = false;
      // After the models, because they hide most of it.
      edge.renderOrder = 1;
      edge.count = 0;
      edge.visible = false;
      this.edge = edge;
    }
  }

  get count(): number {
    return this.n;
  }

  begin(): void {
    this.n = 0;
  }

  add(
    x: number,
    y: number,
    z: number,
    rotation: Quaternion,
    sx: number,
    sy: number,
    sz: number,
    a = 0,
    b = 0,
    c = 0,
    d = 0,
  ): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    matrix.compose(position.set(x, y, z), rotation, scale.set(sx, sy, sz));
    matrix.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    this.fx.setXYZW(this.n, a, b, c, d);
    this.n++;
  }

  end(): void {
    const { mesh, edge, fx, n } = this;
    mesh.count = n;
    mesh.visible = n > 0;
    if (edge) {
      edge.count = n;
      edge.visible = n > 0;
    }
    if (n === 0) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, n * 16);
    mesh.instanceMatrix.needsUpdate = true;
    fx.clearUpdateRanges();
    fx.addUpdateRange(0, n * 4);
    fx.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.dispose();
    this.edge?.dispose();
  }
}
