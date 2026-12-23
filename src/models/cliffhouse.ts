import * as THREE from 'three';
import { CLIFF_HOUSE } from '../siteplan';
import { beam, bx, C, cyl, mat, type BuildCtx, pane, layPane } from '../kit';

// The second Cliff House, seen from the Baths and the road: a French château of
// turrets and dormers on a three-storey base hung over the rock. Modelled as
// scenery (you can walk round it but not in). Heights and widths are scaled off
// C. C. Pierce's square-on view from the beach; its place and its turn of 12
// degrees off the Baths' axis come from the 1907 postcard from the north.
//
// Everything is built in the house's own frame: x east, z south from the tower's
// centre, y above high water as elsewhere.

export function buildCliffHouse(ctx: BuildCtx) {
  const H = CLIFF_HOUSE, g = new THREE.Group();
  const wall = mat('#e8e0ca'), trim = mat('#f6f0df'), roof = mat('#6d3a30', { finish: 'shingle' }), sashes = pane(), brick = mat('#7d4a3c'), wood = mat('#5a4a3c'), stone = mat('#a99c84'), dark = mat('#3a332d');
  const add = (...o: THREE.Object3D[]) => g.add(...o);

  /** A window with its frame on a wall facing (nx, nz), `lights` panes wide; cy is the sill. */
  const win = (cx: number, cy: number, cz: number, nx: number, nz: number, w: number, h: number, lights = 1) => {
    const put = (a: number, b: number, y0: number, y1: number, d: number, m: THREE.Material) =>
      add(nx ? bx(Math.min(cx, cx + nx * d), Math.max(cx, cx + nx * d), y0, y1, cz + a, cz + b, m) : bx(cx + a, cx + b, y0, y1, Math.min(cz, cz + nz * d), Math.max(cz, cz + nz * d), m));
    put(-w / 2 - 0.4, w / 2 + 0.4, cy - 0.5, cy + h + 0.6, 0.3, trim);
    put(-w / 2, w / 2, cy, cy + h, 0.42, sashes);
    for (let i = 1; i < lights; i++) { const u = -w / 2 + (w * i) / lights; put(u - 0.22, u + 0.22, cy, cy + h, 0.6, trim); }
    put(-w / 2, w / 2, cy + h * 0.68, cy + h * 0.68 + 0.24, 0.55, trim);
  };
  /** Prism with an outline in a plane facing (nx, nz): gables. u runs along the wall, v is height. */
  const panel = (pts: [number, number][], cx: number, cz: number, nx: number, nz: number, depth: number, m: THREE.Material) => {
    const s = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))), { depth, bevelEnabled: false });
    const o = new THREE.Mesh(s, m); o.rotation.y = Math.atan2(nx, nz); o.position.set(cx, 0, cz); o.castShadow = o.receiveShadow = true; add(o);
  };

  // --- The base: two storeys below the road and a tall one level with it ------------------------
  const B = { x0: -82, x1: 78, z0: -38, z1: 38 }, floors: [number, number, number][] = [[45.6, 6.4, 57.8], [59.6, 8, 71.6], [73.2, 10.4, 85.4]];
  add(bx(B.x0, B.x1, 44, 86, B.z0, B.z1, wall));
  for (const [sill, h, top] of floors) {
    for (const [nz, z] of [[1, B.z1], [-1, B.z0]] as const) for (let i = 0; i < 13; i++) {
      const c = B.x0 + 7.4 + i * 11.6;
      if (sill > 72 && c > 58) continue;
      win(c, sill, z, 0, nz, 9.8, h, 2);
    }
    for (let i = 0; i < 6; i++) win(B.x0, sill, B.z0 + 7.2 + i * 12.4, -1, 0, 9.8, h, 2);
    if (sill < 72) continue;
    for (const c of [-26, -14, 14, 26]) win(B.x1, sill, c, 1, 0, 9.4, h, 2);
    add(bx(B.x0 - 0.9, B.x1 + 0.9, top, top + 1.2, B.z0 - 0.9, B.z1 + 0.9, trim));
  }
  for (const y of [57.4, 71.2]) add(bx(B.x0 - 0.5, B.x1 + 0.5, y, y + 0.9, B.z0 - 0.5, B.z1 + 0.5, trim));
  // corbels, the terrace's parapet and its little pinnacles
  for (let x = B.x0 + 1; x < B.x1; x += 2.6) for (const s of [-1, 1]) add(bx(x - 0.35, x + 0.35, 84, 85.4, s * 38 - 0.8, s * 38 + 0.8, trim));
  for (const [a, b, c, d] of [[B.x0, B.x1, B.z1 - 0.8, B.z1], [B.x0, B.x1, B.z0, B.z0 + 0.8], [B.x0, B.x0 + 0.8, B.z0, B.z1], [B.x1 - 0.8, B.x1, B.z0, B.z1]] as const) add(bx(a, b, 86, 89.4, c, d, wall), bx(a - 0.4, b + 0.4, 89.4, 90.1, c - 0.4, d + 0.4, trim));
  for (const x of [-18, 13, 62, B.x1 - 0.6]) for (const s of [-1, 1]) add(cyl(1, 1, 5, trim, x, 86, s * 37.6, 8), cyl(0.9, 0.05, 6, trim, x, 91, s * 37.6, 8));
  // the round-arched porches at the road end
  for (const s of [-1, 1]) {
    const o = new THREE.Shape(); o.absarc(0, 73, 6.6, Math.PI, 0, true); o.lineTo(6.6, 71.6); o.lineTo(-6.6, 71.6);
    const d = new THREE.Mesh(layPane(new THREE.ShapeGeometry(o, 18)), sashes); d.position.set(69, 0, s * 38.15); if (s < 0) d.rotation.y = Math.PI; add(d);
    const r = new THREE.Mesh(new THREE.TorusGeometry(6.9, 0.5, 6, 20, Math.PI), trim); r.position.set(69, 73, s * 38.2); add(r);
  }
  for (const c of [-3.6, 3.6]) win(B.x1, 72.4, c, 1, 0, 4.4, 9.4);
  add(bx(B.x1, B.x1 + 8, 70.6, 72, -9, 9, stone), bx(B.x1, B.x1 + 8, 83.6, 84.8, -10, 10, trim));
  for (const z of [-9, -3.4, 3.4, 9]) add(cyl(0.6, 0.6, 11.6, trim, B.x1 + 7.2, 72, z, 10));
  // the seaward end stands out past the rock on raking struts
  for (let z = -34; z <= 34; z += 8.5) for (const [xa, xb, y] of [[-81, -60, 26], [-70, -52, 30]] as const) add(beam([xa, 44, z], [xb, y, z], 1, 1, wood));
  add(bx(-60, B.x1, 20, 44, B.z0 + 2, B.z1 - 2, stone));

  // --- The house above the terrace --------------------------------------------------------------
  const X = 61.5, Z = 26, eaves = 105.4, ridge = 133.6;
  add(bx(-X, X, 86, eaves, -Z, Z, wall), bx(-X - 0.6, X + 0.6, 103, 104, -Z - 0.6, Z + 0.6, trim));
  // the great hipped roof
  {
    const a = 34, v = (x: number, y: number, z: number) => [x, y, z], p = [v(-X, eaves, Z), v(X, eaves, Z), v(X, eaves, -Z), v(-X, eaves, -Z), v(-a, ridge, 2.4), v(a, ridge, 2.4), v(a, ridge, -2.4), v(-a, ridge, -2.4)];
    const f = [[0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7], [4, 5, 6], [4, 6, 7]];
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => p[i]), 3)); q.computeVertexNormals();
    const o = new THREE.Mesh(q, roof); o.castShadow = o.receiveShadow = true;
    add(o, bx(-a - 0.5, a + 0.5, ridge, ridge + 0.8, -2.8, 2.8, trim));
    for (let x = -a; x <= a; x += 2) add(bx(x - 0.12, x + 0.12, ridge + 0.8, ridge + 2, -0.12, 0.12, trim));
  }
  const pointed = (cx: number, cz: number, nx: number, nz: number) => {
    // a wall gable breaking the eaves, pierced side pieces and a finial
    // pierced: a frame of three rails round a sunk panel with a trefoil in it
    const t = (k: number, y0: number, top: number) => [new THREE.Vector2(-k, y0), new THREE.Vector2(k, y0), new THREE.Vector2(0, top)];
    const outer = new THREE.Shape(t(4.4, eaves - 0.4, eaves + 9.6)); outer.holes.push(new THREE.Path(t(3.05, eaves + 0.5, eaves + 7.4)));
    const turn = Math.atan2(nx, nz), place = (geo: THREE.BufferGeometry, m: THREE.Material, off: number) => { const o = new THREE.Mesh(geo, m); o.rotation.y = turn; o.position.set(cx + nx * off, 0, cz + nz * off); o.castShadow = o.receiveShadow = true; add(o); };
    place(new THREE.ExtrudeGeometry(outer, { depth: 0.9, bevelEnabled: false }), trim, 0);
    place(new THREE.ExtrudeGeometry(new THREE.Shape(t(3.1, eaves + 0.4, eaves + 7.5)), { depth: 0.25, bevelEnabled: false }), wall, 0.1);
    for (const [u, v] of [[-0.72, eaves + 2.2], [0.72, eaves + 2.2], [0, eaves + 3.5]]) { const o = new THREE.CircleGeometry(0.72, 14); o.translate(u, v, 0); place(o, dark, 0.37); }
    // crockets up the slopes, and a pinnacle standing at each foot
    for (const s of [-1, 1]) {
      for (let k = 1; k < 6; k++) { const f = k / 6, o = new THREE.OctahedronGeometry(0.36, 0); o.translate(s * 4.4 * (1 - f) + s * 0.2, eaves - 0.4 + 10 * f + 0.15, 0.45); place(o, trim, 0); }
      const px = cx + (nz ? s * 4.7 : 0) + nx * 0.4, pz = cz + (nx ? s * 4.7 : 0) + nz * 0.4;
      add(bx(px - 0.55, px + 0.55, eaves - 3.4, eaves + 4.2, pz - 0.55, pz + 0.55, trim), bx(px - 0.75, px + 0.75, eaves + 4.2, eaves + 4.7, pz - 0.75, pz + 0.75, trim), cyl(0.72, 0.05, 4.2, trim, px, eaves + 4.7, pz, 4), cyl(0.2, 0.2, 0.4, trim, px, eaves + 8.7, pz, 6));
    }
    add(cyl(0.3, 0.07, 3.2, trim, cx + nx * 0.4, eaves + 9.2, cz + nz * 0.4, 8), cyl(0.45, 0.45, 0.35, trim, cx + nx * 0.4, eaves + 10.4, cz + nz * 0.4, 8));
  };
  const scrolled = (cx: number, cz: number, nx: number, nz: number, w: number, top: number) => {
    // the big shaped gables: a window storey, then a scrolled head
    const h = w / 2, y = eaves + 9.2, t = top - y;
    panel([[-h, 86], [h, 86], [h, y], [h * 0.86, y + t * 0.1], [h * 0.84, y + t * 0.36], [h * 0.6, y + t * 0.44], [h * 0.48, y + t * 0.68], [h * 0.2, y + t * 0.78], [0, top], [-h * 0.2, y + t * 0.78], [-h * 0.48, y + t * 0.68], [-h * 0.6, y + t * 0.44], [-h * 0.84, y + t * 0.36], [-h * 0.86, y + t * 0.1], [-h, y]], cx, cz, nx, nz, 1.6, wall);
    const ox = cx + nx * 1.6, oz = cz + nz * 1.6, n = Math.round(w / 4.2);
    win(ox, 90.4, oz, nx, nz, w - 3, 10.6, n); win(ox, 106.6, oz, nx, nz, w - 3, 6.8, n);
    for (const v of [104, y - 0.4]) add(nx ? bx(Math.min(ox, ox + nx * 0.8), Math.max(ox, ox + nx * 0.8), v, v + 0.8, cz - h - 0.3, cz + h + 0.3, trim) : bx(cx - h - 0.3, cx + h + 0.3, v, v + 0.8, Math.min(oz, oz + nz * 0.8), Math.max(oz, oz + nz * 0.8), trim));
    // its own ridge back to the main roof
    const back = 20, r = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-h + 0.5, y - 9], [h - 0.5, y - 9], [0, top - 4]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: back, bevelEnabled: false }), roof);
    r.rotation.y = Math.atan2(nx, nz); r.position.set(cx - nx * back, 0, cz - nz * back); r.castShadow = true;
    add(r, cyl(0.3, 0.06, 4, trim, cx + nx * 0.8, top - 0.4, cz + nz * 0.8, 6));
  };
  const dormer = (cx: number, cy: number, cz: number, nx: number, nz: number, s: number, back = 9) => {
    const w = 2.9 * s;
    add(nx ? bx(Math.min(cx, cx - nx * back), Math.max(cx, cx - nx * back), cy, cy + 7.4 * s, cz - w, cz + w, wall) : bx(cx - w, cx + w, cy, cy + 7.4 * s, Math.min(cz, cz - nz * back), Math.max(cz, cz - nz * back), wall));
    win(cx, cy + 1.2 * s, cz, nx, nz, 3 * s, 4.8 * s);
    panel([[-w - 0.4, cy + 7.2 * s], [w + 0.4, cy + 7.2 * s], [w * 0.6, cy + 9.4 * s], [0, cy + 12.6 * s], [-w * 0.6, cy + 9.4 * s]], cx - nx * 0.6, cz - nz * 0.6, nx, nz, 1, trim);
  };
  for (const s of [-1, 1]) {
    scrolled(0, s * Z, 0, s, 25.6, 134);
    for (const k of [-1, 1]) for (const x of [20, 34.2, 47.6]) { pointed(k * x, s * (Z - 0.2), 0, s); win(k * x, 90.4, s * Z, 0, s, 8.4, 10.6, 3); }
    for (const x of [-40, -26, 27, 41]) dormer(x, 117.6, s * 17.4, 0, s, 1);
    scrolled(s * X, 0, s, 0, 22, 130);
    for (const k of [-1, 1]) win(s * X, 90.4, k * 15, s, 0, 4.4, 10.6);
  }
  // round corner turrets: corbelled heads, dormers and candle-snuffer roofs
  for (const tx of [-X, X]) for (const tz of [-Z, Z]) {
    add(cyl(8.5, 8.5, 32, wall, tx, 86, tz, 28), cyl(8.5, 9.6, 1.8, trim, tx, 116.4, tz, 28), cyl(9.6, 9.6, 2.6, wall, tx, 118.2, tz, 28), cyl(10, 10, 0.7, trim, tx, 120.8, tz, 28));
    for (const y of [102.6, 104.8]) add(cyl(8.9, 8.9, 0.8, trim, tx, y, tz, 28));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(8.4, 19.5, 28), roof); cone.position.set(tx, 131, tz); cone.castShadow = true;
    add(cone, cyl(0.3, 0.1, 4, trim, tx, 140, tz, 6));
    const out = Math.atan2(Math.sign(tx), Math.sign(tz));
    for (let i = -3; i <= 3; i++) {
      const a = out + i * 0.52, nx = Math.sin(a), nz = Math.cos(a);
      for (const [y, h] of [[90.4, 10.6], [107, 6.8]] as const) {
        const f = bx(-1.9, 1.9, y - 0.4, y + h + 0.5, -0.4, 0.15, trim), m = bx(-1.5, 1.5, y, y + h, -0.3, 0.28, sashes);
        for (const q of [f, m]) { q.geometry.translate(q.position.x, q.position.y, q.position.z); q.position.set(tx + nx * 8.45, 0, tz + nz * 8.45); q.rotation.y = a; add(q); }
      }
    }
    for (const i of [-1, 1]) {
      const a = out + i * 0.72, d = new THREE.Group(), f = bx(-2.2, 2.2, 121.4, 127, -6, 0, wall), p = bx(-1.4, 1.4, 122.4, 126, -0.1, 0.2, sashes);
      const s = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-2.6, 127], [2.6, 127], [0, 131.6]].map(([u, v]) => new THREE.Vector2(u, v))), { depth: 1, bevelEnabled: false }), trim); s.position.z = -0.8;
      d.add(f, p, s); d.position.set(tx + Math.sin(a) * 8.4, 0, tz + Math.cos(a) * 8.4); d.rotation.y = a; add(d);
    }
  }

  // --- The tower: an open arcade under a steep truncated roof ----------------------------------------
  {
    const s = 13.4;
    add(bx(-s, s, 110, 151.6, -s, s, wall), bx(-s - 1.2, s + 1.2, 136, 138.2, -s - 1.2, s + 1.2, trim), bx(-s - 0.8, s + 0.8, 150.4, 151.8, -s - 0.8, s + 0.8, trim));
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const face = new THREE.Group();
      for (let u = -s + 0.8; u < s; u += 2.1) face.add(bx(u - 0.35, u + 0.35, 134.4, 136, 0, 1, trim));
      for (const u of [-8.2, 0, 8.2]) {
        const a = new THREE.Shape(); a.moveTo(-3.1, 139.4); a.lineTo(-3.1, 143.6); a.quadraticCurveTo(-2.8, 147, 0, 149); a.quadraticCurveTo(2.8, 147, 3.1, 143.6); a.lineTo(3.1, 139.4);
        const o = new THREE.Mesh(layPane(new THREE.ShapeGeometry(a, 8)), sashes); o.position.set(u, 0, 0.2); face.add(o);
        for (const k of [-1, 1]) face.add(bx(u + k * 3.6 - 0.5, u + k * 3.6 + 0.5, 138.4, 143.6, 0, 0.9, trim), beam([u + k * 3.6, 143.6, 0.5], [u, 149.6, 0.5], 0.8, 0.8, trim));
      }
      for (const u of [-6.6, 6.6]) face.add(bx(u - 1.2, u + 1.2, 129.6, 133, 0, 0.3, sashes));
      // the dormer on this face of the roof and the little louvre over it
      const w = 4.2;
      face.add(bx(-w, w, 151.8, 159.6, -9, -0.4, wall), bx(-w - 0.4, w + 0.4, 159.4, 160.2, -9, 0.1, trim));
      for (const u of [-1.9, 1.9]) face.add(bx(u - 1.1, u + 1.1, 153.2, 158, -0.45, -0.15, sashes));
      const p = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-w - 0.4, 160.2], [w + 0.4, 160.2], [0, 166]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 7, bevelEnabled: false }), trim); p.position.z = -7.2; face.add(p);
      const l = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-1.6, 168], [1.6, 168], [0, 174]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 4, bevelEnabled: false }), trim); l.position.z = -10.2; face.add(l);
      face.position.set(nx * s, 0, nz * s); face.rotation.y = Math.atan2(nx, nz); add(face);
    }
    const q = new THREE.CylinderGeometry(4.7 * Math.SQRT2, (s + 0.4) * Math.SQRT2, 28.4, 4, 1); q.rotateY(Math.PI / 4);
    const top = new THREE.Mesh(q, roof); top.position.y = 166; top.castShadow = top.receiveShadow = true;
    add(top, bx(-5, 5, 180.2, 181, -5, 5, trim));
    for (let u = -4.6; u <= 4.7; u += 1.15) for (const k of [-4.6, 4.6]) add(bx(u - 0.12, u + 0.12, 181, 183.6, k - 0.12, k + 0.12, trim), bx(k - 0.12, k + 0.12, 181, 183.6, u - 0.12, u + 0.12, trim));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(cyl(1.4, 1.7, 5, trim, sx * s, 151, sz * s, 12), cyl(1.8, 0.1, 11.4, roof, sx * s, 156, sz * s, 12));
  }
  for (const [x, z] of [[-41, 6], [-52, -8], [52, 8], [40, -6]] as const) add(bx(x - 2, x + 2, 112, 134, z - 1.6, z + 1.6, brick), bx(x - 2.4, x + 2.4, 133.6, 135, z - 2, z + 2, trim));

  g.position.set(H.x, 0, H.z); g.rotation.y = -H.turn;
  ctx.root.add(g);
  // solid in slices, since the house does not stand square to the grid
  const c = Math.cos(H.turn), s = Math.sin(H.turn);
  for (let x = B.x0 + 8; x < B.x1; x += 16) {
    const cx = H.x + x * c, cz = H.z + x * s, hw = 8 * c + 38 * s, hd = 38 * c + 8 * s;
    ctx.solid(cx - hw * 0.72, cx + hw * 0.72, cz - hd, cz + hd, 20, 190);
  }
  return { poles: [[H.x + X * c - Z * s, 140, H.z + X * s + Z * c], [H.x + X * c + Z * s, 140, H.z + X * s - Z * c]] as [number, number, number][] };
}
