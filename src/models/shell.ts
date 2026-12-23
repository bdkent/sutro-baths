import * as THREE from 'three';
import { BAY, bayZ, GALLERY, HALL, LEVEL, MUSEUM, PAVILION, RIM, ROOF } from '../siteplan';
import { asGlass, beam, bx, C, cyl, glass, mat, Skin, type BuildCtx, pane } from '../kit';
import { sign } from './common';

// The iron-and-glass hall: three barrel-vaulted naves on two lines of columns,
// a narrow strip along the east side, and the outer walls. The eastern nave
// stands 24 ft higher than the other two, over the seats; at its south end only
// the haunches of the vault remain, carrying the museum's own gabled loft.

const [C1, C2, C3] = HALL.cols;
const D = HALL.d;
const RZ = -ROOF.raised.bays * BAY; // where the raised southern bays end

interface Vault { x0: number; x1: number; spring: number; crown: number; z0: number; z1: number }

/** A point on the vault: t runs 0..1 from the west springing over the crown to the east. */
export function vaultPoint(v: { x0: number; x1: number; spring: number; crown: number }, t: number, out = 0) {
  const half = (v.x1 - v.x0) / 2, rise = v.crown - v.spring;
  const R = (half * half + rise * rise) / (2 * rise);
  const a1 = Math.asin(half / R);
  const a = -a1 + 2 * a1 * t;
  return { x: v.x0 + half + Math.sin(a) * (R + out), y: v.crown - R + Math.cos(a) * (R + out) };
}

/** Bowstring truss with wooden chords and struts, one to each bay. */
function truss(root: THREE.Object3D, v: Vault, z: number, wood: THREE.Material) {
  const N = 12;
  const top = Array.from({ length: N + 1 }, (_, i) => vaultPoint(v, i / N, -0.9));
  const tie = v.spring - 0.6;
  const low = top.map((p, i) => ({ x: p.x, y: tie + 1.6 * Math.sin((i / N) * Math.PI) }));
  for (let i = 0; i < N; i++) {
    root.add(beam([top[i].x, top[i].y, z], [top[i + 1].x, top[i + 1].y, z], 0.9, 1.1, wood));
    if (i % 2 === 0) root.add(beam([low[i].x, low[i].y, z], [low[i + 2].x, low[i + 2].y, z], 0.8, 0.8, wood));
  }
  for (let i = 1; i < N; i++) {
    root.add(beam([low[i].x, low[i].y, z], [top[i].x, top[i].y, z], 0.45, 0.45, wood));
    const j = i < N / 2 ? i + 1 : i - 1;
    if (i !== N / 2) root.add(beam([low[i].x, low[i].y, z], [top[j].x, top[j].y, z], 0.35, 0.35, wood));
  }
}

/** Where the walls of the museum's loft stand on the eastern vault, as t round the arc. */
const [L0, L1] = [GALLERY.x0, GALLERY.x1].map((x) => {
  const h = ROOF.high, half = (C3 - C2) / 2, rise = h.crown - h.spring, R = (half * half + rise * rise) / (2 * rise);
  return 0.5 + Math.asin((x - C2 - half) / R) / (2 * Math.asin(half / R));
});
/** Height of the roof where the loft's walls meet it. */
export const LOFT_FOOT = vaultPoint({ x0: C2, x1: C3, ...ROOF.high }, L1).y;

interface SkinOptions {
  /** Only the haunches, outside L0..L1: the museum stands on them. */
  haunches?: boolean;
  /** Runs of z where a bridge crosses the eastern haunch. */
  gaps?: [number, number][];
  /** The eastern slope and the ridge boarded over, as on the high vault. */
  boardedEast?: boolean;
}

/** The skin of one vault: strips of glass between boarded ribs, and the broad ventilating monitor along the ridge. */
function vaultSkin(root: THREE.Object3D, v: Vault, boards: THREE.Material, wood: THREE.Material, trim: THREE.Material, { haunches = false, gaps = [], boardedEast = false }: SkinOptions = {}) {
  /** The parts of the run z0 > z > z1 that no bridge passes through. */
  const clear = (z0: number, z1: number, t: number) => {
    let runs: [number, number][] = [[z0, z1]];
    if (t > 0.5) for (const [lo, hi] of gaps) runs = runs.flatMap(([a, b]): [number, number][] => ((hi <= b || lo >= a ? [[a, b]] : [[a, hi], [lo, b]]) as [number, number][]).filter(([p, q]) => p - q > 0.05));
    return runs;
  };
  const solid = new Skin(), panes = new Skin(), felt = new Skin();
  const N = 16;
  const tGlass = (t: number) => t > 0.05 && t < (boardedEast ? 0.5 : 0.95) && Math.abs(t - 0.5) > M + 0.01;
  const cuts: { z0: number; z1: number; glass: boolean }[] = [];
  for (let z = v.z0; z > v.z1 + 0.5; z -= BAY) {
    // measured from the truss line: rib, glass, rib, glass, rib, glass, rib
    let p = 0;
    for (const [w, g] of [[1.4, 0], [6.4, 1], [1.5, 0], [6.4, 1], [1.5, 0], [6.4, 1], [BAY - 23.6, 0]] as const) {
      const a = z - p, b = Math.max(z - p - w, v.z1);
      if (a > v.z1) cuts.push({ z0: a, z1: b, glass: !!g });
      p += w;
    }
  }
  const strip = (skin: Skin, t0: number, t1: number, z0: number, z1: number, out: number, pane: boolean) => {
    const a = vaultPoint(v, t0, out), b = vaultPoint(v, t1, out);
    const len = Math.hypot(b.x - a.x, b.y - a.y), arc0 = t0 * N * len / (t1 - t0) / N;
    skin.quad([a.x, a.y, z0], [b.x, b.y, z0], [b.x, b.y, z1], [a.x, a.y, z1],
      pane ? [arc0 / 2.6, 0, (arc0 + len) / 2.6, (z0 - z1) / 2.13] : [0, 0, 1, 1]);
  };
  // breakpoints round the arc, so glass and boards meet exactly
  const ts = [...new Set([...Array.from({ length: N + 1 }, (_, i) => i / N), 0.05, 0.95, 0.49 - M, 0.51 + M, ...(haunches ? [L0, L1] : [])])].sort((a, b) => a - b);
  for (let i = 0; i < ts.length - 1; i++) {
    const mid = (ts[i] + ts[i + 1]) / 2, open = tGlass(mid);
    if (haunches ? mid > L0 && mid < L1 : Math.abs(mid - 0.5) < M) continue; // under the loft or the monitor
    if (!open) { for (const [a, b] of clear(v.z0, v.z1, mid)) strip(boardedEast && mid > 0.5 ? felt : solid, ts[i], ts[i + 1], a, b, 0, false); continue; }
    for (const c of cuts) for (const [a, b] of clear(c.z0, c.z1, mid)) strip(c.glass ? panes : solid, ts[i], ts[i + 1], a, b, c.glass ? -0.1 : 0, c.glass);
  }
  root.add(solid.mesh(boards));
  if (boardedEast) root.add(felt.mesh(mat('#b9b4a6', { side: THREE.DoubleSide })));
  root.add(asGlass(panes.mesh(glass(), false)));
  // purlins
  for (let i = 1; i < 12; i++) {
    if (haunches ? i / 12 > L0 && i / 12 < L1 : Math.abs(i - 6) < 1.3) continue;
    const p = vaultPoint(v, i / 12, -0.35);
    for (const [a, b] of clear(v.z0, v.z1, i / 12)) root.add(bx(p.x - 0.2, p.x + 0.2, p.y - 0.35, p.y + 0.15, b, a, wood));
  }
  if (haunches) return;
  // the monitor: boarded sides with a row of small vents, a low roof, glazed over the tanks
  const m0 = vaultPoint(v, 0.5 - M), m1 = vaultPoint(v, 0.5 + M), top = v.crown + 3.6, xm = (m0.x + m1.x) / 2, eave = 0.8, peak = top + 1.5;
  for (const x of [m0.x, m1.x]) {
    root.add(bx(x - 0.3, x + 0.3, m0.y - 0.9, top, v.z1, v.z0, trim));
    for (let z = v.z0 - BAY / 4; z > v.z1; z -= BAY / 2) root.add(bx(x - 0.36, x + 0.36, top - 2.2, top - 0.9, z - 1.1, z + 1.1, mat('#5b564c')));
  }
  const cap = new Skin(), lights = new Skin();
  for (let z = v.z0, i = 0; z > v.z1 + 0.5; z -= BAY / 2, i++) {
    const za = z, zm = z - 1.2, zb = Math.max(z - BAY / 2, v.z1);
    for (const [xa, xb, k] of [[m0.x - eave, xm, 0], [xm, m1.x + eave, 1]] as const) {
      const ya = k ? peak : top, yb = k ? top : peak;
      if (boardedEast) { cap.quad([xa, ya, za], [xb, yb, za], [xb, yb, zb], [xa, ya, zb]); continue; }
      cap.quad([xa, ya, za], [xb, yb, za], [xb, yb, zm], [xa, ya, zm]);
      lights.quad([xa, ya - 0.08, zm], [xb, yb - 0.08, zm], [xb, yb - 0.08, zb], [xa, ya - 0.08, zb], [0, 0, 3, 5]);
    }
  }
  root.add(cap.mesh(trim));
  if (!boardedEast) root.add(asGlass(lights.mesh(glass(), false)), bx(xm - 0.35, xm + 0.35, peak - 0.35, peak + 0.15, v.z1, v.z0, trim));
  // the shallow pediment that closes it at each end
  for (const z of [v.z0, v.z1]) {
    const s = new THREE.Shape([[m0.x - eave, m0.y - 0.9], [m1.x + eave, m0.y - 0.9], [m1.x + eave, top], [xm, peak + 0.2], [m0.x - eave, top]].map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false });
    g.translate(0, 0, z === v.z0 ? z - 0.5 : z);
    const e = new THREE.Mesh(g, trim);
    e.castShadow = e.receiveShadow = true;
    root.add(e);
  }
}

/** Half-width of the monitors along the ridges, as t round the arc. */
const M = 0.12;

/** The half-round end of a vault, glazed between mullions or boarded. */
function lunette(root: THREE.Object3D, v: Vault, z: number, glazed: boolean, wood: THREE.Material, boards: THREE.Material) {
  const N = 24;
  const pts = Array.from({ length: N + 1 }, (_, i) => vaultPoint(v, i / N, -0.2));
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y)));
  if (glazed) {
    const g = new THREE.ShapeGeometry(shape);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 2.6, p.getY(i) / 3);
    g.translate(0, 0, z);
    root.add(asGlass(new THREE.Mesh(g, glass())));
  } else {
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false });
    g.translate(0, 0, z - 0.3);
    const m = new THREE.Mesh(g, boards);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  for (let i = 0; i < N; i += 2) root.add(beam([pts[i].x, pts[i].y, z], [pts[i + 2].x, pts[i + 2].y, z], 1.4, 1, wood));
  root.add(bx(v.x0, v.x1, v.spring - 0.6, v.spring + 0.6, z - 0.6, z + 0.6, wood));
  const half = (v.x1 - v.x0) / 2;
  for (let k = -5; k <= 5; k++) {
    const x = v.x0 + half + (k * half) / 6;
    const p = pts.reduce((b, q) => (Math.abs(q.x - x) < Math.abs(b.x - x) ? q : b));
    root.add(bx(x - 0.25, x + 0.25, v.spring, p.y, z - 0.4, z + 0.4, wood));
  }
  for (const f of [0.35, 0.7]) {
    const y = v.spring + (v.crown - v.spring) * f;
    const xs = pts.filter((p) => p.y >= y).map((p) => p.x);
    root.add(bx(Math.min(...xs), Math.max(...xs), y - 0.2, y + 0.2, z - 0.35, z + 0.35, wood));
  }
}

/** A wall panel of sashes between two uprights, along z (for the long walls) or x. */
export function windowBay(root: THREE.Object3D, axis: 'x' | 'z', at: number, a: number, b: number, y0: number, y1: number, cols: number, rows: number, wood: THREE.Material) {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const skin = new Skin();
  const uv: [number, number, number, number] = [0, 0, Math.max(1, Math.round((hi - lo) / 2)), Math.max(1, Math.round((y1 - y0) / 3))];
  if (axis === 'z') skin.quad([at, y0, lo], [at, y0, hi], [at, y1, hi], [at, y1, lo], uv);
  else skin.quad([lo, y0, at], [hi, y0, at], [hi, y1, at], [lo, y1, at], uv);
  root.add(asGlass(skin.mesh(glass(), false)));
  const put = (u0: number, u1: number, v0: number, v1: number, t: number) =>
    root.add(axis === 'z' ? bx(at - t, at + t, v0, v1, u0, u1, wood) : bx(u0, u1, v0, v1, at - t, at + t, wood));
  for (let i = 0; i <= cols; i++) { const u = lo + ((hi - lo) * i) / cols; put(u - 0.25, u + 0.25, y0, y1, 0.3); }
  for (let j = 0; j <= rows; j++) { const v = y0 + ((y1 - y0) * j) / rows; put(lo, hi, v - 0.22, v + 0.22, 0.28); }
}

/** An iron column: flanged section, plate rivets read as collars, a flared head with knee braces. */
function column(root: THREE.Object3D, x: number, z: number, y0: number, y1: number, iron: THREE.Material) {
  root.add(bx(x - 0.75, x - 0.55, y0, y1, z - 0.6, z + 0.6, iron));
  root.add(bx(x + 0.55, x + 0.75, y0, y1, z - 0.6, z + 0.6, iron));
  root.add(bx(x - 0.6, x + 0.6, y0, y1, z - 0.12, z + 0.12, iron));
  // angles riveted into the corners between web and flanges
  for (const s of [-1, 1]) for (const t of [-1, 1]) root.add(bx(x + s * 0.55 - (s > 0 ? 0.24 : 0), x + s * 0.55 + (s < 0 ? 0.24 : 0), y0, y1, z + t * 0.2 - 0.05, z + t * 0.2 + 0.05, iron));
  // the shoe, on a bed plate held by bolts, with a gusset each side
  root.add(bx(x - 1.25, x + 1.25, y0, y0 + 0.14, z - 1.1, z + 1.1, iron), bx(x - 0.95, x + 0.95, y0 + 0.14, y0 + 1.1, z - 0.8, z + 0.8, iron), bx(x - 0.88, x + 0.88, y0 + 1.1, y0 + 1.22, z - 0.73, z + 0.73, iron));
  for (const s of [-1, 1]) for (const t of [-1, 1]) root.add(cyl(0.11, 0.11, 0.16, iron, x + s * 1.09, y0 + 0.14, z + t * 0.94, 6));
  const pos: number[] = [];
  const rivet = (fx: number, y: number, fz: number, axis: 'x' | 'z', out: number) => { // a low button of six facets
    const p = (a: number, h: number): [number, number, number] => { const u = Math.cos(a) * 0.062, v = Math.sin(a) * 0.062; return axis === 'x' ? [fx + out * h, y + v, fz - out * u] : [fx + out * u, y + v, fz + out * h]; };
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, b = ((i + 1) / 6) * Math.PI * 2, tip = axis === 'x' ? [fx + out * 0.05, y, fz] : [fx, y, fz + out * 0.05]; pos.push(...p(a, 0), ...p(b, 0), ...tip); }
  };
  for (let y = y0 + 9; y < y1 - 6; y += 9) {
    root.add(bx(x - 0.82, x + 0.82, y - 0.3, y + 0.3, z - 0.68, z + 0.68, iron));
    for (const s of [-1, 1]) for (const v of [-0.17, 0.17]) { for (const w of [-0.5, -0.17, 0.17, 0.5]) rivet(x + s * 0.82, y + v, z + w, 'x', s); for (const w of [-0.64, 0.64]) rivet(x + w, y + v, z + s * 0.68, 'z', s); }
  }
  // rows of rivets up the flanges, as far as anyone can see them
  for (let y = y0 + 1.7; y < Math.min(y1 - 1.5, y0 + 17); y += 0.75) if (Math.abs(((y - y0) % 9) - 0) > 0.45 && Math.abs(((y - y0) % 9) - 9) > 0.45) for (const s of [-1, 1]) for (const w of [-0.36, 0.36]) rivet(x + s * 0.75, y, z + w, 'x', s);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.computeVertexNormals();
  const heads = new THREE.Mesh(g, iron); heads.castShadow = false; heads.userData.fine = true; heads.receiveShadow = true; root.add(heads);
  // a moulded cap in three steps
  root.add(bx(x - 0.86, x + 0.86, y1 - 1.6, y1 - 1.2, z - 0.8, z + 0.8, iron), bx(x - 1.05, x + 1.05, y1 - 1.2, y1 - 0.4, z - 1.05, z + 1.05, iron), bx(x - 1.18, x + 1.18, y1 - 0.4, y1, z - 1.18, z + 1.18, iron));
}

export function buildShell(ctx: BuildCtx) {
  const { root } = ctx;
  const iron = mat(C.iron, { roughness: 0.6, metalness: 0.25 });
  const wood = mat(C.truss);
  const frame = mat(C.trim);
  const boards = mat(C.boards, { side: THREE.DoubleSide });
  const wall = mat(C.cream);
  const found = mat(C.concrete);

  // --- Roofs ---------------------------------------------------------------------
  const low = ROOF.low, hi = ROOF.high, up = ROOF.raised;
  const vaults: Vault[] = [
    { x0: 0, x1: C1, ...low, z0: RZ, z1: -D },
    { x0: C1, x1: C2, ...low, z0: RZ, z1: -D },
    { x0: 0, x1: C1, spring: up.spring, crown: up.crown, z0: 0, z1: RZ },
    { x0: C1, x1: C2, spring: up.spring, crown: up.crown, z0: 0, z1: RZ },
    { x0: C2, x1: C3, ...hi, z0: MUSEUM.z0, z1: -D },
    { x0: C2, x1: C3, ...hi, z0: 0, z1: MUSEUM.z0 },
  ];
  for (const v of vaults) {
    const loft = v === vaults[5];
    vaultSkin(root, v, boards, wood, frame, { haunches: loft, gaps: loft ? GALLERY.bridges : [], boardedEast: loft || v === vaults[4] });
    if (loft) continue;
    const n0 = Math.round(-v.z0 / BAY), n1 = Math.round(-v.z1 / BAY);
    for (let n = n0; n <= n1; n++) truss(root, v, bayZ(n) + (n === 0 ? -1 : n === HALL.bays ? 1 : 0), wood);
  }
  // Ends. North: boarded right up, as the 1896 view from the bluff shows; south: the raised bays glazed.
  for (const v of [vaults[0], vaults[1], vaults[4]]) lunette(root, v, -D - 0.4, false, frame, wall);
  lunette(root, vaults[2], -0.1, true, frame, boards);
  lunette(root, vaults[3], -0.1, true, frame, boards);
  // The step up to the raised bays: boarded between the two arcs, with a band of windows
  for (const [a, b] of [[vaults[0], vaults[2]], [vaults[1], vaults[3]]] as const) {
    const s = new THREE.Shape();
    s.moveTo(b.x0, a.spring);
    for (let i = 0; i <= 20; i++) { const p = vaultPoint(b, i / 20); s.lineTo(p.x, p.y); }
    s.lineTo(b.x1, a.spring);
    for (let i = 20; i >= 0; i--) { const p = vaultPoint(a, i / 20); s.lineTo(p.x, p.y); }
    const w0 = b.x0 + 12, w1 = b.x1 - 12;
    const hole = new THREE.Path([[w0, 69], [w1, 69], [w1, 73], [w0, 73]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false });
    g.translate(0, 0, RZ - 0.3);
    const m = new THREE.Mesh(g, boards);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    windowBay(root, 'x', RZ, w0, w1, 69, 73, 9, 1, frame);
  }

  // --- Columns, with knee braces to the trusses -------------------------------------
  const brace = (x: number, z: number, y: number, side: number) =>
    root.add(beam([x + side * 0.6, y - 10, z], [x + side * 9.5, y - 0.6, z], 0.55, 0.7, wood));
  for (let n = 1; n < HALL.bays; n++) {
    const z = bayZ(n), raised = n < up.bays;
    const s = raised ? up.spring : low.spring;
    // first line: in the great tank south of the small tanks, on the walk beside them north
    const inTank = z < -72 && z > -D + 188;
    column(root, C1, z, inTank ? -9 : RIM - 0.1, s, iron);
    if (z > -D + 13) ctx.solid(C1 - 0.9, C1 + 0.9, z - 0.8, z + 0.8, -9, s);
    // second line: carries the low roof at one height and the high one above it
    column(root, C2, z, LEVEL.platform, hi.spring, iron);
    ctx.solid(C2 - 0.9, C2 + 0.9, z - 0.8, z + 0.8, 5, hi.spring);
    // stepped footings where the columns stand in the water
    if (inTank) {
      root.add(bx(C1 - 3.2, C1 + 3.2, -9, 0.75, z - 3.2, z + 3.2, found), bx(C1 - 1.9, C1 + 1.9, 0.75, 2, z - 1.9, z + 1.9, found));
      ctx.solid(C1 - 3.2, C1 + 3.2, z - 3.2, z + 3.2, -9, 0.8);
    }
    column(root, C3, z, LEVEL.suits, hi.spring, iron);
    ctx.solid(C3 - 0.9, C3 + 0.9, z - 0.8, z + 0.8, 48, hi.spring);
    brace(C1, z, s, -1); brace(C1, z, s, 1);
    brace(C2, z, s, -1); brace(C2, z, hi.spring, 1);
    brace(C3, z, hi.spring, -1); brace(0, z, s, 1);
  }
  // Longitudinal girders along the column lines
  for (const [x, y, z0, z1] of [[C1, low.spring, RZ, -D], [C1, up.spring, 0, RZ], [C2, low.spring, RZ, -D], [C2, hi.spring, 0, -D], [C2, up.spring, 0, RZ], [C3, hi.spring, 0, -D]] as const) {
    root.add(bx(x - 0.6, x + 0.6, y - 1.6, y + 0.4, z1, z0, wood));
  }
  // Clerestory over the second column line, where the high roof stands above the low one
  for (let n = 0; n < HALL.bays; n++) {
    const z0 = bayZ(n), z1 = bayZ(n + 1), y = n < up.bays ? up.spring : low.spring;
    if (y + 3 < hi.spring - 2) windowBay(root, 'z', C2 + 0.2, z0 - 1, z1 + 1, Math.max(y + 3, 54), hi.spring - 2, 6, 3, frame);
    root.add(bx(C2 - 0.1, C2 + 0.5, y, Math.max(y + 3, 54), z1, z0, boards));
    if (n < up.bays) root.add(bx(C2 - 0.1, C2 + 0.5, y, hi.spring, z1, z0, boards));
  }

  // --- West wall: windows to the sea above a solid base ---------------------------------
  root.add(bx(-1.6, 0, -13, 8, -D, 0, found));
  for (let n = 0; n < HALL.bays; n++) {
    const z0 = bayZ(n), z1 = bayZ(n + 1), top = n < up.bays ? up.spring : low.spring;
    root.add(bx(-1.3, 0.3, 5, top, z0 - 1.1, z0 + (n ? 1.1 : 0), wall));
    // two bays toward the north end were boarded, with the house rules hung on them; levels of
    // the girts and the place of the boards measured off a stereograph of about 1900
    if (n === 9 || n === 10) {
      root.add(bx(-1, -0.4, 8, 45.5, z1 + 1, z0 - 1, wall));
      for (const f of [0.25, 0.5, 0.75]) root.add(bx(-0.4, 0, 8, 45.5, z0 - BAY * f - 0.3, z0 - BAY * f + 0.3, wood));
      for (const y of [23.6, 30.4, 38.7]) root.add(bx(-0.4, -0.05, y - 0.3, y + 0.3, z1 + 1, z0 - 1, wood));
      root.add(beam([-0.1, 24, n === 9 ? z1 : z0], [-0.1, 37, n === 9 ? z0 - 4 : z1 + 4], 0.5, 0.7, wood));
    } else {
      for (const [a, b] of [[9, 15.7], [16.7, 23.1], [24.1, 29.9], [30.9, 38.2], [39.2, 45.5]] as const) windowBay(root, 'z', -0.4, z0 - 1.1, z1 + 1.1, a, b, 6, 2, frame);
      root.add(bx(-1.1, 0.2, 9, 45.5, (z0 + z1) / 2 - 0.3, (z0 + z1) / 2 + 0.3, wall));
      for (const y of [16.2, 23.6, 30.4, 38.7]) root.add(bx(-1.1, 0.2, y - 0.5, y + 0.5, z1, z0, wall));
    }
    root.add(bx(-1.1, 0.2, 8, 9, z1, z0, frame));
    root.add(bx(-1.3, 0.2, 45.5, 48, z1, z0, wall));
    if (n < up.bays) {
      windowBay(root, 'z', -0.4, z0 - 1.1, z1 + 1.1, 50, 61.5, 6, 2, frame);
      root.add(bx(-1.1, 0.2, 48, 50, z1, z0, frame));
      root.add(bx(-1.3, 0.2, 61.5, up.spring, z1, z0, wall));
    }
  }
  root.add(bx(-1.3, 0.3, 5, 48, -D, -D + 1.1, wall));
  root.add(bx(-2.2, 0.4, low.spring - 0.6, low.spring + 0.8, -D, RZ, frame));
  root.add(bx(-2.2, 0.4, up.spring - 0.6, up.spring + 0.8, RZ, 0, frame));
  ctx.solid(-1.6, 0.2, -D, 0, -20, 90);
  // the notices, copied from a stereograph taken from the walk by the small tanks
  const notice = (lines: string[], w: number, h: number, x: number, y: number, z: number, ry: number) => {
    const m = sign(lines, w, h, { bg: '#e8dfc8', fg: '#2a2018', border: '#5b4a36' });
    m.position.set(x, y, z); m.rotation.y = ry; root.add(m);
  };
  const risk = ['ALL PERSONS USING', 'HIGH DIVES, TRAPEZES,', 'SPRING BOARDS, SLIDES & RINGS', 'DO SO AT THEIR OWN RISK'];
  const lessons = ['SUTRO BATHS', 'SWIMMING LESSONS FREE', 'EVERY DAY EXCEPT SUNDAY FROM 9 A.M. TO 12 M.', 'SCHOOL CHILDREN ADMITTED FREE', 'EVERY SATURDAY FROM 9 A.M. TO 6 P.M.'];
  notice(risk, 16, 5.6, 0.3, 20.2, bayZ(10) + 7, Math.PI / 2);
  notice(lessons, 18, 7, 0.3, 11.6, bayZ(10) + 7, Math.PI / 2);
  notice(risk, 12, 6.4, 38.9, 29, -D + 0.75, 0);

  // --- North wall: boarded from end to end, posts and girts showing inside, battens outside --------
  const N0 = -D - 0.8, N1 = -D;
  const door = { x0: 62, x1: 69 };
  root.add(bx(-1.6, door.x0, -13, 48, N0, N1, wall));
  root.add(bx(door.x1, C2, -13, 48, N0, N1, wall));
  root.add(bx(door.x0, door.x1, 13, 48, N0, N1, wall));
  root.add(bx(C2, C3, -13, 72, N0, N1, wall));
  root.add(bx(C3, HALL.w + 0.8, -13, 71.6, N0, N1, wall));
  root.add(bx(door.x0, door.x1, -13, 5, N0, N1, found));
  root.add(bx(door.x0 - 0.6, door.x1 + 0.6, 12.5, 14, N0 - 0.2, N1 + 0.3, frame));
  for (const x of [door.x0, door.x1]) root.add(bx(x - 0.5, x + 0.5, 5, 13, N0 - 0.2, N1 + 0.3, frame));
  for (const [x0, x1, top, n] of [[0, C1, 48, 10], [C2, C3, 72, 10]] as const) {
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      if (x > door.x0 - 1 && x < door.x1 + 1) continue;
      root.add(bx(x - 0.35, x + 0.35, 5, top, N1, N1 + (i % 2 ? 0.45 : 0.7), wood));
    }
    for (let y = 19; y < top - 2; y += 5.4) root.add(bx(x0, x1, y - 0.25, y + 0.25, N1, N1 + 0.5, wood));
  }
  // outside: battens dividing the wall into tall panels, a pilaster under each valley
  for (const [x0, x1, top] of [[0, C1, 48], [C1, 97, 48], [C2, C3, 72]] as const) {
    const n = Math.max(1, Math.round((x1 - x0) / 13));
    for (let i = 1; i < n; i++) { const x = x0 + ((x1 - x0) * i) / n; root.add(bx(x - 0.25, x + 0.25, 12, top, N0 - 0.25, N0, frame)); }
    for (let y = 18; y < top - 3; y += 7.4) root.add(bx(x0, x1, y - 0.2, y + 0.2, N0 - 0.2, N0, frame));
  }
  for (const [x, top] of [[-0.6, 48], [C1, 47], [C2, 72], [C3, 72]] as const) root.add(bx(x - 0.9, x + 0.9, 2, top, N0 - 0.6, N0, frame), bx(x - 1.3, x + 1.3, top - 1.2, top, N0 - 0.9, N0, frame));
  ctx.solid(-1.6, door.x0, -D - 0.8, -D, -20, 80);
  ctx.solid(door.x1, HALL.w + 0.8, -D - 0.8, -D, -20, 80);
  ctx.solid(door.x0, door.x1, -D - 0.8, -D, 13, 80);

  // --- South wall, against the bluff; the museum opens to the entrance vestibule ----------------
  root.add(bx(-1.6, C2, -13, 50, 0, 0.8, wall));
  for (const [a, b] of [[0, C1], [C1, C2]] as const) {
    const k = 4, w = (b - a) / k;
    for (let i = 0; i < k; i++) {
      windowBay(root, 'x', 0.3, a + i * w + 1.2, a + (i + 1) * w - 1.2, 50, 61.5, 4, 2, frame);
      root.add(bx(a + i * w - 1.2, a + i * w + 1.2, 50, 64, 0, 0.8, wall));
    }
    root.add(bx(a, b, 61.5, 64.4, 0, 0.8, wall));
  }
  const ex = { x0: 189, x1: 201.6 };
  root.add(bx(C2 - 1, HALL.w + 0.8, -13, LEVEL.museum, 0, 0.8, wall));
  ctx.solid(-1.6, C2, 0, 0.8, -20, 90);
  ctx.solid(C2, HALL.w + 0.8, 0, 0.8, -20, LEVEL.museum - 0.5);
  ctx.solid(C2, ex.x0, 0, 0.8, 70, 92);
  ctx.solid(ex.x1, HALL.w + 0.8, 0, 0.8, 70, 92);

  // --- East strip: arched windows at the suit-counter level, a lean-to roof behind a parapet ----------
  const px0 = PAVILION.x0, arch = mat(C.trim);
  const gap = { z0: -115 - PAVILION.half, z1: -115 + PAVILION.half };
  const END = { z: -D + 28, top: 84 }; // the block at the north end stands a storey higher
  for (const [za, zb] of [[0, gap.z1], [gap.z0, -D]] as const) {
    root.add(bx(px0, px0 + 0.9, -13, 50, zb, za, wall));
      root.add(bx(px0, px0 + 0.9, 61, 67, zb, za, wall));
    root.add(bx(px0 - 0.4, px0 + 1.6, 66.4, 67.4, zb, za, arch));
    root.add(bx(px0, px0 + 1.4, 47, 48.4, zb, za, arch));
    const n = Math.max(1, Math.round((za - zb) / BAY)), w = (za - zb) / n;
    for (let i = 0; i < n; i++) {
      const zc = za - (i + 0.5) * w, ww = 7.4;
      root.add(bx(px0, px0 + 0.9, 50, 61, zc - w / 2, zc - ww / 2, wall));
      root.add(bx(px0, px0 + 0.9, 50, 61, zc + ww / 2, zc + w / 2, wall));
      // round heads: a panel with the arch cut out of it
      const s = new THREE.Shape([[-ww / 2, 0], [ww / 2, 0], [ww / 2, 3.9], [-ww / 2, 3.9]].map(([x, y]) => new THREE.Vector2(x, y)));
      s.holes.push(new THREE.Path().absarc(0, 0, ww / 2 - 0.01, 0, Math.PI, false) as THREE.Path);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false, curveSegments: 10 });
      g.rotateY(Math.PI / 2);
      g.translate(px0, 57.1, zc);
      const m = new THREE.Mesh(g, wall);
      m.castShadow = m.receiveShadow = true;
      root.add(m);
      windowBay(root, 'z', px0 + 0.45, zc - ww / 2, zc + ww / 2, 50, 60.8, 2, 3, frame);
      root.add(bx(px0 + 0.9, px0 + 1.3, 49.4, 50, zc - ww / 2 - 0.8, zc + ww / 2 + 0.8, arch));
      for (const f of [-0.33, 0, 0.33]) root.add(bx(px0 + 0.9, px0 + 1.1, 63, 64.2, zc + f * w - 0.6, zc + f * w + 0.6, mat('#5b564c')));
    }
    // the roof runs on over the strip as far as the rooms beside the staircase
    const ra = za === 0 ? 0 : -146, rb = zb === -D ? -D : -84;
    const roof = new Skin(), lights = new Skin();
    const lean = (skin: Skin, f0: number, f1: number, a: number, b: number, uv?: [number, number, number, number]) => {
      const w = px0 + 0.4 - C3, p = (f: number): [number, number] => [C3 + w * f, 71.5 - 6 * f];
      const [ax, ay] = p(f0), [bx1, by] = p(f1);
      skin.quad([ax, ay, a], [bx1, by, a], [bx1, by, b], [ax, ay, b], uv);
    };
    // skylights the length of the strip, between boarded ribs
    lean(roof, 0, 0.12, ra, rb); lean(roof, 0.86, 1, ra, rb);
    for (let z = ra; z > rb + 0.5; z -= BAY / 2) { const e = Math.max(z - BAY / 2, rb); lean(roof, 0.12, 0.86, z, Math.max(z - 1.6, e)); if (z - 1.6 > e) lean(lights, 0.12, 0.86, z - 1.6, e, [0, 0, 5, 4]); }
    root.add(roof.mesh(boards), asGlass(lights.mesh(glass(), false)));
    for (let z = za - 1; z > zb; z -= BAY / 2) root.add(beam([C3, 70.9, z], [px0, 64.9, z], 0.4, 0.8, wood));
    ctx.solid(px0, px0 + 0.9, zb, za, -20, 68);
  }
  {
    const { z: ze, top } = END, x0 = C3 + 1.5, x1 = px0 + 0.9;
    root.add(bx(x0, x1, 67.4, top, -D - 0.8, -D, wall), bx(x0, x1, 71.6, top, ze - 0.8, ze, wall), bx(x0, x0 + 0.8, 71.6, top, -D, ze, wall), bx(px0, x1, 67.4, top, -D, ze, wall));
    root.add(bx(x0 - 1, x1 + 1.2, top - 1.4, top, -D - 1.9, ze + 0.8, arch), bx(x0 - 0.4, x1 + 0.6, top, top + 2.2, -D - 1.3, ze + 0.2, wall), bx(x0 - 0.8, x1 + 1, top + 2.2, top + 2.8, -D - 1.7, ze + 0.6, arch));
    // the big window over the yard, and two round-headed ones to the east
    root.add(bx(240.4, 249.6, 57.4, 78.6, -D - 1.3, -D - 0.8, arch), bx(241.2, 248.8, 58.2, 77.8, -D - 1.4, -D - 1.25, pane()));
    for (const k of [1, 2]) root.add(bx(241.2 + k * 2.53 - 0.15, 241.2 + k * 2.53 + 0.15, 58.2, 77.8, -D - 1.55, -D - 1.35, arch), bx(241.2, 248.8, 58.2 + k * 6.53 - 0.15, 58.2 + k * 6.53 + 0.15, -D - 1.55, -D - 1.35, arch));
    for (const z of [-D + 8, -D + 20]) root.add(bx(x1, x1 + 0.4, 70.6, 79.4, z - 3.2, z + 3.2, arch), bx(x1 + 0.3, x1 + 0.5, 71.2, 78.8, z - 2.6, z + 2.6, pane()));
  }

  // Flagpoles on the gables
  const poles: [number, number, number][] = [];
  for (const [v, z] of [[vaults[0], -D], [vaults[1], -D], [vaults[4], -D], [vaults[2], 0], [vaults[3], 0]] as const) {
    poles.push([(v.x0 + v.x1) / 2, v.crown + 5.2, z + (z === 0 ? -1.5 : 1.5)]);
  }
  return { poles };
}
