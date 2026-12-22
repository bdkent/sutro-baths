import * as THREE from 'three';
import { CHIMNEY, HALL, LEVEL, POWERHOUSE } from '../siteplan';
import { beam, bx, C, cyl, mat, planks, roundArchShape, type BuildCtx } from '../kit';
import { flight, rng } from './common';
import { windowBay } from './shell';

// The north end: inside, the shingled house front with the orchestrion in its
// arched niche above a two-level gallery; outside, the boiler and laundry house
// that the front belongs to, and its chimney.

const N = -HALL.d;
const cx = (POWERHOUSE.x0 + POWERHOUSE.x1) / 2;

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

  // --- Outside: the boiler and laundry house ---------------------------------------------------
  const P = POWERHOUSE, y0 = P.base - 10;
  const zN = P.z0, zS = N - 0.8;
  root.add(bx(P.x0, P.x1, y0, P.eaves, zN, zS, shingle), bx(P.x0 - 0.3, P.x1 + 0.3, y0, P.base + 3, zN - 0.3, zS, mat(C.concrete)));
  ctx.solid(P.x0, P.x1, zN, zS, -5, P.top);
  for (const y of [P.base + 13, P.base + 25.5, P.eaves - 1.4]) root.add(bx(P.x0 - 0.7, P.x1 + 0.7, y, y + 1, zN - 0.7, zS, trim));
  for (let s = 0; s < 3; s++) {
    const y = P.base + 4 + s * 12.4;
    for (let i = 0; i < 7; i++) {
      const x = P.x0 + 6 + i * 9.7;
      root.add(bx(x - 2.1, x + 2.1, y - 0.4, y + 7.4, zN - 0.35, zN, trim), bx(x - 1.6, x + 1.6, y, y + 7, zN - 0.45, zN - 0.3, mat('#39454a', { roughness: 0.3 })));
      root.add(bx(x - 0.1, x + 0.1, y, y + 7, zN - 0.52, zN - 0.4, trim), bx(x - 1.6, x + 1.6, y + 3.4, y + 3.6, zN - 0.52, zN - 0.4, trim));
    }
    for (const [x, k] of [[P.x0, -1], [P.x1, 1]] as const) for (let i = 0; i < 4; i++) {
      const zz = zN + 7 + i * 11;
      root.add(bx(x, x + k * 0.35, y - 0.4, y + 7.4, zz - 2.1, zz + 2.1, trim), bx(x + k * 0.3, x + k * 0.45, y, y + 7, zz - 1.6, zz + 1.6, mat('#39454a', { roughness: 0.3 })));
      root.add(bx(x + k * 0.4, x + k * 0.52, y, y + 7, zz - 0.1, zz + 0.1, trim), bx(x + k * 0.4, x + k * 0.52, y + 3.4, y + 3.6, zz - 1.6, zz + 1.6, trim));
    }
  }
  // mansard with dormers
  {
    const g = new THREE.CylinderGeometry(0.86 * Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1);
    g.rotateY(Math.PI / 4);
    const m = new THREE.Mesh(g, slate);
    m.scale.set(P.x1 - P.x0 + 1.4, P.top - P.eaves, zS - zN + 1.4);
    m.position.set(cx, (P.eaves + P.top) / 2, (zN + zS) / 2);
    m.castShadow = m.receiveShadow = true;
    root.add(m, bx(P.x0 + 6, P.x1 - 6, P.top, P.top + 0.9, zN + 4, zS - 4, trim));
    for (let i = 0; i < 5; i++) {
      const x = P.x0 + 9 + i * 13;
      root.add(bx(x - 2.4, x + 2.4, P.eaves + 1.5, P.eaves + 9.6, zN + 0.2, zN + 6, trim), bx(x - 1.5, x + 1.5, P.eaves + 3, P.eaves + 8.4, zN + 0.05, zN + 0.25, mat('#39454a', { roughness: 0.3 })));
      const h = new THREE.Mesh(new THREE.ConeGeometry(4, 3, 4), slate); h.rotation.y = Math.PI / 4; h.position.set(x, P.eaves + 11, zN + 3); h.castShadow = true; root.add(h);
    }
  }
  // corner tower
  {
    const x = P.x0 + 7, zz = zN + 7;
    root.add(bx(x - 7.6, x + 7.6, y0, P.top + 9, zz - 7.6, zz + 7.6, shingle), bx(x - 8.4, x + 8.4, P.top + 8, P.top + 9.4, zz - 8.4, zz + 8.4, trim));
    for (const [ax, az] of [[0, -7.7], [-7.7, 0]] as const) root.add(bx(x + ax - (az ? 2.4 : 0.1), x + ax + (az ? 2.4 : 0.1), P.top - 2, P.top + 6, zz + az - (ax ? 2.4 : 0.1), zz + az + (ax ? 2.4 : 0.1), mat('#39454a', { roughness: 0.3 })));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(11.4, 15, 4), slate); roof.rotation.y = Math.PI / 4; roof.position.set(x, P.top + 16.8, zz); roof.castShadow = true;
    root.add(roof, cyl(0.2, 0.1, 6, trim, x, P.top + 24, zz, 6));
  }
  // coal shed and ash door
  root.add(bx(P.x1, P.x1 + 26, y0, P.base + 12, zN + 14, zS, mat('#7f6b50')));
  const shed = bx(P.x1 - 0.5, P.x1 + 27.6, 0, 0.6, zN + 12, zS, slate); shed.rotation.z = -0.16; shed.position.y = P.base + 13.8; root.add(shed);
  ctx.solid(P.x1, P.x1 + 26, zN + 14, zS, -5, P.base + 16);

  // the brick chimney that replaced the iron stack in the spring of 1896
  {
    const { x, z: zc, h } = CHIMNEY;
    root.add(bx(x - 6, x + 6, y0, P.base + 18, zc - 6, zc + 6, brick), bx(x - 6.6, x + 6.6, P.base + 18, P.base + 19.4, zc - 6.6, zc + 6.6, mat('#b9a58a')));
    root.add(cyl(4.8, 3.4, h - 24, brick, x, P.base + 19.4, zc, 20), cyl(3.6, 4.5, 3, brick, x, P.base + h - 5, zc, 20), cyl(4.6, 4.6, 1, mat('#b9a58a'), x, P.base + h - 2, zc, 20));
    for (let y = P.base + 34; y < P.base + h - 8; y += 15) root.add(cyl(4.9 - ((y - P.base - 19) / h) * 1.5, 4.9 - ((y - P.base - 19) / h) * 1.5, 0.5, mat('#4a3a34'), x, y, zc, 20));
    ctx.solid(x - 6.4, x + 6.4, zc - 6.4, zc + 6.4, -5, 60);
    smoke(ctx, x, P.base + h, zc);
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
