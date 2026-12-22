import * as THREE from 'three';

// Procedural, tileable textures drawn into canvases at startup, so the build
// stays a single self-contained file with no image downloads.

type RGB = [number, number, number];

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Tileable value noise: `cells` lattice cells across a `size` square. */
function noiseField(size: number, cells: number, seed: number) {
  const r = rng(seed);
  const lat = new Float32Array(cells * cells);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(size * size);
  const k = cells / size;
  for (let y = 0; y < size; y++) {
    const fy = y * k, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < size; x++) {
      const fx = x * k, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const c0 = x0 % cells, c1 = (x0 + 1) % cells;
      const a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx;
      const b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
      out[y * size + x] = a + (b - a) * sy;
    }
  }
  return out;
}

/** Fractal noise, 0..1, tileable. */
export function fbm(size: number, baseCells: number, octaves: number, seed: number) {
  const out = new Float32Array(size * size);
  let amp = 0.5, total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = Math.min(size, baseCells << o);
    const n = noiseField(size, cells, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function canvasOf(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function toTexture(c: HTMLCanvasElement, srgb: boolean, anisotropy: number) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = anisotropy;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function paint(size: number, f: (x: number, y: number, i: number) => RGB) {
  const c = canvasOf(size);
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const [r, gg, b] = f(x, y, i);
    d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c: RGB, k: number): RGB => [clamp255(c[0] * k), clamp255(c[1] * k), clamp255(c[2] * k)];

/**
 * Detail map for painted boards and plaster, in linear data:
 * R = albedo multiplier (128 = 1.0), G = roughness multiplier, B = height.
 * Tiles every 12 ft when applied.
 */
export function plasterDetail(size: number, anisotropy: number) {
  const big = fbm(size, 3, 3, 11);
  const fine = fbm(size, 48, 3, 23);
  const grain = fbm(size, 192, 1, 37);
  // Faint horizontal joints, as between boards or courses of plaster.
  const c = paint(size, (x, y, i) => {
    const panel = y % (size / 3) < 2 ? 0.93 : 1;
    const a = (0.94 + big[i] * 0.1 + (fine[i] - 0.5) * 0.06 + (grain[i] - 0.5) * 0.05) * panel;
    const rough = 0.85 + fine[i] * 0.3;
    const h = fine[i] * 0.6 + grain[i] * 0.4;
    return [clamp255(a * 128), clamp255(rough * 128), clamp255(h * 255)];
  });
  return toTexture(c, false, anisotropy);
}

/** Light concrete promenade with joints, scuffs and the odd stain. Tiles every 24 ft. */
export function pavingTexture(size: number, anisotropy: number) {
  const n = fbm(size, 6, 4, 51);
  const fine = fbm(size, 128, 2, 53);
  const stains = fbm(size, 4, 3, 57);
  const base: RGB = [196, 184, 160];
  const slab = size / 3; // 8 ft slabs
  const c = paint(size, (x, y, i) => {
    let col = shade(base, 0.9 + n[i] * 0.16 + (fine[i] - 0.5) * 0.12);
    if (stains[i] > 0.64) col = shade(col, 1 - (stains[i] - 0.64) * 0.8);
    const jx = x % slab, jy = y % slab;
    if (jx < 2 || jy < 2) col = shade(col, 0.72);
    else if (jx < 3 || jy < 3) col = shade(col, 0.9);
    return col;
  });
  return toTexture(c, true, anisotropy);
}

/** Packed earth and fine gravel for the open ground. Tiles every 30 ft. */
export function gravelTexture(size: number, anisotropy: number) {
  const n = fbm(size, 5, 4, 71);
  const mid = fbm(size, 40, 3, 72);
  const r = rng(79);
  const c = paint(size, (_x, _y, i) => {
    // Rolled, sun-bleached earth with soft trampled patches...
    let col = mix([172, 156, 126], [200, 186, 154], n[i] * 0.7 + mid[i] * 0.3);
    // ...and a scatter of small stones, each a texel or two (1/3 inch at full size).
    const k = r();
    if (k > 0.93) col = shade(col, 1.1 + r() * 0.12);
    else if (k < 0.06) col = shade(col, 0.78 + r() * 0.1);
    return shade(col, 0.97 + r() * 0.05);
  });
  return toTexture(c, true, anisotropy);
}

/** Beach sand with wind ripples. Tiles every 20 ft. */
export function sandTexture(size: number, anisotropy: number) {
  const n = fbm(size, 4, 4, 91);
  const warp = fbm(size, 8, 2, 93);
  const r = rng(97);
  const c = paint(size, (x, y, i) => {
    const ripple = Math.sin(((y + warp[i] * size * 0.12) / size) * Math.PI * 2 * 14 + x * 0.002);
    let col = mix([214, 196, 156], [236, 222, 186], n[i]);
    col = shade(col, 0.97 + ripple * 0.025 + (r() - 0.5) * 0.08);
    return col;
  });
  return toTexture(c, true, anisotropy);
}

/** Granite setts (Belgian block) for Surf Avenue. Tiles every 8 ft. */
export function settsTexture(size: number, anisotropy: number) {
  const n = fbm(size, 8, 3, 111);
  const r = rng(113);
  const rows = 16, cols = 8;
  const tones: number[] = [];
  for (let i = 0; i < rows * cols * 2; i++) tones.push(0.8 + r() * 0.35);
  const rh = size / rows, cw = size / cols;
  const c = paint(size, (x, y, i) => {
    const row = Math.floor(y / rh);
    const xo = (x + (row % 2) * cw * 0.5) % size;
    const col = Math.floor(xo / cw);
    const ex = Math.min(xo % cw, cw - (xo % cw)), ey = Math.min(y % rh, rh - (y % rh));
    const edge = Math.min(ex, ey);
    // pale with dust and grit, as in the 1908 photograph of Surf Avenue
    const base: RGB = [150, 141, 126];
    if (edge < 1.5) return shade([118, 108, 92], 0.9 + n[i] * 0.2);
    const k = (0.9 + (tones[row * cols + col] - 0.97) * 0.5) * (edge < 4 ? 0.93 : 1) * (0.9 + n[i] * 0.2);
    return shade(base, k);
  });
  return toTexture(c, true, anisotropy);
}

/** Weathered deck planks running along the pier. Tiles every 12 ft. */
export function planksTexture(size: number, anisotropy: number) {
  const grain = fbm(size, 4, 4, 131);
  const r = rng(137);
  const boards = 16;
  const tones: number[] = [];
  for (let i = 0; i < boards; i++) tones.push(0.82 + r() * 0.3);
  const bw = size / boards;
  const c = paint(size, (x, y, i) => {
    const b = Math.floor(x / bw);
    const inB = x % bw;
    const streak = Math.sin((y / size) * Math.PI * 2 * 3 + grain[i] * 18 + b) * 0.04;
    let col = shade([164, 134, 98], tones[b] + streak + (grain[i] - 0.5) * 0.15);
    if (inB < 1.5) col = shade(col, 0.55);
    // Butt joints, staggered
    if (Math.abs(((y + b * 97) % size) - size / 2) < 1) col = shade(col, 0.6);
    return col;
  });
  return toTexture(c, true, anisotropy);
}

/** Tileable water normal map: fractal noise plus a few long periodic swells. */
export function waterNormals(size: number) {
  const n = fbm(size, 8, 5, 151);
  const h = new Float32Array(size * size);
  const r = rng(157);
  const waves: { kx: number; ky: number; a: number; p: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = r() * Math.PI * 2, f = 2 + Math.floor(r() * 5);
    waves.push({ kx: Math.round(Math.cos(ang) * f), ky: Math.round(Math.sin(ang) * f), a: 0.05 / f, p: r() * Math.PI * 2 });
  }
  const tau = (Math.PI * 2) / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = n[y * size + x];
    for (const w of waves) v += Math.sin((w.kx * x + w.ky * y) * tau + w.p) * w.a;
    h[y * size + x] = v;
  }
  const k = size / 6;
  const c = paint(size, (x, y) => {
    const xl = (x + size - 1) % size, xr = (x + 1) % size, yu = (y + size - 1) % size, yd = (y + 1) % size;
    const dx = (h[y * size + xr] - h[y * size + xl]) * k;
    const dy = (h[yd * size + x] - h[yu * size + x]) * k;
    const len = Math.hypot(dx, dy, 1);
    return [(-dx / len * 0.5 + 0.5) * 255, (-dy / len * 0.5 + 0.5) * 255, (1 / len * 0.5 + 0.5) * 255];
  });
  return toTexture(c, false, 4);
}

/** The 45-star flag flown in summer 1906 (Utah 1896 to Oklahoma 1908). */
export function usFlagTexture() {
  const W = 256, H = 136;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const stripe = H / 13;
  for (let i = 0; i < 13; i++) {
    g.fillStyle = i % 2 ? '#f4efe4' : '#a3242e';
    g.fillRect(0, i * stripe, W, stripe + 0.5);
  }
  const uw = W * 0.4, uh = stripe * 7;
  g.fillStyle = '#23305e';
  g.fillRect(0, 0, uw, uh);
  // 45 stars in six rows of 8-7-8-7-8-7
  g.fillStyle = '#f4efe4';
  const rowsN = [8, 7, 8, 7, 8, 7];
  rowsN.forEach((n, row) => {
    for (let i = 0; i < n; i++) {
      const x = (uw / 9) * (i + (n === 8 ? 0.5 : 1)) + 1;
      const y = (uh / 6.6) * (row + 0.8);
      g.beginPath();
      g.arc(x, y, 2.1, 0, Math.PI * 2);
      g.fill();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Soft round glow sprite. */
export function glowTexture() {
  const c = canvasOf(64);
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
