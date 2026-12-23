import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLIFF_HOUSE, DEPOT, HALL, LEVEL, POWERHOUSE, SETTLING } from '../siteplan';

// The cove: Point Lobos to the north, the bluff and its road to the south,
// Sutro Heights behind, the beach and the open Pacific to the west. Heights at
// the building come from the sections; the wider ground is shaped by eye from
// photographs and the modern shoreline, so treat it as a guess.

const { lerp, clamp, smoothstep } = THREE.MathUtils;

function hash(i: number, j: number) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
export function fbm(x: number, z: number, oct = 4) {
  let a = 0.5, s = 0, t = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, z); t += a; x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; a *= 0.5; }
  return s / t;
}

/** Smooth curve through [t, v] pairs. */
function curve(pts: [number, number][], t: number) {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], smoothstep(t, pts[i - 1][0], pts[i][0]));
  return pts[pts.length - 1][1];
}

/** x of the waterline at each z. */
const COAST: [number, number][] = [
  [-1350, -340], [-750, -215], [-590, -150], [-462, -72], [-352, -46], [-60, -46], [40, -60], [113, -108], [190, -132], [240, -136], [285, -122], [322, -40], [356, 20], [420, 32], [500, 6], [600, -38], [700, -66], [1000, -120], [1300, -170], [1600, -262], [2600, -470],
];

/** Point Lobos Avenue and the Great Highway: [x, z, height]. */
export const ROAD: [number, number, number][] = [
  [1500, -290, 150], [900, -130, 118], [560, -28, 100], [452, 8, 92.7], [238, 115, 92.1], [150, 124, 92.1], [106, 150, 88], [88, 198, 78], [86, 250, 72], [94, 330, 68], [110, 400, 61], [124, 490, 48], [122, 626, 32], [104, 760, 22], [66, 900, 17], [-10, 1200, 14], [-90, 1600, 13], [-290, 2600, 13],
];
function nearRoad(x: number, z: number) {
  let best = 1e9, y = 0, side = 1;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const [ax, az, ay] = ROAD[i], [bx, bz, by] = ROAD[i + 1];
    const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; y = lerp(ay, by, t); side = (x - ax) * dz - (z - az) * dx < 0 ? -1 : 1; }
  }
  return { d: best, y, side };
}

/** The ground between the road and the sea, south of the Baths. */
const FALL: [number, number][] = [[128, 90], [200, 78], [260, 72], [330, 66], [400, 58], [490, 44], [626, 28], [760, 20], [2600, 14]];

/** Where the edge of Sutro Heights stands above the road: [z, x]. */
const BROW: [number, number][] = [[200, 186], [420, 172], [524, 166], [600, 236], [700, 330], [860, 400]];

/** Level benches cut or filled into the slope: x0, x1, z0, z1, height, margin. */
const TERRACES: [number, number, number, number, number, number][] = [
  [-62, 34, 196, 270, 61, 16], // the rock under the Cliff House, falling away to the sea
  [-104, -84, 176, 262, 30, 20],
  [-86, 26, 288, 330, 46, 18],
  [44, 62, 214, 286, CLIFF_HOUSE.base - 0.4, 14], // its forecourt
  [258, 366, -314, -44, 44, 22], // the flat yard behind the Baths, with its pond
  [60, 212, -412, -354, 7.5, 16], // yard round the boiler house
];

/** The half-round pond in the yard, facing the pavilion. */
export const YARD_POND = { x: 304, z: -115, r: 40, water: 43.2 };

export const ROCKS: { x: number; z: number; r: number; h: number; seed: number; white?: boolean }[] = [
  { x: -272, z: -364, r: 50, h: 44, seed: 1 }, // Fisherman's (Flag) Rock
  // Seal Rocks: bearings and sizes from two views on the beach and one from Sutro Heights
  { x: -565, z: -10, r: 56, h: 50, seed: 2, white: true },
  { x: -450, z: -110, r: 58, h: 36, seed: 3, white: true },
  { x: -622, z: 62, r: 34, h: 22, seed: 4, white: true },
  { x: -508, z: -58, r: 26, h: 14, seed: 5, white: true },
  { x: -148, z: -442, r: 26, h: 20, seed: 6 }, { x: -96, z: 58, r: 15, h: 9, seed: 7 }, { x: -122, z: 104, r: 22, h: 14, seed: 8 },
  { x: -200, z: 210, r: 24, h: 17, seed: 9 }, { x: -238, z: 352, r: 30, h: 22, seed: 10 }, { x: -78, z: -272, r: 13, h: 9, seed: 11 }, { x: -92, z: -368, r: 18, h: 13, seed: 12 }, { x: -212, z: -492, r: 34, h: 26, seed: 13 },
];

/** Is this inside the hall's own walls (or the entrance on the bluff)? */
const inHall = (x: number, z: number) => x > -0.8 && x < 254.2 && z > -HALL.d - 0.5 && z < 0.4;

function raw(x: number, z: number): number {
  if (inHall(x, z)) return -14;
  const pad = 7;
  // the bluff follows the avenue, which bears off to the north past the entrance
  const s = (92.5 - pad) * smoothstep(z + 0.5 * clamp(x - 232, 0, 330) + 0.27 * Math.max(0, x - 562), 0, 88);
  const northOf = 1 - smoothstep(z, -372, -322);
  const e = 37 * smoothstep(x, lerp(236, 214, northOf), lerp(262, 330, northOf)) + 34 * smoothstep(x, 372, 470) + 74 * smoothstep(x, 470, 860);
  const n = 104 * smoothstep(-z, lerp(446, 402, smoothstep(x, 70, 170)), 660) + 34 * smoothstep(-z, 597, 1150);
  let h = pad + (s ** 4 + e ** 4 + n ** 4) ** 0.25;
  // south of the Baths the ground west of the road falls with it toward the beach
  h = lerp(h, curve(FALL, z), smoothstep(z, 128, 215) * (1 - smoothstep(x, 104, 176)));
  const brow = curve(BROW, z);
  // Sutro Heights: four pictures were taken from its edge, with the camera 163 to 183 ft up
  h += lerp(77, 58, smoothstep(x, 230, 420)) * smoothstep(z, 176, 300) * smoothstep(x, brow - lerp(48, 150, smoothstep(z, 480, 600)), brow) * (1 - smoothstep(z, 640, 860));
  h = lerp(h, 24, smoothstep(z, 620, 980));
  // broken ground on the slopes, smooth on the made ground by the building
  const rough = smoothstep(h, 14, 40) * (1 - 0.8 * smoothstep(z, 20, 50) * (1 - smoothstep(z, 150, 190)) * smoothstep(x, -40, 10) * (1 - smoothstep(x, 300, 360)));
  h += (fbm(x / 46, z / 46) - 0.5) * 16 * rough + (fbm(x / 13 + 40, z / 13) - 0.5) * 6 * rough;
  for (const [x0, x1, z0, z1, y, m] of TERRACES) {
    const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    if (d < m) h = lerp(y, h, smoothstep(d, 0, m));
  }
  {
    const c = Math.cos(DEPOT.turn), sn = Math.sin(DEPOT.turn), dx = x - DEPOT.x, dz = z - DEPOT.z, u = dx * c - dz * sn, v = dx * sn + dz * c;
    const d = Math.hypot(Math.max(24 - u, 0, u - DEPOT.len - 10), Math.max(-DEPOT.depth - 2 - v, 0, v - 16));
    if (d < 24) h = lerp(LEVEL.street - 0.6, h, smoothstep(d, 0, 24));
  }
  // the settling pond and the half-round pond before the pavilion
  if (z < -HALL.d && x < POWERHOUSE.x0) h = lerp(1, h, smoothstep(Math.hypot((x - SETTLING.x) / SETTLING.rx, (z - SETTLING.z) / SETTLING.rz), 0.84, 0.95));
  if (x > YARD_POND.x) h = lerp(YARD_POND.water - 3, h, smoothstep(Math.hypot(x - YARD_POND.x, z - YARD_POND.z) / YARD_POND.r, 0.8, 0.95));
  const road = nearRoad(x, z);
  h = lerp(road.y, h, smoothstep(road.d, 23, 42));
  // the entrance building stands on the slope: keep the ground under its floors
  if (x > 174 && x < 217 && z > 0 && z < 100) h = Math.min(h, z < 44 ? LEVEL.museum - 3 : lerp(LEVEL.museum - 3, LEVEL.street - 2, (z - 44) / 42), LEVEL.street - 1);
  // down to the sea
  const c = curve(COAST, z) + (fbm(z / 38, 3.3) - 0.5) * 34 * smoothstep(Math.abs(z + 206), 200, 320);
  const cove = smoothstep(z, -432, -352) * (1 - smoothstep(z, -20, 60));
  const south = smoothstep(z, 470, 600);
  const k = smoothstep(x - c - 104 * south, -24, lerp(44, 12, cove));
  h = lerp(-15, h, k);
  // the little beach under the bluff, and Ocean Beach to the south
  const b1 = smoothstep(z, -190, -110) * (1 - smoothstep(z, 20, 78)), b2 = smoothstep(z, 440, 540);
  const sand = 6 + (z < 300 ? x + 44 : Math.min(x - c - 46, 90)) * 0.085 - (z < 80 ? 4.2 * ((z + 52) / 100) ** 2 + 0.8 * Math.sin(z / 17) : 0);
  h = Math.max(h, lerp(-15, sand, Math.max(b1 * (x < 20 ? 1 : 0), b2 * (x < c + 190 ? 1 : 0))));
  return h;
}

// The ground as one mesh on an uneven grid: fine by the buildings, coarse far off,
// with lines right at the walls so it drops away inside them.
const axis = (fine0: number, fine1: number, step: number, lo: number, hi: number, extra: number[]) => {
  const v: number[] = [];
  for (let a = fine0; a <= fine1; a += step) v.push(a);
  for (let a = fine0, d = step; a > lo; ) { d *= 1.16; a -= d; v.push(a); }
  for (let a = fine1, d = step; a < hi; ) { d *= 1.16; a += d; v.push(a); }
  const near = v.filter((a) => !extra.some((e) => Math.abs(e - a) < 1.2));
  return [...near, ...extra].sort((a, b) => a - b);
};
const XS = axis(-240, 480, 5, -1700, 2400, [-0.9, -0.7, 254.1, 254.3, 173.9, 174.1, 216.9, 217.1]);
const ZS = axis(-600, 700, 5, -2600, 2600, [-HALL.d - 0.6, -HALL.d - 0.4, 0.3, 0.5, 99.9, 100.1]);
const HEIGHT = new Float32Array(XS.length * ZS.length);
for (let j = 0; j < ZS.length; j++) for (let i = 0; i < XS.length; i++) HEIGHT[j * XS.length + i] = raw(XS[i], ZS[j]);
weather();

/** Slope of the ground at a grid point, as rise over run each way. */
function gradient(i: number, j: number, h = HEIGHT): [number, number] {
  const W = XS.length, i0 = Math.max(0, i - 1), i1 = Math.min(W - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(ZS.length - 1, j + 1);
  return [(h[j * W + i1] - h[j * W + i0]) / (XS[i1] - XS[i0]), (h[j1 * W + i] - h[j0 * W + i]) / (ZS[j1] - ZS[j0])];
}

/** Cut ledges, gullies and overhung noses into the steep faces, away from anything built on them. */
function weather() {
  const from = HEIGHT.slice(), W = XS.length;
  for (let j = 0; j < ZS.length; j++) for (let i = 0; i < W; i++) {
    const x = XS[i], z = ZS[j], h = from[j * W + i];
    if (h < -6 || x < -700 || x > 900 || z > 1200) continue;
    const slope = Math.hypot(...gradient(i, j, from)), k = smoothstep(slope, 0.55, 1.05) * smoothstep(h, 3, 16);
    if (k <= 0) continue;
    // keep clear of the hall and entrance, the boiler house, the Cliff House and the road
    const off = (x0: number, x1: number, z0: number, z1: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    const clear = Math.min(off(-2, 256, -HALL.d - 2, 4), off(170, 222, 0, 104), off(56, 216, -420, -350), off(-60, 40, 198, 284), off(-34, -22, 0, 102)), room = smoothstep(clear, 2, 22) * smoothstep(nearRoad(x, z).d, 26, 44);
    if (room <= 0) continue;
    const bed = 15, v = (h + z * 0.07 + fbm(x / 33, z / 33, 3) * 9) / bed, f = v - Math.floor(v), ledge = (smoothstep(f, 0.3, 0.75) - f) * bed * 0.85;
    const gully = Math.abs(fbm(x / 34 + 70, z / 34 + 3, 4) - 0.5) * 2;
    HEIGHT[j * W + i] = h + k * room * (ledge - 9 * (1 - smoothstep(gully, 0, 0.32)) + (fbm(x / 7, z / 7, 2) - 0.5) * 4.5);
  }
}

function cellOf(a: number[], v: number) {
  let lo = 0, hi = a.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; }
  return lo;
}

/** Height of the ground mesh at (x, z). */
export function groundAt(x: number, z: number) {
  const i = cellOf(XS, x), j = cellOf(ZS, z), W = XS.length;
  const u = clamp((x - XS[i]) / (XS[i + 1] - XS[i]), 0, 1), v = clamp((z - ZS[j]) / (ZS[j + 1] - ZS[j]), 0, 1);
  const a = HEIGHT[j * W + i], b = HEIGHT[j * W + i + 1], c = HEIGHT[(j + 1) * W + i], d = HEIGHT[(j + 1) * W + i + 1];
  // same split as the triangles below
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

/** The ground a visitor can stand on: dry, and not a cliff. */
export function standable(x: number, z: number): number | null {
  if (inHall(x, z)) return null;
  const y = groundAt(x, z);
  if (y < 0.7) return null;
  const s = Math.hypot(groundAt(x + 3, z) - groundAt(x - 3, z), groundAt(x, z + 3) - groundAt(x, z - 3)) / 6;
  return s > 1.25 ? null : y;
}

/** Where the sand of Ocean Beach comes out of the water at z. */
export function waterline(z: number) {
  let x = -300;
  while (x < 60 && groundAt(x, z) < 0) x += 2;
  return x;
}

/** What lies on the ground at (x, z): shares of turf, packed earth, sand and rock. */
export function coverAt(x: number, z: number, y: number, slope: number): [number, number, number, number] {
  const n = fbm(x / 30, z / 30), rock = smoothstep(slope + (n - 0.5) * 0.5, 0.6, 0.95);
  let grass = smoothstep(y + (n - 0.5) * 14, 12, 26), sand = 0;
  if (((z > -190 && z < 70 && x < -8) || z > 460) && y < 13) sand = 1 - smoothstep(y, 8, 13);
  // made ground: the road, the carriage sweep, the yard behind the Baths, the boiler-house yard, the Cliff House forecourt
  const road = nearRoad(x, z).d + (n - 0.5) * 7;
  const off = (x0: number, x1: number, z0: number, z1: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) + (n - 0.5) * 14;
  grass *= smoothstep(Math.min(road - 22, off(262, 360, -312, -46), off(60, 212, -412, -354), off(40, 82, 206, 290), off(112, 222, 84, 118)), 0, 12);
  const c: [number, number, number, number] = [grass, 1 - grass, 0, 0];
  for (let i = 0; i < 4; i++) c[i] *= (1 - sand) * (1 - rock);
  c[2] = sand * (1 - rock); c[3] = rock;
  return c;
}

/** Rock and earth; look/ground.ts gives it its surface. */
export function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  m.userData.noLook = m.userData.terrain = true;
  return m;
}

const GUANO = new THREE.Color(1.9, 1.95, 1.95);

export function buildGround(material: THREE.Material) {
  const W = XS.length, H = ZS.length;
  const pos = new Float32Array(W * H * 3), color = new Float32Array(W * H * 3).fill(1), cover = new Float32Array(W * H * 4), road = new Float32Array(W * H);
  const idx: number[] = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, x = XS[i], z = ZS[j], y = HEIGHT[k];
    pos.set([x, y, z], k * 3);
    cover.set(coverAt(x, z, y, Math.hypot(...gradient(i, j))), k * 4);
    const r = nearRoad(x, z);
    road[k] = clamp(r.d * r.side, -200, 200);
    if (i < W - 1 && j < H - 1) idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
  g.setAttribute('aRoad', new THREE.BufferAttribute(road, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.dynamic = true; // keeps its own attributes: stays out of the merge
  return mesh;
}

/** A sea rock: a broken, bedded boulder; Seal Rocks are whitened by birds. */
export function buildRocks(material: THREE.Material) {
  const g = new THREE.Group();
  g.userData.dynamic = true;
  for (const R of ROCKS) {
    const ico = new THREE.IcosahedronGeometry(1, R.r > 40 ? 34 : R.r > 20 ? 22 : 15);
    ico.deleteAttribute('uv'); ico.deleteAttribute('normal');
    const geo = mergeVertices(ico, 1e-4);
    const p = geo.attributes.position, tint = new Float32Array(p.count * 3), c = new THREE.Color(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const S = R.seed * 7 + 20, a = fbm(v.x * 2.1 + S, v.z * 2.1 + v.y * 1.7 + R.seed, 5);
      // deep joints, and fallen blocks
      const joint = 1 - smoothstep(Math.abs(fbm(v.x * 3.4 + S, v.z * 3.4 + v.y * 1.1 + 9, 4) - 0.5) * 2, 0, 0.26), b = fbm(v.x * 7 + v.y * 6 + S, v.z * 7 - v.y * 5 + 50, 3);
      const k = 0.52 + a * 0.75 + (b - 0.5) * 0.34 - joint * 0.13;
      const up = v.y > 0 ? v.y ** 0.8 : v.y * 0.5;
      let y = up * R.h * (0.55 + a * 0.8) * (1 - joint * 0.16) + (b - 0.5) * 3 - 2;
      const bed = 6.5, q = (y + (v.x + v.z) * 3) / bed, f = q - Math.floor(q);
      if (y > 1) y += (smoothstep(f, 0.25, 0.7) - f) * bed * 0.6;
      const w = 1 + (y > 1 ? (0.5 - smoothstep(f, 0.55, 1)) * 0.06 : 0);
      p.setXYZ(i, R.x + v.x * R.r * k * w, y, R.z + v.z * R.r * k * w);
      c.setScalar(0.86 + b * 0.24);
      if (R.white) c.lerp(GUANO, smoothstep(v.y, 0.2, 0.75) * clamp(b * 1.7 - 0.25, 0, 1));
      tint.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    geo.setAttribute('aCover', new THREE.BufferAttribute(new Float32Array(p.count * 4).map((_, i) => (i % 4 === 3 ? 1 : 0)), 4));
    geo.setAttribute('aRoad', new THREE.BufferAttribute(new Float32Array(p.count).fill(200), 1));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, material);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Ground height as a texture over the shore, so the sea knows how deep it is and where to break. */
export const SHORE = { x: -900, z: -1300, w: 1100, d: 3000 };
export function shoreTexture(size = 256) {
  const data = new Uint16Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = SHORE.x + ((i + 0.5) / size) * SHORE.w, z = SHORE.z + ((j + 0.5) / size) * SHORE.d;
    let y = groundAt(x, z);
    for (const R of ROCKS) {
      const d = Math.hypot(x - R.x, z - R.z) / R.r;
      if (d < 1.7) y = Math.max(y, lerp(6, -15, smoothstep(d, 0.75, 1.6)));
    }
    data[j * size + i] = THREE.DataUtils.toHalfFloat(y);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
