import * as THREE from 'three';
import { beam, bx, mat, moulding, C, type BuildCtx } from '../kit';

// Pieces several building modules share.

export interface FlightOptions {
  tread?: THREE.Material;
  /** Fill the space under the steps down to this height; open stringers if left out. */
  fillTo?: number;
  /** Railings on the low side (0), the high side (1) of the cross axis, or both. */
  rails?: (0 | 1)[];
  railMat?: THREE.Material;
}

/** A straight flight of steps along x or z from `from` (height y0) to `to` (height y1), and its walkable floor. */
export function flight(ctx: BuildCtx, axis: 'x' | 'z', from: number, to: number, c0: number, c1: number, y0: number, y1: number, o: FlightOptions = {}) {
  const tread = o.tread ?? mat(C.plank);
  const n = Math.max(2, Math.round(Math.abs(y1 - y0) / 0.62));
  const lo = Math.min(c0, c1), hi = Math.max(c0, c1);
  const run = (to - from) / n, rise = (y1 - y0) / n;
  const put = (a: number, b: number, ya: number, yb: number, ca: number, cb: number, m: THREE.Material) =>
    ctx.root.add(axis === 'x' ? bx(a, b, ya, yb, ca, cb, m) : bx(ca, cb, ya, yb, a, b, m));
  for (let i = 0; i < n; i++) {
    const a = from + run * i, b = a + run;
    const top = Math.max(y0 + rise * i, y0 + rise * (i + 1)) - (y1 > y0 ? 0 : Math.abs(rise));
    const bottom = o.fillTo ?? top - 0.28;
    put(a, b, Math.min(bottom, top - 0.2), top, lo, hi, tread);
  }
  if (o.fillTo === undefined) {
    for (const c of [lo + 0.2, hi - 0.2]) {
      const p: [number, number, number] = axis === 'x' ? [from, y0 - 0.5, c] : [c, y0 - 0.5, from];
      const q: [number, number, number] = axis === 'x' ? [to, y1 - 0.5, c] : [c, y1 - 0.5, to];
      ctx.root.add(beam(p, q, 0.3, 0.9, tread));
    }
  }
  for (const side of o.rails ?? []) {
    const c = side ? hi - 0.2 : lo + 0.2;
    if (axis === 'x') ctx.balusters.run(ctx.root, o.railMat ?? mat(C.rail), from, c, to, c, y0, y1);
    else ctx.balusters.run(ctx.root, o.railMat ?? mat(C.rail), c, from, c, to, y0, y1);
  }
  ctx.floors.ramp(axis, from, to, lo, hi, y0, y1);
}

/**
 * A classical cornice along a wall from a to b, `h` high above those points and `out` deep. It
 * projects to the left of the way from a to b, seen from above. `dentils` sets blocks under it, that far apart.
 */
export function cornice(root: THREE.Object3D, a: [number, number, number], b: [number, number, number], h: number, out: number, m: THREE.Material, dentils = 0) {
  const p: [number, number][] = [[-0.06, 0], [0.09, 0], [0.11, 0.1], [0.24, 0.17], [0.28, 0.24], [0.3, 0.42], [0.78, 0.45], [0.8, 0.7], [0.88, 0.74], [0.92, 0.86], [1, 0.93], [1, 1], [-0.06, 1]];
  root.add(moulding(p.map(([u, v]) => [u < 0 ? u : u * out, v * h]), a, b, m));
  if (!dentils) return;
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz), l = Math.hypot(dx, dz) || 1, n = Math.floor(len / dentils), px = dz / l, pz = -dx / l, w = dentils * 0.29;
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, x = a[0] + dx * f, y = a[1] + dy * f, z = a[2] + dz * f, u0 = 0.28 * out, u1 = 0.52 * out, c = (u0 + u1) / 2, d = (u1 - u0) / 2;
    root.add(Math.abs(dx) > Math.abs(dz) ? bx(x - w, x + w, y + 0.18 * h, y + 0.43 * h, z + pz * c - d, z + pz * c + d, m) : bx(x + px * c - d, x + px * c + d, y + 0.18 * h, y + 0.43 * h, z - w, z + w, m));
  }
}

/** Mouldings round an opening `w` wide and `h` high in a wall facing +z or -z (`face`), its sill at y. */
export function architrave(root: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, face: 1 | -1, m: THREE.Material, band = 0.8) {
  const k = band / 2, p: [number, number][] = [[-0.05, -k], [0.13, -k], [0.13, -k * 0.15], [0.2, -k * 0.05], [0.2, k * 0.55], [0.32, k * 0.68], [0.32, k], [-0.05, k]];
  const flip = p.map(([u, v]): [number, number] => [u, -v]).reverse();
  // the profile's top is the outer edge: up the left side, over, and down the right, as seen from in front
  const at = (u: number, v: number): [number, number, number] => [x + u * face, y + v, z];
  root.add(moulding(p, at(w / 2 + band, h + k), at(-w / 2 - band, h + k), m));
  for (const s of [-1, 1]) root.add(moulding(s * face > 0 ? p : flip, face > 0 ? at(s * (w / 2 + k), 0) : at(s * (w / 2 + k), h), face > 0 ? at(s * (w / 2 + k), h) : at(s * (w / 2 + k), 0), m));
}

/** A sign painted on a board. */
export function sign(text: string | string[], w: number, h: number, o: { bg?: string; fg?: string; font?: string; border?: string; size?: number } = {}) {
  const lines = Array.isArray(text) ? text : [text];
  const c = document.createElement('canvas');
  c.width = 512; c.height = Math.max(32, Math.round((512 * h) / w));
  const g = c.getContext('2d')!;
  g.fillStyle = o.bg ?? '#f1ead6';
  g.fillRect(0, 0, c.width, c.height);
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = 10; g.strokeRect(8, 8, c.width - 16, c.height - 16); }
  g.fillStyle = o.fg ?? '#2a2420';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lead = c.height / (lines.length + 0.3);
  let size = Math.min(lead * (o.size ?? 0.78), 300);
  const font = (s: number) => `bold ${s}px ${o.font ?? 'Georgia, serif'}`;
  g.font = font(size);
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > c.width * 0.9) { size *= (c.width * 0.9) / widest; g.font = font(size); }
  lines.forEach((l, i) => g.fillText(l, c.width / 2, lead * (i + 0.65)));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  m.receiveShadow = true;
  return m;
}

/** Seeded random numbers, so the place is the same on every visit. */
export function rng(seed: number) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
