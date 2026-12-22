import * as THREE from 'three';
import { CLIFF_HOUSE } from '../siteplan';
import { beam, bx, C, cyl, mat, type BuildCtx } from '../kit';

// The second Cliff House, seen from the Baths and the road: a French château of
// turrets and dormers on a rock. Modelled as scenery from photographs (you can
// walk round it but not in); its proportions are by eye.

export function buildCliffHouse(ctx: BuildCtx) {
  const { root } = ctx;
  const H = CLIFF_HOUSE, { x, z } = H, y = H.base;
  const wall = mat('#e6dabd'), trim = mat('#f5eedb'), roof = mat('#5b5450'), pane = mat('#3b474c', { roughness: 0.25 }), stone = mat('#a99c84'), red = mat('#8a4a3a');
  const x0 = x - H.w / 2 + 8, x1 = x + H.w / 2 - 8, z0 = z - H.d / 2 + 8, z1 = z + H.d / 2 - 8;
  const eaves = y + 42;
  root.add(bx(x0 - 4, x1 + 4, y - 40, y, z0 - 4, z1 + 4, stone));
  root.add(bx(x0, x1, y, eaves, z0, z1, wall));
  ctx.solid(x0 - 5, x1 + 4, z0 - 5, z1 + 5, y - 20, y + 200);

  /** A window with its frame on a wall facing (nx, nz). */
  const win = (cx: number, cy: number, cz: number, nx: number, nz: number, w: number, h: number) => {
    const put = (hw: number, y0: number, y1: number, d: number, m: THREE.Material) =>
      root.add(nx ? bx(cx, cx + nx * d, y0, y1, cz - hw, cz + hw, m) : bx(cx - hw, cx + hw, y0, y1, cz, cz + nz * d, m));
    put(w / 2 + 0.5, cy - 0.5, cy + h + 0.8, 0.3, trim);
    put(w / 2, cy, cy + h, 0.42, pane);
    put(0.12, cy, cy + h, 0.55, trim);
    put(w / 2, cy + h * 0.6, cy + h * 0.6 + 0.24, 0.55, trim);
  };
  const sides: [number, number, number, number, number, number][] = [[x1, z0, x1, z1, 1, 0], [x0, z0, x0, z1, -1, 0], [x0, z0, x1, z0, 0, -1], [x0, z1, x1, z1, 0, 1]];
  for (const [ax, az, bx1, bz, nx, nz] of sides) {
    const len = Math.hypot(bx1 - ax, bz - az), n = Math.floor(len / 9);
    for (const [s, h] of [[2.5, 9], [16, 8.5], [29, 8.5]] as const) for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      win(ax + (bx1 - ax) * f, y + s, az + (bz - az) * f, nx, nz, 4.6, h);
    }
    for (const h of [13.2, 26.4, 41]) root.add(bx(Math.min(ax, bx1) - 0.8, Math.max(ax, bx1) + 0.8, y + h, y + h + 1.2, Math.min(az, bz) - 0.8, Math.max(az, bz) + 0.8, trim));
    // the rows below the road, down the seaward rock
    if (nx !== 1) for (const s of [-13, -26]) for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; win(ax + (bx1 - ax) * f + nx * 4, y + s, az + (bz - az) * f + nz * 4, nx, nz, 5.4, 8); }
  }
  // verandas toward the sea and at the door
  for (const [a, b, c, d, h] of [[x0 - 11, x0, z0 + 4, z1 - 4, 14], [x1, x1 + 9, z - 22, z + 22, 14]] as const) {
    root.add(bx(a, b, y + h - 1, y + h, c, d, trim), bx(a, b, y - 1, y, c, d, stone));
    for (let k = c; k <= d; k += 7.5) { const ex = a < x0 ? a + 0.6 : b - 0.6; root.add(bx(ex - 0.4, ex + 0.4, y, y + h, k - 0.4, k + 0.4, trim)); }
  }
  // steep roof with a flat crown, dormers in two rows
  const w = x1 - x0, d = z1 - z0;
  const g = new THREE.CylinderGeometry(0.52 * Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4);
  const r = new THREE.Mesh(g, roof); r.scale.set(w + 3, 30, d + 3); r.position.set(x, eaves + 15, z); r.castShadow = r.receiveShadow = true;
  root.add(r, bx(x - w * 0.27, x + w * 0.27, eaves + 30, eaves + 31.2, z - d * 0.27, z + d * 0.27, trim));
  const dormer = (cx: number, cy: number, cz: number, nx: number, nz: number, s: number) => {
    const depth = 9;
    root.add(nx ? bx(cx - nx * depth, cx, cy, cy + 8 * s, cz - 2.6 * s, cz + 2.6 * s, wall) : bx(cx - 2.6 * s, cx + 2.6 * s, cy, cy + 8 * s, cz - nz * depth, cz, wall));
    win(cx, cy + 1.4 * s, cz, nx, nz, 2.8 * s, 5.4 * s);
    const c = new THREE.Mesh(new THREE.ConeGeometry(4.5 * s, 8 * s, 4), roof); c.rotation.y = Math.PI / 4; c.position.set(cx - nx * 2.4, cy + 12 * s, cz - nz * 2.4); c.castShadow = true;
    root.add(c, cyl(0.16, 0.08, 4 * s, trim, cx - nx * 2.4, cy + 15.4 * s, cz - nz * 2.4, 5));
  };
  for (const [row, s] of [[0, 1], [1, 0.75]] as const) {
    const out = row ? 8 : 1.4, h = eaves + 1 + row * 13;
    for (let k = -2; k <= 2; k++) { dormer(x1 - out, h, z + k * (row ? 13 : 17), 1, 0, s); dormer(x0 + out, h, z + k * (row ? 13 : 17), -1, 0, s); }
    for (let k = -1; k <= 1; k++) { dormer(x + k * (row ? 13 : 17), h, z0 + out, 0, -1, s); dormer(x + k * (row ? 13 : 17), h, z1 - out, 0, 1, s); }
  }
  // round corner turrets with candle-snuffer roofs
  for (const [tx, tz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) {
    root.add(cyl(9.5, 9.5, 58, wall, tx, y - 8, tz, 24));
    for (const h of [13.2, 26.4, 41, 48.6]) root.add(cyl(10.2, 10.2, 1.2, trim, tx, y + h, tz, 24));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(11.6, 32, 24), roof); cone.position.set(tx, y + 65.8, tz); cone.castShadow = true;
    root.add(cone, cyl(0.3, 0.12, 8, trim, tx, y + 81, tz, 6));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      for (const h of [3, 16, 29.5]) {
        const m = bx(-1.5, 1.5, 0, 7.6, -0.2, 0.25, pane), f = bx(-1.9, 1.9, -0.4, 8.1, -0.3, 0.12, trim);
        for (const q of [f, m]) { q.position.set(tx + Math.sin(a) * 9.55, y + h + 3.8, tz + Math.cos(a) * 9.55); q.rotation.y = a; root.add(q); }
      }
    }
  }
  // the central tower
  {
    const b = eaves + 22, s = 11;
    root.add(bx(x - s, x + s, b, b + 38, z - s, z + s, wall));
    for (const h of [10, 24, 37]) root.add(bx(x - s - 0.9, x + s + 0.9, b + h, b + h + 1.3, z - s - 0.9, z + s + 0.9, trim));
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (const k of [-5.5, 0, 5.5]) for (const h of [12.6, 26.6]) win(x + (nx ? nx * s : k), b + h, z + (nz ? nz * s : k), nx, nz, 3, 8.4);
    root.add(bx(x - s - 3, x + s + 3, b + 38.3, b + 39.2, z - s - 3, z + s + 3, trim));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      root.add(cyl(2.4, 2.4, 12, wall, x + sx * (s + 0.6), b + 32, z + sz * (s + 0.6), 12));
      const c = new THREE.Mesh(new THREE.ConeGeometry(3.3, 12, 12), roof); c.position.set(x + sx * (s + 0.6), b + 50, z + sz * (s + 0.6)); root.add(c);
      for (const k of [-6, 6]) root.add(beam([x + sx * (s + 2.6), b + 42, z + k], [x + sx * (s + 2.6), b + 42, z + k + 0.01], 0.3, 3, trim));
    }
    const top = new THREE.Mesh(new THREE.ConeGeometry(s * 1.32, 34, 4), roof); top.rotation.y = Math.PI / 4; top.position.set(x, b + 56, z); top.castShadow = true;
    root.add(top, cyl(0.45, 0.2, 18, trim, x, b + 72, z, 8));
  }
  for (const [cx, cz] of [[x - 14, z - 26], [x + 14, z + 26], [x + 14, z - 30]] as const) root.add(bx(cx - 2, cx + 2, eaves + 14, eaves + 44, cz - 3, cz + 3, red), bx(cx - 2.6, cx + 2.6, eaves + 43, eaves + 44.6, cz - 3.6, cz + 3.6, trim));
  return { poles: [[x, eaves + 22 + 90, z]] as [number, number, number][] };
}
