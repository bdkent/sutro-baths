import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bx, C, mat } from '../kit';

// Loose furniture. The chairs are the bentwood café chair of the time, the benches
// the park pattern of slats on cast-iron ends; no photograph shows the Baths' own closely.

type V3 = [number, number, number];
const shared = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry[]) => {
  let g = shared.get(key);
  if (!g) { g = mergeGeometries(make().map((p) => (p.index ? p.toNonIndexed() : p)))!; shared.set(key, g); }
  return g;
};
const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry: number) => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; o.userData.fine = true; return o;
};
/** A bent rod through the points given. */
const rod = (pts: V3[], r: number, n = 16, sides = 6, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), n, r, sides, closed);
const lathe = (prof: [number, number][], seg = 16) => new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), seg);

/** A bentwood chair with a caned seat, its front toward +z before turning. Seat 1.52 ft up. */
export function chair(root: THREE.Object3D, x: number, y: number, z: number, ry: number) {
  const frame = once('chair', () => [
    rod(Array.from({ length: 10 }, (_, i): V3 => { const a = (i / 10) * Math.PI * 2; return [Math.cos(a) * 0.68, 1.47, Math.sin(a) * 0.68]; }), 0.06, 16, 5, true),
    // the back legs run up and over in one bent piece
    rod([[-0.62, 0, -0.78], [-0.52, 0.8, -0.62], [-0.54, 1.5, -0.56], [-0.6, 2.2, -0.68], [-0.52, 2.72, -0.8], [0, 2.94, -0.86], [0.52, 2.72, -0.8], [0.6, 2.2, -0.68], [0.54, 1.5, -0.56], [0.52, 0.8, -0.62], [0.62, 0, -0.78]], 0.055, 26, 5),
    rod([[-0.36, 1.5, -0.58], [-0.4, 2.1, -0.68], [-0.28, 2.5, -0.76], [0, 2.62, -0.8], [0.28, 2.5, -0.76], [0.4, 2.1, -0.68], [0.36, 1.5, -0.58]], 0.04, 14, 4),
    ...[-1, 1].map((s) => rod([[s * 0.5, 0, 0.6], [s * 0.46, 0.75, 0.5], [s * 0.42, 1.44, 0.42]], 0.055, 4, 5)),
    rod(Array.from({ length: 10 }, (_, i): V3 => { const a = (i / 10) * Math.PI * 2; return [Math.cos(a) * 0.52, 0.72, Math.sin(a) * 0.56 - 0.04]; }), 0.032, 14, 4, true),
  ]);
  const seat = once('chair-seat', () => [new THREE.CylinderGeometry(0.66, 0.64, 0.05, 20).translate(0, 1.49, 0)]);
  root.add(put(frame, mat('#4a2c1a', { roughness: 0.42 }), x, y, z, ry), put(seat, mat('#b98f55', { roughness: 0.8 }), x, y, z, ry));
}

/** A slatted bench on cast-iron ends, `len` ft long, its front toward +z before turning. Seat 1.58 ft up. */
export function slatBench(root: THREE.Object3D, x: number, y: number, z: number, len: number, ry: number, back = true) {
  const slats = once(`slats-${len}-${back}`, () => {
    const out: THREE.BufferGeometry[] = [], slat = (cy: number, cz: number, w: number, tilt: number) => { const g = bx(-len / 2, len / 2, -0.05, 0.05, -w / 2, w / 2, mat(C.bench)).geometry.clone(); g.rotateX(tilt); g.translate(0, cy, cz); out.push(g); };
    const n = back ? 5 : 6, d = back ? 0.29 : 0.31;
    for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) / ((n - 1) / 2); slat(1.53 - (back ? 0.05 * (1 - u * u) + (u > 0.9 ? 0.03 : 0) : 0), 0.12 + (back ? 0 : -0.12) + u * d * (n - 1) / 2, 0.24, back && u > 0.9 ? 0.25 : 0); }
    if (back) for (let i = 0; i < 4; i++) slat(1.92 + i * 0.32, -0.66 - i * 0.075, 0.24, Math.PI / 2 - 0.23);
    return out;
  });
  const ends = once(`iron-${len}-${back}`, () => {
    const out: THREE.BufferGeometry[] = [];
    for (const u of len > 9 ? [-len / 2 + 0.7, 0, len / 2 - 0.7] : [-len / 2 + 0.7, len / 2 - 0.7]) {
      const at = (p: [number, number][]) => p.map(([a, b]): V3 => [u, b, a]);
      if (back) out.push(
        rod(at([[0.86, 0.04], [0.7, 0.3], [0.52, 0.75], [0.62, 1.2], [0.7, 1.44], [0.1, 1.42], [-0.48, 1.45], [-0.62, 1.8], [-0.8, 2.4], [-0.92, 2.98]]), 0.06, 26),
        rod(at([[-1.0, 0.04], [-0.84, 0.35], [-0.58, 0.85], [-0.5, 1.44]]), 0.06, 10),
        rod(at([[-0.62, 0.8], [-0.2, 0.62], [0.12, 0.8], [0.06, 1.08], [-0.16, 1.02], [-0.12, 0.86]]), 0.035, 16, 5), rod(at([[0.54, 0.8], [0.3, 0.64], [0.12, 0.82]]), 0.035, 8, 5),
        rod(at([[0.68, 1.46], [0.82, 2.0], [0.62, 2.26], [0.1, 2.2], [-0.74, 2.24]]), 0.055, 16));
      else out.push(...[-1, 1].map((s) => rod(at([[s * 0.86, 0.04], [s * 0.7, 0.3], [s * 0.42, 0.7], [s * 0.56, 1.15], [s * 0.76, 1.44]]), 0.06, 14)), rod(at([[-0.78, 1.43], [0, 1.43], [0.78, 1.43]]), 0.05, 2), rod(at([[-0.42, 0.72], [-0.2, 0.92], [0, 0.72], [0.2, 0.92], [0.42, 0.72]]), 0.035, 16, 5));
      for (const f of [0.88, back ? -1.02 : -0.88]) out.push(new THREE.CylinderGeometry(0.07, 0.11, 0.07, 8).translate(u, 0.035, f));
    }
    return out;
  });
  root.add(put(slats, mat(C.bench), x, y, z, ry), put(ends, mat('#26302b', { roughness: 0.5, metalness: 0.35 }), x, y, z, ry));
}

/** A round restaurant table: iron foot, a cloth falling in folds, and places laid for four. */
export function cafeTable(root: THREE.Object3D, x: number, y: number, z: number, ry: number) {
  const foot = once('table-foot', () => [lathe([[0.12, 0.3], [0.16, 0.42], [0.1, 0.55], [0.085, 1.4], [0.12, 1.5], [0.085, 1.6], [0.1, 2.35]], 10), ...[0, 1, 2].map((k) => { const a = (k / 3) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return rod([[0, 0.5, 0], [c * 0.35, 0.45, s * 0.35], [c * 0.62, 0.16, s * 0.62], [c * 0.86, 0.05, s * 0.86]], 0.055, 8); })]);
  const cloth = once('table-cloth', () => {
    const g = new THREE.CylinderGeometry(1.6, 1.6, 1, 48, 4, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = 0.5 - p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); // a square cloth on a round table: longest at its four corners
      const corner = Math.abs(Math.sin(a * 2)) ** 1.6, drop = 0.62 + 0.5 * corner, fold = Math.cos(a * 12 + 0.6 * Math.sin(a * 3)) * (0.35 + 0.65 * corner), r = 1.6 + v * (0.05 + 0.1 * corner + 0.1 * fold) + (v > 0 ? 0.015 : 0);
      p.setXYZ(i, Math.cos(a) * r, 2.52 - v * drop, Math.sin(a) * r);
    }
    g.computeVertexNormals();
    return [g, new THREE.CircleGeometry(1.6, 48).rotateX(-Math.PI / 2).translate(0, 2.52, 0)];
  });
  const china = once('table-china', () => {
    const out: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      out.push(lathe([[0.01, 0.012], [0.21, 0.012], [0.25, 0.03], [0.37, 0.05]], 20).translate(c * 1.08, 2.525, s * 1.08));
      out.push(lathe([[0.05, 0], [0.09, 0.03], [0.13, 0.16], [0.12, 0.17], [0.08, 0.05], [0.01, 0.04]], 10).translate(c * 0.98 - s * 0.55, 2.525, s * 0.98 + c * 0.55));
    }
    out.push(lathe([[0.01, 0], [0.16, 0], [0.24, 0.14], [0.22, 0.3], [0.13, 0.42], [0.15, 0.47], [0.1, 0.5], [0.02, 0.56]], 14).translate(0.12, 2.525, 0.1));
    return out;
  });
  const silver = once('table-silver', () => [0, 1, 2, 3].flatMap((k) => [-0.46, 0.46].map((o) => new THREE.BoxGeometry(0.42, 0.012, 0.035).translate(1.1, 2.532, o).rotateY(-(k / 4) * Math.PI * 2))));
  root.add(put(foot, mat('#2a2f2c', { roughness: 0.5, metalness: 0.35 }), x, y, z, ry), put(cloth, mat('#f2ede0', { side: THREE.DoubleSide, roughness: 0.95 }), x, y, z, ry), put(china, mat('#f4f3ee', { roughness: 0.25, side: THREE.DoubleSide }), x, y, z, ry), put(silver, mat('#cfd0cc', { roughness: 0.3, metalness: 0.7 }), x, y, z, ry));
}

let score: THREE.MeshStandardMaterial | null = null;
/** A folding music stand with an open part on it; the player sits on its -z side before turning. */
export function musicStand(root: THREE.Object3D, x: number, y: number, z: number, ry: number) {
  const iron = once('stand', () => [
    rod([[0, 0.7, 0], [0, 2, 0], [0, 3.05, 0]], 0.03, 2), ...[0, 1, 2].map((k) => { const a = (k / 3) * Math.PI * 2 + 0.5; return rod([[0, 1.0, 0], [Math.sin(a) * 0.4, 0.5, Math.cos(a) * 0.4], [Math.sin(a) * 0.72, 0.02, Math.cos(a) * 0.72]], 0.025, 4, 5); }),
    new THREE.BoxGeometry(1.7, 0.04, 0.16).translate(0, 2.98, -0.1), ...[-0.8, -0.27, 0.27, 0.8].map((o) => new THREE.BoxGeometry(0.03, 1.05, 0.03).rotateX(0.42).translate(o, 3.48, 0.17)), ...[-0.45, 0.45].map((o) => new THREE.BoxGeometry(1.66, 0.03, 0.03).translate(0, 3.48 + o * 0.92, 0.17 + o * 0.41)),
  ]);
  const paper = once('score', () => [-1, 1].map((s) => new THREE.PlaneGeometry(0.72, 0.95, 1, 1).rotateY(Math.PI - s * 0.09).rotateX(0.42).translate(s * 0.365, 3.5, 0.12)));
  if (!score) {
    const c = document.createElement('canvas'); c.width = 192; c.height = 256;
    const g = c.getContext('2d')!; g.fillStyle = '#efe7d0'; g.fillRect(0, 0, 192, 256); g.strokeStyle = g.fillStyle = '#2a2622'; g.lineWidth = 0.8;
    for (let s = 0; s < 8; s++) { const y0 = 26 + s * 28; g.beginPath(); for (let k = 0; k < 5; k++) { g.moveTo(14, y0 + k * 3.4); g.lineTo(178, y0 + k * 3.4); } g.stroke(); for (let k = 0; k < 17; k++) { const px = 24 + k * 9, py = y0 + ((k * 7 + s * 5) % 9) * 1.7; g.beginPath(); g.ellipse(px, py, 2.1, 1.6, -0.3, 0, 7); g.fill(); g.fillRect(px + 1.5, py - 9, 0.9, 9); if (k % 4 === 1) g.fillRect(px + 1.5, py - 9, 10, 1.8); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    score = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide });
  }
  root.add(put(iron, mat('#2a2826', { roughness: 0.5, metalness: 0.4 }), x, y, z, ry), put(paper, score, x, y, z, ry));
}

/** An upright piano, its keys toward +z, with a stool: 5.5 ft wide, its back at z - 1. */
export function piano(root: THREE.Object3D, x: number, y: number, z: number) {
  const wood = mat('#5a3420', { roughness: 0.35 }), panel = mat('#6f452a', { roughness: 0.4 }), brass = mat(C.gold, { metalness: 0.6, roughness: 0.35 }), W = 2.75;
  const box = (a: number, b: number, c: number, d: number, e: number, f: number, m: THREE.Material) => { const o = bx(x + a, x + b, y + c, y + d, z + e, z + f, m); o.userData.fine = true; root.add(o); };
  box(-W, W, 0.12, 4.25, -1, 0.1, wood); box(-W - 0.1, W + 0.1, 4.25, 4.36, -1.05, 0.2, wood); box(-W, W, 0, 0.16, -1, 0.25, wood); // the case and its lid
  for (const s of [-1, 1]) { box(s > 0 ? W - 0.16 : -W, s > 0 ? W : -W + 0.16, 2.0, 2.62, 0.05, 1.15, wood); const g = lathe([[0.1, 0], [0.13, 0.12], [0.08, 0.3], [0.13, 0.9], [0.15, 1.3], [0.09, 1.5], [0.15, 1.7], [0.15, 1.95]], 12); root.add(put(g, wood, x + s * (W - 0.14), y + 0.05, z + 0.95, 0)); }
  box(-W, W, 2.0, 2.14, 0.05, 1.15, wood); box(-W + 0.16, W - 0.16, 2.62, 2.68, 0.08, 0.32, wood);
  for (const [a, b] of [[-W + 0.3, -0.95], [-0.8, 0.8], [0.95, W - 0.3]] as const) { box(a, b, 2.95, 3.95, 0.09, 0.14, panel); }
  box(-W + 0.3, W - 0.3, 0.4, 1.75, 0.09, 0.14, panel); box(-0.8, 0.8, 2.86, 2.9, 0.1, 0.42, wood);
  const n = 52, w = (2 * W - 0.36) / n;
  for (let i = 0; i < n; i++) { const a = -W + 0.18 + i * w; box(a + 0.006, a + w - 0.006, 2.14, 2.26, 0.34, 1.02, mat('#efe9d8', { roughness: 0.3 })); if ([0, 1, 3, 4, 5].includes(i % 7)) box(a + w * 0.7, a + w * 1.3, 2.26, 2.33, 0.34, 0.76, mat('#15130f', { roughness: 0.3 })); }
  for (const s of [-1, 1]) root.add(put(once('sconce', () => [rod([[0, 0, 0], [0, -0.06, 0.2], [0, 0.05, 0.34]], 0.02, 6, 5), lathe([[0.01, 0.05], [0.09, 0.06], [0.1, 0.09], [0.035, 0.09], [0.035, 0.42], [0.004, 0.45]], 10).translate(0, 0, 0.34)]), brass, x + s * 0.88, y + 3.6, z + 0.13, 0));
  root.add(put(lathe([[0.02, 1.45], [0.5, 1.45], [0.55, 1.52], [0.52, 1.62], [0.02, 1.68]], 20), mat('#6b2a26', { roughness: 0.9 }), x, y, z + 2.4, 0), put(once('stool', () => [lathe([[0.09, 0.4], [0.14, 0.6], [0.07, 0.8], [0.09, 1.45]], 10), ...[0, 1, 2].map((k) => { const a = (k / 3) * 6.283; return rod([[0, 0.55, 0], [Math.sin(a) * 0.35, 0.4, Math.cos(a) * 0.35], [Math.sin(a) * 0.6, 0.04, Math.cos(a) * 0.6]], 0.05, 5); })]), wood, x, y, z + 2.4, 0));
}
