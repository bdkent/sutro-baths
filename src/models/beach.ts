import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat, type BuildCtx } from '../kit';
import { rng } from './common';
import { groundAt, waterline } from './terrain';

// A fine Sunday on the sand, after the 1902 view of Ocean Beach in the catalogue:
// families sitting about on rugs in their street clothes, with a hamper or two.
// Where each party sits is made up.

/** Viewpoints on the beach that a party must not block. */
const KEEP_CLEAR: [number, number, number][] = [[-120, 1343, 20], [-195, 1262, 16], [-44, 667, 30], [-62, 2, 24]];
const RUGS = ['#3a2f2a', '#5b2d28', '#2c3a4c', '#4a4a36', '#7a6a4c', '#39423a'];

export function buildBeach(ctx: BuildCtx) {
  const { root } = ctx, r = rng(1902);
  const rugs = RUGS.map((c) => { const m = mat(c, { roughness: 1, finish: 'plain' }); m.side = THREE.DoubleSide; return m; });
  const wicker = mat('#86683f', { roughness: 0.9, finish: 'plain' }), cloth = mat('#e9e4d6', { roughness: 0.95, finish: 'plain' });

  /** A rug lying on the sand, w by d ft, a little rumpled. */
  const rug = (x: number, z: number, w: number, d: number, a: number, m: THREE.Material) => {
    const g = new THREE.PlaneGeometry(w, d, 12, 10).rotateX(-Math.PI / 2), p = g.attributes.position, c = Math.cos(a), s = Math.sin(a), k = r() * 9;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.12 * Math.sin(p.getZ(i) * 1.9 + k), v = p.getZ(i) + 0.12 * Math.sin(p.getX(i) * 2.2 + k), px = x + u * c + v * s, pz = z - u * s + v * c;
      p.setXYZ(i, px, groundAt(px, pz) + 0.09 + 0.045 * (Math.sin(u * 2.3 + v * 0.8 + k) + Math.sin(v * 3.1 - u * 1.2 + k * 2)), pz);
    }
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.fine = true; root.add(o);
  };
  /** A lidded wicker hamper with a cloth showing under one flap. */
  const hamper = (x: number, z: number, a: number) => {
    const body = new THREE.CylinderGeometry(0.62, 0.5, 0.72, 20, 4, false).scale(1.25, 1, 0.8), q = body.attributes.position;
    for (let i = 0; i < q.count; i++) { const t = Math.atan2(q.getZ(i), q.getX(i)), f = 1 + 0.025 * Math.sin(t * 20 + (q.getY(i) > 0.1 ? Math.PI : 0)); q.setX(i, q.getX(i) * f); q.setZ(i, q.getZ(i) * f); }
    body.computeVertexNormals();
    const lid = new THREE.SphereGeometry(0.66, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.22, 0.2, 0.8).translate(0, 0.36, 0);
    const handle = new THREE.TorusGeometry(0.5, 0.035, 6, 18, Math.PI).rotateY(Math.PI / 2).scale(1, 1.05, 1).translate(0, 0.36, 0);
    const g = mergeGeometries([body, lid, handle].map((p) => p.toNonIndexed()))!;
    const y = groundAt(x, z) + 0.44, o = new THREE.Mesh(g, wicker); o.position.set(x, y, z); o.rotation.y = a; o.castShadow = o.receiveShadow = true; o.userData.fine = true;
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, 0.75, 4, 1, 4), cloth); w.position.set(x + 0.35 * Math.cos(a), y + 0.39, z - 0.35 * Math.sin(a)); w.rotation.set(0, a, -0.14); w.userData.fine = true;
    root.add(o, w);
  };

  const parties: [number, number][] = [];
  const settle = (x: number, z: number) => {
    const y = groundAt(x, z);
    if (y < 3.4 || y > 14 || KEEP_CLEAR.some(([a, b, d]) => Math.hypot(a - x, b - z) < d) || parties.some(([a, b]) => Math.hypot(a - x, b - z) < 13)) return false;
    parties.push([x, z]);
    const n = 2 + Math.floor(r() * 3), a = r() * Math.PI, sea = -Math.PI / 2;
    const spread = r() < 0.75;
    if (spread) rug(x, z, 5 + r() * 2, 4.2 + r() * 1.2, a, rugs[Math.floor(r() * rugs.length)]);
    for (let i = 0; i < n; i++) {
      // in a loose half ring open to the sea, turned partly to each other
      const t = ((i + 0.5) / n - 0.5) * 2.6 + (r() - 0.5) * 0.3, d = 2.1 + r() * 0.7, sx = x + Math.cos(t) * d * 0.8, sz = z + Math.sin(t) * d * 1.25;
      ctx.seats.push({ x: sx, y: groundAt(sx, sz) + (spread ? 0.08 : 0), z: sz, ry: sea + t * 0.45 + (r() - 0.5) * 0.5, ground: true });
    }
    if (r() < 0.45) hamper(x - 0.5 + r(), z - 0.5 + r(), r() * 6);
    ctx.solid(x - 1.6, x + 3, z - 3.2, z + 3.2, y - 2, y + 2);
    return true;
  };
  // thickest at the end by the Cliff House and where the photographer stood
  for (let i = 0, made = 0; made < 52 && i < 600; i++) {
    const z = r() < 0.45 ? 1180 + r() * 170 : 650 + r() * 700;
    if (settle(waterline(z) + 48 + r() ** 1.3 * 120, z)) made++;
  }
  // and a few under the Baths
  for (let i = 0, made = 0; made < 4 && i < 60; i++) if (settle(-88 + r() * 34, -96 + r() * 90)) made++;
}
