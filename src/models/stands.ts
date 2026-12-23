import * as THREE from 'three';
import { cafeTable, chair, slatBench } from './furniture';
import { BAY, HALL, LEVEL, RESTAURANT, STAND, STAIR } from '../siteplan';
import { beam, bx, C, cyl, mat, planks, Skin, slab, type BuildCtx } from '../kit';
import { flight, rng, sign } from './common';

// The dry side of the hall: the spectators' promenade over the bathers' dressing
// rooms, the amphitheatre of benches behind it, the suit counter at the top, and
// the restaurant balconies in the south-west corner.

const S = STAND.south, K = STAND.corner, E = STAND.east;
const Y = LEVEL;

/** A place along the front line of the seats, with the outward direction and the cross-section there. */
export interface Station { x: number; z: number; nx: number; nz: number; prom0: number; prom1: number; depth: number }
const south = (x: number): Station => ({ x, z: S.z, nx: 0, nz: 1, prom0: S.prom0, prom1: S.prom1, depth: S.depth });
const east = (z: number): Station => ({ x: E.x, z, nx: 1, nz: 0, prom0: E.prom0, prom1: E.prom1, depth: E.depth });
function corner(a: number): Station {
  const f = a / (Math.PI / 2), l = THREE.MathUtils.lerp;
  const nx = Math.sin(a), nz = Math.cos(a);
  return { x: K.x + nx * K.r, z: K.z + nz * K.r, nx, nz, prom0: l(S.prom0, E.prom0, f), prom1: l(S.prom1, E.prom1, f), depth: l(S.depth, E.depth, f) };
}
export const at = (s: Station, off: number): [number, number] => [s.x + s.nx * off, s.z + s.nz * off];

/** Tier profile: [fraction of the depth where the tread starts, where it ends, height]. */
const [LOW, HIGH] = STAND.rows;
export const TIERS = (() => {
  const total = LOW * 3.2 + 5 + HIGH * 3;
  const out: { a: number; b: number; y: number; bench: boolean }[] = [];
  let o = 0, y = Y.stand;
  for (let i = 0; i < LOW; i++) { out.push({ a: o / total, b: (o += 3.2) / total, y, bench: true }); y += 2; }
  out.push({ a: o / total, b: (o += 5) / total, y, bench: false });
  y += 2;
  for (let i = 0; i < HIGH; i++) { out.push({ a: o / total, b: (o += 3) / total, y, bench: i < HIGH - 1 }); y += 2; }
  return out;
})();

/** Height of the seats, promenade or upper level `off` ft behind the front line. */
function heightAt(off: number, s: { prom0: number; prom1: number; depth: number }): number | null {
  if (off < s.prom0) return null;
  if (off < s.prom1) return Y.promenade;
  if (off < 0) return Y.stand;
  if (off > s.depth) return null;
  const f = off / s.depth;
  for (const t of TIERS) if (f <= t.b) return t.y;
  return Y.suits;
}

/** Stairs from the promenade up to the foot of the seats, in the strip between them. */
const UPS = [-186, -238, -292];
const UP_RUN = 16;
const inUp = (z: number) => UPS.some((u) => z < u && z > u - UP_RUN);

/**
 * The stair from the promenade down to the bathers' walk, behind the dressing-room front: a well
 * in the promenade floor from z0 to z1, a landing beyond it and a doorway to the tanks. Bathers
 * must have had some such way down; no photograph or drawing we have shows where. Our guess.
 */
const DOWN = { x0: 161.6, x1: 167, z0: -155.4, z1: -169.4, land: -173.4, door: -171.4 };

/** Stair aisles up through the seats. */
const AISLES_E = [-150, -211, -273, -342];
const AISLES_S = [47.5, 91, 134];
const AISLE_W = 4;

export function buildStands(ctx: BuildCtx) {
  const { root, floors, seats } = ctx;
  const deck = planks(), boards = mat(C.boards), bench = mat(C.bench), trim = mat(C.trim), rail = mat(C.rail);
  const wall = mat(C.cream), door = mat('#6f7f70'), post = mat(C.truss), riser = mat('#9c835c');
  const r = rng(77);

  // --- Sweep helpers -----------------------------------------------------------------
  const lineS = (x0: number, x1: number, n = 1) => Array.from({ length: n + 1 }, (_, i) => south(x0 + ((x1 - x0) * i) / n));
  const lineE = (z0: number, z1: number, n = 1) => Array.from({ length: n + 1 }, (_, i) => east(z0 + ((z1 - z0) * i) / n));
  const lineK = (a0: number, a1: number, n = 10) => Array.from({ length: n + 1 }, (_, i) => corner(a0 + ((a1 - a0) * i) / n));
  /** Horizontal strip between two offsets (as functions of the station). */
  const tread = (skin: Skin, st: Station[], o0: (s: Station) => number, o1: (s: Station) => number, y: number) => {
    for (let i = 0; i < st.length - 1; i++) {
      const a = at(st[i], o0(st[i])), b = at(st[i + 1], o0(st[i + 1])), c = at(st[i + 1], o1(st[i + 1])), d = at(st[i], o1(st[i]));
      skin.quad([a[0], y, a[1]], [d[0], y, d[1]], [c[0], y, c[1]], [b[0], y, b[1]]);
    }
  };
  /** Vertical face at one offset. */
  const face = (skin: Skin, st: Station[], o: (s: Station) => number, y0: number, y1: number) => {
    for (let i = 0; i < st.length - 1; i++) {
      const a = at(st[i], o(st[i])), b = at(st[i + 1], o(st[i + 1]));
      skin.quad([a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]);
    }
  };
  const runs: { st: Station[]; aisles: Station[]; from: Station; to: Station }[] = [
    { st: lineS(S.x0, S.x1), aisles: AISLES_S.map(south), from: south(S.x0), to: south(S.x1) },
    { st: lineK(0, K.a1), aisles: [corner(K.a1 - 0.05)], from: corner(0), to: corner(K.a1) },
    { st: lineE(E.z0, E.z1), aisles: AISLES_E.map(east), from: east(E.z0), to: east(E.z1) },
  ];

  // --- Treads and risers -----------------------------------------------------------------
  const flat = new Skin(), up = new Skin();
  for (const { st } of runs) {
    TIERS.forEach((t, i) => {
      tread(flat, st, (s) => t.a * s.depth, (s) => t.b * s.depth, t.y);
      if (i) face(up, st, (s) => t.a * s.depth, TIERS[i - 1].y, t.y);
    });
  }
  const twoSided = mat(C.plank, { surface: 'planks', side: THREE.DoubleSide });
  root.add(flat.mesh(twoSided), up.mesh(mat('#9c835c', { side: THREE.DoubleSide })));

  // --- Benches, with people on some of them ---------------------------------------------------
  // spans between the stair aisles, as station pairs
  const spans: Station[][] = [];
  for (let i = 0; i < AISLES_E.length - 1; i++) spans.push(lineE(AISLES_E[i] - AISLE_W / 2, AISLES_E[i + 1] + AISLE_W / 2, 3));
  for (let i = 0; i < AISLES_S.length - 1; i++) spans.push(lineS(AISLES_S[i] + AISLE_W / 2, AISLES_S[i + 1] - AISLE_W / 2, 3));
  spans.push(lineK(0.02, K.a1 - 0.1, 8));
  for (const st of spans) {
    TIERS.forEach((t, row) => {
      if (!t.bench) return;
      const o = (s: Station) => (t.a + (t.b - t.a) * 0.62) * s.depth;
      for (let i = 0; i < st.length - 1; i++) {
        const a = at(st[i], o(st[i])), b = at(st[i + 1], o(st[i + 1]));
        root.add(beam([a[0], t.y + 1.45, a[1]], [b[0], t.y + 1.45, b[1]], 1.05, 0.16, bench));
        root.add(bx(a[0] - 0.12, a[0] + 0.12, t.y, t.y + 1.4, a[1] - 0.12, a[1] + 0.12, bench));
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let k = 1.2; k < len - 1; k += 2.05) {
          // fuller toward the front and the middle of the hall
          if (r() > 0.42 - row * 0.02) continue;
          const f = k / len, s = st[i];
          seats.push({ x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, y: t.y + 1.53, ry: Math.atan2(-s.nx, -s.nz) });
        }
      }
    });
  }
  // half steps in the aisles
  for (const { aisles } of runs) for (const s of aisles) {
    TIERS.forEach((t, i) => {
      if (!i) return;
      const [x, z] = at(s, t.a * s.depth - 0.7);
      const m = bx(-AISLE_W / 2, AISLE_W / 2, 0, 1, -0.7, 0.7, riser);
      m.position.set(x, TIERS[i - 1].y + 0.5, z);
      m.rotation.y = Math.atan2(s.nx, s.nz);
      root.add(m);
    });
  }
  // Ends of the seats, closed with boarding that follows the steps
  const endWall = (s: Station) => {
    const pts: [number, number][] = [[-0.2, Y.promenade], [-0.2, Y.stand + 2.6]];
    for (const t of TIERS) { pts.push([t.a * s.depth, t.y + 2.8], [t.b * s.depth, t.y + 2.8]); }
    pts.push([s.depth, Y.promenade]);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([o, y]) => new THREE.Vector2(o, y))), { depth: 0.4, bevelEnabled: false });
    const m = new THREE.Mesh(g, boards);
    m.castShadow = m.receiveShadow = true;
    m.position.set(s.x, 0, s.z);
    m.rotation.y = -Math.atan2(s.nz, s.nx);
    root.add(m);
  };
  // the dressing rooms at the foot of the eastern seats end here too, where the floor of the stair hall begins
  root.add(bx(167, 172, Y.promenade, Y.stand - 0.04, E.z0 - 0.02, E.z0 + 0.3, mat(C.cream)));
  endWall(east(E.z0)); endWall(east(E.z1)); endWall(south(S.x0)); endWall(corner(K.a1));

  // --- The promenade: deck, front wall with dressing-room doors, balustrade -----------------------
  const promS = [south(0.2), ...lineS(S.x0, S.x1, 1)];
  const promK = lineK(0, K.a1);
  const prom = new Skin(), front = new Skin();
  for (const st of [promS, promK]) {
    tread(prom, st, (s) => s.prom0, (s) => s.prom1, Y.promenade);
    face(front, st, (s) => s.prom0, Y.platform - 0.5, Y.promenade - 0.02);
  }
  for (const [a, b, back] of [[-146, DOWN.z0, 0], [DOWN.z0, DOWN.z1, 1], [DOWN.z1, -HALL.d, 0]] as const)
    tread(prom, lineE(a, b), (s) => s.prom0, (s) => (back ? DOWN.x0 - STAND.east.x : s.prom1), Y.promenade);
  for (const [a, b, y0] of [[-146, DOWN.door + 1.6, Y.platform - 0.5], [DOWN.door + 1.6, DOWN.door - 1.6, Y.platform + 7], [DOWN.door - 1.6, -HALL.d, Y.platform - 0.5]] as const)
    face(front, lineE(a, b), (s) => s.prom0, y0, Y.promenade - 0.02);
  root.add(prom.mesh(twoSided), front.mesh(mat(C.cream, { side: THREE.DoubleSide })));

  // --- The stair down to the tanks ---------------------------------------------------------------
  {
    const { x0, x1, z0, z1, land, door: dz } = DOWN, lo = Y.platform, hi = Y.promenade;
    flight(ctx, 'z', z0, z1, x0, x1, hi, lo, { tread: deck, fillTo: lo - 0.6 });
    root.add(bx(153.9, x1, lo - 0.6, lo - 0.02, land, z1, deck));
    floors.rect(153.4, x1, land, z1, lo);
    // boarded sides, and the underside of the promenade over the passage
    root.add(bx(x0 - 0.3, x0, lo, hi - 0.1, z1, z0, wall), bx(x1, x1 + 0.3, lo, hi - 0.1, land, z0, wall), bx(154.1, x1, lo, hi - 0.1, land - 0.3, land, wall), bx(154.1, x0, lo, hi - 0.1, z1, z1 + 0.3, wall));
    root.add(bx(154.1, x1, hi - 1, hi - 0.1, land, z1 - 0.1, boards));
    for (const s of [-1.75, 1.75]) root.add(bx(153.75, 154.15, lo, lo + 7.2, dz + s - 0.15, dz + s + 0.15, trim));
    root.add(bx(153.75, 154.15, lo + 6.9, lo + 7.3, dz - 1.9, dz + 1.9, trim));
    // the rail round the well, and a sign for it
    ctx.balusters.run(root, rail, x0 - 0.2, z0, x0 - 0.2, z1, hi);
    ctx.balusters.run(root, rail, x0 - 0.2, z1 - 0.1, x1, z1 - 0.1, hi);
    ctx.solid(x0 - 0.4, x0, z1, z0, hi, hi + 3.4);
    ctx.solid(x0 - 0.4, x1, z1 - 0.3, z1, hi, hi + 3.4);
    ctx.solid(x0 - 0.3, x0, z1, z0, lo, hi - 0.5);
    const b = sign('TO THE BATHS', 3.6, 0.8, { bg: '#20201f', fg: '#f3efe2', border: '#f3efe2', size: 0.8 });
    b.position.set(x0 - 0.42, hi + 1.8, (z0 + z1) / 2 + 3); b.rotation.y = -Math.PI / 2; root.add(b);
  }
  const promRail = (st: Station[]) => {
    for (let i = 0; i < st.length - 1; i++) {
      const a = at(st[i], st[i].prom0 + 0.35), b = at(st[i + 1], st[i + 1].prom0 + 0.35);
      ctx.balusters.run(root, rail, a[0], a[1], b[0], b[1], Y.promenade);
      root.add(beam([a[0], Y.promenade - 0.3, a[1]], [b[0], Y.promenade - 0.3, b[1]], 1.3, 0.6, trim));
    }
  };
  promRail([south(0.4), south(S.x1)]);
  promRail(lineK(0, K.a1, 6));
  // open where the platform of the big slide joins it
  promRail([east(-152.6), east(-HALL.d + 9.6)]);
  const doorAt = (x: number, z: number, y: number, axis: 'x' | 'z', n: number, h = 6.6) => {
    const put = (u0: number, u1: number, y0: number, y1: number, t: number, m: THREE.Material) =>
      root.add(axis === 'z' ? bx(x - t, x, y0, y1, z + u0, z + u1, m) : bx(x + u0, x + u1, y0, y1, z - t, z, m));
    put(-1.35, 1.35, y, y + h, 0.12, door);
    put(-1.6, -1.3, y, y + h + 0.25, 0.22, trim);
    put(1.3, 1.6, y, y + h + 0.25, 0.22, trim);
    put(-1.6, 1.6, y + h, y + h + 0.3, 0.22, trim);
    for (const v of [0.18, 0.55, 0.78]) put(-1.05, 1.05, y + h * v, y + h * v + 0.12, 0.17, trim);
    void n;
  };
  let num = 1;
  for (let z = -153; z > -HALL.d + 4; z -= 4.6) if (Math.abs(z - DOWN.door) > 1) doorAt(154, z, Y.platform, 'z', num++);
  for (let x = 6; x < 134; x += 4.6) doorAt(x, -72, Y.platform, 'x', num++);
  floors.rect(154, 167, -HALL.d, DOWN.z1 - 0.3, Y.promenade);
  floors.rect(154, DOWN.x0 - 0.1, DOWN.z1 - 0.3, DOWN.z0, Y.promenade);
  floors.rect(154, 167, DOWN.z0, -146, Y.promenade);
  floors.fn(0, 136, -72, 0, (x, z) => (x < S.x0 ? Y.promenade : heightAt(z - S.z, S)));
  floors.rect(0, S.x0, S.z, RESTAURANT.z0, Y.promenade);

  // the strip at the foot of the eastern seats: dressing rooms with stairs let into them
  {
    const strip = new Skin(), w = new Skin();
    const cuts = [E.z0, ...UPS.flatMap((u) => [u, u - UP_RUN]), -HALL.d];
    for (let i = 0; i < cuts.length - 1; i++) {
      const open = i % 2 === 1, a = cuts[i], b = cuts[i + 1], st = lineE(a, b);
      if (open) {
        flight(ctx, 'z', a, b, 167.1, 171.9, Y.promenade, Y.stand, { tread: deck, rails: [0], railMat: rail, fillTo: Y.promenade });
        face(w, st, () => -0.05, Y.promenade, Y.stand);
        root.add(bx(167, 172, Y.promenade, Y.stand, b - 0.2, b + 0.1, wall));
        continue;
      }
      tread(strip, st, (s) => s.prom1, () => 0, Y.stand);
      face(w, st, (s) => s.prom1, Y.promenade, Y.stand);
      floors.rect(167, 172, b, a, Y.stand);
      ctx.balusters.run(root, rail, 167.3, a - 0.3, 167.3, b + 0.3, Y.stand);
      root.add(bx(166.7, 167.6, Y.stand - 0.5, Y.stand + 0.06, b, a, trim));
      for (let z = a - 3; z > b + 2.5; z -= 4.6) if (z > DOWN.z0 + 2 || z < DOWN.z1 - 2) doorAt(167, z, Y.promenade, 'z', num++);
      ctx.solid(167, 171.5, b, a, Y.promenade, Y.stand - 0.5);
    }
    root.add(strip.mesh(twoSided), w.mesh(mat(C.cream, { side: THREE.DoubleSide })));
  }
  floors.fn(172, 217, E.z1, E.z0, (x) => heightAt(x - E.x, E));
  // south and corner: dressing-room doors, and a balustrade at the foot of the seats
  {
    const w = new Skin(), strip = new Skin();
    for (const st of [lineS(S.x0, S.x1), lineK(0, K.a1)]) {
      face(w, st, (s) => s.prom1, Y.promenade, Y.stand);
      const edge = st.map((s) => at(s, s.prom1 + 0.1)), step = st.length > 4 ? 2 : 1;
      for (let i = 0; i + step < edge.length; i += step) {
        const [a, b] = [edge[i], edge[i + step]];
        ctx.balusters.run(root, rail, a[0], a[1], b[0], b[1], Y.stand);
        root.add(beam([a[0], Y.stand - 0.35, a[1]], [b[0], Y.stand - 0.35, b[1]], 1.2, 0.8, trim));
      }
      tread(strip, st, (s) => s.prom1, () => 0, Y.stand);
    }
    root.add(w.mesh(mat(C.cream, { side: THREE.DoubleSide })), strip.mesh(twoSided));
    for (let x = S.x0 + 3; x < S.x1; x += 4.6) doorAt(x, S.z + S.prom1, Y.promenade, 'x', num++);
    ctx.solid(S.x0, S.x1, S.z + S.prom1, S.z + S.prom1 + 0.3, Y.promenade, Y.stand + 2.8);
  }
  floors.fn(K.x, 222, K.z, 0, (x, z) => {
    const dx = x - K.x, dz = z - K.z, a = Math.atan2(dx, dz);
    if (a < 0 || a > K.a1) return null;
    return heightAt(Math.hypot(dx, dz) - K.r, corner(a));
  });

  // --- The suit-counter level along the back -----------------------------------------------
  root.add(bx(E.x + E.depth, HALL.w, Y.suits - 0.8, Y.suits, -HALL.d, E.z0, deck));
  floors.rect(E.x + E.depth, HALL.w - 0.5, -HALL.d + 0.5, E.z0, Y.suits);
  // south side: from the restaurant round behind the curve to the stair hall
  const cornerBack = lineK(K.a1, 0, 12).map((s) => at(s, s.depth));
  const back: [number, number][] = [[S.x0, 0], [HALL.w, 0], [HALL.w, -84], [170, -84], ...cornerBack, [S.x0, S.z + S.depth]];
  root.add(slab(back, Y.suits, 0.8, deck));
  floors.fn(S.x0, HALL.w - 0.5, -84, -0.8, (x, z) => {
    if (x <= K.x) return z >= S.z + S.depth ? Y.suits : null;
    const dx = x - K.x, dz = z - K.z, a = Math.atan2(dx, dz);
    if (a > K.a1) return Y.suits;
    return Math.hypot(dx, dz) - K.r >= corner(a).depth ? Y.suits : null;
  });
  // the wedge between the seats and the stair hall, boarded in below that floor
  {
    const p0 = at(corner(K.a1), 0), p1 = at(corner(K.a1), corner(K.a1).depth);
    root.add(slab([[p0[0], -84], [p1[0], -84], p1, p0], Y.suits - 0.8, Y.suits - 0.8 - Y.promenade, boards));
    // guard where that floor ends over the promenade
    ctx.balusters.run(root, rail, p0[0] + 1.2, -83.6, p1[0], p1[1] + 0.6, Y.suits);
    ctx.solid(p0[0] - 1, 180, -84.2, -83, Y.suits - 1, Y.suits + 4);
  }
  // guard rail behind the top row, open at the aisles
  const guard = (a: Station, b: Station) => {
    const p = at(a, a.depth + 0.4), q = at(b, b.depth + 0.4);
    ctx.balusters.run(root, rail, p[0], p[1], q[0], q[1], Y.suits);
    ctx.solid(Math.min(p[0], q[0]) - 0.2, Math.max(p[0], q[0]) + 0.2, Math.min(p[1], q[1]) - 0.2, Math.max(p[1], q[1]) + 0.2, Y.suits, Y.suits + 3.4);
  };
  for (let i = 0; i < AISLES_E.length - 1; i++) guard(east(AISLES_E[i] - 2.6), east(AISLES_E[i + 1] + 2.6));
  for (let i = 0; i < AISLES_S.length - 1; i++) guard(south(AISLES_S[i] + 2.6), south(AISLES_S[i + 1] - 2.6));

  // The suit counter: shelves of rolled black wool suits and white towels behind a long counter
  {
    const wood = mat('#8a6238'), black = mat('#1b1c20'), linen = mat('#eee8da');
    const z0 = -300, z1 = -180, x = 241;
    root.add(bx(x, x + 2.4, Y.suits, Y.suits + 3.3, z0, z1, wood));
    root.add(bx(x - 0.3, x + 2.7, Y.suits + 3.3, Y.suits + 3.55, z0 - 0.3, z1 + 0.3, mat('#a97c4a')));
    for (let z = z0 + 5; z < z1; z += 10) root.add(bx(x - 0.12, x, Y.suits + 0.4, Y.suits + 2.9, z - 4.3, z + 4.3, mat('#7a5430')));
    for (let s = 0; s < 4; s++) root.add(bx(250.4, 253.6, Y.suits + 1.2 + s * 1.9, Y.suits + 1.35 + s * 1.9, z0, z1, wood));
    for (let z = z0; z <= z1; z += 8) root.add(bx(250.4, 253.6, Y.suits, Y.suits + 7.8, z - 0.12, z + 0.12, wood));
    for (let s = 0; s < 4; s++) for (let z = z0 + 1; z < z1; z += 1.35) {
      const towel = Math.floor((z - z0) / 8) % 3 === 2;
      const h = 0.8 + r() * 0.6;
      root.add(bx(250.8, 253.2, Y.suits + 1.35 + s * 1.9, Y.suits + 1.35 + s * 1.9 + h, z - 0.5, z + 0.5, towel ? linen : black));
    }
    ctx.solid(x, x + 2.6, z0, z1, Y.suits, Y.suits + 3.6);
    ctx.solid(250, 253.75, z0, z1, Y.suits, Y.suits + 8);
    const s = sign(['BATHING SUITS & TOWELS'], 26, 2.2, { bg: '#2f4a44', fg: '#f3e6c0', border: '#c9a24a' });
    s.position.set(x - 0.05, Y.suits + 10.5, -240);
    s.rotation.y = -Math.PI / 2;
    root.add(s);
    root.add(bx(x, x + 0.3, Y.suits + 9.2, Y.suits + 11.8, -253.4, -226.6, wood));
    for (const z of [-252, -228]) root.add(bx(x + 0.05, x + 0.3, Y.suits + 3.5, Y.suits + 9.4, z - 0.15, z + 0.15, wood));
  }

  // --- Posts and lamps along the promenade, benches and palms -------------------------------------
  for (let z = -160 - BAY; z > -HALL.d + 12; z -= BAY) {
    ctx.plants.push({ x: 164.8, y: Y.promenade, z: z - 9, kind: 'palm', size: 0.8 + r() * 0.4 });
    slatBench(root, 164.4, Y.promenade, z - 0.5, 7, -Math.PI / 2);
    ctx.solid(163.4, 165.4, z - 4.2, z + 3.2, Y.promenade, Y.promenade + 1.6);
    if (r() < 0.7) seats.push({ x: 164.3, y: Y.promenade + 1.56, z: z - 1.8, ry: -Math.PI / 2 });
    if (r() < 0.6) seats.push({ x: 164.3, y: Y.promenade + 1.56, z: z + 0.6, ry: -Math.PI / 2 });
  }
  for (let x = 14; x < 130; x += 16) ctx.plants.push({ x, y: Y.promenade, z: -62.6, kind: 'palm', size: 0.8 + r() * 0.35 });

  // --- Great paper umbrellas with a ring of seats under them, as on May Day 1896 --------------------------
  for (const [ux, uz, uy] of [[156.1, -81.9, Y.promenade], [158.6, -HALL.d + 15, Y.promenade], [147, -56.5, Y.promenade]] as const) {
    const paper = mat('#d9c08c', { side: THREE.DoubleSide, roughness: 0.8 }), rib = mat('#8a5a34'), R = 5.6;
    const top = new THREE.Mesh(new THREE.ConeGeometry(R, 1.9, 24, 1, true), paper); top.position.set(ux, uy + 9.2, uz); top.castShadow = true; root.add(top);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; root.add(beam([ux, uy + 10.1, uz], [ux + Math.cos(a) * R, uy + 8.22, uz + Math.sin(a) * R], 0.1, 0.14, rib)); }
    root.add(cyl(0.14, 0.16, 10.4, rib, ux, uy, uz, 8), cyl(1.7, 1.7, 0.18, bench, ux, uy + 1.45, uz, 18), cyl(1.3, 1.45, 1.45, rib, ux, uy, uz, 14));
    ctx.solid(ux - 1.5, ux + 1.5, uz - 1.5, uz + 1.5, uy, uy + 3);
  }

  // --- Restaurant: three balconies with a rounded corner over the promenade --------------------------
  {
    const R = RESTAURANT, q = R.round;
    const edge: [number, number][] = [[R.x1, -0.8]];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); edge.push([R.x1 - q + Math.cos(a) * q, R.z0 + q - Math.sin(a) * q]); }
    edge.push([0.4, R.z0]);
    R.levels.forEach((y, i) => {
      const hole: [number, number][][] = i ? [i === 1 ? [[1, -6], [5.4, -6], [5.4, -22.5], [1, -22.5]] : [[1, -27], [5.4, -27], [5.4, -43.5], [1, -43.5]]] : [];
      root.add(slab([[0.2, -0.8], ...edge], y, i ? 0.8 : 0.5, deck, hole));
      floors.fn(0.4, R.x1, R.z0, -0.8, (x, z) => {
        if (i && x < 5.4 && z < (i === 1 ? -6 : -27) && z > (i === 1 ? -22.5 : -43.5)) return null;
        if (x > R.x1 - q && z < R.z0 + q && Math.hypot(x - (R.x1 - q), z - (R.z0 + q)) > q - 0.4) return null;
        return y;
      });
      if (i) for (let k = 1; k < edge.length - 1; k++) {
        const [ax, az] = edge[k], [bx1, bz] = edge[k + 1];
        ctx.balusters.run(root, rail, ax, az, bx1, bz, y);
        root.add(beam([ax, y - 0.6, az], [bx1, y - 0.6, bz], 0.9, 1.5, trim));
      }
      if (i) ctx.balusters.run(root, rail, R.x1 - 0.2, -1.2, R.x1 - 0.2, R.z0 + q, y);
      if (i) ctx.solid(R.x1 - 0.4, R.x1 + 0.2, R.z0 + q, -0.8, y - 0.5, y + 3.4);
      if (i < 2) flight(ctx, 'z', i ? -27 : -6, i ? -45 : -24, 1.2, 5.2, y, R.levels[i + 1], { tread: deck, rails: [1], railMat: rail });
      // joists and a girder under the floor above
      if (i < 2) {
        const under = R.levels[i + 1] - 0.8, h0 = i === 0 ? -6 : -27, h1 = i === 0 ? -22.5 : -43.5;
        for (let z = -3; z > R.z0 + 1; z -= 2.6) {
          const over = z < R.z0 + q ? R.x1 - q + Math.sqrt(Math.max(0, q * q - (R.z0 + q - z) ** 2)) : R.x1;
          root.add(bx(z < h0 + 0.3 && z > h1 - 0.3 ? 5.6 : 0.5, over - 0.6, under - 0.7, under, z - 0.14, z + 0.14, boards));
        }
        for (const x of [12, 28]) root.add(bx(x - 0.35, x + 0.35, under - 1.5, under - 0.7, R.z0 + 0.8, -0.8, trim));
      }
      // tables
      for (let x = 12; x < 42; x += 9.5) for (let z = -8; z > -46; z -= 9) {
        if (x > 34 && z < -40) continue;
        const turn = 0.3 + r() * 0.4;
        cafeTable(root, x, y, z, -turn);
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + turn, cx = x + Math.cos(a) * 2.6, cz = z + Math.sin(a) * 2.6;
          chair(root, cx, y, cz, Math.atan2(x - cx, z - cz) + (r() - 0.5) * 0.3);
          if (r() < 0.45) seats.push({ x: cx, y: y + 1.53, z: cz, ry: Math.atan2(x - cx, z - cz) });
        }
        ctx.solid(x - 1.4, x + 1.4, z - 1.4, z + 1.4, y, y + 2.6);
      }
    });
    for (const [x, z] of [[R.x1 - 1, -16], [R.x1 - 1, -34], [R.x1 - q * 0.32, R.z0 + q * 0.32], [28, R.z0 + 0.8], [12, R.z0 + 0.8]] as const) {
      root.add(bx(x - 0.5, x + 0.5, Y.promenade, 47, z - 0.5, z + 0.5, post));
      ctx.solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5, Y.promenade, 47);
    }
    const s = sign('RESTAURANT', 16, 2, { bg: '#5a2a22', fg: '#f3e0b0', border: '#c9a24a' });
    s.position.set(20, 23.1, R.z0 - 0.55);
    s.rotation.y = Math.PI;
    root.add(s);
  }
  void STAIR; void inUp;
}
