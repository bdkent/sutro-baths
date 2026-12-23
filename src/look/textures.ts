import * as THREE from 'three';

// Procedural, tileable textures drawn into canvases at startup, so the build
// stays a single self-contained file with no image downloads.

type RGB = [number, number, number];

function canvasOf(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Tileable value noise: `cx` by `cy` lattice cells across a `size` square. */
function noiseField(size: number, cx: number, cy: number, seed: number) {
  const r = rng(seed);
  const lat = new Float32Array(cx * cy);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(size * size);
  const kx = cx / size, ky = cy / size;
  const ix = new Int32Array(size), jx = new Int32Array(size), sx = new Float32Array(size);
  for (let x = 0; x < size; x++) {
    const f = x * kx, i = Math.floor(f), t = f - i;
    ix[x] = i % cx; jx[x] = (i + 1) % cx; sx[x] = t * t * t * (t * (t * 6 - 15) + 10);
  }
  for (let y = 0; y < size; y++) {
    const f = y * ky, j = Math.floor(f), t = f - j, sy = t * t * t * (t * (t * 6 - 15) + 10);
    const r0 = (j % cy) * cx, r1 = ((j + 1) % cy) * cx;
    for (let x = 0, o = y * size; x < size; x++, o++) {
      const a = lat[r0 + ix[x]], b = lat[r1 + ix[x]], s = sx[x];
      const p = a + (lat[r0 + jx[x]] - a) * s;
      out[o] = p + (b + (lat[r1 + jx[x]] - b) * s - p) * sy;
    }
  }
  return out;
}

/** Fractal noise, 0..1, tileable; `cy` other than `cx` stretches it. */
export function fbm(size: number, cx: number, octaves: number, seed: number, cy = cx) {
  const out = new Float32Array(size * size);
  let amp = 0.5, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = noiseField(size, Math.min(size, cx << o), Math.min(size, cy << o), seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function repeat<T extends THREE.Texture>(t: T, srgb: boolean, anisotropy: number) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = anisotropy;
  t.generateMipmaps = true;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

const byte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Slopes of a height field, for bump without any screen-space derivatives. RG = slope in x and y, packed 0..1. */
function slopes(h: Float32Array, size: number, k: number, out: Uint8Array, offset = 0, base = 0) {
  for (let y = 0; y < size; y++) {
    const u = ((y + size - 1) % size) * size, d = ((y + 1) % size) * size, r = y * size;
    for (let x = 0; x < size; x++) {
      const i = (base + r + x) * 4 + offset;
      out[i] = byte(127.5 + (h[r + ((x + 1) % size)] - h[r + ((x + size - 1) % size)]) * k);
      out[i + 1] = byte(127.5 + (h[d + x] - h[u + x]) * k);
    }
  }
}

/** A surface: its colour with height in the alpha, and its slopes. */
export interface SurfaceMaps { map: THREE.Texture; grad: THREE.Texture }

function surface(size: number, anisotropy: number, h: Float32Array, k: number, color: (x: number, y: number, i: number) => RGB): SurfaceMaps {
  const c = new Uint8Array(size * size * 4), g = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const [r, gg, b] = color(x, y, i);
    c[i * 4] = byte(r); c[i * 4 + 1] = byte(gg); c[i * 4 + 2] = byte(b); c[i * 4 + 3] = byte(h[i] * 255);
    g[i * 4 + 3] = 255;
  }
  slopes(h, size, k, g);
  return { map: repeat(new THREE.DataTexture(c, size, size), true, anisotropy), grad: repeat(new THREE.DataTexture(g, size, size), false, anisotropy) };
}

/**
 * Grain shared by every painted, plastered and timber surface, as linear data that tiles:
 * map R = soft mottling (0.5 = none), G = sheen, B = pores and pits, A = figure of the timber (across x, along y);
 * grad RG = slopes of trowelled plaster, B = slope of the timber's grain, A = slope of brushed paint.
 */
export function detailMaps(size: number, anisotropy: number): SurfaceMaps {
  const big = fbm(size, 3, 4, 11), sheen = fbm(size, 7, 4, 23);
  const plaster = fbm(size, 9, 5, 37), pores = fbm(size, 90, 2, 41);
  const warp = fbm(size, 3, 3, 43, 1), fibre = fbm(size, 56, 3, 47, 3), pith = fbm(size, 5, 3, 53, 1);
  const brush = fbm(size, 70, 2, 59, 4);
  const wood = new Float32Array(size * size);
  const m = new Uint8Array(size * size * 4), g = new Uint8Array(size * size * 4), g2 = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    // growth rings: crowded lines that wander along the board
    const ring = Math.sin(((x / size) * 9 + warp[i] * 2.2 + pith[i] * 1.6) * Math.PI * 2);
    wood[i] = 0.5 + ring * 0.17 + (fibre[i] - 0.5) * 0.85;
    m[i * 4] = byte(big[i] * 255);
    m[i * 4 + 1] = byte(sheen[i] * 255);
    m[i * 4 + 2] = byte((1 - step(0.62, 0.8, pores[i])) * 255);
    m[i * 4 + 3] = byte(wood[i] * 255);
  }
  slopes(plaster, size, 900, g);
  slopes(wood, size, 420, g2);
  for (let i = 0; i < size * size; i++) g[i * 4 + 2] = g2[i * 4];
  slopes(brush, size, 420, g2);
  for (let i = 0; i < size * size; i++) g[i * 4 + 3] = g2[i * 4];
  return { map: repeat(new THREE.DataTexture(m, size, size), false, anisotropy), grad: repeat(new THREE.DataTexture(g, size, size), false, anisotropy) };
}

/** Light concrete with joints, trowel marks and the odd stain. Tiles every 24 ft in 8 ft slabs. */
export function pavingMaps(size: number, anisotropy: number) {
  const n = fbm(size, 6, 5, 51), fine = fbm(size, 128, 2, 53), stains = fbm(size, 4, 4, 57), r = rng(59);
  const tones = Array.from({ length: 9 }, () => 0.95 + r() * 0.1);
  const slab = size / 3, h = new Float32Array(size * size);
  const edge = (x: number, y: number) => { const a = x % slab, b = y % slab; return Math.min(a, slab - a, b, slab - b) * (24 / size); };
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) h[i] = 0.5 * step(0, 0.07, edge(x, y)) + 0.3 * n[i] + 0.2 * fine[i];
  return surface(size, anisotropy, h, 300, (x, y, i) => {
    const e = edge(x, y), t = tones[Math.floor(x / slab) % 3 + (Math.floor(y / slab) % 3) * 3];
    const k = t * (0.88 + n[i] * 0.2 + (fine[i] - 0.5) * 0.16) * (1 - 0.22 * step(0.56, 0.72, stains[i])) * (0.55 + 0.45 * step(0, 0.05, e)) * (0.93 + 0.07 * step(0, 0.7, e));
    return [204 * k, 193 * k, 170 * k];
  });
}

/** Worn deck planks: seven-inch boards with their nails. Tiles every 12 ft. */
export function planksMaps(size: number, anisotropy: number) {
  const warp = fbm(size, 40, 2, 131, 2), fibre = fbm(size, 220, 2, 133, 5), wear = fbm(size, 5, 4, 135), r = rng(137);
  const boards = 20, bw = size / boards, h = new Float32Array(size * size), ft = 12 / size;
  const tone = Array.from({ length: boards * 2 }, () => 0.84 + r() * 0.26), hue = Array.from({ length: boards * 2 }, () => r()), shift = Array.from({ length: boards }, () => Math.floor(r() * size)), slip = Array.from({ length: boards }, () => r() * 40);
  const at = (x: number, y: number) => {
    const b = Math.floor(x / bw) % boards, u = (x % bw) * ft, w = bw * ft, yy = (y + shift[b]) % size, v = yy * ft, half = v < 6 ? 0 : 1, along = Math.min(v % 6, 6 - (v % 6));
    return { b, half, side: Math.min(u, w - u), along, u, w };
  };
  const grain = new Float32Array(size * size);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const p = at(x, y);
    grain[i] = 0.5 + 0.22 * Math.sin((p.u * 13 + slip[p.b] + warp[i] * 5) * 2.4) + (fibre[i] - 0.5) * 0.9;
    // two nails at each end of a board and over each joist, two feet apart
    const jn = Math.abs(((p.along + 0.2) % 2) - 0.32), nail = Math.hypot(jn, Math.min(Math.abs(p.u - 0.13), Math.abs(p.u - p.w + 0.13)));
    h[i] = 0.62 * step(0, 0.045, p.side) * step(0, 0.03, p.along) + 0.16 * step(0, 0.16, p.side) + 0.22 * grain[i] - 0.3 * (1 - step(0.02, 0.035, nail));
  }
  return surface(size, anisotropy, h, 230, (x, y, i) => {
    const p = at(x, y), k0 = p.b * 2 + p.half;
    const nailDark = h[i] < 0.62 && p.side > 0.06 && p.along > 0.05 ? 0.62 : 1;
    const k = tone[k0] * (0.8 + grain[i] * 0.34) * (0.9 + wear[i] * 0.2) * (0.38 + 0.62 * step(0, 0.04, p.side) * step(0, 0.03, p.along)) * nailDark;
    const c = mix([176, 140, 98], [166, 146, 118], hue[k0] * 0.7 + wear[i] * 0.3);
    return [c[0] * k, c[1] * k, c[2] * k];
  });
}

/** Layers of the open ground, in the order the terrain shader weighs them. */
export const GROUND_LAYERS = ['grass', 'dirt', 'sand', 'rock'] as const;

/** Turf, packed earth, beach sand and rock, stacked in two array textures (colour + height, slopes). */
export function groundMaps(size: number, anisotropy: number): SurfaceMaps {
  const N = size * size, color = new Uint8Array(N * 4 * 4), grad = new Uint8Array(N * 4 * 4).fill(127);
  const draw = (paint: (g: CanvasRenderingContext2D, hg: CanvasRenderingContext2D) => void) => {
    const make = () => { const c = canvasOf(size); return c.getContext('2d', { willReadFrequently: true })!; };
    const g = make(), hg = make();
    paint(g, hg);
    return [g.getImageData(0, 0, size, size).data, hg.getImageData(0, 0, size, size).data];
  };
  const put = (layer: number, h: Float32Array, k: number, c: (i: number) => RGB) => {
    for (let i = 0, o = layer * N * 4; i < N; i++, o += 4) { const [r, g, b] = c(i); color[o] = byte(r); color[o + 1] = byte(g); color[o + 2] = byte(b); color[o + 3] = byte(h[i] * 255); }
    slopes(h, size, k, grad, 0, layer * N);
  };
  /** Run a drawing at every wrap of the tile it touches. */
  const wrap = (x: number, y: number, m: number, f: (x: number, y: number) => void) => {
    for (const dx of x < m ? [0, size] : x > size - m ? [0, -size] : [0]) for (const dy of y < m ? [0, size] : y > size - m ? [0, -size] : [0]) f(x + dx, y + dy);
  };
  const u = size / 1024;

  { // dry coastal turf: thousands of short blades, the newest on top
    const r = rng(201);
    const [c, hh] = draw((g, hg) => {
      g.fillStyle = 'rgb(86,82,50)'; g.fillRect(0, 0, size, size);
      hg.fillStyle = '#000'; hg.fillRect(0, 0, size, size);
      g.lineCap = hg.lineCap = 'round';
      const n = 15000;
      for (let i = 0; i < n; i++) {
        const x = r() * size, y = r() * size, a = r() * 6.28, l = (10 + r() * 26) * u, bend = (r() - 0.5) * 14 * u, t = i / n, dry = r();
        const k = 0.5 + t * 0.55 + r() * 0.12, col = dry < 0.42 ? [168, 154, 98] : dry < 0.75 ? [118, 124, 66] : [94, 108, 56];
        const w = (1.4 + r() * 1.7) * u;
        g.strokeStyle = `rgb(${col.map((v) => Math.round(v * k)).join()})`; g.lineWidth = w;
        const s = Math.round(40 + t * 200); hg.strokeStyle = `rgb(${s},${s},${s})`; hg.lineWidth = w;
        const ex = Math.cos(a) * l, ey = Math.sin(a) * l, bx = -Math.sin(a) * bend + ex / 2, by = Math.cos(a) * bend + ey / 2;
        wrap(x, y, 40 * u, (px, py) => { for (const q of [g, hg]) { q.beginPath(); q.moveTo(px, py); q.quadraticCurveTo(px + bx, py + by, px + ex, py + ey); q.stroke(); } });
      }
    });
    const h = new Float32Array(N), big = fbm(size, 4, 4, 205);
    for (let i = 0; i < N; i++) h[i] = hh[i * 4] / 255;
    put(0, h, 60, (i) => { const k = 0.86 + big[i] * 0.3; return [c[i * 4] * k, c[i * 4 + 1] * k, c[i * 4 + 2] * k]; });
  }
  { // packed earth with small stones trodden into it
    const r = rng(211), n = fbm(size, 6, 6, 213), fine = fbm(size, 150, 2, 215), clod = fbm(size, 34, 3, 217);
    const [c, hh] = draw((g, hg) => {
      hg.fillStyle = '#000'; hg.fillRect(0, 0, size, size);
      for (let i = 0; i < 2600; i++) {
        const x = r() * size, y = r() * size, s = (1.1 + r() ** 7 * 9) * u, a = r() * 3.14, e = 0.62 + r() * 0.35, k = 0.72 + r() * 0.5, tint = r();
        wrap(x, y, 16 * u, (px, py) => {
          g.fillStyle = `rgba(60,48,34,0.55)`; g.beginPath(); g.ellipse(px + s * 0.22, py + s * 0.25, s * 1.12, s * e * 1.12, a, 0, 7); g.fill();
          g.fillStyle = `rgb(${Math.round((tint < 0.3 ? 150 : 178) * k)},${Math.round((tint < 0.3 ? 142 : 164) * k)},${Math.round((tint < 0.3 ? 134 : 138) * k)})`; g.beginPath(); g.ellipse(px, py, s, s * e, a, 0, 7); g.fill();
          const gr = hg.createRadialGradient(px, py, 0, px, py, s); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          hg.fillStyle = gr; hg.beginPath(); hg.ellipse(px, py, s, s * e, a, 0, 7); hg.fill();
        });
      }
    });
    const h = new Float32Array(N);
    for (let i = 0; i < N; i++) h[i] = 0.3 * n[i] + 0.22 * clod[i] + 0.1 * fine[i] + 0.38 * (hh[i * 4] / 255);
    put(1, h, 260, (i) => {
      const e = mix([158, 134, 100], [188, 166, 130], n[i]), k = 0.8 + clod[i] * 0.24 + (fine[i] - 0.5) * 0.26, a = c[i * 4 + 3] / 255;
      return [e[0] * k * (1 - a) + c[i * 4] * a, e[1] * k * (1 - a) + c[i * 4 + 1] * a, e[2] * k * (1 - a) + c[i * 4 + 2] * a];
    });
  }
  { // sand: grains, wind ripples, and the footmarks of a fine Sunday. The tile is 19 ft wide.
    const n = fbm(size, 5, 5, 221), warp = fbm(size, 5, 3, 223), dents = fbm(size, 22, 2, 225), r = rng(227), h = new Float32Array(N), ft = size / 19;
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) h[i] = 0.62 + 0.05 * Math.sin(((y / size) * 26 + warp[i] * 9) * Math.PI * 2) * step(0.35, 0.6, n[i]) + 0.26 * (n[i] - 0.5) + 0.3 * (dents[i] - 0.5);
    /** One shoe mark: a hollow with a low rim, deeper at the heel. */
    const mark = (cx: number, cy: number, a: number, long: number, depth: number) => {
      const w = 0.2 * ft, l = long * ft, R = Math.ceil(l * 1.9), c = Math.cos(a), q = Math.sin(a);
      for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
        const u = (x * c + y * q) / l, v = (-x * q + y * c) / (w * (1 + 0.22 * u)), d = Math.sqrt(u * u + v * v);
        if (d > 1.9) continue;
        const i = ((Math.round(cy + y) % size + size) % size) * size + ((Math.round(cx + x) % size + size) % size);
        h[i] += -depth * (1 - step(0.55, 1.1, d)) * (u < -0.3 ? 1.25 : 1) + depth * 0.32 * step(0.85, 1.2, d) * (1 - step(1.2, 1.85, d));
      }
    };
    for (let t = 0; t < 7; t++) { // people crossing, left and right in turn
      let x = r() * size, y = r() * size, a = r() * 6.283;
      const long = 0.36 + r() * 0.12, stride = 1.9 + r() * 0.5, turn = (r() - 0.5) * 0.12;
      for (let k = 0; k < 13; k++, a += turn, x += Math.cos(a) * stride * ft, y += Math.sin(a) * stride * ft) { const s = k % 2 ? 0.28 : -0.28; mark(x - Math.sin(a) * s * ft, y + Math.cos(a) * s * ft, a + s * 0.5, long, 0.17 + r() * 0.09); }
    }
    for (let k = 0; k < 90; k++) mark(r() * size, r() * size, r() * 6.283, 0.26 + r() * 0.2, 0.07 + r() * 0.1);
    put(2, h, 560, (i) => { const k = 0.7 + Math.min(1, Math.max(0, h[i])) * 0.46 + (r() - 0.5) * 0.12 + (r() > 0.985 ? -0.2 : 0), c = mix([186, 168, 136], [212, 196, 164], n[i]); return [c[0] * k, c[1] * k, c[2] * k]; });
  }
  { // rock: x runs along the cliff and y up it; bedded, jointed and broken
    const bed = fbm(size, 3, 5, 231, 14), chunk = fbm(size, 8, 5, 233, 11), ridge = fbm(size, 5, 4, 235, 6), ridge2 = fbm(size, 11, 4, 237, 9), fine = fbm(size, 120, 2, 239), stain = fbm(size, 10, 4, 241, 3);
    const h = new Float32Array(N), crack = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      crack[i] = step(0, 0.03, Math.abs(ridge[i] - 0.5)) * step(0, 0.022, Math.abs(ridge2[i] - 0.5));
      // ledges: beds stand out by steps
      const b = bed[i] * 7, f = b - Math.floor(b), ledge = (Math.floor(b) + step(0.55, 1, f)) / 7;
      h[i] = 0.5 * ledge + 0.32 * chunk[i] + 0.06 * fine[i] + 0.12 * crack[i];
    }
    put(3, h, 520, (i) => {
      const c = mix(mix([112, 100, 84], [150, 134, 110], bed[i]), [128, 116, 104], chunk[i]), k = (0.62 + 0.38 * crack[i]) * (0.72 + h[i] * 0.5) * (0.9 + (fine[i] - 0.5) * 0.3) * (1 - 0.25 * step(0.55, 0.75, stain[i]));
      return [c[0] * k, c[1] * k, c[2] * k];
    });
  }
  const map = repeat(new THREE.DataArrayTexture(color, size, size, 4), true, anisotropy);
  return { map, grad: repeat(new THREE.DataArrayTexture(grad, size, size, 4), false, anisotropy) };
}

/**
 * Foam as it breaks up on water: R = the web of a spent wave (0 in the middle of a
 * hole, 1 on a strand), G = fine bubbles, B = broad patches.
 */
export function foamTexture(size: number) {
  const web = (cells: number, seed: number) => {
    const r = rng(seed), px = new Float32Array(cells * cells), py = new Float32Array(cells * cells), out = new Float32Array(size * size);
    for (let i = 0; i < px.length; i++) { px[i] = r(); py[i] = r(); }
    for (let y = 0, o = 0; y < size; y++) for (let x = 0; x < size; x++, o++) {
      const u = (x / size) * cells + (warpX[o] - 0.5) * 1.5, v = (y / size) * cells + (warpY[o] - 0.5) * 1.5, i = Math.floor(u), j = Math.floor(v);
      let a = 9, b = 9;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const c = ((((j + dj) % cells) + cells) % cells) * cells + ((((i + di) % cells) + cells) % cells), d = (i + di + px[c] - u) ** 2 + (j + dj + py[c] - v) ** 2;
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      out[o] = 1 - Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * 1.5);
    }
    return out;
  };
  const warpX = fbm(size, 9, 4, 301), warpY = fbm(size, 9, 4, 303), big = web(9, 305), small = web(26, 307), fine = fbm(size, 90, 2, 309), patch = fbm(size, 4, 4, 311);
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    out[i * 4] = byte((big[i] * 0.62 + small[i] * 0.38) * 255);
    out[i * 4 + 1] = byte((small[i] * 0.45 + fine[i] * 0.55) * 255); out[i * 4 + 2] = byte(patch[i] * 255); out[i * 4 + 3] = 255;
  }
  return repeat(new THREE.DataTexture(out, size, size), false, 4);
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
  const k = size / 6, out = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const xl = (x + size - 1) % size, xr = (x + 1) % size, yu = (y + size - 1) % size, yd = (y + 1) % size;
    const dx = (h[y * size + xr] - h[y * size + xl]) * k;
    const dy = (h[yd * size + x] - h[yu * size + x]) * k;
    const len = Math.hypot(dx, dy, 1);
    out[i] = (-dx / len * 0.5 + 0.5) * 255; out[i + 1] = (-dy / len * 0.5 + 0.5) * 255; out[i + 2] = (1 / len * 0.5 + 0.5) * 255; out[i + 3] = 255;
  }
  return repeat(new THREE.DataTexture(out, size, size), false, 4);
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
