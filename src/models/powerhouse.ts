import * as THREE from 'three';
import { CHIMNEY, HALL, LEVEL, POWERHOUSE } from '../siteplan';
import { beam, bx, C, cyl, mat, planks, roundArchShape, Skin, type BuildCtx } from '../kit';
import { flight, rng } from './common';
import { windowBay } from './shell';

// The north end: inside, the shingled house front with the orchestrion in its
// arched niche above a two-level gallery; outside, the boiler and laundry house
// that the front belongs to, and its chimney.

const N = -HALL.d;
const cx = 117; // the middle of the central nave

export function buildPowerhouse(ctx: BuildCtx) {
  const { root, floors } = ctx;
  const deck = planks(), rail = mat(C.rail), trim = mat(C.trim), wall = mat(C.cream), wood = mat(C.truss);
  const shingle = mat(C.shingle), slate = mat(C.slate), brick = mat(C.brick);

  // --- Galleries across the north end --------------------------------------------------------
  const G1 = LEVEL.promenade, G2 = 25, front = N + 9;
  root.add(bx(76.5, 154.2, G1 - 0.8, G1, N, front, deck), bx(76.5, 154.2, G2 - 0.8, G2, N, front, deck));
  floors.rect(76.8, 154, N + 0.6, front - 0.4, G1);
  floors.rect(76.8, 154, N + 0.6, front - 0.4, G2);
  for (const y of [G1, G2]) {
    ctx.balusters.run(root, rail, 76.8, front - 0.4, y === G1 ? 154 : 154, front - 0.4, y);
    ctx.balusters.run(root, rail, 76.8, N + 0.5, 76.8, front - 0.4, y);
    root.add(bx(76.3, 154.4, y - 1.5, y - 0.1, front - 0.6, front + 0.2, trim));
    // dentils under the edge
    for (let x = 77.5; x < 154; x += 1.5) root.add(bx(x, x + 0.7, y - 2.1, y - 1.5, front - 0.4, front + 0.05, trim));
  }
  ctx.balusters.run(root, rail, 153.8, N + 5, 153.8, front - 0.4, G2);
  for (let x = 78; x < 156; x += 12.6) {
    root.add(bx(x - 0.45, x + 0.45, LEVEL.platform, G2 - 0.8, front - 0.9, front, wood));
    for (const y of [G1, G2]) for (const s of [-1, 1]) root.add(beam([x + s * 0.4, y - 4, front - 0.45], [x + s * 3, y - 0.9, front - 0.45], 0.4, 0.4, wood));
    ctx.solid(x - 0.45, x + 0.45, front - 0.9, front, LEVEL.platform, G2);
  }
  flight(ctx, 'x', 164.6, 148.5, N + 0.8, N + 4.4, G1, G2, { tread: deck, rails: [1], railMat: rail });

  // --- The house front, from the upper gallery to the trusses ------------------------------------
  const z = N + 0.4, top = 46.8;
  root.add(bx(77, 155.4, LEVEL.platform, G2, N, N + 0.35, wall));
  // courses of shingles: thin laps
  for (let y = G2; y < top - 2.6; y += 1.05) {
    const m = bx(77, 155.4, y, y + 1.15, N, z + 0.12, shingle);
    m.rotation.x = -0.05;
    root.add(m);
  }
  root.add(bx(76.6, 155.8, top - 2.8, top - 1.6, N, z + 0.9, trim), bx(76.4, 156, top - 1.6, top - 0.9, N, z + 1.4, trim));
  for (let x = 77.4; x < 155; x += 1.6) root.add(bx(x, x + 0.8, top - 3.5, top - 2.8, N, z + 0.7, trim));
  for (const x of [77.6, 98, 136, 154.8]) root.add(bx(x - 0.8, x + 0.8, G2, top - 2.8, N, z + 0.5, trim));
  // pedimented windows either side of the niche
  for (const x of [88, 145.5]) {
    root.add(bx(x - 3.6, x + 3.6, G2 + 4, G2 + 13.4, N, z + 0.25, trim));
    windowBay(root, 'x', z + 0.32, x - 2.9, x + 2.9, G2 + 4.8, G2 + 12.6, 2, 2, trim);
    root.add(bx(x - 4.4, x + 4.4, G2 + 13.4, G2 + 14, N, z + 1, trim));
    const p = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-4.4, 0], [4.4, 0], [0, 2.6]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.9, bevelEnabled: false }), trim);
    p.position.set(x, G2 + 14, N + 0.3); p.castShadow = p.receiveShadow = true; root.add(p);
    root.add(bx(x - 4, x + 4, G2 + 3.4, G2 + 4, N, z + 0.9, trim));
  }
  for (const x of [103.5, 130.5]) {
    root.add(bx(x - 2, x + 2, G2, G2 + 8, N, z + 0.25, trim), bx(x - 1.6, x + 1.6, G2, G2 + 7.5, N, z + 0.4, mat('#6f7f70')));
  }
  // the niche: a deep round-headed recess with the orchestrion standing in it
  {
    const w = 18, h = 18.6, ring = roundArchShape(w + 3, h + 1.5);
    ring.holes.push(new THREE.Path(roundArchShape(w, h).getPoints()));
    const g = new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: 1.1, bevelEnabled: false }), trim);
    g.position.set(cx, G2, N + 0.3); g.castShadow = g.receiveShadow = true; root.add(g);
    const back = new THREE.Mesh(new THREE.ShapeGeometry(roundArchShape(w, h)), mat('#5a4636'));
    back.position.set(cx, G2, z + 0.24); back.receiveShadow = true; root.add(back);
    root.add(bx(cx - 1.2, cx + 1.2, G2 + h - 0.6, G2 + h + 2.6, N + 0.3, z + 1.8, trim));
    orchestrion(ctx, cx, G2, N + 3.2);
  }
  // music stand and players' chairs on the upper gallery, urns on the rail
  for (const x of [84, 109, 125, 150]) root.add(cyl(0.7, 1.1, 1.6, trim, x, G2 + 3.4, front - 0.4, 10));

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
function orchestrion(ctx: BuildCtx, x: number, y: number, z: number) {
  const { root } = ctx;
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
  ctx.solid(x - 7, x + 7, z - 2.6, z + 2, y, y + 14);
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
