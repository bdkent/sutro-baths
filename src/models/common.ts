import * as THREE from 'three';
import { beam, bx, mat, C, type BuildCtx } from '../kit';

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
