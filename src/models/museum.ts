import * as THREE from 'three';
import { ENTRANCE, HALL, LEVEL, MUSEUM, GALLERY, PAVILION, STAIR } from '../siteplan';
import { asGlass, beam, bx, C, cyl, glass, mat, planks, Skin, slab, type BuildCtx } from '../kit';
import { flight, rng, sign } from './common';
import { LIFT } from './stairhall';

// Adolph Sutro's museum in the gallery over the seats, and the way in from
// Point Lobos Avenue. The cases follow written accounts and photographs of the
// gallery (mummies, stuffed birds and beasts, the sea lion Ben Butler, kiosks
// bought from the 1894 Midwinter Fair); where each one stood is our guess.

const Y = LEVEL.museum;
const M = MUSEUM;
const wellZ0 = STAIR.z - STAIR.shaft / 2, wellZ1 = STAIR.z + STAIR.shaft / 2;
const WELL = { x0: 187, x1: M.x1, z0: wellZ0, z1: wellZ1 };

/** A glazed show case standing on the floor: returns the inside floor height. */
function showcase(ctx: BuildCtx, x: number, z: number, w: number, d: number, h: number, wood: THREE.Material, base = 1.6) {
  const { root } = ctx;
  root.add(bx(x - w / 2, x + w / 2, Y, Y + base, z - d / 2, z + d / 2, wood));
  root.add(bx(x - w / 2 - 0.15, x + w / 2 + 0.15, Y + base, Y + base + 0.18, z - d / 2 - 0.15, z + d / 2 + 0.15, wood));
  root.add(bx(x - w / 2 - 0.2, x + w / 2 + 0.2, Y + h, Y + h + 0.4, z - d / 2 - 0.2, z + d / 2 + 0.2, wood));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) root.add(bx(x + sx * (w / 2 - 0.1) - 0.1, x + sx * (w / 2 - 0.1) + 0.1, Y + base, Y + h, z + sz * (d / 2 - 0.1) - 0.1, z + sz * (d / 2 - 0.1) + 0.1, wood));
  const g = new Skin(), y0 = Y + base + 0.15, y1 = Y + h;
  const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2;
  g.quad([a, y0, e], [b, y0, e], [b, y1, e], [a, y1, e]);
  g.quad([b, y0, c], [a, y0, c], [a, y1, c], [b, y1, c]);
  g.quad([b, y0, e], [b, y0, c], [b, y1, c], [b, y1, e]);
  g.quad([a, y0, c], [a, y0, e], [a, y1, e], [a, y1, c]);
  root.add(asGlass(g.mesh(clearGlass, false)));
  ctx.solid(a - 0.2, b + 0.2, c - 0.2, e + 0.2, Y, Y + h);
  return y0;
}
const clearGlass = new THREE.MeshStandardMaterial({ color: '#dfe9e6', transparent: true, opacity: 0.13, roughness: 0.08, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 });
clearGlass.userData.noLook = true;

type Mat = THREE.Material;
function blob(root: THREE.Object3D, m: Mat, x: number, y: number, z: number, rx: number, ry: number, rz: number, rot = 0, tilt = 0) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), m);
  o.scale.set(rx, ry, rz);
  o.position.set(x, y, z);
  o.rotation.set(tilt, rot, 0, 'YXZ');
  o.castShadow = o.receiveShadow = true;
  root.add(o);
  return o;
}

/** A mounted quadruped: `k` sets the build. */
function beast(ctx: BuildCtx, x: number, y: number, z: number, s: number, ry: number, fur: Mat, k: 'bear' | 'lion' | 'deer') {
  const g = new THREE.Group();
  const leg = k === 'deer' ? 0.13 : k === 'lion' ? 0.24 : 0.36, body = k === 'deer' ? 0.6 : k === 'lion' ? 0.68 : 0.95;
  const h = k === 'deer' ? 2.7 : k === 'lion' ? 2.3 : 2;
  blob(g, fur, 0, h + body * 0.75, 0, body, body * 0.95, 1.75);
  blob(g, fur, 0, h + body * 0.85, 1, body * 0.95, body * 1.05, 0.9);
  for (const sx of [-1, 1]) for (const sz of [-1.15, 1.15]) {
    const l = cyl(leg * 0.8, leg * 1.15, h + 0.3, fur, sx * body * 0.62, 0, sz, 7);
    g.add(l);
    blob(g, fur, sx * body * 0.62, 0.12, sz + 0.12, leg * 1.2, 0.16, leg * 1.7);
  }
  const hy = h + body * (k === 'deer' ? 2.9 : 1.6), hz = k === 'deer' ? 2 : 2.25;
  const neck = beam([0, h + body, 1.3], [0, hy, hz - 0.1], leg * 3, leg * 3, fur);
  g.add(neck);
  blob(g, fur, 0, hy, hz, 0.36, 0.38, 0.5);
  blob(g, fur, 0, hy - 0.1, hz + 0.5, 0.2, 0.2, 0.32);
  for (const sx of [-1, 1]) blob(g, fur, sx * 0.28, hy + 0.38, hz - 0.15, 0.1, 0.18, 0.08);
  if (k === 'lion') blob(g, mat('#6b4423'), 0, hy - 0.15, hz - 0.35, 0.72, 0.85, 0.5);
  if (k === 'deer') for (const sx of [-1, 1]) {
    g.add(beam([sx * 0.15, hy + 0.35, hz - 0.1], [sx * 0.75, hy + 1.6, hz - 0.5], 0.09, 0.09, mat('#cdbb95')));
    g.add(beam([sx * 0.5, hy + 1.05, hz - 0.3], [sx * 0.4, hy + 1.7, hz + 0.2], 0.07, 0.07, mat('#cdbb95')));
  }
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.scale.setScalar(s);
  ctx.root.add(g);
}

function bird(root: THREE.Object3D, x: number, y: number, z: number, s: number, ry: number, m: Mat) {
  const g = new THREE.Group();
  blob(g, m, 0, 0.5, 0, 0.28, 0.32, 0.5, 0, 0.5);
  blob(g, m, 0, 0.92, 0.3, 0.17, 0.18, 0.2);
  g.add(beam([0, 0.92, 0.45], [0, 0.88, 0.7], 0.06, 0.06, mat('#c79a3a')));
  g.add(beam([0, 0.35, -0.35], [0, 0.05, -0.95], 0.26, 0.06, m));
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.scale.setScalar(s);
  root.add(g);
}

/** An Egyptian mummy case, standing. */
function mummy(ctx: BuildCtx, x: number, y: number, z: number, ry: number, col: string) {
  const g = new THREE.Group();
  const prof: [number, number][] = [[0, 0], [0.55, 0], [0.6, 0.6], [0.72, 2], [0.95, 4.2], [0.9, 4.9], [0.5, 5.2], [0.56, 5.7], [0.45, 6.2], [0, 6.4]];
  const lathe = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 16), mat(col));
  lathe.scale.z = 0.62;
  lathe.castShadow = lathe.receiveShadow = true;
  g.add(lathe);
  const gold = mat(C.gold, { metalness: 0.4, roughness: 0.5 }), blue = mat('#2f5570');
  for (const [h, r] of [[1.2, 0.68], [2.2, 0.76], [3.2, 0.86], [4.3, 0.98]] as const) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 5, 20), h > 3 ? blue : gold);
    t.rotation.x = Math.PI / 2;
    t.scale.y = 0.62;
    t.position.y = h;
    g.add(t);
  }
  blob(g, mat('#c99a5a'), 0, 5.65, 0.24, 0.32, 0.4, 0.18);
  g.position.set(x, y, z);
  g.rotation.y = ry;
  ctx.root.add(g);
}

/** A kiosk from the Midwinter Fair, reused as a show case. */
function kiosk(ctx: BuildCtx, x: number, z: number, style: 'moorish' | 'pagoda') {
  const { root } = ctx;
  const body = mat(style === 'moorish' ? '#d9c08c' : '#8a3a2c'), trim = mat(C.gold, { metalness: 0.4, roughness: 0.5 }), roof = mat(style === 'moorish' ? '#7f9a8a' : '#3f5a4a');
  const R = 4.6;
  root.add(cyl(R, R, 2.4, body, x, Y, z, 8), cyl(R + 0.2, R + 0.2, 0.25, trim, x, Y + 2.4, z, 8));
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    root.add(cyl(0.18, 0.18, 5.4, body, x + Math.cos(a) * (R - 0.3), Y + 2.6, z + Math.sin(a) * (R - 0.3), 7));
  }
  const g = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.4, R - 0.4, 5.2, 8, 1, true), clearGlass);
  g.position.set(x, Y + 5.2, z);
  root.add(asGlass(g));
  root.add(cyl(R + 0.4, R + 0.4, 0.5, trim, x, Y + 8, z, 8));
  if (style === 'moorish') {
    const prof: [number, number][] = [[4.6, 0], [4.9, 0.8], [4.4, 2], [2.6, 3.4], [1, 4.3], [0.3, 5.2], [0, 6.2]];
    const d = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 20), roof);
    d.position.set(x, Y + 8.4, z);
    d.castShadow = true;
    root.add(d);
  } else for (const [r0, h] of [[6, 8.4], [4, 10.6]] as const) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r0, 2.4, 8), roof);
    c.position.set(x, Y + h + 1.2, z);
    c.castShadow = true;
    root.add(c, cyl(r0 * 0.55, r0 * 0.55, 1, body, x, Y + h + 1.2, z, 8));
  }
  // shelves of shells and minerals
  const r = rng(x * 3 + z);
  for (const h of [2.7, 4.2, 5.7]) {
    root.add(cyl(R - 1.2, R - 1.2, 0.1, trim, x, Y + h, z, 8));
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2, d = 1.2 + r() * 1.8, s = 0.14 + r() * 0.24;
      blob(root, mat(['#e7d8c4', '#c98f77', '#8fa3a8', '#b7a0c0', '#d8c27a'][i % 5], { roughness: 0.4 }), x + Math.cos(a) * d, Y + h + 0.1 + s * 0.7, z + Math.sin(a) * d, s, s * 0.8, s * 1.2, r() * 3);
    }
  }
  ctx.solid(x - R, x + R, z - R, z + R, Y, Y + 9);
}

export function buildMuseum(ctx: BuildCtx) {
  const { root, floors } = ctx;
  const deck = planks(), rail = mat(C.rail), boards = mat(C.boards), wall = mat(C.cream), trim = mat(C.trim);
  const oak = mat('#7a5230'), dark = mat('#4b3322');
  const r = rng(41);

  // --- The gallery floor, with the well over the Grand Staircase -------------------------------
  const outline: [number, number][] = [[M.x0, M.z0], [M.x1, M.z0], [M.x1, M.z1], [M.x0, M.z1]];
  root.add(slab(outline, Y, 1.2, deck, [[[WELL.x0, WELL.z0], [WELL.x1 + 0.01 - 0.02, WELL.z0], [WELL.x1 - 0.01, WELL.z1], [WELL.x0, WELL.z1]]]));
  floors.fn(M.x0 + 0.5, M.x1, M.z0 + 0.5, M.z1, (x, z) => (x > WELL.x0 && z > WELL.z0 && z < WELL.z1 ? null : Y));
  for (let z = -6; z > M.z0; z -= 12.5) if (z < WELL.z0 || z > WELL.z1) root.add(bx(M.x0, M.x1, Y - 2.8, Y - 1.2, z - 0.5, z + 0.5, mat(C.truss)));
  for (const z of [WELL.z0, WELL.z1]) root.add(bx(WELL.x0, WELL.x1, Y - 3, Y + 0.02, z - 0.5, z + 0.5, trim));
  root.add(bx(WELL.x0 - 0.5, WELL.x0 + 0.5, Y - 3, Y + 0.02, WELL.z0, WELL.z1, trim), bx(M.x0, M.x1, Y - 3, Y + 0.02, M.z0 - 0.4, M.z0 + 0.4, trim));
  ctx.balusters.run(root, rail, WELL.x0, WELL.z0, WELL.x1, WELL.z0, Y);
  ctx.balusters.run(root, rail, WELL.x0, WELL.z1, WELL.x1, WELL.z1, Y);
  ctx.balusters.run(root, rail, WELL.x0, WELL.z0, WELL.x0, WELL.z1, Y);
  ctx.balusters.run(root, rail, M.x0 + 0.8, M.z0 + 0.4, M.x1, M.z0 + 0.4, Y);
  // low boarded walls either side, where the roof comes down too far to stand under
  for (const [x, runs] of [[GALLERY.x0, [[M.z0 + 0.6, 0]]], [GALLERY.x1, [[M.z0 + 0.6, GALLERY.bridges[1][0]], [GALLERY.bridges[1][1], WELL.z0], [WELL.z1, GALLERY.bridges[0][0]], [GALLERY.bridges[0][1], 0]]]] as [number, [number, number][]][]) {
    const s = x === GALLERY.x0 ? -1 : 1;
    for (const [a, b] of runs) {
      root.add(bx(Math.min(x, x + s * 0.4), Math.max(x, x + s * 0.4), Y, Y + 3.4, a, b, boards), bx(x - 0.5, x + 0.5, Y + 3.4, Y + 3.7, a, b, trim), bx(x - s * 0.1 - 0.1, x - s * 0.1 + 0.1, Y, Y + 0.6, a, b, trim));
      ctx.solid(Math.min(x, x + s * 9), Math.max(x, x + s * 9), a, b, Y - 1, Y + 12);
    }
  }
  // west side: boarded to the vault, with windows over the lower roofs
  for (let z = 0; z > M.z0 + 1; z -= 24.975) {
    root.add(bx(M.x0, M.x0 + 0.5, Y - 2, Y + 3, Math.max(z - 24.975, M.z0), z, boards));
  }
  // east side of the shaft: glazed lean-to between the gallery and the pavilion
  {
    const s = new Skin(), x0 = HALL.cols[2], x1 = PAVILION.x0;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = WELL.z0 + ((WELL.z1 - WELL.z0) * i) / n, b = WELL.z0 + ((WELL.z1 - WELL.z0) * (i + 1)) / n;
      s.quad([x0, Y + 1, b], [x1, Y - 1, b], [x1, Y - 1, a], [x0, Y + 1, a], [0, 0, 9, 3]);
      root.add(beam([x0, Y + 0.8, a], [x1, Y - 1.2, a], 0.4, 0.7, trim));
    }
    root.add(asGlass(s.mesh(glass(), false)));
    root.add(bx(x0 - 0.3, x0 + 0.3, Y - 3, Y + 3.4, WELL.z0, WELL.z1, trim));
  }
  // east wall above the lean-to roof, open at the two bridges to the stair towers
  const Z = STAIR.z;
  const open = GALLERY.bridges.map(([a, b]): [number, number] => [a, b]);
  const cuts = [0, open[0][1], open[0][0], open[1][1], open[1][0], M.z0];
  for (let i = 0; i < cuts.length - 1; i += 2) {
    root.add(bx(M.x1, M.x1 + 0.5, Y - 2, Y + 3, cuts[i + 1], cuts[i], boards));
    ctx.solid(M.x1 - 0.2, M.x1 + 0.6, cuts[i + 1], cuts[i], Y - 2, Y + 6);
  }

  // --- The collection -----------------------------------------------------------------------
  // mummies in a row of upright cases down the west side, between the ribs
  [-8, -16.5, -33.5, -42, -58.5].forEach((z, i) => {
    const y = showcase(ctx, 169.6, z, 4.2, 5.4, 7.7, oak, 0.9);
    mummy(ctx, 169.6, y, z, Math.PI / 2, ['#8a5a34', '#c0a060', '#6e4a34', '#b98a4a', '#7f5f44'][i]);
  });
  {
    const s = sign(['EGYPTIAN', 'MUMMIES'], 6, 1.9, { bg: '#2c241c', fg: '#e6cf8e', border: '#c9a24a' });
    s.position.set(170.4, Y + 6, -25); s.rotation.y = Math.PI / 2;
    root.add(s, bx(170, 170.3, Y + 4.95, Y + 7.05, -28.1, -21.9, oak));
    for (const z of [-27.6, -22.4]) root.add(bx(170, 170.3, Y, Y + 5, z - 0.15, z + 0.15, oak));
    ctx.solid(169.6, 170.8, -28, -22, Y, Y + 7);
  }
  // big mounted animals
  const beasts: [number, number, number, 'bear' | 'lion' | 'deer', string, number][] = [
    [213, -22, 1.15, 'bear', '#4a3626', -1.2], [213, -36, 1.05, 'lion', '#b58a4e', -1.5], [213, -50, 1, 'deer', '#8d6a44', -1.7], [213, -64, 1.1, 'bear', '#e9e4d4', -1.4],
  ];
  for (const [x, z, s, k, col, ry] of beasts) {
    const y = showcase(ctx, x, z, 9, 6.4, 9.4, oak);
    beast(ctx, x + (Math.sin(ry) > 0 ? -0.8 : 0.8), y, z, s, ry, mat(col, { roughness: 1 }), k);
  }
  // Ben Butler, the great sea lion of Seal Rocks, stuffed and mounted
  {
    const x = 176, z = -146, hide = mat('#3d2f26', { roughness: 0.55 });
    const y = showcase(ctx, x, z, 13, 6.5, 8.6, oak);
    blob(root, hide, x + 0.4, y + 1.2, z, 4.4, 1.25, 1.35);
    blob(root, hide, x - 2.6, y + 2.2, z, 1.6, 1.7, 1.15, 0, 0);
    root.add(beam([x - 2.9, y + 2.6, z], [x - 4, y + 4.9, z], 1.6, 1.6, hide));
    blob(root, hide, x - 4.2, y + 5.1, z, 0.95, 0.7, 0.66);
    for (const s of [-1, 1]) root.add(beam([x - 2.4, y + 1.2, z + s * 1], [x - 3.1, y + 0.1, z + s * 2.3], 1, 0.25, hide));
    root.add(beam([x + 4.2, y + 0.9, z], [x + 5.8, y + 0.3, z], 1.6, 0.3, hide));
    const s = sign(['BEN BUTLER', 'of the Seal Rocks'], 6, 1.5, { bg: '#efe6cc', fg: '#2a2018' });
    s.position.set(x, Y + 0.85, z + 3.3); root.add(s);
  }
  // cases of birds
  const plumage = ['#c23b2a', '#2f6f8f', '#e2ddd0', '#2b2b2e', '#c9a23a', '#5f7f3a', '#8a6a4a'].map((c) => mat(c));
  for (const [x, z] of [[182, -14], [182, -27], [182, -40], [182, -53], [182, -66], [182, -80]] as const) {
    const y = showcase(ctx, x, z, 6, 8.5, 9.4, oak);
    root.add(cyl(0.14, 0.08, 7, dark, x, y, z, 6));
    for (let i = 0; i < 13; i++) {
      const h = 1 + i * 0.42, a = i * 2.4, l = 1.4 + r() * 1.1;
      const px = x + Math.cos(a) * Math.min(l, 2.3), pz = z + Math.sin(a) * l * 1.3;
      root.add(beam([x, y + h - 0.3, z], [px, y + h, pz], 0.09, 0.09, dark));
      bird(root, px, y + h, pz, 0.7 + r() * 0.5, r() * 6, plumage[i % plumage.length]);
    }
  }
  // kiosks from the Midwinter Fair
  kiosk(ctx, 195, -72, 'moorish');
  kiosk(ctx, 206, -156, 'pagoda');
  kiosk(ctx, 190, -158, 'moorish');
  // table cases of coins, medals and shells down the middle
  for (let z = -16; z > -60; z -= 11) {
    const x = 194;
    if (Math.abs(x - ENTRANCE.x) < 6 && z > -20) continue;
    root.add(bx(x - 4, x + 4, Y + 2.6, Y + 3.3, z - 1.5, z + 1.5, oak));
    for (const sx of [-3.7, 3.7]) for (const sz of [-1.2, 1.2]) root.add(bx(x + sx - 0.12, x + sx + 0.12, Y, Y + 2.6, z + sz - 0.12, z + sz + 0.12, oak));
    root.add(bx(x - 3.8, x + 3.8, Y + 3.3, Y + 3.34, z - 1.35, z + 1.35, mat('#7a2f2a')));
    for (let i = 0; i < 44; i++) blob(root, i % 3 ? mat(C.gold, { metalness: 0.4, roughness: 0.5 }) : mat('#d6d2c8', { metalness: 0.5, roughness: 0.4 }), x - 3.5 + (i % 11) * 0.7, Y + 3.36, z - 1 + Math.floor(i / 11) * 0.66, 0.16, 0.03, 0.16);
    ctx.solid(x - 4, x + 4, z - 1.5, z + 1.5, Y, Y + 3.4);
  }
  // pictures on the south wall either side of the way in
  for (const [x, w, h, c0, c1] of [[173.4, 6, 4.4, '#6f8296', '#3a4a3a'], [182.4, 7.5, 6, '#7a5a40', '#2c241e'], [208.4, 7.5, 6, '#4a5f66', '#8a7a52'], [217.2, 6, 4.4, '#a88a5c', '#4c5a4a']] as const) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = Math.round((256 * h) / w);
    const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0, c0); gr.addColorStop(0.55, '#c9b68c'); gr.addColorStop(0.6, c1); gr.addColorStop(1, '#1f1a14');
    g.fillStyle = gr; g.fillRect(0, 0, 256, c.height);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${40 + r() * 90},${40 + r() * 70},${30 + r() * 40},0.35)`; g.beginPath(); g.ellipse(r() * 256, c.height * (0.55 + r() * 0.45), 8 + r() * 40, 3 + r() * 14, 0, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
    p.position.set(x, Y + 7, -0.12); p.rotation.y = Math.PI; root.add(p);
    for (const [ax, bx1, ay, by] of [[x - w / 2 - 0.5, x + w / 2 + 0.5, Y + 7 - h / 2 - 0.5, Y + 7 - h / 2], [x - w / 2 - 0.5, x + w / 2 + 0.5, Y + 7 + h / 2, Y + 7 + h / 2 + 0.5], [x - w / 2 - 0.5, x - w / 2, Y + 7 - h / 2, Y + 7 + h / 2], [x + w / 2, x + w / 2 + 0.5, Y + 7 - h / 2, Y + 7 + h / 2]] as const) root.add(bx(ax, bx1, ay, by, -0.45, 0, mat(C.gold, { metalness: 0.4, roughness: 0.5 })));
  }
  // lift gate on the gallery
  {
    const { x, z } = LIFT, iron = mat('#3f3a34', { metalness: 0.4, roughness: 0.5 });
    root.add(bx(x - 3.5, x + 3, Y, Y + 11, z - 3.6, z + 3.6, oak), bx(x + 3, x + 3.15, Y, Y + 7.6, z - 2.3, z + 2.3, mat('#2a2622')));
    for (let k = -2.1; k <= 2.1; k += 0.42) root.add(bx(x + 3.2, x + 3.3, Y, Y + 7.4, z + k - 0.05, z + k + 0.05, iron));
    const s = sign('ELEVATOR', 4.6, 1, { bg: '#2c241c', fg: '#e6cf8e' });
    s.position.set(x + 3.2, Y + 8.7, z); s.rotation.y = Math.PI / 2; root.add(s);
    ctx.solid(x - 3.5, x + 3.1, z - 3.6, z + 3.6, Y, Y + 11);
  }
  // benches and lamps
  for (const [x, z] of [[205, -84], [185, -84], [170, -105], [170, -125], [176, -168]] as const) {
    root.add(bx(x - 3, x + 3, Y + 1.35, Y + 1.6, z - 0.9, z + 0.9, mat(C.bench)));
    for (const k of [-2.4, 2.4]) root.add(bx(x + k - 0.2, x + k + 0.2, Y, Y + 1.35, z - 0.8, z + 0.8, mat(C.bench)));
    ctx.solid(x - 3, x + 3, z - 0.9, z + 0.9, Y, Y + 1.7);
    if (r() < 0.7) ctx.seats.push({ x: x - 1.2, y: Y + 1.62, z, ry: r() < 0.5 ? 0 : Math.PI });
  }
  for (const x of [178, 212]) for (let z = -20; z > -170; z -= 25) ctx.arcLamp(x, Y + 11, z, 6);

  // --- The way in: vestibule, stair hall, temple front ----------------------------------------
  const E = ENTRANCE, x0 = E.x - E.w / 2, x1 = E.x + E.w / 2;
  const zV = E.vestibule, zH = zV + E.hall, S = LEVEL.street;
  const tile = mat('#d6cdb8', { surface: 'paving' });
  // vestibule: floor level with the museum, coved ceiling
  root.add(bx(x0, x1, Y - 1.2, Y, 0, zV, tile));
  floors.rect(x0 + 0.6, x1 - 0.6, -0.5, zV, Y);
  for (const s of [-1, 1]) {
    const x = s < 0 ? x0 : x1;
    root.add(bx(x - 0.6, x + 0.6, 40, S + 14, 0.8, zH, wall));
    ctx.solid(x - 0.6, x + 0.6, 0.8, zH, 30, S + 14);
    // panelling and windows
    root.add(bx(x - s * 1, x - s * 0.6, Y, Y + 3.4, 0.8, zV, oak));
    for (let z = 5; z < zV - 2; z += 9) root.add(bx(x - s * 1.1, x - s * 0.6, Y, Y + 14, z - 0.6, z + 0.6, trim));
    const cove = new Skin();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * (Math.PI / 2), b = ((i + 1) / 5) * (Math.PI / 2);
      const p = (t: number) => [x - s * (0.6 + 5 * (1 - Math.cos(t))), Y + 14 + 4 * Math.sin(t)];
      const [ax, ay] = p(a), [bx1, by] = p(b);
      cove.quad([ax, ay, 0.8], [bx1, by, 0.8], [bx1, by, zV], [ax, ay, zV]);
    }
    root.add(cove.mesh(mat('#e9e0c8', { side: THREE.DoubleSide })));
  }
  root.add(bx(x0 + 5, x1 - 5, Y + 18, Y + 18.5, 0.8, zV, mat('#e9e0c8')));
  root.add(bx(x0 - 0.6, x1 + 0.6, Y + 18.5, Y + 19.4, 0.8, zV + 0.4, mat(C.slate)));
  // the doorway through the south wall of the museum
  const dx0 = 189, dx1 = 201.6;
  root.add(bx(x0, dx0, Y, 92, 0, 0.8, wall), bx(dx1, x1, Y, 92, 0, 0.8, wall), bx(dx0, dx1, Y + 11, 92, 0, 0.8, wall));
  root.add(bx(HALL.cols[1], x0, Y, 90, 0, 0.8, wall), bx(x1, HALL.w, Y - 8, 90, 0, 0.8, wall));
  for (const x of [dx0, dx1]) root.add(bx(x - 0.7, x + 0.7, Y, Y + 11, -0.4, 1.2, trim));
  root.add(bx(dx0 - 1.2, dx1 + 1.2, Y + 11, Y + 12.4, -0.5, 1.3, trim));
  const ms = sign('MUSEUM', 9, 1.6, { bg: '#2c241c', fg: '#e6cf8e', border: '#c9a24a' });
  ms.position.set(E.x, Y + 13.8, 1.4); root.add(ms);
  // turnstiles and the ticket windows
  const brass = mat('#a07c3a', { metalness: 0.6, roughness: 0.4 });
  for (const k of [-8.7, -2.9, 2.9, 8.7]) {
    const x = E.x + k, z = zV - 5;
    root.add(bx(x - 0.5, x + 0.5, Y, Y + 3.4, z - 1.6, z + 1.6, oak), cyl(0.09, 0.09, 1, brass, x + 0.9, Y + 2.6, z, 6));
    root.add(beam([x + 0.5, Y + 3, z], [x + 2, Y + 3, z], 0.12, 0.12, brass));
    ctx.solid(x - 0.5, x + 0.5, z - 1.6, z + 1.6, Y, Y + 3.5);
  }
  for (const s of [-1, 1]) {
    const x = E.x + s * 14.4;
    root.add(bx(x - 3.4, x + 3.4, Y, Y + 9, zV - 9, zV - 2, oak));
    root.add(bx(x - 2, x + 2, Y + 3.6, Y + 6.8, zV - 2, zV - 1.8, mat('#2a2622')));
    root.add(bx(x - 2.4, x + 2.4, Y + 3.3, Y + 3.6, zV - 2.1, zV - 1.2, trim));
    const t = sign(s < 0 ? ['ADMISSION', '10 CENTS'] : ['BATHING', '25 CENTS'], 5, 1.5, { bg: '#efe6cc', fg: '#2a2018', border: '#7a5230' });
    t.position.set(x, Y + 8, zV - 1.95); root.add(t);
    ctx.solid(x - 3.4, x + 3.4, zV - 9, zV - 2, Y, Y + 9);
  }
  // two flights down from the street, with a landing between
  const midY = (S + Y) / 2, run = 14.5, land = 5;
  const f1 = zH - 4;
  flight(ctx, 'z', f1, f1 - run, x0 + 5, x1 - 5, S, midY, { tread: mat('#cfc6b0'), fillTo: midY - 3, rails: [0, 1], railMat: rail });
  root.add(bx(x0, x1, midY - 3, midY, f1 - run - land, f1 - run, tile));
  floors.rect(x0 + 0.6, x1 - 0.6, f1 - run - land, f1 - run, midY);
  flight(ctx, 'z', f1 - run - land, f1 - 2 * run - land, x0 + 5, x1 - 5, midY, Y, { tread: mat('#cfc6b0'), fillTo: Y - 1.2, rails: [0, 1], railMat: rail });
  root.add(bx(x0, x1, Y - 1.2, Y, zV, zV + 2.6, tile));
  floors.rect(x0 + 0.6, x1 - 0.6, zV - 0.1, f1 - 2 * run - land + 0.2, Y);
  root.add(bx(x0, x1, S - 1.5, S, f1, zH, tile));
  floors.rect(x0 + 0.6, x1 - 0.6, f1, zH + 0.6, S);
  root.add(bx(x0 + 0.6, x0 + 5, S - 12, S - 1, f1 - 2 * run - land, f1, wall), bx(x1 - 5, x1 - 0.6, S - 12, S - 1, f1 - 2 * run - land, f1, wall));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) ctx.plants.push({ x: E.x + s * (E.w / 2 - 2.8), y: S - 1, z: f1 - 5 - i * 11, kind: 'palm', size: 0.9 });
  // roof of the stair hall: hipped, with a raised centre
  const hall0 = zV, hall1 = zH + 1;
  root.add(bx(x0 - 1.6, x1 + 1.6, S + 14, S + 15.4, hall0 - 1, hall1, trim));
  const hip = new Skin(), ry = S + 15.4, xm = E.x;
  const rx = E.w / 2 + 1.6;
  const T = 5, rt = 6;
  hip.quad([xm - rx, ry, hall1], [xm + rx, ry, hall1], [xm + rt, ry + T, hall1 - 13], [xm - rt, ry + T, hall1 - 13]);
  hip.quad([xm + rx, ry, hall0 - 1], [xm - rx, ry, hall0 - 1], [xm - rt, ry + T, hall0 + 12], [xm + rt, ry + T, hall0 + 12]);
  hip.quad([xm + rx, ry, hall1], [xm + rx, ry, hall0 - 1], [xm + rt, ry + T, hall0 + 12], [xm + rt, ry + T, hall1 - 13]);
  hip.quad([xm - rx, ry, hall0 - 1], [xm - rx, ry, hall1], [xm - rt, ry + T, hall1 - 13], [xm - rt, ry + T, hall0 + 12]);
  root.add(hip.mesh(mat(C.slate, { side: THREE.DoubleSide })));
  root.add(bx(xm - rt, xm + rt, ry + T, ry + T + 4, hall0 + 12, hall1 - 13, trim));
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1, 4, 4), mat(C.slate));
  cap.rotation.y = Math.PI / 4;
  const cg = new THREE.Group(); cg.add(cap); cg.scale.set(10.4, 1, 14.6); cg.position.set(xm, ry + T + 6, (hall0 + hall1) / 2 - 0.5); root.add(cg);
  root.add(bx(x0, x1, S + 13.4, S + 14, zV, zH, mat('#e9e0c8')));
  root.add(bx(x0, x1, Y + 18, S + 14, zV - 0.4, zV + 0.4, wall));

  // the temple front: four fluted columns, pediment, balustrades
  const zP = zH + E.portico, colH = 12.5, pw = 32;
  root.add(bx(E.x - pw / 2 - 2, E.x + pw / 2 + 2, S - 3, S, zH, zP + 1.5, tile));
  floors.rect(E.x - pw / 2 - 2, E.x + pw / 2 + 2, zH - 0.2, zP + 1.5, S);
  const fluted = new THREE.CylinderGeometry(0.95, 1.15, colH - 1.6, 20);
  { const p = fluted.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.07 * (Math.round((a / (Math.PI * 2)) * 20) % 2 ? 1 : 0); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } fluted.computeVertexNormals(); }
  for (const k of [-13.5, -5, 5, 13.5]) {
    const x = E.x + k, z = zP - 1.6;
    const c = new THREE.Mesh(fluted, trim); c.position.set(x, S + 0.7 + (colH - 1.6) / 2, z); c.castShadow = c.receiveShadow = true; root.add(c);
    root.add(bx(x - 1.5, x + 1.5, S, S + 0.7, z - 1.5, z + 1.5, trim), bx(x - 1.4, x + 1.4, S + colH - 0.9, S + colH, z - 1.4, z + 1.4, trim), cyl(1, 1.35, 0.7, trim, x, S + colH - 1.6, z, 16));
    ctx.solid(x - 1.2, x + 1.2, z - 1.2, z + 1.2, S, S + colH);
  }
  root.add(bx(E.x - pw / 2, E.x + pw / 2, S + colH, S + colH + 3.4, zH, zP + 0.2, trim), bx(E.x - pw / 2 - 1, E.x + pw / 2 + 1, S + colH + 3.4, S + colH + 4.2, zH, zP + 1.2, trim));
  const title = sign('SUTRO BATHS AND MUSEUM', 27, 2.2, { bg: '#efe7d2', fg: '#2c3a34' });
  title.position.set(E.x, S + colH + 1.7, zP + 0.26); root.add(title);
  const ped = new THREE.ExtrudeGeometry(new THREE.Shape([[-pw / 2 - 1, 0], [pw / 2 + 1, 0], [0, 7]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: zP - zH + 0.6, bevelEnabled: false });
  const pm = new THREE.Mesh(ped, trim); pm.position.set(E.x, S + colH + 4.2, zH); pm.castShadow = pm.receiveShadow = true; root.add(pm);
  const tymp = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-pw / 2 + 2, 0.8], [pw / 2 - 2, 0.8], [0, 5.8]].map(([x, y]) => new THREE.Vector2(x, y)))), mat('#cfc09a'));
  tymp.position.set(E.x, S + colH + 4.2, zP + 0.65); root.add(tymp);
  for (const s of [-1, 1]) root.add(beam([E.x + s * (pw / 2 + 1.6), S + colH + 4.4, zP + 0.4], [E.x, S + colH + 11.8, zP + 0.4], 1.6, 0.6, trim));
  // front wall of the hall behind the columns, with three doorways
  for (const [a, b] of [[x0, E.x - 12], [E.x - 7, E.x - 4], [E.x + 4, E.x + 7], [E.x + 12, x1]] as const) { root.add(bx(a, b, S, S + 14, zH - 0.4, zH + 0.4, wall)); ctx.solid(a, b, zH - 0.4, zH + 0.4, S - 1, S + 14); }
  root.add(bx(x0, x1, S + 10, S + 14, zH - 0.4, zH + 0.4, wall));
  for (const s of [-1, 1]) {
    const xa = E.x + s * (pw / 2 + 2), xb = E.x + s * (pw / 2 + 30);
    ctx.balusters.run(root, trim, xa, zP - 1, xb, zP - 1, S);
    ctx.arcLamp(E.x + s * 9.2, S + colH - 2.6, zP - 1.6, 1.8);
    root.add(cyl(0.3, 0.2, 11, mat(C.iron), xb, S, zP - 1, 8));
    ctx.arcLamp(xb, S + 11.8, zP - 1, 0);
  }
  return { poles: [[E.x, S + colH + 11, zH + 5]] as [number, number, number][] };
}
