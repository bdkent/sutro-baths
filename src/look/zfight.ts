import * as THREE from 'three';

// Surfaces that share a plane, face the same way, overlap and differ in
// material flicker against each other in the depth buffer (z-fighting), worst
// at a distance. scan() finds them; separateCoplanar() runs it in idle time
// after load and gives each material involved a depth-offset level, so the
// smaller (detail) surface of every pair always draws in front: signs over
// walls, trim over panels, paths over lawns. findZFighting() is the test hook
// for tools/zfight.cjs (load with ?nobatch so labels name source meshes); it
// reports only pairs the levels have not separated.

export interface ZFight { x: number; y: number; z: number; gap: number; area: number; a: string; b: string; na: string; nb: string }

interface Tri { p: THREE.Vector3[]; n: THREE.Vector3; d: number; mat: number; label: string; name: string }
interface Hit extends ZFight { ma: THREE.Material; mb: THREE.Material }

/** Two materials already drawn at different depth offsets do not fight. */
function separated(a: THREE.Material, b: THREE.Material) {
  const fa = a.polygonOffset ? a.polygonOffsetFactor : 0, ua = a.polygonOffset ? a.polygonOffsetUnits : 0;
  const fb = b.polygonOffset ? b.polygonOffsetFactor : 0, ub = b.polygonOffset ? b.polygonOffsetUnits : 0;
  return fa !== fb || ua !== ub;
}

function label(m: THREE.MeshStandardMaterial) {
  return `#${m.color.getHexString()}${m.map ? '+tex' : ''}`;
}

/** Overlap area of two convex polygons given in 2D (Sutherland-Hodgman). */
function overlap(a: number[][], b: number[][]) {
  let out = a;
  for (let i = 0; i < b.length && out.length; i++) {
    const [x1, y1] = b[i], [x2, y2] = b[(i + 1) % b.length];
    const side = (p: number[]) => (x2 - x1) * (p[1] - y1) - (y2 - y1) * (p[0] - x1);
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const P = input[j], Q = input[(j + 1) % input.length];
      const sp = side(P), sq = side(Q);
      if (sp >= 0) out.push(P);
      if ((sp >= 0) !== (sq >= 0)) {
        const t = sp / (sp - sq);
        out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]);
      }
    }
  }
  let area = 0;
  for (let i = 0; i < out.length; i++) {
    const [x1, y1] = out[i], [x2, y2] = out[(i + 1) % out.length];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

function* scan(root: THREE.Object3D, gap: number, out: Hit[], matArea: Map<THREE.Material, number>): Generator<void> {
  root.updateMatrixWorld(true);
  const tris: Tri[] = [];
  const mats = new Map<THREE.Material, number>();
  const list: THREE.Material[] = [];
  let work = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const o of meshes) {
    if (++work % 40 === 0) yield;
    (() => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material)) return;
    for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (p.userData.dynamic || !p.visible) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (!m.isMeshStandardMaterial || m.transparent || m.colorWrite === false) return;
    if (!mats.has(m)) { mats.set(m, mats.size); list.push(m); }
    const mi = mats.get(m)!;
    const pos = mesh.geometry.attributes.position;
    if (!pos) return;
    const idx = mesh.geometry.index;
    const n = idx ? idx.count : pos.count;
    const lab = label(m);
    let ancestor = '';
    for (let p: THREE.Object3D | null = mesh; p && !ancestor; p = p.parent) ancestor = p.name;
    for (let i = 0; i + 2 < n; i += 3) {
      const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, ic).applyMatrix4(mesh.matrixWorld);
      const nn = e1.subVectors(b, a).cross(e2.subVectors(c, a));
      const area = nn.length() / 2;
      matArea.set(m, (matArea.get(m) ?? 0) + area);
      if (area < 0.05 || area > 4e5) continue;
      nn.normalize();
      // Double-sided materials show both faces; treat the plane without orientation.
      if (m.side === THREE.DoubleSide && (nn.x < -1e-6 || (Math.abs(nn.x) < 1e-6 && (nn.y < -1e-6 || (Math.abs(nn.y) < 1e-6 && nn.z < 0))))) nn.negate();
      tris.push({ p: [a.clone(), b.clone(), c.clone()], n: nn.clone(), d: nn.dot(a), mat: mi, label: lab, name: ancestor });
    }
    })();
  }
  yield;

  // Bucket by plane (quantized normal and offset), then by a 2D grid within the plane.
  const CELL = 0.5, GRID = 16;
  const planes = new Map<string, number[]>();
  tris.forEach((t, i) => {
    const nk = `${Math.round(t.n.x * 40)},${Math.round(t.n.y * 40)},${Math.round(t.n.z * 40)}`;
    const key = `${nk}|${Math.floor(t.d / CELL)}`;
    let l = planes.get(key);
    if (!l) planes.set(key, (l = []));
    l.push(i);
  });
  const seen = new Set<string>();
  const u = new THREE.Vector3(), v = new THREE.Vector3();
  for (const [key, plane] of planes) {
    if (++work % 200 === 0) yield;
    const [nk, dk] = key.split('|');
    // Include the neighbouring offset bucket so planes straddling a boundary still meet.
    const other = planes.get(`${nk}|${+dk + 1}`) ?? [];
    const all = plane.concat(other);
    if (all.length < 2) continue;
    const mats0 = new Set(all.map((i) => tris[i].mat));
    if (mats0.size < 2) continue;
    const n0 = tris[plane[0]].n;
    u.set(1, 0, 0);
    if (Math.abs(n0.x) > 0.9) u.set(0, 1, 0);
    u.cross(n0).normalize();
    v.crossVectors(n0, u);
    const proj = (i: number) => tris[i].p.map((p) => [p.dot(u), p.dot(v)]);
    const grid = new Map<string, number[]>();
    const polys = new Map<number, number[][]>();
    for (const i of all) {
      const pp = proj(i);
      polys.set(i, pp);
      const xs = pp.map((q) => q[0]), ys = pp.map((q) => q[1]);
      const x0 = Math.floor(Math.min(...xs) / GRID), x1 = Math.floor(Math.max(...xs) / GRID);
      const y0 = Math.floor(Math.min(...ys) / GRID), y1 = Math.floor(Math.max(...ys) / GRID);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 20000) continue;
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
        const k = `${gx},${gy}`;
        let l = grid.get(k);
        if (!l) grid.set(k, (l = []));
        l.push(i);
      }
    }
    for (const cell of grid.values()) {
      if (cell.length < 2) continue;
      for (let s = 0; s < cell.length; s++) for (let t = s + 1; t < cell.length; t++) {
        const i = cell[s], j = cell[t];
        const A = tris[i], B = tris[j];
        if (A.mat === B.mat || A.n.dot(B.n) < 0.9995 || separated(list[A.mat], list[B.mat])) continue;
        const g = Math.abs(A.d - B.d);
        if (g > gap) continue;
        const pk = i < j ? `${i},${j}` : `${j},${i}`;
        if (seen.has(pk)) continue;
        seen.add(pk);
        let pa = polys.get(i)!, pb = polys.get(j)!;
        // Clip needs counter-clockwise polygons.
        const ccw = (p: number[][]) => ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) < 0 ? [p[0], p[2], p[1]] : p);
        pa = ccw(pa); pb = ccw(pb);
        const area = overlap(pa, pb);
        if (area < 0.02) continue;
        const cen = A.p[0].clone().add(A.p[1]).add(A.p[2]).divideScalar(3);
        out.push({ x: cen.x, y: cen.y, z: cen.z, gap: g, area, a: A.label, b: B.label, na: A.name, nb: B.name, ma: list[A.mat], mb: list[B.mat] });
      }
    }
  }
}

/** Drop clusters smaller than minArea in total (by 5 ft cell and material pair). */
function big<T extends ZFight>(out: T[], minArea: number) {
  const tot = new Map<string, number>();
  const key = (f: ZFight) => `${Math.round(f.x / 5)},${Math.round(f.y / 5)},${Math.round(f.z / 5)}|${[f.a, f.b].sort().join()}`;
  for (const f of out) tot.set(key(f), (tot.get(key(f)) ?? 0) + f.area);
  return out.filter((f) => tot.get(key(f))! >= minArea);
}

export function findZFighting(root: THREE.Object3D, gap = 0.06, minArea = 0.3): ZFight[] {
  const out: Hit[] = [];
  const it = scan(root, gap, out, new Map());
  while (!it.next().done);
  return big(out, minArea).map(({ ma: _a, mb: _b, ...f }) => f);
}

/** Depth-offset levels: within every fighting pair the material with less
 *  total area in the world (the detail) sits at least one level in front.
 *  Ordering by total area keeps the levels acyclic; materials that already
 *  carry an offset (decals) are left alone. Runs as an idle job. */
export function* separateCoplanar(root: THREE.Object3D, maxLevel = 12): Generator<void> {
  const hits: Hit[] = [];
  const area = new Map<THREE.Material, number>();
  yield* scan(root, 0.06, hits, area);
  const pairs = new Map<THREE.Material, Set<THREE.Material>>(); // small -> the larger ones it fights
  for (const h of big(hits, 0.3)) {
    if (h.ma.polygonOffset || h.mb.polygonOffset) continue;
    const [lo, hi] = (area.get(h.ma) ?? 0) < (area.get(h.mb) ?? 0) ? [h.ma, h.mb] : [h.mb, h.ma];
    let s = pairs.get(lo);
    if (!s) pairs.set(lo, (s = new Set()));
    s.add(hi);
  }
  const order = [...area.keys()].sort((p, q) => area.get(q)! - area.get(p)!);
  const level = new Map<THREE.Material, number>();
  let moved = 0;
  for (const m of order) {
    let l = 0;
    for (const hi of pairs.get(m) ?? []) l = Math.max(l, (level.get(hi) ?? 0) + 1);
    l = Math.min(l, maxLevel);
    level.set(m, l);
    if (l > 0) {
      // Pull toward the camera by depth-buffer steps only. A slope factor would
      // throw ground seen at a grazing angle feet forward (the tank bottom came
      // up through the water), and coplanar pairs share one slope anyway.
      m.polygonOffset = true;
      m.polygonOffsetFactor = 0;
      m.polygonOffsetUnits = -2 * l;
      moved++;
    }
  }
  console.info(`[sutro] coplanar surfaces: ${pairs.size} materials drawn in front of ${hits.length ? 'their neighbours' : 'nothing'} (${moved} offset, ${Math.max(0, ...level.values())} levels: per level ${[...Array(maxLevel + 1).keys()].map((k) => [...level.values()].filter((v) => v === k).length).join(' ')})`);
}
