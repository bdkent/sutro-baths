import * as THREE from 'three';
import { bayZ, HALL, LEVEL, PAVILION, STAIR } from '../siteplan';
import { asGlass, beam, bx, C, cyl, glass, mat, pipe, planks, roundArchShape, Skin, slab, type BuildCtx } from '../kit';
import { eagle, swag } from './animals';
import { cornice, flight, rng, sign } from './common';
import { slatBench } from './furniture';
import { windowBay } from './shell';

// The Grand Staircase and the glass-roofed pavilion at its head. The steps run
// down west from the pavilion between planted terraces and two facing fronts of
// sash windows; stair towers either side of the pavilion climb to the museum.

const Z = STAIR.z, H = STAIR.shaft / 2; // the shaft is z Z-H .. Z+H
const TOP = LEVEL.suits, FOOT = LEVEL.stand;
/** Paved floor in front of the stair hall: "Elev 15'0"". */
export const FORE = 15;

/** Lift: from the foot of the stairs to the museum, in the south block. */
export const LIFT = { x: 199, z: Z + H + 6.5, stops: [{ x: 192, y: FOOT, z: Z + H + 6.5, yaw: Math.PI / 2 }, { x: 206, y: LEVEL.museum, z: Z + H + 6.5, yaw: -Math.PI / 2 }] };

export function buildStairHall(ctx: BuildCtx) {
  const { root, floors } = ctx;
  const deck = planks(), wall = mat(C.cream), trim = mat(C.trim), rail = mat(C.rail), boards = mat(C.boards);
  const stone = mat('#d9d2bd'), soil = mat('#4d3d2a', { roughness: 1 }), green = mat(C.green), slate = mat(C.slate);
  const r = rng(9);
  const B = STAIR.block;

  // --- Front floor and the vault over the plunge ------------------------------------------
  // a well on each side for the stairs on down to the pools, just outside the walls of the plunge
  const wells = [-1, 1].map((s) => { const a = Z + s * (H + 0.6), b = a + s * 5.4; return { s, a, b, z0: Math.min(a, b), z1: Math.max(a, b) }; });
  const WELL = { x0: 155.2, x1: 171, foot: 156.5 };
  root.add(slab([[154, Z - H - B.d], [196, Z - H - B.d], [196, Z + H + B.d], [154, Z + H + B.d]], FORE, 1, deck, wells.map((w): [number, number][] => [[WELL.x0, w.z0], [WELL.x1, w.z0], [WELL.x1, w.z1], [WELL.x0, w.z1]])));
  floors.fn(154, 187, Z - H - B.d, Z + H + B.d, (x, z) => (x > WELL.x0 && x < WELL.x1 && wells.some((w) => z > w.z0 && z < w.z1) ? null : FORE));
  for (const w of wells) wayDown(w);
  /** From the floor at the foot of the Grand Staircase down to the walk round the pools. */
  function wayDown({ s, a, b, z0, z1 }: (typeof wells)[number]) {
    const P = LEVEL.platform, top = FORE - 1, end = Z + s * (H + B.d), back = WELL.x1 + 0.4, iron = mat('#e9e6dc', { roughness: 0.4, metalness: 0.2 });
    const across = (u: number, v: number): [number, number] => [Math.min(u, v), Math.max(u, v)];
    flight(ctx, 'x', WELL.x1, WELL.foot, z0, z1, FORE, P, { tread: stone, fillTo: P - 0.4 });
    // the bay it stands in: a floor, a back wall, a side wall, and a boarded partition along the steps
    root.add(bx(154, back, P - 0.9, P, ...across(a, end), mat('#d8d2c2', { surface: 'paving' })));
    // (and the sill between it and the tiles of the plunge)
    root.add(bx(154, 158, P - 0.9, P, ...across(Z + s * H, a), deck));
    floors.rect(154, 158, ...across(Z + s * (H - 0.1), a + s * 0.1), P);
    floors.rect(154, WELL.foot, ...across(a, end), P);
    floors.rect(WELL.foot, back - 0.2, ...across(b + s * 0.3, end), P);
    root.add(bx(back, back + 0.5, P - 0.9, top, ...across(a, end), wall), bx(154, back + 0.5, P - 0.9, top, ...across(end - s * 0.4, end), wall), bx(WELL.foot, back, P, top, ...across(b, b + s * 0.3), boards));
    root.add(bx(WELL.foot - 0.35, WELL.foot, P, top, ...across(b - s * 0.05, b + s * 0.35), trim));
    ctx.solid(WELL.foot - 0.3, back, ...across(b, b + s * 0.3), P, FORE - 0.8);
    ctx.solid(back, back + 0.5, ...across(a, end), P, FORE - 0.8);
    ctx.solid(154, back, ...across(end - s * 0.4, end), P, LEVEL.promenade - 0.3);
    slatBench(root, 164.5, P, end - s * 1.35, 8, s < 0 ? 0 : Math.PI);
    // a handrail on brackets down each wall
    for (const [v, w] of [[a + s * 0.3, a], [b - s * 0.3, b]] as const) {
      root.add(pipe([WELL.x1 - 0.3, FORE + 2.7, v], [WELL.foot, P + 2.9, v], 0.085, iron, 10));
      for (const f of [0.1, 0.5, 0.92]) { const x = WELL.x1 - 0.3 + (WELL.foot - WELL.x1 + 0.3) * f, y = FORE + 2.7 + (P - FORE + 0.2) * f; if (y < top) root.add(pipe([x, y - 0.06, v], [x, y - 0.3, w], 0.045, iron, 6)); }
    }
    // balusters round the well above, and a board to point the way
    for (const v of [a - s * 0.2, b + s * 0.2]) {
      ctx.balusters.run(root, rail, WELL.x0 + 0.2, v, WELL.x1, v, FORE);
      ctx.solid(WELL.x0, WELL.x1 + 0.1, v - 0.15, v + 0.15, FORE - 0.9, FORE + 3.4);
    }
    const zs = a - s * 2.6, board = sign([s < 0 ? 'TO THE POOLS  \u2192' : '\u2190  TO THE POOLS'], 4, 1, { bg: '#20201f', fg: '#f3efe2', border: '#f3efe2', size: 0.9 });
    board.position.set(WELL.x1 + 0.16, FORE + 4.3, zs); board.rotation.y = Math.PI / 2;
    root.add(board, bx(WELL.x1 - 0.02, WELL.x1 + 0.14, FORE + 3.7, FORE + 4.9, zs - 2.1, zs + 2.1, mat('#5b3b24')));
    for (const k of [-1.9, 1.9]) root.add(bx(WELL.x1 - 0.14, WELL.x1 + 0.1, FORE, FORE + 5, zs + k - 0.12, zs + k + 0.12, mat('#5b3b24')));
    ctx.solid(WELL.x1 - 0.2, WELL.x1 + 0.2, zs - 2.1, zs + 2.1, FORE, FORE + 5);
  }
  for (const z of [Z - H - B.d, Z + H + B.d]) {
    root.add(bx(154, 167, LEVEL.promenade, FORE, z - 0.3, z + 0.3, trim));
    // a step up from the promenade
    const s = Math.sign(z - Z);
    root.add(bx(154, 167, LEVEL.promenade, LEVEL.promenade + 0.75, z, z + s * 1.2, stone));
    floors.rect(154, 167, z, z + s * 1.2, LEVEL.promenade + 0.75);
  }
  // Alcove of the fresh-water plunge below: side and back walls, and an open front on paired posts
  root.add(bx(158, 204, LEVEL.platform - 1, FORE - 1, Z - H - 0.6, Z - H, wall), bx(158, 204, LEVEL.platform - 1, FORE - 1, Z + H, Z + H + 0.6, wall));
  root.add(bx(203, 204, LEVEL.platform - 1, FORE + 7, Z - H, Z + H, wall));
  ctx.solid(158, 204, Z - H - 0.6, Z - H, 3, FORE - 0.8);
  ctx.solid(158, 204, Z + H, Z + H + 0.6, 3, FORE - 0.8);
  root.add(bx(153.7, 154.5, FORE - 3.6, FORE - 1, Z - H - B.d, Z + H + B.d, wall), bx(153.4, 154.7, FORE - 3.9, FORE - 3.4, Z - H - B.d, Z + H + B.d, trim));
  for (let z = Z - H - B.d + 0.4; z < Z + H + B.d; z += 1.25) root.add(bx(153.4, 153.8, FORE - 1.9, FORE - 1.3, z, z + 0.6, trim));
  for (const z of [Z - H - 6.4, Z - 7.6, Z + 8.6, Z + H + 6]) for (const k of [-0.55, 0.55]) {
    root.add(cyl(0.32, 0.36, FORE - 3.8 - LEVEL.platform, trim, 155.2, LEVEL.platform, z + k, 10), bx(154.7, 155.7, FORE - 4.4, FORE - 3.8, z + k - 0.5, z + k + 0.5, trim));
    ctx.solid(154.8, 155.6, z + k - 0.4, z + k + 0.4, LEVEL.platform, FORE - 2);
  }
  // the house clock on the column beside it, and the way to the showers
  {
    const [cx, , cz] = [156.04, 0, bayZ(5)], dark = mat('#2f2c2a');
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.3, 24), mat('#f4efe0')); face.rotation.z = Math.PI / 2; face.position.set(cx - 2.2, 16.4, cz);
    root.add(face, bx(cx - 2.6, cx - 0.9, 13.6, 17.8, cz - 0.55, cz + 0.55, mat('#5b3b24')), bx(cx - 2.4, cx - 2.34, 16.35, 17.1, cz - 0.05, cz + 0.05, dark), bx(cx - 2.4, cx - 2.34, 16.35, 16.45, cz - 0.05, cz + 0.55, dark));
    face.position.x = cx - 2.65; for (const m of root.children.slice(-2)) m.position.x -= 0.45;
    for (const ry of [0, Math.PI]) { const s = sign('SHOWERS', 4, 0.95, { bg: '#20201f', fg: '#f3efe2', border: '#f3efe2', size: 0.9 }); s.position.set(cx - 4.2, 11.6, bayZ(6) + (ry ? -0.06 : 0.06)); s.rotation.y = ry; root.add(s); }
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
    // posts under it: one beside the well, one by the side stairs
    for (const [x, z] of [[168, Z + s * (H + 6.9)], [178, a]] as const) { root.add(bx(x - 0.4, x + 0.4, FORE, FOOT - 0.7, z - 0.4, z + 0.4, trim)); ctx.solid(x - 0.4, x + 0.4, z - 0.4, z + 0.4, FORE, FOOT - 0.7); }
    // the side stairs down to the promenade
    const c = Z + s * 14;
    flight(ctx, 'x', L.x0, L.x0 - 12, c - 5, c + 5, FOOT, FORE, { tread: stone, fillTo: FORE, rails: [0, 1], railMat: rail });
  }
  // between the side stairs: a planted bank with a balustrade
  root.add(bx(176, L.x0, FORE, FOOT - 0.4, Z - 9, Z + 9, wall));
  root.add(bx(176.6, L.x0 - 0.4, FOOT - 0.4, FOOT - 0.1, Z - 8.4, Z + 8.4, soil));
  ctx.solid(176, L.x0, Z - 9, Z + 9, FORE, FOOT + 2.5);
  cornice(root, [176, FOOT - 1, Z + 9], [176, FOOT - 1, Z - 9], 0.85, 0.55, trim);
  root.add(bx(175.8, 176, FORE, FORE + 0.9, Z - 9, Z + 9, trim));
  for (const c of [-5.9, 0, 5.9]) for (const [u0, u1, v0, v1] of [[-2.4, 2.4, 1.6, 1.8], [-2.4, 2.4, 4.7, 4.9], [-2.4, -2.2, 1.8, 4.7], [2.2, 2.4, 1.8, 4.7]] as const) root.add(bx(175.88, 176, FORE + v0, FORE + v1, Z + c + u0, Z + c + u1, trim));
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
      cornice(root, [x0, y + 0.28, Math.max(za, zb)], [x0, y + 0.28, Math.min(za, zb)], 0.55, 0.38, trim);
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
    // mouldings run along the front; which way decides which side they stand out
    const course = (u0: number, u1: number, y: number, h: number, out: number, dentils = 0) => cornice(root, [s > 0 ? u0 : u1, y, zf], [s > 0 ? u1 : u0, y, zf], h, out, trim, dentils);
    for (const st of storeys) {
      root.add(bx(B.x0, B.x1, st.y0 - 2, st.y0, zf - s * 0.25, zf + s * 0.9, trim));
      course(B.x0, B.x1, st.y0 - 1.15, 0.95, 0.85, 0.7);
      for (let i = 0; i < n; i++) {
        const xa = B.x0 + i * w, xm = xa + w / 2;
        root.add(bx(xa, xm - 1.9, st.y0, st.y1, zf, zf + s * 0.9, wall), bx(xm + 1.9, xa + w, st.y0, st.y1, zf, zf + s * 0.9, wall));
        root.add(bx(xm - 1.9, xm + 1.9, st.y0, st.y0 + 1.4, zf, zf + s * 0.9, wall), bx(xm - 1.9, xm + 1.9, st.y1 - 1.6, st.y1, zf, zf + s * 0.9, wall));
        windowBay(root, 'x', zf + s * 0.45, xm - 1.9, xm + 1.9, st.y0 + 1.4, st.y1 - 1.6, 1, 2, trim);
        // a hood on two brackets, a sill, and a swag over them
        course(xm - 2.5, xm + 2.5, st.y1 - 1.62, 0.5, 0.62);
        for (const k of [-2.15, 2.15]) root.add(bx(xm + k - 0.17, xm + k + 0.17, st.y1 - 2.3, st.y1 - 1.6, zf - s * 0.3, zf + s * 0.1, trim), bx(xm + k - 0.12, xm + k + 0.12, st.y1 - 2.6, st.y1 - 2.3, zf - s * 0.17, zf + s * 0.1, trim));
        course(xm - 2.3, xm + 2.3, st.y0 + 1.05, 0.42, 0.5);
        const g = new THREE.Mesh(swag(), mat(C.trim, { finish: 'sculpt' }));
        g.position.set(xm, st.y1 - 0.24, zf - s * 0.02); g.scale.set(0.96, 0.92, 1); g.rotation.y = s > 0 ? Math.PI : 0; g.castShadow = g.receiveShadow = true; g.userData.fine = true;
        root.add(g);
      }
      for (let i = 0; i <= n; i++) root.add(bx(B.x0 + i * w - 0.45, B.x0 + i * w + 0.45, st.y0, st.y1, zf - s * 0.18, zf + s * 0.1, trim));
    }
    root.add(bx(B.x0 - 0.4, B.x1, 70.4, 72.4, zf - s * 0.2, zf + s * 0.9, trim));
    course(B.x0 - 0.4, B.x1, 70.9, 1.5, 1.25, 1);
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
  const eaves = P.eaves;
  {
    const s = new THREE.Shape([[-H, TOP], [H, TOP], [H, eaves], [-H, eaves]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (let i = 0; i < 4; i++) {
      const c = -H + 4.5 + i * 9;
      const a = roundArchShape(6.4, 22);
      s.holes.push(new THREE.Path(a.getPoints().map((q) => new THREE.Vector2(q.x + c, q.y + TOP + 3))));
      windowBay(root, 'z', P1 - 0.3, Z + c - 3.2, Z + c + 3.2, TOP + 3, TOP + 24.8, 2, 6, trim);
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
      root.add(bx(P1 - 2.3, P1 + 1, TOP + 14, TOP + 15, z - 1.3, z + 1.3, trim), bx(P1 - 2.15, P1 + 0.9, TOP + 13.7, TOP + 14, z - 1.15, z + 1.15, trim), bx(P1 - 2.12, P1 + 0.9, TOP, TOP + 1.2, z - 1.12, z + 1.12, trim), bx(P1 - 2.06, P1 - 1.9, TOP + 2.2, TOP + 12.8, z - 0.55, z + 0.55, wall));
      const e = new THREE.Mesh(eagle(), mat('#e6dcc0', { finish: 'sculpt' }));
      e.position.set(P1 - 1.2, TOP + 15.35, z); e.scale.setScalar(3.9); e.castShadow = e.receiveShadow = true; e.userData.fine = true;
      root.add(cyl(0.95, 0.75, 0.4, trim, P1 - 1.2, TOP + 15, z, 16));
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
  // glazing over the shaft's western side, between the lean-to and the great roof
  windowBay(root, 'z', P0, Z - H, Z + H, LEVEL.museum - 0.8, eaves - 1, 9, 2, trim);
  root.add(bx(P0 - 0.6, P0 + 0.6, eaves - 1.2, eaves, Z - H, Z + H, trim));
  pavilionRoof(ctx);

  // stair towers: museum level down to the landing in two flights each
  const M = LEVEL.museum, mid = (M + TOP) / 2;
  for (const s of [-1, 1]) {
    const z0 = Z + s * H, z1 = Z + s * P.half;
    const zz = (k: number) => z0 + s * k; // distance out from the shaft wall
    // outer walls with tall windows
    const top = eaves;
    const wa = Math.min(z1, z1 + s * 0.8), wb = Math.max(z1, z1 + s * 0.8);
    for (const [x0, x1] of [[P0, 260], [268, 278], [286, P1 + 0.4]] as const) root.add(bx(x0, x1, 20, top, wa, wb, wall));
    for (const [x0, x1] of [[260, 268], [278, 286]] as const) {
      root.add(bx(x0, x1, 20, TOP + 6, wa, wb, wall), bx(x0, x1, 80, top, wa, wb, wall));
      windowBay(root, 'x', z1 + s * 0.4, x0, x1, TOP + 6, 80, 3, 6, trim);
    }
    // the east front of the tower: one great round-headed window between paired pilasters
    {
      const c = (z0 + z1) / 2, half = TW / 2, front = new THREE.Shape([[-half, 20], [half, 20], [half, top], [-half, top]].map(([x, y]) => new THREE.Vector2(x, y)));
      front.holes.push(new THREE.Path(roundArchShape(10, 24).getPoints().map((q) => new THREE.Vector2(q.x, q.y + TOP + 3))));
      const g = new THREE.ExtrudeGeometry(front, { depth: 0.8, bevelEnabled: false });
      g.rotateY(-Math.PI / 2); g.translate(P1 + 0.4, 0, c);
      const m = new THREE.Mesh(g, wall); m.castShadow = m.receiveShadow = true; root.add(m);
      windowBay(root, 'z', P1, c - 5, c + 5, TOP + 3, TOP + 27, 4, 6, trim);
      for (const k of [-half + 1.2, -half + 4.6, half - 4.6, half - 1.2]) root.add(bx(P1 + 0.4, P1 + 1, 44, top - 4, c + k - 0.8, c + k + 0.8, trim));
    }
    ctx.solid(P0, P1, wa, wb, 20, top);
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
    root.add(bx(P0 - 0.4, P0 + 0.4, M, top, Math.min(zz(TW - 18), zz(TW - 9)), Math.max(zz(TW - 18), zz(TW - 9)), wall));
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

/**
 * The great glass roof over the pavilion: rounded sides rising to a flat ridge,
 * and on the ridge two open cupolas with bell-shaped domes, the Baths' landmark
 * from the road.
 */
function pavilionRoof(ctx: BuildCtx) {
  const { root } = ctx, P = PAVILION, trim = mat(C.trim), wall = mat(C.cream), lead = mat('#a9a89c', { roughness: 0.6 });
  const cx = (P.x0 + P.x1) / 2, hx = (P.x1 - P.x0) / 2, y0 = P.eaves + 1.2, rise = P.ridge - y0;
  // cornice and parapet, on the three sides that show
  root.add(bx(P.x1 + 0.2, P.x1 + 2.4, P.eaves - 2, P.eaves, Z - P.half - 2, Z + P.half + 2, trim), bx(P.x1 + 0.2, P.x1 + 1.2, P.eaves - 5, P.eaves - 4.2, Z - P.half - 0.8, Z + P.half + 0.8, trim));
  root.add(bx(P.x1 - 0.8, P.x1 + 1, P.eaves, P.eaves + 3.4, Z - P.half - 0.6, Z + P.half + 0.6, wall), bx(P.x1 - 1, P.x1 + 1.3, P.eaves + 3.4, P.eaves + 4, Z - P.half - 0.9, Z + P.half + 0.9, trim));
  for (const s of [-1, 1]) {
    const z = Z + s * P.half;
    root.add(bx(P.x0, P.x1 + 2.4, P.eaves - 2, P.eaves, Math.min(z + s * 0.8, z + s * 2.8), Math.max(z + s * 0.8, z + s * 2.8), trim), bx(P.x0, P.x1 - 0.8, P.eaves, P.eaves + 3.4, z - 0.6, z + 0.6, wall), bx(P.x0, P.x1 - 0.8, P.eaves + 3.4, P.eaves + 4, z - 0.9, z + 0.9, trim));
  }
  // rounded sides: the ring at each step, corners shared by neighbouring faces
  const M = 7, topX = 7.5, topZ = 24.5;
  const ring = (j: number) => {
    const a = (j / M) * (Math.PI / 2), k = 1 - Math.cos(a);
    return { y: y0 + rise * Math.sin(a), x: hx - 0.8 - (hx - 0.8 - topX) * k, z: P.half - 0.8 - (P.half - 0.8 - topZ) * k };
  };
  const panes = new Skin();
  for (let j = 0; j < M; j++) {
    const a = ring(j), b = ring(j + 1);
    for (const s of [-1, 1]) {
      const p = [[cx + s * a.x, a.y, Z + s * a.z], [cx + s * a.x, a.y, Z - s * a.z], [cx + s * b.x, b.y, Z - s * b.z], [cx + s * b.x, b.y, Z + s * b.z]] as [number, number, number][];
      panes.quad(p[0], p[1], p[2], p[3], [0, j * 2, 34, j * 2 + 2]);
      const q = [[cx - s * a.x, a.y, Z + s * a.z], [cx + s * a.x, a.y, Z + s * a.z], [cx + s * b.x, b.y, Z + s * b.z], [cx - s * b.x, b.y, Z + s * b.z]] as [number, number, number][];
      panes.quad(q[0], q[1], q[2], q[3], [0, j * 2, 14, j * 2 + 2]);
      for (let i = 0; i <= 9; i++) { const f = -1 + (2 * i) / 9, heavy = i % 3 === 0; root.add(beam([cx + s * a.x, a.y, Z + f * a.z], [cx + s * b.x, b.y, Z + f * b.z], heavy ? 0.7 : 0.35, heavy ? 0.8 : 0.45, trim)); }
      for (let i = 1; i < 5; i++) { const f = -1 + (2 * i) / 5; root.add(beam([cx + f * a.x, a.y, Z + s * a.z], [cx + f * b.x, b.y, Z + s * b.z], 0.4, 0.5, trim)); }
      if (j === 0 || j === 3) { root.add(bx(cx + s * a.x - 0.3, cx + s * a.x + 0.3, a.y - 0.25, a.y + 0.25, Z - a.z, Z + a.z, trim), bx(cx - a.x, cx + a.x, a.y - 0.25, a.y + 0.25, Z + s * a.z - 0.3, Z + s * a.z + 0.3, trim)); }
    }
  }
  root.add(asGlass(panes.mesh(glass(), false)));
  root.add(bx(cx - topX - 0.6, cx + topX + 0.6, P.ridge - 0.6, P.ridge + 1, Z - topZ - 0.6, Z + topZ + 0.6, trim));
  for (const s of [-1, 1]) root.add(bx(cx + s * topX - 0.3, cx + s * topX + 0.3, P.ridge + 1, P.ridge + 3.4, Z - topZ, Z + topZ, trim), bx(cx - topX, cx + topX, P.ridge + 1, P.ridge + 3.4, Z + s * topZ - 0.3, Z + s * topZ + 0.3, trim));
  // the cupolas: eight arches on piers, a cornice, a bell-shaped dome and a finial
  for (const s of [-1, 1]) {
    const z = Z + s * P.cupolas, y = P.ridge + 1;
    root.add(cyl(6.6, 6.6, 1.6, trim, cx, y, z, 8));
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2, px = cx + Math.cos(a) * 5.7, pz = z + Math.sin(a) * 5.7;
      root.add(cyl(0.62, 0.62, 8.2, trim, px, y + 1.6, pz, 8));
      const b = ((i + 1) / 8) * Math.PI * 2, face = new THREE.Group();
      const arch = new THREE.Shape([[-2.4, 0], [2.4, 0], [2.4, 3], [-2.4, 3]].map(([u, v]) => new THREE.Vector2(u, v)));
      arch.holes.push(new THREE.Path().absarc(0, 0, 1.7, 0, Math.PI, false) as THREE.Path);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(arch, { depth: 0.5, bevelEnabled: false, curveSegments: 8 }), trim); m.castShadow = true;
      face.add(m); face.position.set(cx + Math.cos(b) * 5.05, y + 7, z + Math.sin(b) * 5.05); face.rotation.y = Math.PI / 2 - b; root.add(face);
    }
    root.add(cyl(6.9, 6.9, 0.9, trim, cx, y + 9.8, z, 16));
    const prof: [number, number][] = [[5.6, 0], [5.8, 1], [5.75, 2.6], [5.2, 4.6], [4.1, 6.6], [2.7, 8.2], [1.5, 9.3], [0.8, 10.4], [0.7, 11.6], [1.05, 12.1], [0.5, 12.9], [0, 15]];
    const dome = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), 24), lead);
    dome.position.set(cx, y + 10.7, z); dome.castShadow = dome.receiveShadow = true; root.add(dome);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; for (let j = 0; j < 6; j++) root.add(beam([cx + Math.cos(a) * prof[j][0], y + 10.75 + prof[j][1], z + Math.sin(a) * prof[j][0]], [cx + Math.cos(a) * prof[j + 1][0], y + 10.75 + prof[j + 1][1], z + Math.sin(a) * prof[j + 1][0]], 0.3, 0.3, trim)); }
  }
}
