import * as THREE from 'three';
import { ENTRANCE, HALL, LEVEL, MUSEUM, GALLERY, PAVILION, STAIR } from '../siteplan';
import { asGlass, beam, bx, C, cyl, glass, mat, moulding, planks, Skin, slab, type BuildCtx, pane } from '../kit';
import { hideMat } from './animals';
import { architrave, cornice, flight, rng, sign } from './common';
import { slatBench } from './furniture';
import { bear, benButler, bird, elk, kiosk, lion, mummy } from './exhibits';
import { LOFT_FOOT, windowBay } from './shell';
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
  const a0 = x - w / 2, b0 = x + w / 2, c0 = z - d / 2, d0 = z + d / 2;
  root.add(bx(a0, b0, Y, Y + base, c0, d0, wood), bx(a0 + 0.1, b0 - 0.1, Y + base, Y + base + 0.18, c0 + 0.1, d0 - 0.1, mat('#6b2a26', { finish: 'plaster' })), bx(a0 - 0.05, b0 + 0.05, Y + h - 0.05, Y + h + 0.3, c0 - 0.05, d0 + 0.05, wood));
  const round = (o: number, y: number, prof: [number, number][]) => {
    const c: [number, number, number][] = [[a0 - o, y, c0 - o], [a0 - o, y, d0 + o], [b0 + o, y, d0 + o], [b0 + o, y, c0 - o]];
    for (let i = 0; i < 4; i++) root.add(moulding(prof, c[(i + 1) % 4], c[i], wood));
  };
  round(0, Y + 0.2, [[-0.05, -0.2], [0.16, -0.2], [0.16, 0.05], [0.06, 0.2], [-0.05, 0.2]]);
  round(0, Y + base + 0.05, [[-0.12, -0.14], [0.05, -0.14], [0.12, -0.04], [0.2, 0], [0.2, 0.09], [-0.12, 0.13]]);
  round(0, Y + h + 0.15, [[-0.1, -0.24], [0.06, -0.24], [0.1, -0.08], [0.26, 0.04], [0.34, 0.2], [0.34, 0.32], [-0.1, 0.36]]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) root.add(bx(x + sx * (w / 2 - 0.08) - 0.08, x + sx * (w / 2 - 0.08) + 0.08, Y + base, Y + h, z + sz * (d / 2 - 0.08) - 0.08, z + sz * (d / 2 - 0.08) + 0.08, wood));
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
const clearGlass = new THREE.MeshStandardMaterial({ color: '#eef4f2', transparent: true, opacity: 0.055, roughness: 0.04, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 });
clearGlass.userData.noLook = true;

const showGlass = (g: THREE.BufferGeometry, x: number, y: number, z: number, root: THREE.Object3D) => { const m = new THREE.Mesh(g, clearGlass); m.position.set(x, y, z); root.add(asGlass(m)); };

/**
 * The museum's own roof: a boarded loft on the haunches of the eastern vault, lit
 * by a band of sashes under the eaves, with two gabled bays looking out over the
 * roofs of the tanks.
 */
function loft(ctx: BuildCtx, open: [number, number][]) {
  const { root } = ctx;
  const { x0: W, x1: E, eaves, ridge, bays } = GALLERY, x = (W + E) / 2, z0 = M.z0, z1 = 0;
  const wall = mat(C.cream), trim = mat(C.trim), wood = mat(C.truss), roofing = mat(C.redroof, { side: THREE.DoubleSide }), boards = mat(C.boards, { side: THREE.DoubleSide });
  const sill = Y + 7.6, head = eaves - 1.2, step = (z1 - z0) / 14;
  const clearOf = (runs: [number, number][], a: number, b: number) => runs.flatMap(([lo, hi]): [number, number][] => ((b <= lo || a >= hi ? [[lo, hi]] : [[lo, a], [b, hi]]) as [number, number][]).filter(([p, q]) => q - p > 0.1));

  // side walls: a dado, the sashes, a plate under the eaves
  for (const [X, s] of [[W, -1], [E, 1]] as const) {
    const at = (a: number, b: number): [number, number] => [Math.min(X + s * a, X + s * b), Math.max(X + s * a, X + s * b)];
    let low: [number, number][] = [[z0, z1]];
    if (s > 0) { for (const [a, b] of open) low = clearOf(low, a, b); low = clearOf(low, WELL.z0, WELL.z1); }
    else for (const c of bays) low = clearOf(low, c - 8.6, c + 8.6);
    for (const [a, b] of low) {
      root.add(bx(...at(0, 0.6), Y - 1, sill, a, b, wall), bx(...at(-0.15, 0), Y, Y + 0.7, a, b, trim), bx(...at(-0.2, 0), Y + 3.2, Y + 3.6, a, b, trim));
      ctx.solid(Math.min(X, X + s * 9), Math.max(X, X + s * 9), a, b, Y - 1, Y + 16);
    }
    if (s > 0) { // over the staircase the wall is carried on a beam; over the bridges on lintels
      root.add(bx(...at(0, 0.6), LOFT_FOOT - 0.6, sill, WELL.z0, WELL.z1, wall), bx(...at(-0.4, 0.9), LOFT_FOOT - 1.6, LOFT_FOOT - 0.4, WELL.z0, WELL.z1, wood));
    }
    root.add(bx(...at(-0.1, 0.8), eaves - 1.2, eaves, z0, z1, trim), bx(...at(0.2, 2.6), eaves - 0.2, eaves + 0.3, z0 - 1, z1, trim));
    const cells = s > 0
      ? Array.from({ length: 14 }, (_, i): [number, number] => [z1 - (i + 1) * step, z1 - i * step])
      : low.flatMap(([a, b]) => { const n = Math.max(1, Math.round((b - a) / step)); return Array.from({ length: n }, (_, i): [number, number] => [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n]); });
    for (const [a, b] of cells) {
      const bridge = s > 0 && open.some(([lo, hi]) => a < hi && b > lo);
      const y0 = bridge ? Y + 12 : sill;
      if (bridge) root.add(bx(...at(0, 0.6), Y + 10.4, y0, a, b, wall));
      if (bridge && !open.some(([lo, hi]) => a >= lo && b <= hi)) for (const [lo, hi] of clearOf([[a, b]], ...open.find(([p, q]) => a < q && b > p)!)) root.add(bx(...at(0, 0.6), sill, Y + 10.4, lo, hi, wall));
      windowBay(root, 'z', X + s * 0.3, a + 0.6, b - 0.6, y0, head, 4, bridge ? 1 : 2, trim);
      root.add(bx(...at(-0.05, 0.75), y0, head, a - 0.6, a + 0.6, trim));
    }
  }

  // the roof: rafters and king-post trusses, boarded, two ventilators on the ridge
  const slope = new Skin(), lining = new Skin(), over = 2.6, drop = (over * (ridge - eaves)) / (x - W);
  for (const [skin, dy, o] of [[slope, 0.5, over], [lining, 0.1, 0]] as const) {
    const d = (drop * o) / over;
    skin.quad([W - o, eaves - d + dy, z1], [x, ridge + dy, z1], [x, ridge + dy, z0 - (o ? 1.2 : 0)], [W - o, eaves - d + dy, z0 - (o ? 1.2 : 0)]);
    skin.quad([x, ridge + dy, z1], [E + o, eaves - d + dy, z1], [E + o, eaves - d + dy, z0 - (o ? 1.2 : 0)], [x, ridge + dy, z0 - (o ? 1.2 : 0)]);
  }
  root.add(slope.mesh(roofing), lining.mesh(boards));
  for (let n = 0; n <= 7; n++) {
    const z = Math.max(z1 - n * step * 2 - (n === 0 ? 0.6 : 0), z0 + 0.4);
    root.add(bx(W, E, eaves - 0.9, eaves, z - 0.4, z + 0.4, wood), bx(x - 0.4, x + 0.4, eaves, ridge - 0.6, z - 0.4, z + 0.4, wood));
    for (const [X, s] of [[W, 1], [E, -1]] as const) {
      root.add(beam([X, eaves - 0.2, z], [x, ridge - 0.5, z], 0.8, 0.9, wood), beam([x, eaves + 0.6, z], [X + s * 15, eaves + 4.9, z], 0.5, 0.6, wood), beam([X, Y + 11, z], [X + s * 5, eaves - 0.7, z], 0.5, 0.6, wood));
    }
  }
  for (let k = 1; k < 5; k++) for (const s of [-1, 1]) { const f = k / 5; root.add(bx(x + s * 30 * f - 0.2, x + s * 30 * f + 0.2, ridge - 11 * f - 0.6, ridge - 11 * f, z0, z1, wood)); }
  root.add(bx(x - 0.5, x + 0.5, ridge + 0.3, ridge + 1, z0 - 1.2, z1, trim));

  // the north gable stands over the vault that runs on from it
  {
    const v = { x0: HALL.cols[1], x1: HALL.cols[2], spring: 72, crown: 90 };
    const half = (v.x1 - v.x0) / 2, rise = v.crown - v.spring, R = (half * half + rise * rise) / (2 * rise);
    const g = new THREE.Shape();
    g.moveTo(W, LOFT_FOOT);
    g.lineTo(W, eaves); g.lineTo(x, ridge); g.lineTo(E, eaves); g.lineTo(E, LOFT_FOOT);
    for (let i = 1; i <= 16; i++) { const px = E + ((W - E) * i) / 16, d = px - v.x0 - half; g.lineTo(px, v.crown - R + Math.sqrt(R * R - d * d)); }
    const geo = new THREE.ExtrudeGeometry(g, { depth: 0.6, bevelEnabled: false });
    geo.translate(0, 0, z0 - 0.6);
    const m = new THREE.Mesh(geo, wall);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    for (const [a, b] of [[W - 2.6, 1], [E + 2.6, -1]] as const) root.add(beam([a, eaves - drop + 0.3, z0 - 1.2], [x + b * 0.1, ridge + 0.3, z0 - 1.2], 0.9, 0.5, trim));
    windowBay(root, 'x', z0 - 0.75, x - 4, x + 4, 95.4, 98, 4, 1, trim);
  }

  // the two western bays: gabled boxes with windows on three sides and a capped vent
  for (const c of bays) {
    const half = 8.6, out = 9, X = W - out, top = eaves + 0.8, peak = top + 5.6;
    for (const s of [-1, 1]) root.add(bx(X, W, 72, sill, c + s * half - 0.3, c + s * half + 0.3, wall), bx(X, W, head, top, c + s * half - 0.3, c + s * half + 0.3, trim));
    for (const s of [-1, 1]) windowBay(root, 'x', c + s * half, X + 0.8, W, sill, head, 3, 2, trim);
    root.add(bx(X - 0.3, X + 0.3, 72, sill, c - half, c + half, wall), bx(X - 0.3, X + 0.3, head, top, c - half, c + half, trim));
    windowBay(root, 'z', X, c - half + 0.8, c + half - 0.8, sill, head, 7, 2, trim);
    for (const s of [-1, 1]) root.add(bx(X - 0.5, X + 0.8, 72, top, c + s * half - 0.8, c + s * half + 0.8, trim));
    root.add(bx(X, W + 0.3, Y - 1, Y, c - half, c + half, planks()));
    ctx.floors.rect(X + 1, W + 0.6, c - half + 0.8, c + half - 0.8, Y);
    ctx.solid(X - 1, X + 0.4, c - half, c + half, Y - 1, Y + 16);
    for (const s of [-1, 1]) ctx.solid(X, W, c + s * half - 0.6, c + s * half + 0.6, Y - 1, Y + 16);
    const gable = new Skin(), roof = new Skin();
    gable.tri([X - 0.3, top, c + half], [X - 0.3, peak, c], [X - 0.3, top, c - half]);
    root.add(gable.mesh(mat(C.cream, { side: THREE.DoubleSide })));
    const xr = W + (peak - eaves) * ((x - W) / (ridge - eaves));
    // each slope ends in a valley along the main roof, never below it
    roof.quad([X - 1.6, top - 0.8, c + half + 1.2], [W, top - 0.8, c + half + 1.2], [xr, peak + 0.3, c], [X - 1.6, peak + 0.3, c]);
    roof.quad([W, top - 0.8, c - half - 1.2], [X - 1.6, top - 0.8, c - half - 1.2], [X - 1.6, peak + 0.3, c], [xr, peak + 0.3, c]);
    root.add(roof.mesh(roofing));
    root.add(bx(X + 3, X + 8, peak - 1.6, peak + 2.6, c - 2.5, c + 2.5, trim));
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.6, 3, 4), roofing); cap.rotation.y = Math.PI / 4; cap.position.set(X + 5.5, peak + 4, c); cap.castShadow = true; root.add(cap);
  }
}

/** The building round the vestibule: its roof runs east and west across the end of the museum's. */
function crossGable(ctx: BuildCtx) {
  const { root } = ctx, { cross, vestibule, x: ex, w } = ENTRANCE;
  const { x0, x1 } = cross, z0 = 0, z1 = vestibule, zc = (z0 + z1) / 2, eaves = GALLERY.eaves, ridge = GALLERY.ridge;
  const wall = mat(C.cream), trim = mat(C.trim), roofing = mat(C.redroof, { side: THREE.DoubleSide });
  for (const [X, s] of [[x0, -1], [x1, 1]] as const) {
    root.add(bx(X - 0.5, X + 0.5, 30, eaves, z0, z1, wall));
    ctx.solid(X - 0.6, X + 0.6, z0, z1, 20, eaves);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([[z0 - 0.2, eaves], [z1 + 0.2, eaves], [zc, ridge]].map(([a, b]) => new THREE.Vector2(-a, b))), { depth: 1, bevelEnabled: false });
    g.rotateY(Math.PI / 2); g.translate(X - 0.5, 0, 0);
    const m = new THREE.Mesh(g, wall); m.castShadow = m.receiveShadow = true; root.add(m);
    // two rows of five sashes, and a small one in the gable
    for (const [lo, hi] of [[81, 87.6], [70, 76.4]] as const) for (let i = 0; i < 5; i++) {
      const c = z0 + 4.5 + i * 8, f = X + s * 0.5;
      root.add(bx(Math.min(f, f + s * 0.3), Math.max(f, f + s * 0.3), lo - 0.4, hi + 0.4, c - 2.5, c + 2.5, trim), bx(Math.min(f, f + s * 0.4), Math.max(f, f + s * 0.4), lo, hi, c - 2, c + 2, pane()));
      root.add(bx(Math.min(f, f + s * 0.5), Math.max(f, f + s * 0.5), lo, hi, c - 0.15, c + 0.15, trim), bx(Math.min(f, f + s * 0.5), Math.max(f, f + s * 0.5), (lo + hi) / 2 - 0.15, (lo + hi) / 2 + 0.15, c - 2, c + 2, trim));
    }
    root.add(bx(X - 0.8, X + 0.8, eaves - 1, eaves, z0 - 1, z1 + 0.6, trim));
    for (const [a, b] of [[z0 - 2.4, zc], [z1 + 2.4, zc]] as const) root.add(beam([X + s * 1.6, eaves - 1 + 0.3, a], [X + s * 1.6, ridge + 0.3, b], 0.5, 0.9, trim));
  }
  // walls to the hall and to the street either side of the way through
  for (const [a, b] of [[x0, ex - w / 2 - 0.6], [ex + w / 2 + 0.6, x1]] as const) {
    root.add(bx(a, b, 30, eaves, z1 - 0.8, z1, wall));
    ctx.solid(a, b, z1 - 0.8, z1, 20, eaves);
  }
  const s = new Skin(), o = 2.2, d = (o * (ridge - eaves)) / (zc - z0);
  s.quad([x0 - o, eaves + 0.5, z1 - 0.1], [x1 + o, eaves + 0.5, z1 - 0.1], [x1 + o, ridge + 0.5, zc], [x0 - o, ridge + 0.5, zc]);
  s.quad([x1 + o, eaves - d + 0.5, z0 - o], [x0 - o, eaves - d + 0.5, z0 - o], [x0 - o, ridge + 0.5, zc], [x1 + o, ridge + 0.5, zc]);
  root.add(s.mesh(roofing), bx(x0 - o, x1 + o, ridge + 0.3, ridge + 1, zc - 0.5, zc + 0.5, trim));
}

/**
 * The tall square block round the stair hall: the public stairs come up through
 * its floor, and it is lit from high windows on every side and a hipped glass roof
 * with a lantern.
 */
function entranceBlock(ctx: BuildCtx) {
  const { root } = ctx, E = ENTRANCE, S = LEVEL.street, { half, top } = E.block;
  const x0 = E.x - half, x1 = E.x + half, z0 = E.vestibule, z1 = z0 + E.hall, ledge = S + 9;
  const wall = mat(C.cream), trim = mat(C.trim);
  root.add(bx(x0, x0 + 0.8, 40, 103, z0, z1, wall), bx(x1 - 0.8, x1, 40, 103, z0, z1, wall), bx(x0, x1, ledge, 103, z0, z0 + 0.8, wall), bx(x0, x1, S + 12, 103.4, z1 - 0.8, z1, wall));
  for (const [a, b] of [[x0, E.x - E.w / 2 - 0.6], [E.x + E.w / 2 + 0.6, x1]] as const) {
    root.add(bx(a, b, 40, ledge, z0, z0 + 0.8, wall), bx(a, b, 40, S + 12, z1 - 0.8, z1, wall), bx(a, b, ledge - 0.6, ledge, z0, z1, trim));
    ctx.solid(a, b, z0, z1, 20, top);
  }
  for (const s of [-1, 1]) root.add(bx(E.x + s * E.w / 2 - 0.9, E.x + s * E.w / 2 + 0.9, ledge - 0.9, ledge + 0.3, z0 + 0.8, z1 - 0.8, trim));
  // high windows between pilasters
  const side = (axis: 'x' | 'z', at: number, a: number, b: number, n: number, out: number, blank: number[] = []) => {
    const w = (b - a) / n, put = (u0: number, u1: number, y0: number, y1: number, t0: number, t1: number, m: THREE.Material) => {
      const p = Math.min(at + out * t0, at + out * t1), q = Math.max(at + out * t0, at + out * t1);
      root.add(axis === 'z' ? bx(p, q, y0, y1, u0, u1, m) : bx(u0, u1, y0, y1, p, q, m));
    };
    for (let i = 0; i < n; i++) {
      const c = a + (i + 0.5) * w, h = Math.min(4, w / 2 - 2);
      if (blank.includes(i)) { put(c - w / 2, c + w / 2, 103, 116, -0.8, 0, wall); continue; }
      put(c - w / 2, c - h, 103, 116, -0.8, 0, wall); put(c + h, c + w / 2, 103, 116, -0.8, 0, wall);
      windowBay(root, axis, at - out * 0.4, c - h, c + h, 103, 116, 2, 3, trim);
      put(c - h - 0.5, c + h + 0.5, 102.2, 103, -0.2, 0.7, trim);
    }
    for (let i = 0; i <= n; i++) { const u = a + i * w; put(u - 0.8, u + 0.8, 94, 116.6, 0, 0.5, trim); }
    put(a, b, 116, top, -0.8, 0, wall);
    put(a - 1.4, b + 1.4, top - 2, top - 0.8, 0, 1.4, trim); put(a - 0.8, b + 0.8, top - 0.8, top, -0.8, 0.8, trim); put(a, b, 116.4, 117.2, 0, 0.5, trim);
  };
  side('z', x0, z0, z1, 3, -1); side('z', x1, z0, z1, 3, 1); side('x', z0, x0, x1, 3, -1); side('x', z1, x0, x1, 3, 1, [0, 2]);
  // the glass roof: a low hip up to the lantern
  const cx = E.x, cz = (z0 + z1) / 2, lx = 8, lz = 6, y0 = top - 1, y1 = 127.6;
  const panes = new Skin(), c: [number, number, number][] = [[x0 + 0.8, y0, z1 - 0.8], [x1 - 0.8, y0, z1 - 0.8], [x1 - 0.8, y0, z0 + 0.8], [x0 + 0.8, y0, z0 + 0.8]];
  const t: [number, number, number][] = [[cx - lx, y1, cz + lz], [cx + lx, y1, cz + lz], [cx + lx, y1, cz - lz], [cx - lx, y1, cz - lz]];
  const mix = (a: [number, number, number], b: [number, number, number], f: number): [number, number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    for (let k = 0; k < 5; k++) panes.quad(mix(c[i], c[j], k / 5), mix(c[i], c[j], (k + 1) / 5), mix(t[i], t[j], (k + 1) / 5), mix(t[i], t[j], k / 5), [k * 3, 0, k * 3 + 3, 8]);
    root.add(beam(c[i], t[i], 0.7, 0.8, trim), beam(t[i], t[j], 0.7, 0.8, trim));
    for (const f of [0.2, 0.4, 0.6, 0.8]) root.add(beam(mix(c[i], c[j], f), mix(t[i], t[j], f), 0.35, 0.5, trim));
    root.add(beam(mix(c[i], t[i], 0.5), mix(c[j], t[j], 0.5), 0.35, 0.4, trim));
  }
  root.add(asGlass(panes.mesh(glass(), false)));
  windowBay(root, 'x', cz + lz, cx - lx, cx + lx, y1, y1 + 3, 6, 1, trim); windowBay(root, 'x', cz - lz, cx - lx, cx + lx, y1, y1 + 3, 6, 1, trim);
  windowBay(root, 'z', cx - lx, cz - lz, cz + lz, y1, y1 + 3, 5, 1, trim); windowBay(root, 'z', cx + lx, cz - lz, cz + lz, y1, y1 + 3, 5, 1, trim);
  root.add(bx(cx - lx - 1, cx + lx + 1, y1 + 3, y1 + 3.6, cz - lz - 1, cz + lz + 1, trim));
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1, 3, 4), mat(C.slate)); cap.rotation.y = Math.PI / 4; cap.castShadow = true;
  const g = new THREE.Group(); g.add(cap); g.scale.set((lx + 1) * Math.SQRT2, 1, (lz + 1) * Math.SQRT2); g.position.set(cx, y1 + 5.1, cz); root.add(g, cyl(0.3, 0.12, 4, trim, cx, y1 + 6.2, cz, 6));
}

/** The collection: show cases, mounted animals, kiosks and tables of coins. */
function buildCollection(world: BuildCtx, oak: THREE.Material, dark: THREE.Material) {
  const root = new THREE.Group(), ctx = { ...world, root }, r = rng(43);
  root.userData.fine = true; // drawn in small cells, lighter from afar
  world.root.add(root);
  // mummies in a row of upright cases down the west side, between the ribs
  [-8, -16.5, -33.5, -42, -58.5].forEach((z, i) => {
    const y = showcase(ctx, 169.6, z, 4.2, 5.4, 7.7, oak, 0.9);
    mummy(root, 169.2, y, z, Math.PI / 2, (['yellow', 'linen', 'black', 'yellow', 'linen'] as const)[i]);
  });
  {
    const s = sign(['EGYPTIAN', 'MUMMIES'], 6, 1.9, { bg: '#2c241c', fg: '#e6cf8e', border: '#c9a24a' });
    s.position.set(170.4, Y + 6, -25); s.rotation.y = Math.PI / 2;
    root.add(s, bx(170, 170.3, Y + 4.95, Y + 7.05, -28.1, -21.9, oak));
    for (const z of [-27.6, -22.4]) root.add(bx(170, 170.3, Y, Y + 5, z - 0.15, z + 0.15, oak));
    ctx.solid(169.6, 170.8, -28, -22, Y, Y + 7);
  }
  // big mounted animals
  const beasts: [number, number, number, () => THREE.BufferGeometry, number][] = [
    [213, -22, 1, () => bear(false), -1.35], [213, -36, 1.05, lion, -1.35], [213, -50, 0.78, elk, -1.35], [213, -64, 1.02, () => bear(true), -1.35],
  ];
  for (const [x, z, s, make, ry] of beasts) {
    const y = showcase(ctx, x, z, 9.4, 6.4, 10, oak), m = new THREE.Mesh(make(), hideMat());
    m.position.set(x + 0.3 * s, y, z); m.rotation.y = ry; m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; root.add(m);
  }
  // Ben Butler, the great sea lion of Seal Rocks, stuffed and mounted
  {
    const x = 176, z = -146, y = showcase(ctx, x, z, 13, 6.5, 9, oak);
    benButler(root, x, y, z);
    const s = sign(['BEN BUTLER', 'of the Seal Rocks'], 5, 1.2, { bg: '#efe6cc', fg: '#2a2018' });
    s.position.set(x, Y + 0.95, z + 3.32); root.add(s);
  }
  // cases of birds
  const plumage: [string, string, string][] = [['#8a2a20', '#c4452f', '#a83424'], ['#1f5674', '#c98a4a', '#2f7f9f'], ['#8f959a', '#eeeae0', '#f3f0e8'], ['#1f1f24', '#2d2d33', '#17171b'], ['#b98a24', '#e6c04a', '#d9ab34'], ['#3f6a2c', '#8fa84a', '#5a8a34'], ['#6d4f34', '#b89a74', '#80603e'], ['#4a3a30', '#e7e0d2', '#2b221d']];
  for (const [x, z] of [[182, -14], [182, -27], [182, -40], [182, -53], [182, -66], [182, -80]] as const) {
    const y = showcase(ctx, x, z, 6, 8.5, 9.4, oak);
    root.add(cyl(0.14, 0.08, 7, dark, x, y, z, 6));
    for (let i = 0; i < 13; i++) {
      const h = 1 + i * 0.42, a = i * 2.4, l = 1.4 + r() * 1.1;
      const px = x + Math.cos(a) * Math.min(l, 2.3), pz = z + Math.sin(a) * l * 1.3;
      root.add(beam([x, y + h - 0.3, z], [px, y + h, pz], 0.09, 0.09, dark));
      bird(root, px, y + h, pz, 0.75 + r() * 0.45, r() * 6, plumage[(i * 5 + Math.floor(z)) & 7], i % 5 === 0);
    }
  }
  // kiosks from the Midwinter Fair
  kiosk(ctx, 195, Y, -72, 'moorish', (g, x, y, z) => showGlass(g, x, y, z, root));
  kiosk(ctx, 206, Y, -156, 'pagoda', (g, x, y, z) => showGlass(g, x, y, z, root));
  kiosk(ctx, 190, Y, -158, 'moorish', (g, x, y, z) => showGlass(g, x, y, z, root));
  // table cases of coins, medals and shells down the middle
  for (let z = -16; z > -60; z -= 11) {
    const x = 194;
    if (Math.abs(x - ENTRANCE.x) < 6 && z > -20) continue;
    root.add(bx(x - 4, x + 4, Y + 2.6, Y + 3.3, z - 1.5, z + 1.5, oak));
    for (const sx of [-3.7, 3.7]) for (const sz of [-1.2, 1.2]) root.add(bx(x + sx - 0.12, x + sx + 0.12, Y, Y + 2.6, z + sz - 0.12, z + sz + 0.12, oak));
    root.add(bx(x - 3.8, x + 3.8, Y + 3.3, Y + 3.34, z - 1.35, z + 1.35, mat('#7a2f2a')));
    // coins and medals in rows, under a sloping glass lid
    for (let i = 0; i < 60; i++) { const R = 0.1 + (i % 4) * 0.025; root.add(cyl(R, R * 0.96, 0.03, i % 3 ? mat(C.gold, { metalness: 0.4, roughness: 0.5 }) : mat('#d6d2c8', { metalness: 0.5, roughness: 0.4 }), x - 3.5 + (i % 15) * 0.5, Y + 3.34, z - 1 + Math.floor(i / 15) * 0.66, 10)); }
    { const g = new Skin(), a = x - 4, b = x + 4, y0 = Y + 3.4, y1 = Y + 3.9, c = z - 1.5, e = z + 1.5; g.quad([a, y0, e], [b, y0, e], [b, y1, z], [a, y1, z]); g.quad([b, y0, c], [a, y0, c], [a, y1, z], [b, y1, z]); root.add(asGlass(g.mesh(clearGlass, false)), beam([a, y1, z], [b, y1, z], 0.09, 0.09, oak)); for (const q of [a, b]) for (const w of [c, e]) root.add(beam([q, y0, w], [q, y1, z], 0.09, 0.09, oak)); }
    ctx.solid(x - 4, x + 4, z - 1.5, z + 1.5, Y, Y + 3.4);
  }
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
  loft(ctx, GALLERY.bridges);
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
  // the bridges to the stair towers, across the haunch of the vault
  for (const [a, b] of GALLERY.bridges) {
    for (const z of [a - 0.4, b]) root.add(bx(GALLERY.x1, M.x1, 72, Y + 11, z, z + 0.4, wall));
    root.add(bx(GALLERY.x1 + 0.6, PAVILION.x0, Y + 11, Y + 11.8, a - 0.8, b + 0.8, boards));
  }

  buildCollection(ctx, oak, dark);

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
    slatBench(root, x, Y, z, 6, 0, false);
    ctx.solid(x - 3, x + 3, z - 0.9, z + 0.9, Y, Y + 1.7);
    if (r() < 0.7) ctx.seats.push({ x: x - 1.2, y: Y + 1.58, z, ry: r() < 0.5 ? 0 : Math.PI });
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
    root.add(bx(x - 0.6, x + 0.6, 40, Y + 15.4, 0.8, zV, wall), bx(x - 0.6, x + 0.6, 40, S + 9, zV, zH, wall));
    ctx.solid(x - 0.6, x + 0.6, 0.8, zH, 30, S + 14);
    // panelling and windows
    root.add(bx(x - s * 1, x - s * 0.6, Y, Y + 3.4, 0.8, zV, oak));
    for (let z = 5; z < zV - 2; z += 9) root.add(bx(x - s * 1.1, x - s * 0.6, Y, Y + 11.6, z - 0.6, z + 0.6, trim));
    const cove = new Skin();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * (Math.PI / 2), b = ((i + 1) / 5) * (Math.PI / 2);
      const p = (t: number) => [x - s * (0.6 + 5 * (1 - Math.cos(t))), Y + 11.6 + 3.4 * Math.sin(t)];
      const [ax, ay] = p(a), [bx1, by] = p(b);
      cove.quad([ax, ay, 0.8], [bx1, by, 0.8], [bx1, by, zV], [ax, ay, zV]);
    }
    root.add(cove.mesh(mat('#e9e0c8', { side: THREE.DoubleSide })));
  }
  root.add(bx(x0 + 5, x1 - 5, Y + 15, Y + 15.4, 0.8, zV, mat('#e9e0c8')));
  // the doorway through the south wall of the museum
  const dx0 = 189, dx1 = 201.6;
  root.add(bx(E.cross.x0, dx0, Y, 90, 0, 0.8, wall), bx(dx1, E.cross.x1, Y - 8, 90, 0, 0.8, wall), bx(dx0, dx1, Y + 11, 90, 0, 0.8, wall));
  crossGable(ctx);
  for (const x of [dx0, dx1]) root.add(bx(x - 0.7, x + 0.7, Y, Y + 11, -0.4, 1.2, trim));
  root.add(bx(dx0 - 1.2, dx1 + 1.2, Y + 11, Y + 12.4, -0.5, 1.3, trim));
  const ms = sign('MUSEUM', 9, 1.6, { bg: '#2c241c', fg: '#e6cf8e', border: '#c9a24a' });
  ms.position.set(E.x, Y + 13.7, 1.4); root.add(ms);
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
  root.add(bx(x0, x1, Y + 15.4, S + 9, zV - 0.4, zV + 0.4, wall));
  entranceBlock(ctx);

  // the temple front: four fluted columns, pediment, balustrades. Its columns stand 21 ft,
  // measured alike off the first colour postcard and the one of 1907.
  const zP = zH + E.portico, colH = 21, pw = 32;
  root.add(bx(E.x - pw / 2 - 2, E.x + pw / 2 + 2, S - 3, S, zH, zP + 1.5, tile));
  floors.rect(E.x - pw / 2 - 2, E.x + pw / 2 + 2, zH - 0.2, zP + 1.5, S);
  // twenty flutes meeting in sharp edges, the shaft swelling a little below the middle
  const foot = 1, neck = 1.75, shaft = colH - foot - neck, fluted = new THREE.CylinderGeometry(1, 1, shaft, 120, 10, true);
  { const p = fluted.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / shaft + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), f = (((a / (Math.PI * 2)) * 20) % 1 + 1) % 1, k = (1.27 - 0.24 * t ** 1.7) * (1 - 0.055 * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2))); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } fluted.computeVertexNormals(); }
  const turned = (prof: [number, number][]) => new THREE.LatheGeometry(prof.map(([u, v]) => new THREE.Vector2(u, v)), 40);
  const base = turned([[1.5, 0.4], [1.58, 0.46], [1.6, 0.54], [1.56, 0.63], [1.46, 0.68], [1.4, 0.7], [1.36, 0.76], [1.38, 0.8], [1.45, 0.82], [1.47, 0.88], [1.43, 0.94], [1.33, 0.97], [1.27, 1]]);
  const cap = turned([[1.03, 0], [1.09, 0.03], [1.09, 0.09], [1.02, 0.12], [1.02, 0.52], [1.08, 0.55], [1.08, 0.6], [1.04, 0.63], [1.1, 0.68], [1.1, 0.72], [1.07, 0.75], [1.18, 0.86], [1.34, 1.02], [1.42, 1.13], [1.42, 1.18], [0.2, 1.18]]);
  for (const k of [-13.5, -5, 5, 13.5]) {
    const x = E.x + k, z = zP - 1.6;
    for (const [g, y] of [[fluted, foot + shaft / 2], [base, 0], [cap, colH - neck]] as const) { const c = new THREE.Mesh(g, trim); c.position.set(x, S + y, z); c.castShadow = c.receiveShadow = true; root.add(c); }
    root.add(bx(x - 1.62, x + 1.62, S, S + 0.4, z - 1.62, z + 1.62, trim), bx(x - 1.45, x + 1.45, S + colH - 0.57, S + colH - 0.14, z - 1.45, z + 1.45, trim), bx(x - 1.55, x + 1.55, S + colH - 0.14, S + colH, z - 1.55, z + 1.55, trim));
    ctx.solid(x - 1.2, x + 1.2, z - 1.2, z + 1.2, S, S + colH);
  }
  // entablature: an architrave in two faces, a plain frieze for the name, and a dentil cornice on three sides
  const xl = E.x - pw / 2, xr = E.x + pw / 2, yE = S + colH;
  root.add(bx(xl, xr, yE, yE + 4.2, zH, zP + 0.2, trim), bx(xl - 0.07, xr + 0.07, yE + 0.36, yE + 0.74, zH, zP + 0.27, trim), bx(xl - 0.18, xr + 0.18, yE + 0.74, yE + 0.88, zH, zP + 0.38, trim));
  cornice(root, [xr + 1.1, yE + 3.05, zP + 0.2], [xl - 1.1, yE + 3.05, zP + 0.2], 1.15, 1.2, trim, 0.74);
  cornice(root, [xr, yE + 3.05, zH], [xr, yE + 3.05, zP + 0.2], 1.15, 1.2, trim, 0.74); cornice(root, [xl, yE + 3.05, zP + 0.2], [xl, yE + 3.05, zH], 1.15, 1.2, trim, 0.74);
  // the ceiling of the porch, in coffers
  for (const k of [-13.5, -5, 5, 13.5]) root.add(bx(E.x + k - 0.5, E.x + k + 0.5, yE - 0.6, yE, zH, zP - 3.2, trim));
  for (const f of [0.02, 0.36, 0.7]) { const z = zH + (zP - 3.2 - zH) * f + 0.4; root.add(bx(xl + 0.1, xr - 0.1, yE - 0.45, yE, z, z + 0.8, trim)); }
  const title = sign('SUTRO BATHS', 24, 2.1, { bg: '#efe7d2', fg: '#2c3a34' });
  title.position.set(E.x, S + colH + 1.97, zP + 0.26); root.add(title);
  const ped = new THREE.ExtrudeGeometry(new THREE.Shape([[-pw / 2 - 1, 0], [pw / 2 + 1, 0], [0, 7]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: zP - zH + 0.6, bevelEnabled: false });
  const pm = new THREE.Mesh(ped, trim); pm.position.set(E.x, S + colH + 4.2, zH); pm.castShadow = pm.receiveShadow = true; root.add(pm);
  const tymp = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-pw / 2 + 2, 0.8], [pw / 2 - 2, 0.8], [0, 5.8]].map(([x, y]) => new THREE.Vector2(x, y)))), mat('#cfc09a'));
  tymp.position.set(E.x, S + colH + 4.2, zP + 0.65); root.add(tymp);
  // the sloping cornices, and a flat course over them that carries on back along the roof
  cornice(root, [xr + 1.9, yE + 3.75, zP + 0.6], [E.x, yE + 11, zP + 0.6], 0.95, 0.85, trim, 0.74); cornice(root, [E.x, yE + 11, zP + 0.6], [xl - 1.9, yE + 3.75, zP + 0.6], 0.95, 0.85, trim, 0.74);
  for (const s of [-1, 1]) root.add(beam([E.x + s * (pw / 2 + 2.1), yE + 4.62, zH + (zP - zH) / 2 + 0.8], [E.x, yE + 12.05, zH + (zP - zH) / 2 + 0.8], zP - zH + 1.7, 0.24, trim));
  // front wall of the hall behind the columns, with three doorways
  for (const [a, b] of [[x0 - 0.65, E.x - 12], [E.x - 7, E.x - 4], [E.x + 4, E.x + 7], [E.x + 12, x1 + 0.65]] as const) { root.add(bx(a, b, S, S + 10, zH - 0.4, zH + 0.4, wall)); ctx.solid(a, b, zH - 0.4, zH + 0.4, S - 1, S + 14); }
  root.add(bx(x0 - 0.65, x1 + 0.65, S + 10, S + 12, zH - 0.4, zH + 0.4, wall));
  // each doorway with its architrave and a pair of oak doors folded back inside; one cornice over all three
  cornice(root, [x1 + 0.6, S + 11.15, zH + 0.4], [x0 - 0.6, S + 11.15, zH + 0.4], 0.85, 0.75, trim, 0.62);
  for (const [a, b] of [[E.x - 12, E.x - 7], [E.x - 4, E.x + 4], [E.x + 7, E.x + 12]] as const) {
    architrave(root, (a + b) / 2, S, zH + 0.4, b - a, 10, 1, trim, 0.75);
    const w = (b - a) / 2 - 0.05;
    for (const s of [-1, 1]) {
      const X = s < 0 ? a + 0.06 : b - 0.24, z1 = zH - 0.42, put = (u0: number, u1: number, v0: number, v1: number, t: number, m: THREE.Material) => root.add(bx(X + 0.09 - t, X + 0.09 + t, S + v0, S + v1, z1 - u1, z1 - u0, m));
      put(0, w, 0.06, 9.9, 0.06, dark);
      for (const [u0, u1, v0, v1] of [[0, 0.42, 0.06, 9.9], [w - 0.42, w, 0.06, 9.9], [0.42, w - 0.42, 0.06, 0.95], [0.42, w - 0.42, 3.3, 3.9], [0.42, w - 0.42, 7.1, 7.6], [0.42, w - 0.42, 9.4, 9.9]] as const) put(u0, u1, v0, v1, 0.09, oak);
      ctx.solid(X, X + 0.18, z1 - w, z1, S, S + 9.9);
    }
  }
  for (const s of [-1, 1]) {
    const xa = E.x + s * (pw / 2 + 2), xb = E.x + s * (pw / 2 + 30);
    ctx.balusters.run(root, trim, xa, zP - 1, xb, zP - 1, S);
    ctx.arcLamp(E.x + s * 9.2, S + 15, zP - 1.6, colH - 15);
    root.add(cyl(0.3, 0.2, 11, mat(C.iron), xb, S, zP - 1, 8));
    ctx.arcLamp(xb, S + 11.8, zP - 1, 0);
  }
  return { poles: [[E.x, S + colH + 11, zH + 5]] as [number, number, number][] };
}
