import * as THREE from 'three';
import { HALL, LEVEL, PAVILION, STAIR } from '../siteplan';
import { asGlass, beam, bx, C, cyl, glass, mat, planks, roundArchShape, Skin, slab, type BuildCtx } from '../kit';
import { flight, rng } from './common';
import { windowBay } from './shell';

// The Grand Staircase and the glass-domed pavilion at its head. The steps run
// down west from the pavilion between planted terraces and two facing fronts of
// sash windows; stair towers either side of the pavilion climb to the museum.

const Z = STAIR.z, H = STAIR.shaft / 2; // the shaft is z Z-H .. Z+H
const TOP = LEVEL.suits, FOOT = LEVEL.stand;
/** Paved floor in front of the stair hall: "Elev 15'0"". */
export const FORE = 15;

/** Lift: from the foot of the stairs to the museum, in the south block. */
export const LIFT = { x: 199, z: Z + H + 6.5, stops: [{ x: 192, y: FOOT, z: Z + H + 6.5, yaw: Math.PI / 2 }, { x: 206, y: LEVEL.museum, z: Z + H + 6.5, yaw: -Math.PI / 2 }] };

/** An eagle with raised wings, about `s` ft high, facing local +z. */
function eagle(s: number, m: THREE.Material) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rz = 0, rx = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x * s, y * s, z * s);
    o.rotation.set(rx, 0, rz);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
  };
  add(new THREE.SphereGeometry(0.2 * s, 10, 8).scale(0.85, 1.5, 0.8), 0, 0.42, 0);
  add(new THREE.SphereGeometry(0.1 * s, 8, 6), 0, 0.8, 0.06);
  add(new THREE.ConeGeometry(0.04 * s, 0.12 * s, 6), 0, 0.79, 0.17, 0, Math.PI / 2);
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.1 * s, (0.62 - i * 0.08) * s, 0.05 * s), k * (0.2 + i * 0.1), 0.62 + (3 - i) * 0.05, -0.04, k * -(0.35 + i * 0.16));
  add(new THREE.BoxGeometry(0.22 * s, 0.3 * s, 0.05 * s), 0, 0.08, -0.12, 0, 0.5);
  return g;
}

export function buildStairHall(ctx: BuildCtx) {
  const { root, floors } = ctx;
  const deck = planks(), wall = mat(C.cream), trim = mat(C.trim), rail = mat(C.rail), boards = mat(C.boards);
  const stone = mat('#d9d2bd'), soil = mat('#4d3d2a', { roughness: 1 }), green = mat(C.green), slate = mat(C.slate);
  const r = rng(9);
  const B = STAIR.block;

  // --- Front floor and the vault over the plunge ------------------------------------------
  root.add(slab([[154, Z - H - B.d], [196, Z - H - B.d], [196, Z + H + B.d], [154, Z + H + B.d]], FORE, 1, deck));
  floors.rect(154, 187, Z - H - B.d, Z + H + B.d, FORE);
  for (const z of [Z - H - B.d, Z + H + B.d]) {
    root.add(bx(154, 167, LEVEL.promenade, FORE, z - 0.3, z + 0.3, trim));
    // a step up from the promenade
    const s = Math.sign(z - Z);
    root.add(bx(154, 167, LEVEL.promenade, LEVEL.promenade + 0.75, z, z + s * 1.2, stone));
    floors.rect(154, 167, z, z + s * 1.2, LEVEL.promenade + 0.75);
  }
  // Alcove of the fresh-water plunge below: side walls, back wall, three arches to the tanks
  root.add(bx(154, 204, LEVEL.platform - 1, FORE - 1, Z - H - 0.6, Z - H, wall), bx(154, 204, LEVEL.platform - 1, FORE - 1, Z + H, Z + H + 0.6, wall));
  root.add(bx(203, 204, LEVEL.platform - 1, FORE + 7, Z - H, Z + H, wall));
  ctx.solid(154, 204, Z - H - 0.6, Z - H, 3, FORE - 0.8);
  ctx.solid(154, 204, Z + H, Z + H + 0.6, 3, FORE - 0.8);
  {
    const w = STAIR.shaft, s = new THREE.Shape([[-w / 2, 5], [w / 2, 5], [w / 2, FORE], [-w / 2, FORE]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const x of [-11.6, 0, 11.6]) {
      const a = roundArchShape(9.6, 8.2);
      const p = new THREE.Path(a.getPoints().map((q) => new THREE.Vector2(q.x + x, q.y + 5.01)));
      s.holes.push(p);
      if (x) ctx.solid(153.4, 154.4, Z + x / 2 - 0.9 + Math.sign(x) * 0, Z + x / 2 + 0.9, 3, FORE - 1);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    g.translate(153.5, 0, Z);
    const m = new THREE.Mesh(g, wall);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  // edge of the front floor over the tanks
  ctx.balusters.run(root, rail, 154.4, Z - H - B.d, 154.4, Z + H + B.d, FORE);
  root.add(bx(153.4, 154.8, FORE - 1.2, FORE, Z - H - B.d, Z + H + B.d, trim));

  // --- Foot landing at 22 ft, joined to the seats either side --------------------------------
  const L = STAIR.foot;
  root.add(bx(L.x0, L.x1, FOOT - 0.8, FOOT, Z - H - B.d, Z + H + B.d, deck));
  floors.rect(L.x0, L.x1, Z - H - B.d, Z + H + B.d, FOOT);
  for (const s of [-1, 1]) {
    const a = Z + s * (H + 3), b = Z + s * (H + B.d);
    root.add(slab(s < 0 ? [[167, b], [L.x0, b], [L.x0, a], [167, a]] : [[165, a], [L.x0, a], [L.x0, b], [165, b]], FOOT, 0.7, deck));
    floors.rect(s < 0 ? 167 : 165, L.x0, a, b, FOOT);
    ctx.balusters.run(root, rail, s < 0 ? 167.4 : 165.4, a, L.x0, a, FOOT);
    ctx.balusters.run(root, rail, s < 0 ? 167.4 : 165.4, a, s < 0 ? 167.4 : 165.4, b, FOOT);
    for (const x of [168.5, 178]) root.add(bx(x - 0.4, x + 0.4, FORE, FOOT - 0.7, a - 0.4, a + 0.4, trim));
    // the side stairs down to the promenade
    const c = Z + s * 14;
    flight(ctx, 'x', L.x0, L.x0 - 12, c - 5, c + 5, FOOT, FORE, { tread: stone, fillTo: FORE, rails: [0, 1], railMat: rail });
  }
  // between the side stairs: a planted bank with a balustrade
  root.add(bx(176, L.x0, FORE, FOOT - 0.4, Z - 9, Z + 9, wall));
  root.add(bx(176.6, L.x0 - 0.4, FOOT - 0.4, FOOT - 0.1, Z - 8.4, Z + 8.4, soil));
  ctx.solid(176, L.x0, Z - 9, Z + 9, FORE, FOOT + 2.5);
  ctx.balusters.run(root, rail, L.x0 + 0.3, Z - 9, L.x0 + 0.3, Z + 9, FOOT);
  for (let i = 0; i < 9; i++) ctx.plants.push({ x: 178 + r() * 7.5, y: FOOT - 0.2, z: Z - 7.5 + i * 1.9, kind: i % 4 === 1 ? 'palm' : 'fern', size: 0.7 + r() * 0.5 });

  // --- The flights, and the terraces beside them -----------------------------------------------
  const W = STAIR.width / 2;
  let prev = 0;
  STAIR.flights.forEach((f, i) => {
    flight(ctx, 'x', f.x0, f.x1, Z - W, Z + W, f.y0, f.y1, { tread: stone, fillTo: f.y1 - 2.2, rails: [0, 1], railMat: rail });
    const next = STAIR.flights[i + 1];
    if (next) {
      root.add(bx(next.x0, f.x1, f.y1 - 2.2, f.y1, Z - W, Z + W, stone));
      floors.rect(next.x0, f.x1, Z - W, Z + W, f.y1);
      for (const s of [-1, 1]) ctx.balusters.run(root, rail, f.x1, Z + s * (W - 0.2), next.x0, Z + s * (W - 0.2), f.y1);
    }
    // terraces step down with the flights, two to each
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const span = i === 0 ? f.x0 - f.x1 : (STAIR.flights[i - 1].x1 - f.x1);
      const x1 = (i === 0 ? f.x0 : STAIR.flights[i - 1].x1) - (span * k) / 2, x0 = x1 - span / 2;
      const y = f.y0 - 0.6 - ((f.y0 - f.y1) * k) / 2;
      const za = Z + s * (W + 0.1), zb = Z + s * H;
      root.add(bx(x0, x1, y - 7, y, za, zb, wall));
      root.add(bx(x0, x0 + 0.7, y - 7, y + 0.8, za, zb, trim));
      root.add(bx(x0 + 0.7, x1, y, y + 0.35, za + s * 0.4, zb - s * 0.2, soil));
      ctx.solid(x0, x1, Math.min(za, zb), Math.max(za, zb), y - 8, y + 3);
      const zm = (za + zb) / 2;
      ctx.plants.push({ x: (x0 + x1) / 2, y: y + 0.3, z: zm + (r() - 0.5) * 3, kind: 'palm', size: 1 + r() * 0.7 });
      for (let q = 0; q < 6; q++) ctx.plants.push({ x: x0 + 1 + r() * (x1 - x0 - 1.4), y: y + 0.3, z: zm + (r() - 0.5) * 10, kind: 'fern', size: 0.6 + r() * 0.6 });
    }
    prev = f.y1;
  });
  void prev;

  // --- The facing fronts: three storeys of sash windows with plaster garlands ----------------------
  for (const s of [-1, 1]) {
    const zf = Z + s * H, zb = Z + s * (H + B.d);
    // ground storeys solid; the front is a skin of piers and window heads
    const doorY = FOOT;
    root.add(bx(B.x0 + 0.6, B.x1, 4, 72, Math.min(zf + s * 0.9, zb), Math.max(zf + s * 0.9, zb), boards));
    ctx.solid(B.x0, B.x1, Math.min(zf, zb), Math.max(zf, zb), -5, LEVEL.museum - 1.2);
    const n = 7, w = (B.x1 - B.x0) / n;
    const storeys = [{ y0: 38, y1: 47.6 }, { y0: 50, y1: 59.6 }, { y0: 61.6, y1: 70.4 }];
    root.add(bx(B.x0, B.x1, 4, 38, zf, zf + s * 0.9, wall));
    for (const st of storeys) {
      root.add(bx(B.x0, B.x1, st.y0 - 2, st.y0, zf - s * 0.25, zf + s * 0.9, trim));
      for (let i = 0; i < n; i++) {
        const xa = B.x0 + i * w, xm = xa + w / 2;
        root.add(bx(xa, xm - 1.9, st.y0, st.y1, zf, zf + s * 0.9, wall), bx(xm + 1.9, xa + w, st.y0, st.y1, zf, zf + s * 0.9, wall));
        root.add(bx(xm - 1.9, xm + 1.9, st.y0, st.y0 + 1.4, zf, zf + s * 0.9, wall), bx(xm - 1.9, xm + 1.9, st.y1 - 1.6, st.y1, zf, zf + s * 0.9, wall));
        windowBay(root, 'x', zf + s * 0.45, xm - 1.9, xm + 1.9, st.y0 + 1.4, st.y1 - 1.6, 1, 2, trim);
        root.add(bx(xm - 2.4, xm + 2.4, st.y1 - 1.5, st.y1 - 1.1, zf - s * 0.35, zf + s * 0.2, trim));
        root.add(bx(xm - 2.2, xm + 2.2, st.y0 + 1.1, st.y0 + 1.5, zf - s * 0.4, zf + s * 0.2, trim));
        // a garland under each head
        const pts = Array.from({ length: 7 }, (_, k) => new THREE.Vector3(xm - 1.5 + k * 0.5, st.y1 - 0.45 - Math.sin((k / 6) * Math.PI) * 0.5, zf - s * 0.12));
        const g = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.14, 5), trim);
        g.castShadow = true;
        root.add(g);
      }
      for (let i = 0; i <= n; i++) root.add(bx(B.x0 + i * w - 0.45, B.x0 + i * w + 0.45, st.y0, st.y1, zf - s * 0.18, zf + s * 0.1, trim));
    }
    root.add(bx(B.x0 - 0.4, B.x1, 70.4, 72.4, zf - s * 0.7, zf + s * 0.9, trim));
    // the west end of the block, facing the foot landing
    root.add(bx(B.x0, B.x0 + 0.6, 4, 72, Math.min(zf, zb), Math.max(zf, zb), wall));
    for (const y of [40, 52, 63]) windowBay(root, 'z', B.x0 - 0.05, zf + s * 4, zf + s * 9, y, y + 6, 2, 2, trim);
    // lift gate or door on the landing
    const zm = zf + s * 6.5;
    const gate = mat('#3f3a34', { metalness: 0.4, roughness: 0.5 });
    root.add(bx(B.x0 - 0.25, B.x0, doorY, doorY + 8.6, zm - 3, zm + 3, trim));
    root.add(bx(B.x0 - 0.35, B.x0 - 0.2, doorY, doorY + 7.6, zm - 2.3, zm + 2.3, mat('#2a2622')));
    if (s > 0) {
      for (let k = -2.1; k <= 2.1; k += 0.42) root.add(bx(B.x0 - 0.5, B.x0 - 0.38, doorY, doorY + 7.4, zm + k - 0.05, zm + k + 0.05, gate));
      for (const h of [0.6, 3.6, 7.2]) root.add(bx(B.x0 - 0.52, B.x0 - 0.36, doorY + h, doorY + h + 0.16, zm - 2.3, zm + 2.3, gate));
    } else root.add(bx(B.x0 - 0.45, B.x0 - 0.3, doorY + 0.2, doorY + 7.2, zm - 2, zm + 2, mat('#6f7f70')));
  }

  // --- Pavilion: upper landing, arched east windows with eagles, dome, stair towers ----------------
  const P = PAVILION, P0 = P.x0, P1 = P.x1, zn = Z - P.half, zs = Z + P.half;
  const TW = P.half - H; // depth of each stair tower
  root.add(bx(P0, P1, TOP - 1, TOP, zn, zs, mat('#cfc6b0', { surface: 'paving' })));
  root.add(bx(P0 - 0.2, STAIR.flights[0].x0 + 0.2, TOP - 9, TOP - 0.02, Z + W, Z + H, wall), bx(P0 - 0.2, STAIR.flights[0].x0 + 0.2, TOP - 9, TOP - 0.02, Z - H, Z - W, wall));
  floors.fn(P0, P1 - 0.6, zn + 0.6, zs - 0.6, (x, z) => (Math.abs(z - Z) < W && x < STAIR.flights[0].x0 ? null : TOP));
  // foundation down to the yard
  root.add(bx(P0, P1, 20, TOP - 1, zn, zs, mat(C.concrete)));
  // the edge of the landing over the terraces
  for (const s of [-1, 1]) {
    ctx.balusters.run(root, rail, P0 + 0.4, Z + s * W, P0 + 0.4, Z + s * H, TOP);
    ctx.balusters.run(root, rail, P0 + 0.4, Z + s * (W - 0.2), STAIR.flights[0].x0, Z + s * (W - 0.2), TOP);
  }
  // east wall: four round-headed windows between pylons
  const eaves = 72;
  {
    const s = new THREE.Shape([[-H, TOP], [H, TOP], [H, eaves], [-H, eaves]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (let i = 0; i < 4; i++) {
      const c = -H + 4.5 + i * 9;
      const a = roundArchShape(6.4, 17);
      s.holes.push(new THREE.Path(a.getPoints().map((q) => new THREE.Vector2(q.x + c, q.y + TOP + 3))));
      windowBay(root, 'z', P1 - 0.3, Z + c - 3.2, Z + c + 3.2, TOP + 3, TOP + 19.8, 2, 5, trim);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false });
    g.rotateY(-Math.PI / 2);
    g.translate(P1, 0, Z);
    const m = new THREE.Mesh(g, wall);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    for (let i = 0; i <= 4; i++) {
      const z = Z - H + i * 9;
      root.add(bx(P1 - 2, P1 + 0.8, TOP - 28, TOP + 14, z - 1, z + 1, trim));
      root.add(bx(P1 - 2.3, P1 + 1, TOP + 14, TOP + 15, z - 1.3, z + 1.3, trim));
      const e = eagle(3.6, mat('#e6dcc0'));
      e.position.set(P1 - 1.2, TOP + 15, z);
      e.rotation.y = -Math.PI / 2;
      root.add(e);
    }
    root.add(bx(P1 - 1.4, P1 + 1.2, eaves - 0.8, eaves + 0.8, Z - H, Z + H, trim));
  }
  ctx.solid(P1 - 1, P1 + 0.5, zn, zs, 20, eaves);
  // cross walls between the landing and the towers, with broad openings
  for (const s of [-1, 1]) {
    const z = Z + s * H, z1 = z + s * 0.7;
    root.add(bx(P0, 264, TOP, eaves, z, z1, wall), bx(284, P1, TOP, eaves, z, z1, wall), bx(264, 284, TOP + 11, eaves, z, z1, wall));
    root.add(bx(263.4, 284.6, TOP + 10.4, TOP + 11.6, z - s * 0.3, z1 + s * 0.3, trim));
    for (const x of [264, 284]) root.add(bx(x - 0.6, x + 0.6, TOP, TOP + 11, z - s * 0.3, z1 + s * 0.3, trim));
    ctx.solid(P0, 264, Math.min(z, z1), Math.max(z, z1), TOP - 1, eaves);
    ctx.solid(284, P1, Math.min(z, z1), Math.max(z, z1), TOP - 1, eaves);
  }
  // the dome: ribs and glass on a glazed drum
  {
    const cx = (P0 + P1) / 2, R = H + 1, base = eaves + 5, rise = 13;
    // flat roof between dome and walls
    root.add(slab([[P0, Z - H], [P1, Z - H], [P1, Z + H], [P0, Z + H]], eaves + 0.8, 0.6, boards, [Array.from({ length: 24 }, (_, i) => [cx + Math.cos((i / 24) * Math.PI * 2) * (R - 1.2), Z + Math.sin((i / 24) * Math.PI * 2) * (R - 1.2)] as [number, number])]));
    const panes = new Skin();
    const N = 24, M = 6;
    const pt = (i: number, j: number): [number, number, number] => {
      const a = (i / N) * Math.PI * 2, f = (j / M) * (Math.PI / 2) * 0.93;
      return [cx + Math.cos(a) * Math.cos(f) * (R - 1.4), base + Math.sin(f) * rise, Z + Math.sin(a) * Math.cos(f) * (R - 1.4)];
    };
    for (let i = 0; i < N; i++) {
      const a = pt(i, 0), b = pt(i + 1, 0);
      panes.quad([a[0], eaves + 0.8, a[2]], [b[0], eaves + 0.8, b[2]], b, a, [0, 0, 2, 1.5]);
      for (let j = 0; j < M; j++) panes.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), [0, j, 2 - (j / M) * 1.4, j + 1]);
      if (i % 2 === 0) {
        for (let j = 0; j < M; j++) root.add(beam(pt(i, j), pt(i, j + 1), 0.35, 0.5, trim));
        root.add(beam([a[0], eaves + 0.6, a[2]], a, 0.5, 0.5, trim));
      }
      for (const j of [0, 3]) root.add(beam(pt(i, j), pt(i + 1, j), 0.4, 0.45, trim));
    }
    root.add(asGlass(panes.mesh(glass(), false)));
    root.add(cyl(2.4, 2.4, 3.2, trim, cx, base + rise - 0.6, Z, 12));
    const cap = new THREE.Mesh(new THREE.SphereGeometry(2.8, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), slate);
    cap.position.set(cx, base + rise + 2.6, Z);
    root.add(cap, cyl(0.18, 0.1, 5, trim, cx, base + rise + 5, Z, 6));
  }
  // stair towers: museum level down to the landing in two flights each
  const M = LEVEL.museum, mid = (M + TOP) / 2;
  for (const s of [-1, 1]) {
    const z0 = Z + s * H, z1 = Z + s * P.half;
    const zz = (k: number) => z0 + s * k; // distance out from the shaft wall
    // outer walls with tall windows
    const top = 88;
    const wa = Math.min(z1, z1 + s * 0.8), wb = Math.max(z1, z1 + s * 0.8);
    for (const [x0, x1] of [[P0, 260], [268, 278], [286, P1 + 0.4]] as const) root.add(bx(x0, x1, 20, top, wa, wb, wall));
    for (const [x0, x1] of [[260, 268], [278, 286]] as const) {
      root.add(bx(x0, x1, 20, TOP + 6, wa, wb, wall), bx(x0, x1, 82, top, wa, wb, wall));
      windowBay(root, 'x', z1 + s * 0.4, x0, x1, TOP + 6, 82, 3, 7, trim);
    }
    root.add(bx(P1 - 0.4, P1 + 0.4, TOP - 28, TOP + 8, Math.min(z0, z1), Math.max(z0, z1), wall), bx(P1 - 0.4, P1 + 0.4, 80, top, Math.min(z0, z1), Math.max(z0, z1), wall));
    windowBay(root, 'z', P1, Math.min(zz(3), zz(TW - 3)), Math.max(zz(3), zz(TW - 3)), TOP + 8, 80, 6, 6, trim);
    root.add(bx(P1 - 0.4, P1 + 0.4, TOP + 8, 80, zz(0), zz(3), wall), bx(P1 - 0.4, P1 + 0.4, TOP + 8, 80, zz(TW - 3), zz(TW), wall));
    root.add(bx(P0, P1, eaves, top, Math.min(z0, z0 + s * 0.7), Math.max(z0, z0 + s * 0.7), wall));
    ctx.solid(P0, P1, wa, wb, 20, top);
    ctx.solid(P0, P1, Math.min(z0, z0 + s * 0.7), Math.max(z0, z0 + s * 0.7), eaves - 1, top);
    root.add(bx(P0 - 1, P1 + 1.4, top, top + 1.2, Math.min(z0 - s * 0.6, z1 + s * 1.6), Math.max(z0 - s * 0.6, z1 + s * 1.6), trim));
    // roof and cupola
    const cx = (P0 + P1) / 2, cz = (z0 + z1) / 2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 9, 4, 1), slate);
    roof.rotation.y = Math.PI / 4;
    const rg = new THREE.Group();
    rg.add(roof);
    rg.scale.set((P1 - P0) / Math.SQRT2 + 1, 1, TW / Math.SQRT2 + 1);
    rg.position.set(cx, top + 5.7, cz);
    root.add(rg);
    root.add(cyl(4.2, 4.2, 5, trim, cx, top + 5, cz, 12));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), slate);
    dome.position.set(cx, top + 10, cz);
    root.add(dome, cyl(0.2, 0.1, 6, trim, cx, top + 14.5, cz, 6));

    // flights: A goes east along the outer wall, B comes back west beside it
    const a0 = zz(TW - 8), a1 = zz(TW - 1), b0 = zz(TW - 17), b1 = zz(TW - 10);
    flight(ctx, 'x', 257, 283, a0, a1, M, mid, { tread: deck, rails: s > 0 ? [0] : [1], railMat: rail });
    root.add(bx(283, P1 - 0.4, mid - 0.7, mid, Math.min(a1, b0), Math.max(a1, b0), deck));
    floors.rect(283, P1 - 0.8, a1, b0, mid);
    flight(ctx, 'x', 283, 259, b0, b1, mid, TOP, { tread: deck, rails: [0, 1], railMat: rail });
    ctx.balusters.run(root, rail, 283.2, a0, 283.2, b1, mid);
    // the bridge from the museum over the roof of the east strip
    root.add(bx(HALL.cols[2], 257, M - 0.8, M, Math.min(zz(TW - 9), a1 + s), Math.max(zz(TW - 9), a1 + s), deck));
    floors.rect(HALL.cols[2] - 1, 257, zz(TW - 9), a1, M);
    ctx.balusters.run(root, rail, P0, zz(TW - 9), 257, zz(TW - 9), M);
    ctx.balusters.run(root, rail, 257, zz(TW - 9), 257, a0, M);
    // west wall of the tower, open at the bridge and at the suit-counter level
    root.add(bx(P0 - 0.4, P0 + 0.4, TOP + 9, M - 0.8, Math.min(z0, z1), Math.max(z0, z1), wall));
    root.add(bx(P0 - 0.4, P0 + 0.4, TOP, top, Math.min(zz(0), zz(TW - 18)), Math.max(zz(0), zz(TW - 18)), wall));
    root.add(bx(P0 - 0.4, P0 + 0.4, M + 9, top, Math.min(z0, z1), Math.max(z0, z1), wall));
    root.add(bx(P0 - 0.4, P0 + 0.4, M, M + 9, Math.min(zz(TW - 18), zz(TW - 9)), Math.max(zz(TW - 18), zz(TW - 9)), wall));
    root.add(bx(P0 - 0.4, P0 + 0.4, TOP, TOP + 9, Math.min(zz(TW - 18), zz(TW - 14)), Math.max(zz(TW - 18), zz(TW - 14)), wall));
    ctx.solid(P0 - 0.4, P0 + 0.4, Math.min(zz(0), zz(TW - 14)), Math.max(zz(0), zz(TW - 14)), TOP - 1, TOP + 9);
    ctx.solid(P0 - 0.4, P0 + 0.4, Math.min(zz(0), zz(TW - 9)), Math.max(zz(0), zz(TW - 9)), M - 1, top);
    // the strip outside the seats is continuous past the tower door
    floors.rect(246, P0 + 0.6, zz(TW - 14), a1, TOP);
    // side walls of the bridge
    for (const k of [TW - 9.4, TW - 0.4]) root.add(bx(HALL.cols[2], P0, M, M + 11, Math.min(zz(k), zz(k + 0.4)), Math.max(zz(k), zz(k + 0.4)), wall));
    ctx.solid(HALL.cols[2], P0, Math.min(zz(TW - 9.4), zz(TW - 9)), Math.max(zz(TW - 9.4), zz(TW - 9)), M - 1, M + 10);
    ctx.solid(HALL.cols[2], P0, Math.min(zz(TW - 0.4), zz(TW)), Math.max(zz(TW - 0.4), zz(TW)), M - 1, M + 10);
    root.add(bx(HALL.cols[2], P0, M + 11, M + 11.8, Math.min(zz(TW - 9.4), zz(TW)), Math.max(zz(TW - 9.4), zz(TW)), boards));
  }
  // palms on the landing, lamps down the stairs
  for (const [x, z] of [[288, Z - 14], [288, Z + 14], [288, Z - 5], [288, Z + 5]] as const) ctx.plants.push({ x, y: TOP, z, kind: 'palm', size: 1 });
  for (const f of STAIR.flights) for (const s of [-1, 1]) {
    const x = f.x1 - 1.2, z = Z + s * (W + 0.3), y = f.y1;
    root.add(cyl(0.22, 0.14, 8.5, mat(C.iron), x, y, z, 8));
    ctx.arcLamp(x, y + 9.3, z, 0);
  }
  void green;
}
