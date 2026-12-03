import type {
  BufferGeometry} from "three";
import {
  BoxGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  type Material,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * A prop made of several parts, each with its own material, drawn as one InstancedMesh per
 * part. Every instance places all parts with the same matrix.
 */
export class Kit {
  readonly meshes: InstancedMesh[];
  private n = 0;

  constructor(parts: readonly (readonly [BufferGeometry, Material])[], capacity: number, shadows = true) {
    this.meshes = parts.map(([g, m]) => {
      const mesh = new InstancedMesh(g, m, capacity);
      mesh.frustumCulled = false;
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      mesh.count = 0;
      return mesh;
    });
  }

  addTo(parent: Object3D): void {
    for (const m of this.meshes) parent.add(m);
  }

  begin(): void {
    this.n = 0;
  }

  add(matrix: Matrix4, color?: Color): void {
    const cap = this.meshes[0]?.instanceMatrix.count ?? 0;
    if (this.n >= cap) return;
    for (const m of this.meshes) {
      m.setMatrixAt(this.n, matrix);
      if (color) m.setColorAt(this.n, color);
    }
    this.n++;
  }

  end(): void {
    for (const m of this.meshes) {
      m.count = this.n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

/** Merge geometries (all made non-indexed, uv kept) into one. */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const prepared = parts.map((g) => {
    const p = g.index ? g.toNonIndexed() : g;
    if (!p.getAttribute("uv")) p.setAttribute("uv", new Float32BufferAttribute(new Float32Array(p.getAttribute("position").count * 2), 2));
    for (const name of Object.keys(p.attributes)) if (name !== "position" && name !== "normal" && name !== "uv" && name !== "color") p.deleteAttribute(name);
    return p;
  });
  const hasColor = prepared.some((p) => p.getAttribute("color"));
  if (hasColor) for (const p of prepared) if (!p.getAttribute("color")) paint(p, 0xffffff);
  const g = mergeGeometries(prepared);
  if (!g) throw new Error("Could not merge geometry");
  return g;
}

/** Give every vertex one colour (multiplied with the material and texture). */
export function paint(g: BufferGeometry, color: number): BufferGeometry {
  const c = new Color(color);
  const count = g.getAttribute("position").count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new Float32BufferAttribute(arr, 3));
  return g;
}

/**
 * A box whose texture coordinates are in world units / `texSize`, so a texture keeps the same
 * real-world scale on every face and every box size.
 */
export function box(w: number, h: number, d: number, texSize = 1, x = 0, y = 0, z = 0): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv");
  // Face order: +x, -x, +y, -y, +z, -z; four vertices each.
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [du, dv] = dims[f] ?? [1, 1];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * du) / texSize, (uv.getY(i) * dv) / texSize);
    }
  }
  g.translate(x, y, z);
  return g;
}

/** Scale a geometry's texture coordinates. */
export function scaleUv(g: BufferGeometry, su: number, sv: number): BufferGeometry {
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}

export const IDENTITY = new Matrix4();
