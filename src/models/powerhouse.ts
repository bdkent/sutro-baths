import * as THREE from 'three';
import { CHIMNEY, HALL, LEVEL, NICHE, POWERHOUSE } from '../siteplan';
import { beam, bx, C, cyl, mat, planks, roundArchShape, Skin, type BuildCtx } from '../kit';
import { flight, rng } from './common';
import { windowBay } from './shell';

// The north end: inside, one gallery across the whole width of the two western
// halls, and standing on it the clapboard front of the boiler house with the
// orchestrion in its arched recess; outside, the boiler and laundry house that
// the front belongs to, and its chimney.

const N = -HALL.d;

export function buildPowerhouse(ctx: BuildCtx) {
  const { root, floors } = ctx;
  const deck = planks(), rail = mat(C.rail), trim = mat(C.trim), wall = mat(C.cream), wood = mat(C.truss), clap = mat('#e6dcbf'), lap = mat('#d8cdb0'), pane = mat('#39454a', { roughness: 0.3 }), frieze = mat('#cdbf9c');
  const Y = LEVEL.promenade, front = N + 9.6;

  // --- The gallery, level with the promenade, from the sea wall to the eastern columns --------------
  root.add(bx(0.3, 154, Y - 0.8, Y, N, front, deck), bx(0.3, 154.2, Y - 1.7, Y - 0.1, front - 0.7, front + 0.1, trim));
  floors.rect(0.4, 154.4, N + 0.4, front - 0.3, Y);
  for (let x = 1.2; x < 154; x += 1.5) root.add(bx(x, x + 0.7, Y - 2.3, Y - 1.7, front - 0.5, front - 0.05, trim));
  // open at the head of the north slide
  for (const [a, b] of [[0.6, 20.4], [24.6, 153.8]]) { ctx.balusters.run(root, rail, a, front - 0.4, b, front - 0.4, Y); ctx.solid(a, b, front - 0.6, front - 0.2, Y - 0.5, Y + 3.4); }
  for (let x = 9; x < 154; x += 12.6) {
    if (Math.abs(x - HALL.cols[0]) < 2) continue;
    root.add(bx(x - 0.4, x + 0.4, LEVEL.platform, Y - 0.8, front - 1.1, front - 0.3, wood));
    for (const s of [-1, 1]) root.add(beam([x + s * 0.3, Y - 4, front - 0.7], [x + s * 2.6, Y - 0.9, front - 0.7], 0.35, 0.35, wood));
    ctx.solid(x - 0.4, x + 0.4, front - 1.1, front - 0.3, LEVEL.platform, Y);
  }
  // under it: a boarded wall with a row of little windows, and doors
  root.add(bx(80, 154, LEVEL.platform, Y - 0.8, N, N + 0.4, wall));
  for (let x = 104; x < 150; x += 6.7) { root.add(bx(x - 1.9, x + 1.9, 9.7, 12, N, N + 0.6, trim), bx(x - 1.5, x + 1.5, 10, 11.7, N, N + 0.75, pane)); }
  for (const x of [84, 90, 96]) root.add(bx(x - 1.7, x + 1.7, LEVEL.platform, 12.2, N, N + 0.55, trim), bx(x - 1.35, x + 1.35, LEVEL.platform, 11.8, N, N + 0.7, mat('#6f7f70')));

  // --- The house front, four feet out from the north wall ------------------------------------------
  const zf = N + 4, x0 = 102.3, x1 = 155.2, eaves = 33, attic = 44.4;
  const L = NICHE.x - NICHE.w / 2, R = NICHE.x + NICHE.w / 2, spring = 26;
  /** Clapboarding on the front between two heights, in runs that leave the recess open. */
  const boards = (a: number, b: number, y0: number, y1: number) => {
    root.add(bx(a, b, y0, y1, N, zf, clap));
    for (let y = y0 + 0.75; y < y1; y += 0.75) root.add(bx(a, b, y - 0.07, y, zf, zf + 0.07, lap));
  };
  boards(x0, L, Y, eaves); boards(R, x1, Y, eaves); boards(L, R, Y, NICHE.sill); boards(L, R, NICHE.top, eaves);
  boards(x0 + 0.8, x1, eaves + 2.2, attic);
  root.add(bx(x0 - 0.4, x0 + 0.9, Y, eaves, N, zf + 0.25, trim), bx(x1 - 1, x1 + 0.2, Y, eaves, N, zf + 0.25, trim), bx(x0 - 0.4, x1 + 0.2, Y, Y + 1.5, N, zf + 0.3, trim));
  ctx.solid(x0 - 0.4, x1 + 0.2, N, zf + 0.3, Y, attic);
  // frieze with roundels, the cornice, and the balustraded balcony over it
  root.add(bx(x0 - 0.5, x1 + 0.2, eaves - 3.4, eaves - 3, N, zf + 0.35, trim), bx(x0 - 0.2, L - 0.8, eaves - 3, eaves - 0.9, N, zf + 0.2, frieze), bx(R + 0.8, x1, eaves - 3, eaves - 0.9, N, zf + 0.2, frieze));
  root.add(bx(x0 - 1, x1 + 0.3, eaves - 0.9, eaves - 0.2, N, zf + 1.2, trim), bx(x0 - 1.9, x1 + 0.3, eaves - 0.2, eaves + 0.5, N, zf + 2.2, trim));
  for (let x = x0 - 0.6; x < x1; x += 1.3) root.add(bx(x, x + 0.6, eaves - 1.5, eaves - 0.9, N, zf + 0.8, trim));
  ctx.balusters.run(root, trim, x0 - 1.4, zf + 1.8, x1, zf + 1.8, eaves + 0.3);
  ctx.balusters.run(root, trim, x0 - 1.4, N + 0.4, x0 - 1.4, zf + 1.8, eaves + 0.3);
  const roundel = (x: number, y: number) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.17, 6, 20), trim); t.position.set(x, y, zf + 0.3); root.add(t);
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 18), mat('#7a6a4a')); d.rotation.x = Math.PI / 2; d.position.set(x, y, zf + 0.24); root.add(d);
  };
  for (const x of [104.8, 117, 128.4, 147.6]) roundel(x, eaves - 1.95);
  // pairs of sashes below, pedimented pairs above
  const pair = (c: number, y0: number, y1: number, w: number, head: boolean) => {
    root.add(bx(c - w - 0.4, c + w + 0.4, y0 - 0.5, y1 + 0.5, zf - 0.1, zf + 0.3, trim), bx(c - w - 0.7, c + w + 0.7, y0 - 0.9, y0 - 0.4, zf - 0.1, zf + 0.7, trim));
    for (const s of [-1, 1]) {
      const m = c + s * w * 0.51, h = w * 0.42;
      root.add(bx(m - h, m + h, y0, y1, zf, zf + 0.36, pane), bx(m - h, m + h, (y0 + y1) / 2 - 0.14, (y0 + y1) / 2 + 0.14, zf, zf + 0.45, trim), bx(m - 0.08, m + 0.08, y0, y1, zf, zf + 0.43, trim));
    }
    if (!head) { root.add(bx(c - w - 0.8, c + w + 0.8, y1 + 0.5, y1 + 1, zf - 0.1, zf + 0.8, trim)); return; }
    root.add(bx(c - w - 0.8, c + w + 0.8, y1 + 0.5, y1 + 0.9, zf - 0.1, zf + 0.9, trim));
    const p = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-w - 0.8, 0], [w + 0.8, 0], [0, 1.7]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.8, bevelEnabled: false }), trim);
    p.position.set(c, y1 + 0.9, zf); p.castShadow = p.receiveShadow = true; root.add(p);
  };
  for (const c of [108, 125.4, 149.6]) { pair(c, 21, 28.6, 3.4, false); pair(c === 149.6 ? 147.6 : c + 0.4, 36, 41, 3.3, true); }
  root.add(bx(x0, x1, attic, attic + 0.7, N, zf + 1, trim), bx(x0 - 0.5, x1, attic + 0.7, attic + 1.2, N, zf + 1.5, trim));
  // the clock between the first two pairs
  {
    const face = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.2, 26), mat('#f4efe0')); face.rotation.x = Math.PI / 2; face.position.set(116.8, 24.6, zf + 0.2);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.16, 8, 28), mat('#7c3b2c')); rim.position.set(116.8, 24.6, zf + 0.28);
    root.add(face, rim, bx(116.74, 116.86, 24.6, 25.5, zf + 0.3, zf + 0.36, pane), bx(116.8, 117.4, 24.55, 24.67, zf + 0.3, zf + 0.36, pane));
  }

  // --- The recess: an arch on moulded imposts, a stage, and the orchestrion standing in it ------------
  {
    const { x: cx, w, sill, top } = NICHE, hw = w / 2, rise = top - spring;
    const arch = (r: number) => { const s = new THREE.Shape(); s.moveTo(-hw - r, sill); s.lineTo(-hw - r, spring); s.absellipse(0, spring, hw + r, rise + r, Math.PI, 0, true); s.lineTo(hw + r, sill); return s; };
    const put = (s: THREE.Shape, d: number, z: number, m: THREE.Material) => { const g = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 14 }), m); g.position.set(cx, 0, z); g.castShadow = g.receiveShadow = true; root.add(g); };
    const ring = arch(0.9); ring.holes.push(new THREE.Path(arch(0).getPoints(14))); put(ring, 0.5, zf, trim);
    // the spandrels between the arch and the wall above
    const sp = new THREE.Shape(); sp.moveTo(-hw, spring); sp.lineTo(-hw, top); sp.lineTo(hw, top); sp.lineTo(hw, spring); sp.absellipse(0, spring, hw, rise - 0.02, 0, Math.PI, false); put(sp, zf - N - 0.2, N + 0.1, clap);
    root.add(bx(L, R, sill, top, N, N + 0.3, mat('#5a4636')), bx(L - 0.3, L + 0.1, sill, spring, N, zf + 0.3, trim), bx(R - 0.1, R + 0.3, sill, spring, N, zf + 0.3, trim));
    // the stage comes forward over the gallery on a panelled front
    root.add(bx(L - 0.6, R + 0.6, sill - 0.6, sill, zf - 0.2, zf + 2, trim), bx(L - 0.2, R + 0.2, Y, sill - 0.6, zf, zf + 1.6, frieze));
    for (let x = L + 0.6; x < R - 1; x += 2.95) root.add(bx(x, x + 2.3, Y + 0.7, sill - 1.2, zf + 1.6, zf + 1.68, clap));
    ctx.solid(L - 0.6, R + 0.6, zf, zf + 2, Y, sill + 0.4);
    orchestrion(ctx, cx, sill, N + 2.2, 0.68);
  }

  // --- Stools and plants along the gallery, stands for the band -------------------------------------
  const r = rng(41), stool = mat('#5b3b24');
  for (let x = 28; x < 152; x += 3.1) {
    if (x > 126 && x < 149) continue;
    const z = front - 2.2 + r() * 0.3;
    root.add(bx(x - 0.6, x + 0.6, Y + 1.4, Y + 1.55, z - 0.6, z + 0.6, stool), bx(x - 0.45, x + 0.45, Y, Y + 1.4, z - 0.45, z + 0.45, stool));
    if (r() < 0.45) ctx.seats.push({ x, y: Y + 1.55, z, ry: 0 });
  }
  for (const x of [44, 52, 60, 86, 92, 100]) ctx.plants.push({ x, y: Y, z: N + 1.9, kind: 'palm', size: 0.75 + r() * 0.3 });

  boilerHouse(ctx);
}

/**
 * Outside: the boiler and laundry house, after the 1896 photograph from the north
 * bluff. Two storeys of painted clapboard under a shingled mansard, an L on plan,
 * with a balustraded roof deck, a tall iron stack and a little pyramid-roofed tower.
 */
function boilerHouse(ctx: BuildCtx) {
  const { root } = ctx, P = POWERHOUSE, y0 = P.base - 12, zS = N - 0.8;
  const clap = mat(C.clapboard), shingle = mat('#8a8377', { roughness: 0.95 }), trim = mat(C.trim), deckRoof = mat(C.redroof), iron = mat('#4c4a48', { metalness: 0.4, roughness: 0.6 }), brick = mat(C.brick), pane = mat('#39454a', { roughness: 0.3 });

  /** A pair of sashes in a wall: `at` is the face, `out` the way it looks. */
  const pair = (axis: 'x' | 'z', at: number, out: number, c: number, y: number, h: number, pediment = false) => {
    const put = (u0: number, u1: number, v0: number, v1: number, t: number, m: THREE.Material) => root.add(axis === 'x' ? bx(u0, u1, v0, v1, Math.min(at, at + out * t), Math.max(at, at + out * t), m) : bx(Math.min(at, at + out * t), Math.max(at, at + out * t), v0, v1, u0, u1, m));
    put(c - 3.7, c + 3.7, y - 0.5, y + h + 0.6, 0.35, trim);
    for (const k of [-1.75, 1.75]) { put(c + k - 1.4, c + k + 1.4, y, y + h, 0.5, pane); put(c + k - 1.4, c + k + 1.4, y + h / 2 - 0.15, y + h / 2 + 0.15, 0.6, trim); put(c + k - 0.1, c + k + 0.1, y, y + h, 0.6, trim); }
    put(c - 4.2, c + 4.2, y - 0.9, y - 0.4, 0.8, trim);
    if (!pediment) { put(c - 4.1, c + 4.1, y + h + 0.6, y + h + 1.2, 0.7, trim); return; }
    put(c - 4.4, c + 4.4, y + h + 0.6, y + h + 1.1, 0.9, trim);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([[-4.4, 0], [4.4, 0], [0, 2]].map(([u, v]) => new THREE.Vector2(u, v))), { depth: 0.8, bevelEnabled: false });
    if (axis === 'x') g.translate(c, y + h + 1.1, out < 0 ? at - 0.8 : at); else { g.rotateY(Math.PI / 2); g.translate(out < 0 ? at - 0.8 : at, y + h + 1.1, c); }
    const m = new THREE.Mesh(g, trim); m.castShadow = true; root.add(m);
  };

  /** One wing: clapboard walls, a mansard leaning in a little, a balustrade round the deck. */
  const block = (x0: number, x1: number, z0: number, west: boolean) => {
    const w = x1 - x0, d = zS - z0, lean = 1.3;
    root.add(bx(x0, x1, y0, P.eaves, z0, zS, clap), bx(x0 - 0.3, x1 + 0.3, y0, P.base + 1, z0 - 0.3, zS, mat(C.concrete)));
    for (const y of [P.base + 11.4, P.eaves - 1.8]) root.add(bx(x0 - 0.6, x1 + 0.6, y, y + 0.8, z0 - 0.6, zS, trim));
    root.add(bx(x0 - 1.8, x1 + 1.8, P.eaves - 0.6, P.eaves + 0.6, z0 - 1.8, zS, trim));
    for (const [x, z] of [[x0, z0], [x1, z0]] as const) root.add(bx(x - 0.8, x + 0.8, y0, P.eaves - 1.8, z - 0.8, z + 0.8, trim));
    // the mansard: four walls leaning inward
    const m = new Skin(), a = [[x0, zS], [x0, z0], [x1, z0], [x1, zS]] as const, b = [[x0 + lean, zS], [x0 + lean, z0 + lean], [x1 - lean, z0 + lean], [x1 - lean, zS]] as const;
    for (let i = 0; i < 3; i++) m.quad([a[i + 1][0], P.eaves + 0.6, a[i + 1][1]], [a[i][0], P.eaves + 0.6, a[i][1]], [b[i][0], P.top, b[i][1]], [b[i + 1][0], P.top, b[i + 1][1]], [0, 0, 6, 3]);
    root.add(m.mesh(mat('#a39c8d', { roughness: 0.95, side: THREE.DoubleSide })));
    root.add(bx(x0 + lean - 0.8, x1 - lean + 0.8, P.top - 0.4, P.top + 0.6, z0 + lean - 0.8, zS, trim), bx(x0 + lean, x1 - lean, P.top + 0.6, P.top + 0.8, z0 + lean, zS, deckRoof));
    const rail = (ax: number, az: number, bx1: number, bz: number) => {
      const len = Math.hypot(bx1 - ax, bz - az), n = Math.max(1, Math.round(len / 7));
      root.add(beam([ax, P.top + 3.4, az], [bx1, P.top + 3.4, bz], 0.5, 0.4, trim));
      ctx.balusters.run(root, trim, ax, az, bx1, bz, P.top + 0.8);
      for (let i = 0; i <= n; i++) { const f = i / n; root.add(bx(ax + (bx1 - ax) * f - 0.45, ax + (bx1 - ax) * f + 0.45, P.top + 0.6, P.top + 4.4, az + (bz - az) * f - 0.45, az + (bz - az) * f + 0.45, trim)); }
    };
    rail(x0 + lean, z0 + lean, x1 - lean, z0 + lean); rail(x0 + lean, z0 + lean, x0 + lean, zS - 1.4); rail(x1 - lean, z0 + lean, x1 - lean, zS - 1.4);
    // windows: pairs on two floors, pedimented ones in the mansard
    const cols = Math.max(2, Math.round(w / 15));
    for (let i = 0; i < cols; i++) {
      const c = x0 + (w * (i + 0.5)) / cols;
      pair('x', z0, -1, c, P.base + 2.6, 7.4); pair('x', z0, -1, c, P.base + 13.6, 7.6); pair('x', z0 + 0.2, -1, c, P.eaves + 3, 8.4, true);
    }
    const rows = Math.max(1, Math.round(d / 17));
    for (let i = 0; i < rows; i++) {
      const c = z0 + (d * (i + 0.5)) / rows;
      if (west) { pair('z', x0, -1, c, P.base + 13.6, 7.6); pair('z', x0, -1, c, P.base + 2.6, 7.4); pair('z', x0 + 0.2, -1, c, P.eaves + 3, 8.4, true); }
      else { pair('z', x1, 1, c, P.base + 13.6, 7.6); pair('z', x1 - 0.2, 1, c, P.eaves + 3, 8.4, true); }
    }
    ctx.solid(x0, x1, z0, zS, -5, P.top + 4);
  };
  block(P.x0, P.x1, P.z0, true);
  block(P.x1, P.wing.x1, P.wing.z0, false);
  for (const c of [(P.z0 + P.wing.z0) / 2]) { pair('z', P.x1, 1, c, P.base + 13.6, 7.6); pair('z', P.x1 - 0.2, 1, c, P.eaves + 3, 8.4, true); }

  // the tower behind the wing, and the water tank's round drum beside it
  {
    const { x, z, half: h, eaves, apex } = P.tower;
    root.add(bx(x - h, x + h, P.top, eaves, z - h, z + h, clap), bx(x - h - 0.7, x + h + 0.7, P.top + 0.6, P.top + 2, z - h - 0.7, z + h + 0.7, trim), bx(x - h - 1.2, x + h + 1.2, eaves - 0.8, eaves, z - h - 1.2, z + h + 1.2, trim));
    for (const s of [-1, 1]) { for (const k of [-3.2, 3.2]) root.add(bx(x + k - 1.7, x + k + 1.7, P.top + 6, eaves - 3, z + s * h - 0.35, z + s * h + 0.35, trim), bx(x + k - 1.2, x + k + 1.2, P.top + 6.5, eaves - 3.5, z + s * h - 0.45, z + s * h + 0.45, pane)); for (const k of [-3.2, 3.2]) root.add(bx(x + s * h - 0.35, x + s * h + 0.35, P.top + 6, eaves - 3, z + k - 1.7, z + k + 1.7, trim), bx(x + s * h - 0.45, x + s * h + 0.45, P.top + 6.5, eaves - 3.5, z + k - 1.2, z + k + 1.2, pane)); }
    const roof = new THREE.Mesh(new THREE.ConeGeometry((h + 1.8) * Math.SQRT2, apex - eaves, 4), shingle); roof.rotation.y = Math.PI / 4; roof.position.set(x, (apex + eaves) / 2, z); roof.castShadow = roof.receiveShadow = true;
    root.add(roof, cyl(0.2, 0.1, 3, trim, x, apex - 0.4, z, 6));
  }
  // the iron stack on its boarded base, with a hood
  {
    const { x, z, top } = P.stack;
    root.add(bx(x - 5, x + 5, P.top, 58, z - 5, z + 5, clap), bx(x - 5.6, x + 5.6, 57.4, 58.4, z - 5.6, z + 5.6, trim));
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(2.9 * Math.SQRT2 * 0.8, 5 * Math.SQRT2, 5, 4), shingle); hood.rotation.y = Math.PI / 4; hood.position.set(x, 60.8, z); hood.castShadow = true;
    root.add(hood, cyl(2.7, 2.6, top - 62, iron, x, 62.6, z, 18));
    for (let y = 70; y < top - 4; y += 8) root.add(cyl(2.85, 2.85, 0.4, iron, x, y, z, 18));
    const lid = new THREE.Mesh(new THREE.ConeGeometry(4, 2.4, 14), iron); lid.position.set(x, top + 3.4, z); root.add(lid);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; root.add(cyl(0.12, 0.12, 2.6, iron, x + Math.cos(a) * 2.4, top, z + Math.sin(a) * 2.4, 5)); }
    smoke(ctx, x, top + 2, z);
  }
  // the glazed porch in the corner over the settling pond
  root.add(bx(81, P.x0, 9, 10, N - 7, N - 0.8, mat(C.trim)), bx(81, P.x0, 10, 12.4, N - 7, N - 6.6, clap), bx(81, 81.4, 10, 12.4, N - 7, N - 0.8, clap));
  windowBay(root, 'x', N - 6.8, 81, P.x0, 12.4, 17.6, 9, 1, trim); windowBay(root, 'z', 81.2, N - 6.8, N - 0.8, 12.4, 17.6, 3, 1, trim);
  { const r = new Skin(); r.quad([80.4, 17.8, N - 7.8], [P.x0, 17.8, N - 7.8], [P.x0, 20.6, N - 0.8], [80.4, 20.6, N - 0.8]); r.tri([81, 17.8, N - 0.8], [81, 17.8, N - 7], [81, 20.6, N - 0.8]); root.add(r.mesh(mat('#8a8377', { roughness: 0.95, side: THREE.DoubleSide }))); }
  for (const x of [82, 89]) root.add(bx(x - 0.5, x + 0.5, 0, 9, N - 6.8, N - 5.8, mat('#7d6547')));

  // the brick chimney, standing on its own to the east: it is not in the first photographs of 1896
  {
    const { x, z: zc, h } = CHIMNEY;
    root.add(bx(x - 7, x + 7, y0, P.base + 8, zc - 7, zc + 7, brick), bx(x - 7.6, x + 7.6, P.base + 8, P.base + 9.2, zc - 7.6, zc + 7.6, mat('#b9a58a')));
    root.add(cyl(5.6, 4.2, h - 14, brick, x, P.base + 9.2, zc, 24), cyl(4.4, 5.1, 3, brick, x, P.base + h - 5, zc, 24), cyl(5.1, 4.9, 3.4, brick, x, P.base + h - 2, zc, 24));
    ctx.solid(x - 7.4, x + 7.4, zc - 7.4, zc + 7.4, -5, 60);
    smoke(ctx, x, P.base + h + 1, zc);
  }
}

/** A great mechanical orchestrion: a carved case with ranks of pipes, drums and a crest. */
function orchestrion(ctx: BuildCtx, px0: number, py0: number, pz0: number, scale: number) {
  const root = new THREE.Group(), x = 0, y = 0, z = 0;
  root.position.set(px0, py0, pz0);
  root.scale.setScalar(scale);
  ctx.root.add(root);
  const oak = mat('#6d4526'), carve = mat('#9a6a38'), gold = mat(C.gold, { metalness: 0.4, roughness: 0.5 }), pipe = mat('#d8cfae', { metalness: 0.5, roughness: 0.35 });
  root.add(bx(x - 6.6, x + 6.6, y, y + 4, z - 2.2, z + 1.4, oak), bx(x - 7, x + 7, y + 4, y + 4.6, z - 2.4, z + 1.7, carve));
  root.add(bx(x - 6.4, x + 6.4, y + 4.6, y + 12.4, z - 2.2, z - 0.3, mat('#3c2616')));
  for (const k of [-6.3, -2.3, 2.3, 6.3]) root.add(bx(x + k - 0.45, x + k + 0.45, y + 4.6, y + 12.6, z - 0.6, z + 0.5, carve), bx(x + k - 0.6, x + k + 0.6, y + 12.6, y + 13.1, z - 0.8, z + 0.7, gold));
  for (const [a, b, h0, dir] of [[-5.7, -2.8, 6.6, -1], [-1.7, 1.7, 7, 0], [2.8, 5.7, 6.6, 1]] as const) {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1), px = x + a + (b - a) * f;
      const h = h0 - (dir === 0 ? Math.abs(f - 0.5) * -3.2 + 1.2 : (dir < 0 ? f : 1 - f) * 2.4);
      root.add(cyl(0.17, 0.19, h, pipe, px, y + 4.8, z - 0.05, 9));
      root.add(bx(px - 0.1, px + 0.1, y + 5.6, y + 5.85, z + 0.1, z + 0.17, mat('#2a1c12')));
    }
  }
  root.add(bx(x - 7, x + 7, y + 12.9, y + 13.7, z - 2.3, z + 0.9, carve));
  const crest = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-6.4, 0], [6.4, 0], [4.8, 1], [2.6, 1.3], [1.4, 3], [0, 3.8], [-1.4, 3], [-2.6, 1.3], [-4.8, 1]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.7, bevelEnabled: false }), carve);
  crest.position.set(x, y + 13.7, z - 0.9); crest.castShadow = true; root.add(crest);
  for (const s of [-1, 1]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 1, 20), mat('#e9dfc6'));
    d.rotation.x = Math.PI / 2; d.position.set(x + s * 4.6, y + 2.2, z + 1.7); d.castShadow = true; root.add(d);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.12, 6, 20), mat('#8a2f28')); ring.position.set(x + s * 4.6, y + 2.2, z + 2.2); root.add(ring);
  }
  root.add(bx(x - 2.4, x + 2.4, y + 0.6, y + 3.4, z + 1.35, z + 1.55, gold), bx(x - 2.1, x + 2.1, y + 0.9, y + 3.1, z + 1.5, z + 1.65, mat('#3c2616')));
}

/** Coal smoke drifting inland on the sea breeze. */
function smoke(ctx: BuildCtx, x: number, y: number, z: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const r = rng(3), puffs: { s: THREE.Sprite; o: number; k: number }[] = [];
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#a39e98', transparent: true, depthWrite: false }));
    s.userData.noPick = s.userData.dynamic = s.userData.noAO = true;
    s.renderOrder = 4;
    ctx.root.add(s);
    puffs.push({ s, o: i / 14, k: r() });
  }
  ctx.animate((_dt, t) => {
    for (const p of puffs) {
      const u = (t * 0.045 + p.o) % 1;
      p.s.position.set(x + u * 150 + Math.sin(u * 9 + p.k * 6) * 5, y + 4 + Math.sqrt(u) * 55 + p.k * 5, z + u * 30 + Math.cos(u * 7 + p.k * 9) * 6);
      p.s.scale.setScalar(7 + u * 52);
      p.s.material.opacity = 0.4 * Math.min(1, u * 12) * (1 - u) ** 1.4;
    }
  });
}
