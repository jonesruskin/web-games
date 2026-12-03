import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  PlaneGeometry,
  Vector3,
  type Material,
} from "three";
import { box, merge, paint, scaleUv } from "./kit";
import type { Materials } from "./materials";
import { fbm, rand } from "./noise2";

export type Parts = (readonly [BufferGeometry, Material])[];

// ---------------------------------------------------------------------------------------------
// Trees

/** Regions of the needle atlas holding a whole twig (u0, v0, u1, v1; v measured upwards). */
const TWIGS: readonly (readonly [number, number, number, number])[] = [
  [0.62, 0.62, 0.97, 0.98],
  [0.31, 0.15, 0.66, 0.58],
  [0.13, 0.62, 0.43, 0.97],
];

/**
 * A fir: a bark trunk ringed with whorls of needle cards that droop outwards and shrink towards
 * the top. Card normals point out and up from the trunk, so the crown shades like a volume.
 */
export function firTree(m: Materials, variant: number): Parts {
  const height = variant === 0 ? 1.55 : 1.2;
  const spread = variant === 0 ? 0.5 : 0.6;
  const trunk = scaleUv(new CylinderGeometry(0.022, 0.06, height, 7, 1), 2, 4);
  trunk.translate(0, height / 2, 0);

  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const whorls = variant === 0 ? 13 : 10;
  const quad = (base: Vector3, dir: Vector3, len: number, width: number, droop: number, twig: number) => {
    const side = new Vector3(-dir.z, 0, dir.x).multiplyScalar(width / 2);
    const tip = base.clone().add(dir.clone().multiplyScalar(len)).add(new Vector3(0, -droop, 0));
    const a = base.clone().sub(side.clone().multiplyScalar(0.35));
    const b = base.clone().add(side.clone().multiplyScalar(0.35));
    const c = tip.clone().add(side);
    const d = tip.clone().sub(side);
    const [u0, v0, u1, v1] = TWIGS[twig % TWIGS.length] ?? [0, 0, 1, 1];
    const n = dir.clone().multiplyScalar(0.55).add(new Vector3(0, 0.85, 0)).normalize();
    for (const [p, uu, vv] of [
      [a, u0, v0],
      [b, u1, v0],
      [c, u1, v1],
      [a, u0, v0],
      [c, u1, v1],
      [d, u0, v1],
    ] as const) {
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      uv.push(uu, vv);
    }
  };
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    const y = 0.28 + t * (height - 0.32);
    const r = spread * Math.pow(1 - t, 0.85) + 0.07;
    const cards = 7 - Math.round(t * 3);
    for (let k = 0; k < cards; k++) {
      const ang = (k / cards) * Math.PI * 2 + w * 0.9 + rand(variant * 100 + w, k) * 0.5;
      const dir = new Vector3(Math.cos(ang), 0, Math.sin(ang));
      quad(new Vector3(0, y, 0), dir, r * (0.85 + rand(w, k + 7) * 0.3), r * 0.9 + 0.08, r * 0.38, w + k);
    }
  }
  // Leader at the top: two crossed upright cards.
  for (const ang of [0, Math.PI / 2]) {
    const dir = new Vector3(Math.cos(ang) * 0.02, 1, Math.sin(ang) * 0.02).normalize();
    quad(new Vector3(0, height - 0.12, 0), dir, 0.28, 0.16, 0, 0);
  }
  const crown = new BufferGeometry();
  crown.setAttribute("position", new Float32BufferAttribute(pos, 3));
  crown.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  crown.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return [
    [trunk, m.bark],
    [crown, m.needles],
  ];
}

/** A cut stump: what a felled tree leaves for a few years. */
export function stump(m: Materials): Parts {
  const g = scaleUv(new CylinderGeometry(0.05, 0.065, 0.07, 8), 1, 0.3);
  g.translate(0, 0.035, 0);
  return [[g, m.wood]];
}

// ---------------------------------------------------------------------------------------------
// Grass and crops

/** A tuft of tapered grass blades, dark at the root and sunlit at the tips. */
export function grassTuft(m: Materials, seed: number, flowers: boolean): Parts {
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const blades = 9;
  for (let k = 0; k < blades; k++) {
    const ang = rand(seed, k) * Math.PI * 2;
    const r = rand(seed, k + 20) * 0.07;
    const bx = Math.cos(ang) * r;
    const bz = Math.sin(ang) * r;
    const h = 0.12 + rand(seed, k + 40) * 0.13;
    const lean = new Vector3(Math.cos(ang), 0, Math.sin(ang)).multiplyScalar(0.04 + rand(seed, k + 60) * 0.05);
    const w = 0.012;
    const face = ang + Math.PI / 2;
    const sx = Math.cos(face) * w;
    const sz = Math.sin(face) * w;
    const rows = [0, 0.5, 1];
    const pts = rows.map((t) => ({ t, x: bx + lean.x * t * t, y: h * t, z: bz + lean.z * t * t, s: 1 - t }));
    const base = [0.09, 0.2, 0.05];
    const tip = [0.42 + rand(seed, k) * 0.15, 0.58, 0.18];
    for (let s = 0; s < rows.length - 1; s++) {
      const p = pts[s];
      const q = pts[s + 1];
      if (!p || !q) continue;
      const verts = [
        [p.x - sx * p.s, p.y, p.z - sz * p.s, p.t],
        [p.x + sx * p.s, p.y, p.z + sz * p.s, p.t],
        [q.x + sx * q.s, q.y, q.z + sz * q.s, q.t],
        [p.x - sx * p.s, p.y, p.z - sz * p.s, p.t],
        [q.x + sx * q.s, q.y, q.z + sz * q.s, q.t],
        [q.x - sx * q.s, q.y, q.z - sz * q.s, q.t],
      ];
      for (const [x, y, z, t] of verts) {
        pos.push(x ?? 0, y ?? 0, z ?? 0);
        const tt = t ?? 0;
        col.push((base[0] ?? 0) + ((tip[0] ?? 0) - (base[0] ?? 0)) * tt, (base[1] ?? 0) + ((tip[1] ?? 0) - (base[1] ?? 0)) * tt, (base[2] ?? 0) + ((tip[2] ?? 0) - (base[2] ?? 0)) * tt);
        nor.push(0, 1, 0);
      }
    }
  }
  if (flowers) {
    const colors = [
      [0.95, 0.93, 0.85],
      [0.98, 0.82, 0.25],
      [0.7, 0.55, 0.9],
    ];
    for (let k = 0; k < 4; k++) {
      const c = colors[k % colors.length] ?? [1, 1, 1];
      const x = (rand(seed, k + 80) - 0.5) * 0.14;
      const z = (rand(seed, k + 90) - 0.5) * 0.14;
      const y = 0.2 + rand(seed, k + 95) * 0.06;
      const s = 0.022;
      const verts = [
        [x - s, y, z - s],
        [x + s, y, z - s],
        [x + s, y, z + s],
        [x - s, y, z - s],
        [x + s, y, z + s],
        [x - s, y, z + s],
      ];
      for (const [vx, vy, vz] of verts) {
        pos.push(vx ?? 0, vy ?? 0, vz ?? 0);
        col.push(c[0] ?? 1, c[1] ?? 1, c[2] ?? 1);
        nor.push(0, 1, 0);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  return [[g, m.grass]];
}

/** A clump of ripe wheat: thin stalks with heavy golden ears. */
export function wheatClump(m: Materials, seed: number): Parts {
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const push = (x: number, y: number, z: number, c: readonly number[]) => {
    pos.push(x, y, z);
    col.push(c[0] ?? 1, c[1] ?? 1, c[2] ?? 1);
    nor.push(0, 1, 0);
  };
  for (let k = 0; k < 6; k++) {
    const x = (rand(seed, k) - 0.5) * 0.08;
    const z = (rand(seed, k + 10) - 0.5) * 0.08;
    const h = 0.2 + rand(seed, k + 20) * 0.06;
    const lx = (rand(seed, k + 30) - 0.5) * 0.04;
    const w = 0.006;
    const stalk = [0.24, 0.18, 0.04];
    const ear = [0.46, 0.27, 0.04];
    // Stalk.
    push(x - w, 0, z, stalk);
    push(x + w, 0, z, stalk);
    push(x + lx + w, h * 0.75, z, stalk);
    push(x - w, 0, z, stalk);
    push(x + lx + w, h * 0.75, z, stalk);
    push(x + lx - w, h * 0.75, z, stalk);
    // Ear: a fat card at the top, twice (crossed) so it reads from every side.
    for (const [ex, ez] of [
      [0.016, 0],
      [0, 0.016],
    ] as const) {
      const bx = x + lx;
      push(bx - ex, h * 0.72, z - ez, ear);
      push(bx + ex, h * 0.72, z + ez, ear);
      push(bx + ex * 0.6 + lx * 0.3, h, z + ez * 0.6, ear);
      push(bx - ex, h * 0.72, z - ez, ear);
      push(bx + ex * 0.6 + lx * 0.3, h, z + ez * 0.6, ear);
      push(bx - ex * 0.6 + lx * 0.3, h, z - ez * 0.6, ear);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  return [[g, m.wheat]];
}

// ---------------------------------------------------------------------------------------------
// Buildings

/** A pitched roof: two sloping slabs meeting at the ridge, plus gable triangles for the walls. */
function gable(w: number, d: number, wallH: number, pitch: number, overhang: number, thick: number, texSize: number) {
  const rise = (d / 2) * Math.tan(pitch);
  const slope = Math.hypot(d / 2, rise) + overhang;
  const slabs: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const g = box(w + overhang * 2, thick, slope, texSize);
    g.translate(0, 0, (s * slope) / 2);
    g.applyMatrix4(new Matrix4().makeRotationX(s * pitch));
    g.translate(0, wallH + rise + thick * 0.5, 0);
    slabs.push(g);
  }
  const tri = new BufferGeometry();
  const hw = w / 2 - 0.002;
  const y0 = wallH;
  const y1 = wallH + rise;
  const hd = d / 2;
  const v = [hw, y0, -hd, hw, y0, hd, hw, y1, 0, -hw, y0, hd, -hw, y0, -hd, -hw, y1, 0];
  tri.setAttribute("position", new Float32BufferAttribute(v, 3));
  tri.setAttribute("uv", new Float32BufferAttribute([0, 0, d / texSize, 0, d / texSize / 2, rise / texSize, 0, 0, d / texSize, 0, d / texSize / 2, rise / texSize], 2));
  tri.computeVertexNormals();
  return { slabs, tri, rise };
}

/** Windows: dark glass panes with a little frame, on both long walls and one end. */
function windows(w: number, d: number, y: number, m: Materials) {
  const glass: BufferGeometry[] = [];
  const frames: BufferGeometry[] = [];
  const s = 0.085;
  for (const zs of [-1, 1]) {
    for (const xo of [-w * 0.27, w * 0.27]) {
      glass.push(box(s, s, 0.01, 1, xo, y, zs * (d / 2 + 0.004)));
      frames.push(box(s + 0.02, 0.015, 0.02, 0.3, xo, y - s / 2 - 0.006, zs * (d / 2 + 0.008)));
    }
  }
  glass.push(box(0.01, s, s, 1, w / 2 + 0.004, y, 0));
  return [
    [merge(glass), m.glass],
    [merge(frames), m.darkWood],
  ] as const;
}

/**
 * A timber-framed cottage: stone footing, plastered walls with dark beams at the corners,
 * a plank door, glass windows, a stone chimney and a clay-tile or thatched roof.
 */
export function cottage(m: Materials, thatched: boolean): Parts {
  const w = 0.6;
  const d = 0.44;
  const h = 0.34;
  const walls = box(w, h, d, 0.6, 0, h / 2 + 0.06, 0);
  const roof = gable(w, d, h + 0.06, 0.72, 0.07, thatched ? 0.07 : 0.035, thatched ? 0.5 : 0.35);
  const footing = box(w + 0.04, 0.07, d + 0.04, 0.4, 0, 0.035, 0);
  const chimney = box(0.09, 0.36, 0.09, 0.3, w * 0.28, h + 0.06 + roof.rise * 0.6 + 0.08, -d * 0.12);
  const beams: BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) beams.push(box(0.03, h, 0.03, 0.3, sx * (w / 2 - 0.005), h / 2 + 0.06, sz * (d / 2 - 0.005)));
  beams.push(box(w + 0.01, 0.025, 0.02, 0.3, 0, h + 0.05, d / 2 + 0.002));
  beams.push(box(w + 0.01, 0.025, 0.02, 0.3, 0, h + 0.05, -d / 2 - 0.002));
  beams.push(box(0.11, 0.19, 0.02, 0.2, -w * 0.05, 0.06 + 0.095, d / 2 + 0.006));
  const [glass, frames] = windows(w, d, 0.06 + h * 0.6, m);
  return [
    [merge([walls, roof.tri]), m.plaster],
    [merge(roof.slabs), thatched ? m.thatch : m.roof],
    [merge([footing, chimney]), m.stone],
    [merge([...beams, frames[0]]), m.darkWood],
    glass,
  ];
}

/** The bakery: a long stone ground floor, plaster above, a big oven chimney. */
export function bakery(m: Materials): Parts {
  const w = 0.82;
  const d = 0.52;
  const lower = box(w, 0.2, d, 0.5, 0, 0.1, 0);
  const upper = box(w, 0.2, d, 0.6, 0, 0.3, 0);
  const roof = gable(w, d, 0.4, 0.65, 0.08, 0.04, 0.35);
  const chimney = box(0.14, 0.5, 0.14, 0.3, -w * 0.32, 0.4 + roof.rise * 0.5 + 0.12, 0);
  const beams: BufferGeometry[] = [box(w + 0.01, 0.03, 0.02, 0.3, 0, 0.2, d / 2 + 0.003), box(0.16, 0.18, 0.02, 0.2, w * 0.18, 0.09, d / 2 + 0.006)];
  const [glass, frames] = windows(w, d, 0.3, m);
  return [
    [merge([upper, roof.tri]), m.plaster],
    [merge(roof.slabs), m.roof],
    [merge([lower, chimney]), m.stone],
    [merge([...beams, frames[0]]), m.darkWood],
    glass,
  ];
}

/** The mill tower: tapered stone, a wooden cap and a door. The sails are separate (they turn). */
export function millTower(m: Materials): Parts {
  const tower = scaleUv(new CylinderGeometry(0.2, 0.29, 0.95, 14, 1), 3, 2.2);
  tower.translate(0, 0.475, 0);
  const cap = scaleUv(new CylinderGeometry(0.0, 0.25, 0.32, 14, 1), 2, 1);
  cap.translate(0, 1.11, 0);
  const door = box(0.12, 0.2, 0.03, 0.2, 0, 0.1, 0.26);
  return [
    [tower, m.plaster],
    [merge([cap, door]), m.darkWood],
  ];
}

/** Four lattice sails around a hub, in the XY plane, turning about +Z. */
export function millSails(m: Materials): Parts {
  const wood: BufferGeometry[] = [box(0.08, 0.08, 0.1, 0.2)];
  const cloth: BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const rot = new Matrix4().makeRotationZ((k * Math.PI) / 2);
    const spar = box(0.025, 0.62, 0.025, 0.3, 0, 0.33, 0);
    const rail = box(0.012, 0.5, 0.012, 0.3, 0.11, 0.38, 0);
    const parts = [spar, rail];
    for (let r = 0; r < 6; r++) parts.push(box(0.12, 0.01, 0.012, 0.3, 0.055, 0.16 + r * 0.08, 0));
    for (const g of parts) wood.push(g.applyMatrix4(rot));
    const sail = new PlaneGeometry(0.1, 0.46);
    sail.translate(0.055, 0.38, -0.008);
    cloth.push(sail.applyMatrix4(rot));
  }
  return [
    [merge(wood), m.darkWood],
    [merge(cloth), m.cloth],
  ];
}

/** A plank pier on posts, running out along +Z, with a moored rowboat. Built at water level. */
export function pier(m: Materials): Parts {
  const deck: BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) deck.push(box(0.32, 0.025, 0.11, 0.3, 0, 0.14, 0.1 + k * 0.125));
  const posts: BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const p = scaleUv(new CylinderGeometry(0.022, 0.025, 0.9, 6), 1, 2);
      p.translate(sx * 0.15, -0.3, 0.15 + k * 0.33);
      posts.push(p);
    }
  }
  // Rowboat: a box hull pinched at bow and stern.
  const hull = box(0.2, 0.08, 0.5, 0.25);
  const hp = hull.getAttribute("position");
  for (let i = 0; i < hp.count; i++) {
    const z = hp.getZ(i);
    const pinch = 1 - Math.pow(Math.abs(z) / 0.25, 2) * 0.85;
    hp.setX(i, hp.getX(i) * pinch * (hp.getY(i) < 0 ? 0.7 : 1));
  }
  hull.computeVertexNormals();
  hull.translate(0.34, 0.03, 0.75);
  const seat = box(0.16, 0.015, 0.05, 0.2, 0.34, 0.07, 0.75);
  return [
    [merge([...deck, seat]), m.wood],
    [merge([...posts, hull]), m.darkWood],
  ];
}

/** What a flood or a hard winter leaves: broken walls, a fallen beam, rubble. */
export function ruin(m: Materials): Parts {
  const stones: BufferGeometry[] = [
    box(0.5, 0.16, 0.06, 0.4, 0, 0.08, -0.18),
    box(0.06, 0.1, 0.36, 0.4, -0.24, 0.05, 0),
    box(0.2, 0.22, 0.06, 0.4, 0.15, 0.11, -0.18),
  ];
  for (let k = 0; k < 6; k++) stones.push(box(0.06, 0.05, 0.07, 0.3, (rand(k, 1) - 0.5) * 0.5, 0.025, (rand(k, 2) - 0.5) * 0.4));
  const beam = box(0.5, 0.035, 0.035, 0.3).applyMatrix4(new Matrix4().makeRotationY(0.6).multiply(new Matrix4().makeRotationZ(0.25)));
  beam.translate(0.04, 0.07, 0.05);
  return [
    [merge(stones), m.stone],
    [beam, m.darkWood],
  ];
}

/** A beaver dam: logs and sticks heaped across the river (along X). */
export function dam(m: Materials): Parts {
  const logs: BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) {
    const len = 0.9 + rand(k, 3) * 0.5;
    const g = scaleUv(new CylinderGeometry(0.035, 0.04, len, 6), 1, 3);
    g.applyMatrix4(new Matrix4().makeRotationZ(Math.PI / 2 + (rand(k, 4) - 0.5) * 0.4).premultiply(new Matrix4().makeRotationY((rand(k, 5) - 0.5) * 0.5)));
    g.translate((rand(k, 6) - 0.5) * 0.2, 0.04 + (k % 3) * 0.05, (rand(k, 7) - 0.5) * 0.18);
    logs.push(g);
  }
  return [[merge(logs), m.bark]];
}

/** A weathered, mossy boulder: a noisy icosphere. */
export function boulder(m: Materials, seed: number, radius = 0.36): Parts {
  const g = new IcosahedronGeometry(radius, 3);
  const p = g.getAttribute("position");
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = new Vector3(p.getX(i), p.getY(i), p.getZ(i));
    const n = v.clone().normalize();
    const k = 1 + fbm(n.x * 2.2 + seed, n.z * 2.2 + n.y * 1.7, 4, seed) * 0.35;
    v.copy(n).multiplyScalar(radius * k);
    v.y *= 0.72;
    p.setXYZ(i, v.x, v.y, v.z);
    const moss = Math.max(0, n.y - 0.35) * 1.4;
    colors.set([1 - moss * 0.45, 1 - moss * 0.12, 1 - moss * 0.6], i * 3);
  }
  g.computeVertexNormals();
  g.translate(0, radius * 0.45, 0);
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  // Planar texture coordinates from the side, so the rock texture wraps without seams showing much.
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 1.6 + p.getZ(i) * 0.7, p.getY(i) * 1.6 + p.getZ(i) * 0.5);
  const mat = m.rock.clone();
  mat.vertexColors = true;
  return [[g, mat]];
}

// ---------------------------------------------------------------------------------------------
// R1 village

/** A small plank shed with a lean-to roof: the base of every workplace. */
function shed(m: Materials, w: number, d: number, h: number): Parts {
  const walls = box(w, h, d, 0.4, 0, h / 2 + 0.04, 0);
  const footing = box(w + 0.03, 0.05, d + 0.03, 0.4, 0, 0.025, 0);
  const roof = box(w + 0.1, 0.03, d + 0.12, 0.35);
  roof.applyMatrix4(new Matrix4().makeRotationX(0.32));
  roof.translate(0, h + 0.1, 0);
  const door = box(0.1, 0.17, 0.02, 0.2, 0, 0.125, d / 2 + 0.006);
  return [
    [walls, m.wood],
    [merge([roof, door]), m.darkWood],
    [footing, m.stone],
  ];
}

function logPile(n: number, x: number, z: number): BufferGeometry[] {
  const logs: BufferGeometry[] = [];
  let k = 0;
  for (let row = 0; k < n; row++) {
    for (let c = 0; c < 3 - row && k < n; c++, k++) {
      const g = scaleUv(new CylinderGeometry(0.035, 0.035, 0.32, 7), 1, 2);
      g.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2));
      g.translate(x + (c - (2 - row) / 2) * 0.072, 0.035 + row * 0.062, z);
      logs.push(g);
    }
  }
  return logs;
}

/** Woodcutter's hut: a shed, a log pile and a chopping block. */
export function woodcutterHut(m: Materials): Parts {
  const base = shed(m, 0.4, 0.3, 0.26);
  const block = scaleUv(new CylinderGeometry(0.06, 0.07, 0.1, 9), 1, 0.4);
  block.translate(-0.3, 0.05, 0.2);
  return [...base, [merge([...logPile(6, 0.33, 0.05), block]), m.bark]];
}

/** Forester's lodge: a shed with a fenced nursery bed (the saplings are drawn as trees). */
export function foresterLodge(m: Materials): Parts {
  const base = shed(m, 0.36, 0.28, 0.24);
  const fence: BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) fence.push(box(0.02, 0.1, 0.02, 0.2, -0.05 + k * 0.1, 0.05, 0.36));
  fence.push(box(0.44, 0.015, 0.015, 0.2, 0.15, 0.08, 0.36));
  const bed = box(0.4, 0.02, 0.18, 0.3, 0.15, 0.01, 0.25);
  return [...base, [merge(fence), m.darkWood], [bed, m.earth]];
}

/** Fisher's hut: a shed, a drying rack and a rowboat pulled up on the shore. */
export function fisherHut(m: Materials): Parts {
  const base = shed(m, 0.36, 0.3, 0.24);
  const rack: BufferGeometry[] = [box(0.02, 0.2, 0.02, 0.2, 0.3, 0.1, -0.12), box(0.02, 0.2, 0.02, 0.2, 0.3, 0.1, 0.12), box(0.02, 0.02, 0.28, 0.2, 0.3, 0.2, 0)];
  const hull = box(0.16, 0.07, 0.42, 0.25);
  const hp = hull.getAttribute("position");
  for (let i = 0; i < hp.count; i++) {
    const z = hp.getZ(i);
    hp.setX(i, hp.getX(i) * (1 - Math.pow(Math.abs(z) / 0.21, 2) * 0.85) * (hp.getY(i) < 0 ? 0.7 : 1));
  }
  hull.computeVertexNormals();
  hull.applyMatrix4(new Matrix4().makeRotationY(0.5));
  hull.translate(-0.25, 0.04, 0.32);
  const net = box(0.005, 0.12, 0.24, 0.2, 0.3, 0.13, 0);
  return [...base, [merge([...rack, hull]), m.darkWood], [net, m.cloth]];
}

/** Storehouse: a long barn on a stone base with wide doors. */
export function storehouse(m: Materials): Parts {
  const w = 0.78;
  const d = 0.48;
  const walls = box(w, 0.32, d, 0.5, 0, 0.22, 0);
  const base = box(w + 0.04, 0.06, d + 0.04, 0.4, 0, 0.03, 0);
  const roof = gable(w, d, 0.38, 0.6, 0.06, 0.04, 0.35);
  const doors = box(0.22, 0.24, 0.02, 0.2, 0, 0.18, d / 2 + 0.006);
  return [
    [merge([walls, roof.tri]), m.wood],
    [merge(roof.slabs), m.roof],
    [base, m.stone],
    [doors, m.darkWood],
  ];
}

/** Levee: a stone-faced earth bank along the river (runs along X). */
export function levee(m: Materials): Parts {
  const bank = box(1.5, 0.16, 0.34, 0.6, 0, 0.08, 0);
  const bp = bank.getAttribute("position");
  for (let i = 0; i < bp.count; i++) if (bp.getY(i) > 0.1) bp.setZ(i, bp.getZ(i) * 0.45);
  bank.computeVertexNormals();
  const stones: BufferGeometry[] = [];
  for (let k = 0; k < 10; k++) stones.push(box(0.13, 0.07, 0.05, 0.3, -0.68 + k * 0.15, 0.05, 0.16));
  return [
    [bank, m.earth],
    [merge(stones), m.stone],
  ];
}

/** Quarry: cut blocks stacked by a shear-legs crane on the rock. */
export function quarry(m: Materials): Parts {
  const blocks: BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) blocks.push(box(0.13, 0.09, 0.1, 0.3, -0.2 + (k % 3) * 0.15, 0.045 + Math.floor(k / 3) * 0.09, 0.2));
  const legs: BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const leg = box(0.025, 0.6, 0.025, 0.3, 0, 0.3, 0);
    leg.applyMatrix4(new Matrix4().makeRotationZ(sx * 0.25));
    leg.translate(0.15 + sx * 0.08, 0, -0.1);
    legs.push(leg);
  }
  legs.push(box(0.02, 0.2, 0.005, 0.2, 0.15, 0.4, -0.1));
  return [
    [merge(blocks), m.stone],
    [merge(legs), m.darkWood],
  ];
}

/** Well: a round stone wall, two posts and a little roof. */
export function well(m: Materials): Parts {
  const wall = scaleUv(new CylinderGeometry(0.14, 0.15, 0.16, 14, 1, true), 2, 0.6);
  wall.translate(0, 0.08, 0);
  const posts = [box(0.025, 0.36, 0.025, 0.2, -0.13, 0.18, 0), box(0.025, 0.36, 0.025, 0.2, 0.13, 0.18, 0), box(0.3, 0.02, 0.02, 0.2, 0, 0.3, 0)];
  const roof = gable(0.26, 0.24, 0.34, 0.7, 0.03, 0.02, 0.3);
  return [
    [wall, m.stone],
    [merge(posts), m.darkWood],
    [merge(roof.slabs), m.roof],
  ];
}

/** Scaffolding round a building site: four poles and two rings of rails. */
export function scaffold(m: Materials): Parts {
  const parts: BufferGeometry[] = [];
  const r = 0.36;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box(0.022, 0.7, 0.022, 0.3, sx * r, 0.35, sz * r * 0.8));
  for (const y of [0.25, 0.55]) {
    parts.push(box(r * 2, 0.018, 0.018, 0.3, 0, y, r * 0.8), box(r * 2, 0.018, 0.018, 0.3, 0, y, -r * 0.8));
    parts.push(box(0.018, 0.018, r * 1.6, 0.3, r, y, 0), box(0.018, 0.018, r * 1.6, 0.3, -r, y, 0));
  }
  return [[merge(parts), m.wood]];
}

/** A villager's body: a smock (tinted per family) with legs; the head is separate (skin). */
export function villagerBody(m: Materials): Parts {
  const smock = new CylinderGeometry(0.035, 0.055, 0.12, 8);
  smock.translate(0, 0.11, 0);
  const legs = [box(0.022, 0.06, 0.022, 0.2, -0.016, 0.03, 0), box(0.022, 0.06, 0.022, 0.2, 0.016, 0.03, 0)];
  return [
    [smock, m.tinted],
    [merge(legs), m.darkWood],
  ];
}

export function villagerHead(m: Materials): Parts {
  const head = new IcosahedronGeometry(0.032, 1);
  head.translate(0, 0.205, 0);
  const hat = new CylinderGeometry(0.02, 0.05, 0.025, 10);
  hat.translate(0, 0.235, 0);
  return [
    [head, m.skin],
    [hat, m.thatch],
  ];
}

/** What villagers carry: a log on the shoulder, a sack, or a stone block. */
export function carriedLog(m: Materials): Parts {
  const g = scaleUv(new CylinderGeometry(0.022, 0.022, 0.2, 6), 1, 1.5);
  g.applyMatrix4(new Matrix4().makeRotationZ(Math.PI / 2 - 0.3));
  g.translate(0, 0.19, -0.03);
  return [[g, m.bark]];
}

export function carriedSack(m: Materials): Parts {
  const g = new IcosahedronGeometry(0.04, 1);
  g.scale(1, 1.2, 0.9);
  g.translate(0, 0.17, -0.05);
  return [[g, m.cloth]];
}

export function carriedStone(m: Materials): Parts {
  return [[box(0.06, 0.045, 0.05, 0.2, 0, 0.17, -0.05), m.stone]];
}

export { paint };

// ---------------------------------------------------------------------------------------------
// Town and City (R2)

/** A townhouse: two storeys, stone below and plaster above, a steep tiled roof and two chimneys. */
export function townhouse(m: Materials): Parts {
  const w = 0.62;
  const d = 0.46;
  const lower = box(w, 0.26, d, 0.5, 0, 0.13 + 0.04, 0);
  const upper = box(w + 0.03, 0.26, d + 0.03, 0.6, 0, 0.43, 0);
  const roof = gable(w + 0.03, d + 0.03, 0.56, 0.8, 0.06, 0.035, 0.35);
  const chimneys = [box(0.08, 0.4, 0.08, 0.3, w * 0.32, 0.56 + roof.rise * 0.6 + 0.08, 0), box(0.08, 0.4, 0.08, 0.3, -w * 0.32, 0.56 + roof.rise * 0.6 + 0.08, 0)];
  const beams: BufferGeometry[] = [box(w + 0.05, 0.03, 0.02, 0.3, 0, 0.3, d / 2 + 0.018), box(0.11, 0.19, 0.02, 0.2, 0, 0.135, d / 2 + 0.006)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) beams.push(box(0.03, 0.26, 0.03, 0.3, sx * (w / 2 + 0.01), 0.43, sz * (d / 2 + 0.01)));
  const [glassLow, framesLow] = windows(w, d, 0.18, m);
  const [glassUp, framesUp] = windows(w + 0.03, d + 0.03, 0.45, m);
  return [
    [merge([upper, roof.tri]), m.plaster],
    [merge(roof.slabs), m.roof],
    [merge([lower, ...chimneys]), m.stone],
    [merge([...beams, framesLow[0], framesUp[0]]), m.darkWood],
    [merge([glassLow[0], glassUp[0]]), m.glass],
  ];
}

/** Workshop: a stone smithy with a forge chimney, an anvil and a stack of bar stock. */
export function workshop(m: Materials): Parts {
  const w = 0.7;
  const d = 0.48;
  const walls = box(w, 0.3, d, 0.5, 0, 0.19, 0);
  const roof = gable(w, d, 0.34, 0.5, 0.07, 0.035, 0.35);
  const chimney = box(0.15, 0.6, 0.15, 0.3, w * 0.36, 0.42, -d * 0.2);
  const anvil = [box(0.1, 0.05, 0.05, 0.2, -0.22, 0.13, d / 2 + 0.16), box(0.05, 0.1, 0.04, 0.2, -0.22, 0.05, d / 2 + 0.16)];
  const bars: BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) bars.push(box(0.26, 0.022, 0.022, 0.2, 0.15, 0.015 + (k % 2) * 0.024, d / 2 + 0.12 + Math.floor(k / 2) * 0.03));
  const doors = box(0.18, 0.22, 0.02, 0.2, -0.05, 0.15, d / 2 + 0.006);
  return [
    [merge([walls, roof.tri, chimney]), m.stone],
    [merge(roof.slabs), m.roof],
    [merge([doors]), m.darkWood],
    [merge([...anvil, ...bars]), m.brass],
  ];
}

/** Market: a ring of stalls under striped awnings round crates of goods. */
export function market(m: Materials): Parts {
  const posts: BufferGeometry[] = [];
  const awnings: BufferGeometry[] = [];
  const crates: BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const cx = Math.cos(a) * 0.3;
    const cz = Math.sin(a) * 0.3;
    for (const [ox, oz] of [
      [-0.1, -0.08],
      [0.1, -0.08],
      [-0.1, 0.08],
      [0.1, 0.08],
    ] as const) {
      posts.push(box(0.015, 0.26, 0.015, 0.2, cx + ox, 0.13, cz + oz));
    }
    const aw = box(0.26, 0.012, 0.22, 0.3);
    aw.applyMatrix4(new Matrix4().makeRotationX(0.18));
    aw.translate(cx, 0.27, cz);
    awnings.push(aw);
    crates.push(box(0.16, 0.06, 0.1, 0.2, cx, 0.09, cz));
  }
  crates.push(box(0.1, 0.1, 0.1, 0.2, 0, 0.05, 0), box(0.08, 0.08, 0.08, 0.2, 0.06, 0.14, 0.02));
  return [
    [merge(posts), m.darkWood],
    [merge(awnings), m.cloth],
    [merge(crates), m.wood],
  ];
}

/** School: a long hall with tall windows and a bell turret. */
export function school(m: Materials): Parts {
  const w = 0.86;
  const d = 0.5;
  const walls = box(w, 0.36, d, 0.6, 0, 0.22, 0);
  const base = box(w + 0.04, 0.05, d + 0.04, 0.4, 0, 0.025, 0);
  const roof = gable(w, d, 0.4, 0.6, 0.06, 0.035, 0.35);
  const turret = box(0.14, 0.18, 0.14, 0.3, 0, 0.4 + roof.rise + 0.06, 0);
  const spire = scaleUv(new CylinderGeometry(0, 0.12, 0.2, 4), 1, 1);
  spire.rotateY(Math.PI / 4);
  spire.translate(0, 0.4 + roof.rise + 0.25, 0);
  const bell = scaleUv(new CylinderGeometry(0.03, 0.05, 0.06, 10), 1, 1);
  bell.translate(0, 0.4 + roof.rise + 0.05, 0);
  const tall: BufferGeometry[] = [];
  for (const zs of [-1, 1]) for (let k = -1; k <= 1; k++) tall.push(box(0.09, 0.18, 0.01, 1, k * 0.25, 0.24, zs * (d / 2 + 0.004)));
  const door = box(0.12, 0.2, 0.02, 0.2, w / 2 + 0.006, 0.14, 0);
  door.rotateY(0);
  return [
    [merge([walls, roof.tri, turret]), m.plaster],
    [merge([...roof.slabs, spire]), m.roof],
    [base, m.stone],
    [merge(tall), m.glass],
    [merge([door]), m.darkWood],
    [bell, m.brass],
  ];
}

/** Harbour: a long stone quay with bollards, a cargo crane and a moored sailing boat. */
export function harbour(m: Materials): Parts {
  const quay = box(0.5, 0.12, 1.3, 0.5, 0, 0.02, -0.55);
  const bollards: BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const b = scaleUv(new CylinderGeometry(0.025, 0.03, 0.08, 8), 1, 1);
    b.translate(0.21, 0.12, -0.05 - k * 0.32);
    bollards.push(b);
  }
  const mast = box(0.03, 0.5, 0.03, 0.3, 0, 0.3, 0);
  const jib = box(0.4, 0.025, 0.025, 0.3, 0.16, 0.52, 0);
  const crane = [mast, jib, box(0.005, 0.2, 0.005, 0.2, 0.33, 0.42, 0)];
  crane.forEach((g) => g.translate(-0.15, 0, -0.2));
  const hull = box(0.22, 0.1, 0.62, 0.25);
  const hp = hull.getAttribute("position");
  for (let i = 0; i < hp.count; i++) {
    const z = hp.getZ(i);
    hp.setX(i, hp.getX(i) * (1 - Math.pow(Math.abs(z) / 0.31, 2) * 0.85) * (hp.getY(i) < 0 ? 0.7 : 1));
  }
  hull.computeVertexNormals();
  hull.translate(-0.42, 0.0, -0.7);
  const boatMast = box(0.02, 0.6, 0.02, 0.3, -0.42, 0.33, -0.7);
  const sail = box(0.005, 0.42, 0.26, 0.3, -0.42, 0.36, -0.62);
  return [
    [quay, m.stone],
    [merge([...bollards, ...crane, hull, boatMast]), m.darkWood],
    [sail, m.cloth],
  ];
}

/** Sea wall: a curved breakwater of big stone blocks facing the waves. */
export function seawall(m: Materials): Parts {
  const blocks: BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) {
    const a = -0.9 + k * 0.225;
    const x = Math.sin(a) * 0.6;
    const z = -Math.cos(a) * 0.35 - 0.1;
    const b = box(0.16, 0.2 + (k % 2) * 0.03, 0.14, 0.3);
    b.rotateY(-a);
    b.translate(x, 0.1, z);
    blocks.push(b);
  }
  const cap = box(1.1, 0.04, 0.12, 0.4, 0, 0.23, -0.42);
  const cp = cap.getAttribute("position");
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i);
    cp.setZ(i, cp.getZ(i) + 0.35 - Math.cos(Math.asin(Math.max(-1, Math.min(1, x / 0.62)))) * 0.35);
  }
  cap.computeVertexNormals();
  return [[merge([...blocks, cap]), m.stone]];
}

/** Lighthouse: a tall white tower with red bands, a gallery and a glowing lamp room. */
export function lighthouse(m: Materials): Parts {
  const tower = scaleUv(new CylinderGeometry(0.12, 0.2, 1.5, 16, 1), 3, 4);
  tower.translate(0, 0.75, 0);
  const bands: BufferGeometry[] = [];
  for (const y of [0.35, 0.85]) {
    const b = new CylinderGeometry(0.2 - (y / 1.5) * 0.08 + 0.004, 0.2 - ((y - 0.18) / 1.5) * 0.08 + 0.004, 0.18, 16, 1, true);
    b.translate(0, y, 0);
    bands.push(b);
  }
  const gallery = scaleUv(new CylinderGeometry(0.18, 0.18, 0.03, 16), 1, 1);
  gallery.translate(0, 1.52, 0);
  const lampRoom = new CylinderGeometry(0.1, 0.1, 0.16, 12);
  lampRoom.translate(0, 1.62, 0);
  const cap = new CylinderGeometry(0, 0.13, 0.14, 12);
  cap.translate(0, 1.77, 0);
  const base = box(0.5, 0.08, 0.5, 0.4, 0, 0.04, 0);
  return [
    [tower, m.plaster],
    [merge(bands.map((b) => paint(b, 0xb8352a))), m.tinted],
    [merge([gallery, cap]), m.darkWood],
    [lampRoom, m.lamp],
    [base, m.stone],
  ];
}

/** Clock tower: a square stone tower with clock faces on four sides and a copper spire. */
export function clocktower(m: Materials): Parts {
  const tower = box(0.32, 1.25, 0.32, 0.5, 0, 0.625, 0);
  const belfry = box(0.36, 0.08, 0.36, 0.4, 0, 1.29, 0);
  const spire = scaleUv(new CylinderGeometry(0, 0.26, 0.5, 4), 1, 1);
  spire.rotateY(Math.PI / 4);
  spire.translate(0, 1.58, 0);
  const faces: BufferGeometry[] = [];
  const hands: BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const rot = new Matrix4().makeRotationY((k * Math.PI) / 2);
    const f = new CylinderGeometry(0.11, 0.11, 0.01, 20);
    f.rotateX(Math.PI / 2);
    f.translate(0, 1.05, 0.165);
    f.applyMatrix4(rot);
    faces.push(f);
    const h1 = box(0.012, 0.08, 0.008, 0.2, 0, 1.085, 0.172);
    const h2 = box(0.06, 0.012, 0.008, 0.2, 0.025, 1.05, 0.172);
    h1.applyMatrix4(rot);
    h2.applyMatrix4(rot);
    hands.push(h1, h2);
  }
  const door = box(0.12, 0.22, 0.02, 0.2, 0, 0.11, 0.166);
  return [
    [merge([tower, belfry]), m.stone],
    [spire, m.roof],
    [merge(faces), m.clockFace],
    [merge([...hands]), m.brass],
    [door, m.darkWood],
  ];
}

/**
 * The Great Orrery (the wonder): a stepped stone plinth carrying brass rings and planets round a
 * glowing sun, a clock of the heavens for a village that learned to steer time.
 */
export function wonder(m: Materials): Parts {
  const steps: BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const g = scaleUv(new CylinderGeometry(0.62 - k * 0.12, 0.66 - k * 0.12, 0.1, 24), 3, 0.4);
    g.translate(0, 0.05 + k * 0.1, 0);
    steps.push(g);
  }
  const pillar = scaleUv(new CylinderGeometry(0.06, 0.08, 0.7, 12), 1, 2);
  pillar.translate(0, 0.65, 0);
  const brass: BufferGeometry[] = [];
  const rings = [0.3, 0.44, 0.56];
  rings.forEach((r, k) => {
    const ring = new CylinderGeometry(r, r, 0.018, 40, 1, true);
    ring.rotateX(0.35 * (k - 1));
    ring.rotateZ(0.25 * k);
    ring.translate(0, 1.05, 0);
    brass.push(ring);
    const planet = new IcosahedronGeometry(0.045 + k * 0.012, 1);
    const a = k * 2.1 + 0.5;
    planet.translate(Math.cos(a) * r, 1.05 + Math.sin(a) * r * 0.3 * (k - 1), Math.sin(a) * r);
    brass.push(planet);
  });
  const arms: BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const arm = box(0.02, 0.02, 0.6, 0.2, 0, 1.0, 0);
    arm.rotateY((k * Math.PI) / 4);
    arms.push(arm);
  }
  const sun = new IcosahedronGeometry(0.11, 2);
  sun.translate(0, 1.05, 0);
  return [
    [merge([...steps, pillar]), m.stone],
    [merge([...brass, ...arms]), m.brass],
    [sun, m.lamp],
  ];
}

/** Flames for a burning building: a few tongues of fire (scaled and flickered per frame). */
export function flames(m: Materials): Parts {
  const tongues: BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const h = 0.35 + rand(k, 77) * 0.3;
    const g = new CylinderGeometry(0, 0.08 + rand(k, 78) * 0.05, h, 7, 1, true);
    const a = (k / 5) * Math.PI * 2;
    g.translate(Math.cos(a) * 0.14, h / 2 + 0.2, Math.sin(a) * 0.12);
    tongues.push(g);
  }
  const core = new CylinderGeometry(0, 0.16, 0.7, 9, 1, true);
  core.translate(0, 0.45, 0);
  tongues.push(core);
  return [[merge(tongues), m.flame]];
}

/** A small marker over a selected villager: a downward-pointing gold diamond. */
export function marker(m: Materials): Parts {
  const g = new CylinderGeometry(0.05, 0, 0.1, 4);
  g.translate(0, 0.33, 0);
  return [[g, m.lamp]];
}
