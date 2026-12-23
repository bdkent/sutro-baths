import * as THREE from 'three';
import { bayZ, DECK, GREAT, HALL, LEVEL, PLUNGE, RIM, STAIR, TANKS, type Tank } from '../siteplan';
import { beam, bx, C, cyl, mat, pipe as bar, planks, Skin, slab, type BuildCtx } from '../kit';
import { bather, dress, SEAT } from '../look/figures';
import { hideMat } from './animals';
import { inside } from '../floors';
import { flight, rng, sign } from './common';
import { chair, musicStand, piano, slatBench } from './furniture';
import { eye, registerRide } from '../rides';

// The seven pools and everything in and over them: walks, steps, slides, rafts,
// swinging rings, trapezes and spring-boards. The walks, the steps and the slides
// were measured off the interior photographs of 1894, 1896 and 1897.

const P = LEVEL.platform;
const N = -HALL.d;
const { clamp } = THREE.MathUtils;
/** Treading water: how far below the surface a swimmer's "feet" are, so the eyes stay just clear. */
const TREAD = 4.7;

/** Depth of a tank at (x, z), below its water. */
export function depthAt(t: Tank, _x: number, z: number) {
  if (t.id === 'great-tank') {
    // shallow at the north end of the long leg, deepest under the big slide, rising to the south steps
    const u = z < -150 ? (z - N - 14.5) / (-150 - N - 14.5) : 1 - ((z + 150) / 74) * 0.55;
    return THREE.MathUtils.lerp(t.shallow, t.deep, THREE.MathUtils.clamp(u, 0, 1));
  }
  const zs = t.outline.map((p) => p[1]);
  const n = Math.min(...zs), s = Math.max(...zs);
  return THREE.MathUtils.lerp(t.shallow, t.deep, (z - n) / (s - n));
}

type Poly = [number, number][];
/** North and south edge of a small tank. */
const span = (t: Tank): [number, number] => { const zs = t.outline.map((p) => p[1]); return [Math.min(...zs), Math.max(...zs)]; };
/** Water's edge of the walk in front of the dressing rooms, and where it rounds off beside the broad steps. */
const LIP = 145.6, TURN = { x: 154, z: -134, r: 8.4 };
/** The walk in front of the dressing rooms hangs out over the water on brackets. */
const LIPS: Poly[] = [
  ...TANKS.slice(1).map((t): Poly => { const [a, b] = span(t); return [[LIP, b], [149, b], [149, a], [LIP, a]]; }),
  [[150, GREAT.outline[7][1]], [LIP, GREAT.outline[7][1]], ...Array.from({ length: 7 }, (_, i): [number, number] => {
    const a = (i / 6) * Math.acos((TURN.x - 150) / TURN.r); return [TURN.x - Math.cos(a) * TURN.r, TURN.z + Math.sin(a) * TURN.r];
  })],
  // south of the steps it follows the cut corner and the south side
  [[150, -104.2], [148.4, -105.7], [146.2, -105.4], [144.2, -103.8], [120.3, -80], [46, -80], [44.5, -76], [122, -76], [150, -104]],
];
const onDeck = (x: number, z: number) => (x > DECK.x0 && x < DECK.x1 && z > DECK.z0 && z < DECK.z1) || LIPS.some((l) => inside(l, x, z));

/** The seven slides: the top, the way down, and where the ladder stands. */
export interface Slide {
  id: string; name: string; tall: boolean;
  /** Where the slide starts, and the horizontal way it goes. */
  x: number; z: number; y: number; dx: number; dz: number; len: number; water: number;
  /** Foot of the ladder, and where a visitor stands to board. */
  ladder: { x: number; y: number; z: number };
  stand: { x: number; y: number; z: number };
  note: string;
}
const mid = (i: number) => { const [a, b] = span(TANKS[i]); return (a + b) / 2; };
const besideTank = (i: number): Slide => ({
  id: `slide-${i + 1}`, name: `The Slide at Tank ${i + 1}`, tall: false, x: 81.6, z: mid(i), y: 17, dx: 1, dz: 0, len: 20, water: TANKS[i].water,
  ladder: { x: 76.6, y: P, z: mid(i) }, stand: { x: 75.6, y: P, z: mid(i) + 2.6 },
  note: 'One of the line of slides beside the heated tanks, seen in the photograph of June 1894: up a ladder, and down into warm water.',
});
export const SLIDES: Slide[] = [
  { id: 'slide-big', name: 'The Big Slide', tall: true, x: 145.2, z: -149.6, y: 17.6, dx: -1, dz: 0, len: 18, water: GREAT.water,
    ladder: { x: 144.4, y: -0.6, z: -146.8 }, stand: { x: 150, y: 14.2, z: -149.6 },
    note: 'It started from a platform off the promenade and shot into the deep water of the Great Tank. Every photograph of the hall shows it.' },
  { id: 'slide-south', name: 'The South Slide', tall: true, x: 121, z: -74.6, y: 16.6, dx: -0.86, dz: -0.51, len: 27, water: GREAT.water,
    ladder: { x: 122.4, y: P, z: -76.4 }, stand: { x: 124.6, y: LEVEL.promenade, z: -70.6 },
    note: 'From the corner of the south promenade over the heads of the bathers, as in the photograph of May Day 1896.' },
  { id: 'slide-north', name: 'The North Slide', tall: true, x: 22.5, z: N + 10.6, y: 16.6, dx: 0, dz: 1, len: 24, water: GREAT.water,
    ladder: { x: 22.5, y: LEVEL.promenade, z: N + 8.6 }, stand: { x: 25.4, y: LEVEL.promenade, z: N + 6.4 },
    note: 'From the north gallery down into the long arm of the Great Tank.' },
  { id: 'slide-west', name: 'The Tall Slide', tall: true, x: 74.4, z: -296, y: 21, dx: -1, dz: 0, len: 24, water: GREAT.water,
    ladder: { x: 77.4, y: P, z: -296 }, stand: { x: 78.2, y: P, z: -293.2 },
    note: 'The steepest: from a tower on the walk between the tanks, west into the long arm of the Great Tank. Our placing of this one rests on a single photograph.' },
  besideTank(3),
  { ...besideTank(4), tall: true, z: -288, y: 19, dx: 0.985, dz: 0.174, len: 31, ladder: { x: 76, y: P, z: -289 }, stand: { x: 75.4, y: P, z: -286.2 },
    note: 'Number 6 in a stereograph of about 1900: from the corner of the walk between tanks 5 and 6, slantwise into tank 5. Its height and line are measured off that card.' },
  besideTank(5),
];

/** Is this under a slide, or within an arm's length of one? */
const underSlide = (x: number, z: number) => SLIDES.some((s) => {
  const u = (x - s.x) * s.dx + (z - s.z) * s.dz, v = (z - s.z) * s.dx - (x - s.x) * s.dz;
  return u > -4 && u < s.len + 4 && Math.abs(v) < 4.5;
});

/** Height of the slide bed a fraction t of the way along: a level start, a straight run, a kick-out over the water. */
function slideY(s: Slide, t: number) {
  const end = s.water + 1.1;
  const f = t < 0.08 ? t * 0.35 : t > 0.82 ? 1 - ((1 - t) ** 2) * 1.55 : 0.028 + ((t - 0.08) / 0.74) * 0.922;
  return s.y + (end - s.y) * Math.min(1, f);
}

function buildSlide(ctx: BuildCtx, s: Slide) {
  const { root } = ctx;
  const wood = mat(C.truss), post = mat(C.truss);
  const NS = 44, w = s.tall ? 1.6 : 1.3;
  const px = -s.dz, pz = s.dx; // across
  const at = (t: number, off: number, up: number): [number, number, number] =>
    [s.x + s.dx * s.len * t + px * off, slideY(s, t) + up, s.z + s.dz * s.len * t + pz * off];
  // Boards bent to the curve: each face of the section is a strip, smooth along its length.
  const strips = (m: THREE.Material, faces: [u0: number, v0: number, u1: number, v1: number][]) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    faces.forEach(([u0, v0, u1, v1], f) => {
      const o = pos.length / 3, wide = Math.hypot(u1 - u0, v1 - v0), off = f * 5.3 + s.len;
      for (let i = 0; i <= NS; i++) { pos.push(...at(i / NS, u0, v0), ...at(i / NS, u1, v1)); const l = (i / NS) * s.len * 1.15 + off; uv.push(l, off, l, off + wide); if (i < NS) { const k = o + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; root.add(o);
  };
  // the bed: seven boards worn pale and smooth, wet and shining; battens under it
  const nb = 7, bw = (2 * w) / nb;
  strips(mat('#d3b27c', { roughness: 0.28 }), Array.from({ length: nb }, (_, i): [number, number, number, number] => [-w + (i + 1) * bw - 0.015, 0, -w + i * bw + 0.015, 0]));
  strips(mat('#8a6a40', { roughness: 0.8 }), [[w, -0.06, -w, -0.06], [-w, -0.16, w, -0.16]]);
  for (let i = 1; i < s.len / 2.4; i++) { const t = (i * 2.4) / s.len; root.add(beam(at(t, -w - 0.12, -0.27), at(t, w + 0.12, -0.27), 0.32, 0.2, wood)); }
  // side boards, with a rounded rail along the top
  for (const o of [-1, 1]) {
    const inner = o * w, outer = o * (w + 0.17), face = (a: number, b: number, c: number, d: number): [number, number, number, number] => (o > 0 ? [a, b, c, d] : [c, d, a, b]);
    strips(wood, [face(inner, 1.02, inner, -0.05), face(outer, -0.24, outer, 1.02), face(inner, -0.24, outer, -0.24)]);
    const R = 0.17, n = 8, c = o * (w + 0.085);
    strips(mat('#c9a874', { roughness: 0.4 }), Array.from({ length: n }, (_, i): [number, number, number, number] => { const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2; return [c + Math.cos(a1) * R, 1.08 + Math.sin(a1) * R * 0.7, c + Math.cos(a0) * R, 1.08 + Math.sin(a0) * R * 0.7]; }));
  }
  // props under it, down into the water or onto the walk
  for (const t of s.len > 22 ? [0.3, 0.56, 0.8] : [0.36, 0.76]) {
    const y = slideY(s, t);
    for (const o of [-w, w]) root.add(beam(at(t, o, -0.2), [at(t, o * 1.1, 0)[0], -8, at(t, o * 1.1, 0)[2]], 0.45, 0.45, post));
    root.add(beam(at(t, -w - 0.3, -0.4), at(t, w + 0.3, -0.4), 0.4, 0.5, post));
    if (y > 7) root.add(beam(at(t, -w, -1), [at(t, w, 0)[0], Math.max(0.5, y * 0.4), at(t, w, 0)[2]], 0.25, 0.25, post));
  }
  // a small platform at the top on four posts, a rail round it, and the ladder
  {
    const bxA = (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number) => { // u back from the top, v across
      const m = bx(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, wood);
      m.scale.set(v1 - v0, y1 - y0, u1 - u0);
      m.position.set(s.x - s.dx * (u0 + u1) / 2 + px * (v0 + v1) / 2, (y0 + y1) / 2, s.z - s.dz * (u0 + u1) / 2 + pz * (v0 + v1) / 2);
      m.rotation.y = Math.atan2(s.dx, s.dz);
      root.add(m);
    };
    const deep = 2.6, foot = s.id === 'slide-north' ? LEVEL.promenade : s.id === 'slide-big' || s.id === 'slide-south' ? -8 : P - 0.6;
    bxA(0, deep, s.y - 0.4, s.y, -w - 0.2, w + 0.2);
    for (const u of [0.2, deep - 0.2]) for (const v of [-w, w]) bxA(u - 0.2, u + 0.2, foot, s.y + 3.4, v - 0.2, v + 0.2);
    for (const v of [-w, w]) bxA(0.2, deep - 0.2, s.y + 3.1, s.y + 3.4, v - 0.15, v + 0.15);
    const L = s.ladder, top = [s.x - s.dx * deep * 0.9, s.y + 0.6, s.z - s.dz * deep * 0.9] as const;
    const hx = top[0] - L.x, hz = top[2] - L.z, hl = Math.hypot(hx, hz), side = [-hz / hl, hx / hl]; // rungs lie across the climb
    const at2 = (f: number, o: number): [number, number, number] => [L.x + (top[0] - L.x) * f + side[0] * o, L.y + (top[1] - L.y) * f, L.z + (top[2] - L.z) * f + side[1] * o];
    for (const o of [-0.75, 0.75]) root.add(beam(at2(0, o), at2(1, o), 0.22, 0.4, wood));
    const rungs = Math.round((top[1] - L.y) / 1.05);
    for (let i = 1; i < rungs; i++) root.add(beam(at2(i / rungs, -0.8), at2(i / rungs, 0.8), 0.14, 0.14, wood));
  }
  if (s.id === 'slide-big') {
    // the gangway from the promenade
    root.add(bx(147.4, 154.4, 13.7, 14.2, -152.4, -145.8, planks()));
    ctx.floors.rect(147.4, 155, -152.4, -145.8, 14.2);
    for (const z of [-152.2, -146]) { root.add(bx(147.8, 148.2, -8, 14, z - 0.2, z + 0.2, post)); ctx.balusters.run(root, mat(C.rail), 148.2, z, 154, z, 14.2); ctx.solid(147.4, 154.2, z - 0.2, z + 0.2, 13, 18); }
  }

  // --- The bathers who use it, and the visitor's turn ---------------------------------
  const rider = slidingBather(s.tall ? '#1c2230' : '#2b2022');
  root.add(rider);
  const seat = eye(rider, 0, 2.55, 0.1, Math.PI);
  const splash = splashMesh();
  root.add(splash);
  const run = s.tall ? 2.6 : 1.7, idle = 7 + (Math.abs(s.x + s.z) % 5);
  let clock = Math.abs(s.x + s.z) * 0.37 % idle, mine = false, done = false, splashT = 9;
  const heading = Math.atan2(s.dx, s.dz);
  ctx.animate((dt) => {
    clock += dt;
    splashT += dt;
    const cycle = run + 1.1 + (mine ? 0 : idle);
    if (clock > cycle) { if (mine) done = true; clock = mine ? cycle : 0; }
    const u01 = clock / run;
    const t = Math.min(1, u01 < 1 ? 0.03 + 0.97 * u01 * u01 * (1.6 - 0.6 * u01) : 1);
    const past = Math.max(0, clock - run);
    if (u01 >= 1 && past <= dt + 0.02) splashT = 0;
    const y = u01 < 1 ? slideY(s, t) + 0.05 : THREE.MathUtils.lerp(slideY(s, 1), s.water - 1.6, Math.min(1, past * 2.2));
    const d = s.len * t + past * 7 * Math.exp(-past);
    rider.position.set(s.x + s.dx * d, y, s.z + s.dz * d);
    const slope = u01 < 1 ? Math.atan2(slideY(s, Math.min(1, t + 0.02)) - slideY(s, t), s.len * 0.02) : 0;
    rider.rotation.set(-slope, heading, 0, 'YXZ');
    rider.visible = clock < run + 1.1 && !mine;
    for (const o of rider.children) if (o !== seat) o.visible = true;
    const k = splashT / 0.9;
    splash.visible = k < 1;
    if (k < 1) {
      splash.position.set(s.x + s.dx * (s.len + 2.5), s.water, s.z + s.dz * (s.len + 2.5));
      splash.scale.set(1 + k * 2.2, Math.sin(k * Math.PI) * 1.6 + 0.05, 1 + k * 2.2);
      (splash.material as THREE.MeshStandardMaterial).opacity = 0.75 * (1 - k);
    }
  });
  const yaw = Math.atan2(-s.dx, -s.dz);
  registerRide({
    id: s.id, name: s.name, note: s.note,
    board: [{ ...s.stand, r: 4 }],
    stand: { ...s.stand, yaw },
    exit: { x: s.x + s.dx * (s.len + 6), y: Math.max(s.water - depthAt(tankAt(s), 0, s.z + s.dz * s.len), s.water - TREAD), z: s.z + s.dz * (s.len + 6), yaw },
    begin() { clock = 0; mine = true; done = false; rider.visible = false; },
    seat() { if (done) { mine = false; done = false; return null; } return seat; },
    end() { mine = false; done = false; },
  });
}
const tankAt = (s: Slide) => TANKS.find((t) => inside(t.outline, s.x + s.dx * (s.len + 2), s.z + s.dz * (s.len + 2))) ?? GREAT;

/** A bather sitting back with the legs out in front, facing local +z. */
function slidingBather(suit: string) {
  const g = new THREE.Group(), o = new THREE.Mesh(dress(bather({ level: 1, pose: 'slide' }, 'man', { hair: 'wet' }), { cloth: suit }), hideMat());
  o.position.y = -SEAT; o.castShadow = true;
  g.userData.dynamic = g.userData.noPick = o.userData.noPick = true;
  g.add(o);
  return g;
}

function splashMesh() {
  const g = new THREE.CylinderGeometry(1.5, 0.7, 2, 14, 3, true);
  g.translate(0, 1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.5) p.setY(i, p.getY(i) * (0.7 + 0.6 * Math.abs(Math.sin(i * 2.7))));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#eef6f4', transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, roughness: 0.4 }));
  m.userData.dynamic = m.userData.noPick = m.userData.noAO = true;
  m.visible = false;
  m.renderOrder = 2;
  return m;
}

export interface TankWater { great: THREE.Mesh; still: THREE.Mesh[] }

export function buildTanks(ctx: BuildCtx): TankWater {
  const { root, floors } = ctx;
  // one lining for each height of water, which leaves its mark on it
  const linings = new Map<number, THREE.MeshStandardMaterial>();
  const liningAt = (water: number) => {
    let m = linings.get(water);
    if (!m) { linings.set(water, (m = new THREE.MeshStandardMaterial({ color: C.tank, side: THREE.DoubleSide, roughness: 0.75 }))); m.userData.finish = 'pool'; m.userData.water = water; }
    return m;
  };
  const deck = planks(), stone = mat(C.concrete), wood = mat(C.truss), rope = mat('#8a7a5c');

  // --- Bathers' walks at the 5 ft level, round and between the tanks -----------------------
  const holes = TANKS.map((t) => t.outline);
  // (the tiles round the plunge begin at x 160 between the columns)
  root.add(slab([[0, -72], [154, -72], [154, -97], [160, -97], [160, -133], [154, -133], [154, N], [0, N]], P, 0.9, deck, holes));
  floors.fn(0, 160, N, -72, (x, z) => (x > 154 && (z > -97 || z < -133)) || (TANKS.some((t) => inside(t.outline, x, z)) && !onDeck(x, z)) ? null : P);
  // the deck over the west half of tanks 2 and 3
  for (const t of TANKS.slice(1, 3)) { const [a, b] = span(t); root.add(bx(80, DECK.x1, P - 0.7, P, a, b, deck)); }
  // and the walk hung out over the water, on brackets
  for (const l of LIPS) root.add(slab(l, P, 0.55, deck));
  // what the walks between the tanks stand on, seen under them
  root.add(bx(74, 80, RIM - 1, RIM - 0.05, N + 17, GREAT.outline[7][1], stone));
  for (let i = 1; i < TANKS.length; i++) { const b = i > 1 ? span(TANKS[i - 1])[0] : GREAT.outline[7][1]; root.add(bx(80, 149, RIM - 1, RIM - 0.05, span(TANKS[i])[1], b, stone)); }
  const bracket = (x: number, z: number, ox: number, oz: number) => root.add(beam([x, P - 3.2, z], [x + ox * 3.8, P - 0.7, z + oz * 3.8], 0.35, 0.6, wood), beam([x, P - 0.75, z], [x + ox * 4.2, P - 0.75, z + oz * 4.2], 0.35, 0.4, wood));
  for (let z = -140; z > N + 15; z -= 6.28) bracket(z > GREAT.outline[7][1] ? 150 : 149, z, -1, 0);
  for (let k = 2; k < 38; k += 6) bracket(150 - k * Math.SQRT1_2, -104 + k * Math.SQRT1_2, -0.707, -0.707);
  for (let x = 118; x > 48; x -= 6.28) bracket(x, -76, 0, -1);

  // --- Tank linings, copings and floors ------------------------------------------------
  const waters: THREE.Mesh[] = [];
  const waterMat = new THREE.MeshStandardMaterial({ color: '#4f8c8f' });
  for (const t of TANKS) {
    const n = t.outline.length;
    const wall = new Skin(), floor = new Skin();
    for (let i = 0; i < n; i++) {
      const [ax, az] = t.outline[i], [bx1, bz] = t.outline[(i + 1) % n];
      const len = Math.hypot(bx1 - ax, bz - az), k = Math.ceil(len / 24), mx = (ax + bx1) / 2, mz = (az + bz) / 2;
      const low = mz < -140 && mz > N + 17.1 && mx > 70 && mx < 148;
      for (let j = 0; j < k; j++) {
        const f0 = j / k, f1 = (j + 1) / k;
        const p0 = [ax + (bx1 - ax) * f0, az + (bz - az) * f0], p1 = [ax + (bx1 - ax) * f1, az + (bz - az) * f1];
        const y0 = t.water - depthAt(t, p0[0], p0[1]), y1 = t.water - depthAt(t, p1[0], p1[1]), top = low ? RIM - 0.2 : P - 0.1;
        wall.quad([p0[0], y0 - 0.3, p0[1]], [p1[0], y1 - 0.3, p1[1]], [p1[0], top, p1[1]], [p0[0], top, p0[1]]);
      }
      if (low) {
        // a low wall between two tanks: the walk goes over it on iron posts
        root.add(beam([ax, RIM - 0.4, az], [bx1, RIM - 0.4, bz], 1.2, 0.8, stone));
        const m = Math.round(len / 9.7), nx = (bz - az) / len, nz = -(bx1 - ax) / len, s = inside(t.outline, (ax + bx1) / 2 + nx, (az + bz) / 2 + nz) ? -1 : 1;
        for (let j = 0; j <= m; j++) {
          const f = clamp(j / m, 0.8 / len, 1 - 0.8 / len), x = ax + (bx1 - ax) * f + nx * s * 0.5, z = az + (bz - az) * f + nz * s * 0.5;
          root.add(bx(x - 0.3, x - 0.1, RIM - 0.1, P - 0.9, z - 0.12, z + 0.12, wood), bx(x + 0.1, x + 0.3, RIM - 0.1, P - 0.9, z - 0.12, z + 0.12, wood));
        }
      } else root.add(beam([ax, P - 0.35, az], [bx1, P - 0.35, bz], 1.1, 0.8, stone)); // a stone kerb just inside the edge, flush with the walk
    }
    // the bottom, in strips from north to south so it can slope
    const zs = t.outline.map((p) => p[1]), xs = t.outline.map((p) => p[0]);
    const z0 = Math.min(...zs), z1 = Math.max(...zs), rows = Math.ceil((z1 - z0) / 12);
    for (let j = 0; j < rows; j++) {
      const a = z0 + ((z1 - z0) * j) / rows, b = z0 + ((z1 - z0) * (j + 1)) / rows;
      const wide = t.id !== 'great-tank' || (a + b) / 2 > GREAT.outline[7][1];
      const x0 = Math.min(...xs), x1 = wide ? Math.max(...xs) : 74;
      const ya = t.water - depthAt(t, 0, a), yb = t.water - depthAt(t, 0, b);
      floor.quad([x0, ya, a], [x0, yb, b], [x1, yb, b], [x1, ya, a]);
    }
    root.add(wall.mesh(liningAt(t.water)), floor.mesh(liningAt(t.water)));
    // the water
    const s = new THREE.Shape(t.outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const w = new THREE.Mesh(new THREE.ShapeGeometry(s), waterMat);
    w.rotation.x = -Math.PI / 2;
    w.position.y = t.water;
    root.add(w);
    waters.push(w);
    floors.fn(Math.min(...xs), Math.max(...xs), z0, z1, (x, z) =>
      inside(t.outline, x, z) && !onDeck(x, z) ? Math.max(t.water - depthAt(t, x, z), t.water - TREAD) : null);
  }

  // --- Steps into the water ------------------------------------------------------------
  const into = (axis: 'x' | 'z', from: number, dir: number, c0: number, c1: number, water: number, run: number) =>
    flight(ctx, axis, from, from + dir * run, c0, c1, P, water - TREAD + 0.2, { tread: stone, fillTo: water - TREAD - 3 });
  // the broad steps from the fresh-water plunge, set back between the walks
  into('x', 157.5, -1, STAIR.z - 5.5, STAIR.z + 6.5, GREAT.water, 13);
  // the double stair down from the deck in front of tank 2, both ways from one landing
  {
    const z1 = GREAT.outline[7][1] + 0.1, z0 = z1 + 4.4, tread = mat(C.plank);
    root.add(bx(94, 101, P - 0.5, P, z1, z0, deck));
    floors.rect(94, 101, z1 - 0.2, z0, P);
    for (const [from, dir] of [[94, -1], [101, 1]] as const) {
      const y1 = GREAT.water - TREAD + 0.2;
      flight(ctx, 'x', from, from + dir * 15, z1 + 0.2, z0, P, y1, { tread });
      root.add(beam([from, P + 3, z0], [from + dir * 9.5, P - 2.4, z0], 0.2, 0.25, tread));
      for (const f of [0, 9.3]) root.add(bx(from + dir * f - 0.15, from + dir * f + 0.15, P - 0.6 * f - 1, P + 3 - 0.57 * f, z0 - 0.15, z0 + 0.15, tread));
    }
    for (const x of [94.3, 100.7]) root.add(bx(x - 0.25, x + 0.25, -9, P, z0 - 0.5, z0, wood));
  }
  // a pair from the walk beside tank 3, and one at each end of the long arm, as on the plan
  for (const [z, dir] of [[N + 138, 1], [N + 131, -1]] as const) flight(ctx, 'z', z, z + dir * 14, 69.8, 73.9, P, GREAT.water - TREAD + 0.2, { tread: mat(C.plank) });
  root.add(bx(69.8, 74, P - 0.5, P, N + 131, N + 138, deck));
  floors.rect(69.8, 74.2, N + 131, N + 138, P);
  into('z', N + 14.5, 1, 5, 11, GREAT.water, 13);
  into('z', N + 14.5, 1, 66, 72, GREAT.water, 13);
  TANKS.slice(1).forEach((t, i) => {
    const [, z] = span(t), x = i < 2 ? DECK.x1 : 80;
    into('x', x, 1, z - 5.4, z - 0.8, t.water, 13);
  });
  // handrails beside the broad steps
  for (const z of [STAIR.z - 5.7, STAIR.z + 6.7]) {
    root.add(beam([157.5, P + 3, z], [146, -1.4, z], 0.25, 0.25, mat(C.iron)));
    for (const [x, y] of [[157, P], [150.6, 2.2]] as const) root.add(bx(x - 0.12, x + 0.12, y - 2, y + 2.8, z - 0.12, z + 0.12, mat(C.iron)));
  }

  // --- Railings: brick-red balusters along the dressing-room walk, iron pipe across the tanks -------
  {
    const rail = mat(C.rail), pipe = mat('#e9e6dc', { roughness: 0.4, metalness: 0.2 });
    const fence = (x0: number, z0: number, x1: number, z1: number) => { ctx.balusters.run(root, rail, x0, z0, x1, z1, P); ctx.solid(Math.min(x0, x1) - 0.15, Math.max(x0, x1) + 0.15, Math.min(z0, z1) - 0.15, Math.max(z0, z1) + 0.15, P - 0.3, P + 3.4); };
    TANKS.slice(1).forEach((t) => { const [a, b] = span(t); fence(LIP + 0.3, b, LIP + 0.3, a); });
    fence(LIP + 0.3, GREAT.outline[7][1], LIP + 0.3, TURN.z);
    const along = (pts: Poly) => { for (let i = 0; i < pts.length - 1; i++) ctx.balusters.run(root, rail, ...pts[i], ...pts[i + 1], P); };
    along(Array.from({ length: 6 }, (_, i): [number, number] => { const a = (i / 5) * Math.PI / 2; return [TURN.x - Math.cos(a) * (TURN.r - 0.3), TURN.z + Math.sin(a) * (TURN.r - 0.3)]; }));
    along([[154, -104], [150, -104.6], [148.4, -105.3], [146.3, -105], [144.4, -103.5], [120.4, -79.7]]);
    along([[120.4, -79.7], [46.2, -79.7], [44.6, -76]]);
    ctx.solid(46, 120.4, -80, -79.5, P - 0.3, P + 3.4);
    for (let k = 0; k < 8; k++) { const x = 144.4 - k * 3.2, z = -103.5 + k * 3.2; ctx.solid(x - 3.2, x, z, z + 3.2, P - 0.3, P + 3.4); }
    // "NO DIVING FROM THIS RAILING"
    const notice = (x: number, y: number, z: number, ry: number) => {
      const b = sign('NO DIVING FROM THIS RAILING', 6.4, 0.95, { bg: '#20201f', fg: '#f3efe2', border: '#f3efe2', size: 0.62 });
      b.position.set(x, y, z); b.rotation.y = ry; root.add(b);
    };
    const pipes = (x0: number, x1: number, z: number, face: number) => {
      for (const y of [P + 1.7, P + 3.3]) root.add(bar([x0, y, z], [x1, y, z], 0.085, pipe));
      const n = Math.round((x1 - x0) / 9.6);
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; root.add(cyl(0.1, 0.1, 3.5, pipe, x, P, z, 10), cyl(0.26, 0.2, 0.09, pipe, x, P, z, 12)); for (const [h, k] of [[1.7, 0.145], [3.3, 0.16], [3.62, 0.13]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(k, 12, 8), pipe); b.position.set(x, P + h, z); root.add(b); } }
      notice(x0 + (x1 - x0) * 0.62, P + 2.5, z + face * 0.12, face > 0 ? 0 : Math.PI);
      ctx.solid(x0, x1, z - 0.12, z + 0.12, P - 0.3, P + 3.4);
    };
    for (let i = 1; i < TANKS.length; i++) {
      const [a, b] = span(TANKS[i]), x0 = i < 3 ? DECK.x1 + 0.4 : 86;
      pipes(x0, LIP, b + 0.35, i === 1 ? -1 : 1);
      if (i < TANKS.length - 1) pipes(i < 2 ? DECK.x1 + 0.4 : x0 < 100 ? 86 : 102, LIP, a - 0.35, -1);
    }
    pipes(102, LIP, GREAT.outline[7][1] - 0.35, 1);
    for (const [x, z, ry] of [[132, -91.6, Math.PI * 0.75], [96, -80, Math.PI], [145.4, -150, -Math.PI / 2], [145.4, -262, -Math.PI / 2]] as const) notice(x, P + 2.4, z, ry);
    // the north walk, behind tank 6
    ctx.balusters.run(root, rail, 82, N + 17.4, 145, N + 17.4, P);
    ctx.solid(82, 145, N + 17.2, N + 17.6, P - 0.3, P + 3.4);
    const s = sign(['SMALL CHILDREN &', 'FOR LADIES ONLY.'], 16, 2.1, { bg: '#f3efe2', fg: '#20201f', size: 0.9 });
    s.position.set(110, P + 1.7, N + 17.7); root.add(s);
    // how deep it is, on boards along the walls
    const deep = (text: string, x: number, y: number, z: number, ry: number) => { const b = sign(text, 3, 0.8, { bg: '#efe8d4', fg: '#1f2a2a', size: 0.7 }); b.position.set(x, y, z); b.rotation.y = ry; root.add(b); };
    TANKS.slice(1).forEach((t) => { const [a] = span(t); for (const x of [104, 134]) if (x > 110 || a < DECK.z0) deep('3½ FT.', x, RIM - 0.45, a + 0.72, 0); });
    for (const x of [88, 118, 140]) deep('4½ FT. DEEP', x, RIM - 0.45, GREAT.outline[7][1] + 0.72, 0);
    deep('3½ FT. DEEP', 149.3, 2.2, -138, -Math.PI / 2); deep('8 FT. DEEP', 149.3, 2.2, -156, -Math.PI / 2); deep('5 FT. DEEP', 73.3, RIM - 0.4, -240, -Math.PI / 2);
  }

  // --- The deck: a low stage with a checkered skirt, chairs for the band, palms in boxes -----------
  {
    const white = mat('#efeadc'), dark = mat('#33302c');
    const x0 = 83, x1 = 98, z0 = -224, z1 = -207, y = P + 1.8;
    root.add(bx(x0, x1, P, y, z0, z1, white), bx(x0 - 0.3, x1 + 0.3, y, y + 0.15, z0 - 0.3, z1 + 0.3, deck));
    const checks = (a0: number, a1: number, put: (a: number, b: number, c: number, d: number) => THREE.Mesh) => { const n = Math.round((a1 - a0) / 0.9), w = (a1 - a0) / n; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) root.add(put(a0 + i * w, a0 + (i + 1) * w, P + j * 0.9, P + j * 0.9 + 0.9)); };
    checks(x0, x1, (a, b, c, d) => bx(a, b, c, d, z1, z1 + 0.06, dark)); checks(x0, x1, (a, b, c, d) => bx(a, b, c, d, z0 - 0.06, z0, dark));
    checks(z0, z1, (a, b, c, d) => bx(x1, x1 + 0.06, c, d, a, b, dark)); checks(z0, z1, (a, b, c, d) => bx(x0 - 0.06, x0, c, d, a, b, dark));
    ctx.floors.rect(x0 - 0.3, x1 + 0.3, z0 - 0.3, z1 + 0.3, y + 0.15);
    for (const [i, s] of [0, 1].entries()) root.add(bx(x1 + 0.3 + i * 1.1, x1 + 1.4 + i * 1.1, P, P + 1.2 - i * 0.6, -218, -213, deck)), void s;
    ctx.floors.ramp('x', x1 + 2.5, x1 + 0.3, -218, -213, P, y + 0.15);
    // the upright piano on it
    piano(root, 87.75, y + 0.15, -220.3);
    ctx.solid(85, 90.5, -221.5, -218.4, y, y + 4.4);
    for (const [cx, cz] of [[84, -193], [86.6, -195.4], [89.6, -196.2], [92.6, -195.4], [95.2, -193], [86, -188], [93.4, -188]] as const) {
      const a = Math.atan2(89.6 - cx, -190 - cz);
      chair(root, cx, P, cz, a);
      musicStand(root, cx + Math.sin(a) * 2.3, P, cz + Math.cos(a) * 2.3, a);
      ctx.seats.push({ x: cx, y: P + 1.53, z: cz, ry: a });
    }
    for (const [px2, pz2] of [[103, -170], [84, -170], [79.6, -196], [104, -204], [104, -226], [80, -226]] as const) ctx.plants.push({ x: px2, y: P, z: pz2, kind: 'palm', size: 0.85 });
  }

  // --- The fresh-water plunge under the stairs ----------------------------------------------
  {
    const { x, z, rx, rz, water, depth } = PLUNGE;
    const oval: [number, number][] = Array.from({ length: 40 }, (_, i) => [x + Math.cos((i / 40) * Math.PI * 2) * rx, z + Math.sin((i / 40) * Math.PI * 2) * rz]);
    root.add(slab([[160, -97], [203, -97], [203, -133], [160, -133]], P, 0.9, mat('#d8d2c2', { surface: 'paving' }), [oval]));
    const wall = new Skin();
    oval.forEach((a, i) => {
      const b = oval[(i + 1) % oval.length];
      wall.quad([a[0], water - depth - 0.2, a[1]], [b[0], water - depth - 0.2, b[1]], [b[0], P, b[1]], [a[0], P, a[1]]);
      root.add(beam([a[0], P + 0.35, a[1]], [b[0], P + 0.35, b[1]], 1.2, 0.8, stone));
    });
    root.add(wall.mesh(liningAt(water)));
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(1, 40), liningAt(water));
    bottom.rotation.x = -Math.PI / 2;
    bottom.scale.set(rx, rz, 1);
    bottom.position.set(x, water - depth, z);
    bottom.receiveShadow = true;
    root.add(bottom);
    const w = new THREE.Mesh(new THREE.CircleGeometry(1, 40), waterMat);
    w.rotation.x = -Math.PI / 2;
    w.scale.set(rx, rz, 1);
    w.position.set(x, water, z);
    root.add(w);
    waters.push(w);
    const isIn = (px: number, pz: number) => ((px - x) / rx) ** 2 + ((pz - z) / rz) ** 2 < 1;
    floors.fn(160, 203, -133, -97, (px, pz) => (isIn(px, pz) ? Math.max(water - depth, water - TREAD) : P));
    into('x', x - rx - 0.3, 1, z - 2.5, z + 2.5, water, 7);
    // The room: joists on two girders, a boarded dado, a bench along each side, and a pipe rail with a gap at the steps.
    const top = 14, dado = mat('#4f6f5e', { finish: 'boards' }), cap = mat(C.trim), brass = mat('#e9e6dc', { roughness: 0.4, metalness: 0.2 });
    for (let u = 161.5; u < 203; u += 3) root.add(bx(u - 0.17, u + 0.17, top - 0.95, top, -133, -97, mat(C.boards)));
    for (const v of [-124, -106]) root.add(bx(160, 203, top - 1.9, top - 0.95, v - 0.45, v + 0.45, wood));
    for (const [v, s] of [[-133, 1], [-97, -1]] as const) {
      const at = (a: number, b: number): [number, number] => [Math.min(v + s * a, v + s * b), Math.max(v + s * a, v + s * b)];
      root.add(bx(160.4, 203, P, P + 4.2, ...at(0, 0.14), dado), bx(160.4, 203, P + 4.2, P + 4.5, ...at(0, 0.32), cap), bx(160.4, 203, P, P + 0.6, ...at(0, 0.24), cap));
      for (const u of [170, 181, 192]) slatBench(root, u, P, v + s * 0.95, 7, s > 0 ? 0 : Math.PI, false);
      ctx.solid(166, 196, Math.min(v, v + s * 1.5), Math.max(v, v + s * 1.5), P, P + 1.6);
      for (const u of [176, 188]) ctx.seats.push({ x: u, y: P + 1.56, z: v + s * 0.95, ry: s > 0 ? 0 : Math.PI, bather: true });
    }
    root.add(bx(202.86, 203, P, P + 4.2, -133, -97, dado), bx(202.68, 203, P + 4.2, P + 4.5, -133, -97, cap), bx(202.76, 203, P, P + 0.6, -133, -97, cap));
    let last: [number, number] | null = null;
    for (let i = 0; i <= 26; i++) {
      const a = Math.PI + 0.3 + (i / 26) * (Math.PI * 2 - 0.6), p: [number, number] = [x + Math.cos(a) * (rx + 0.35), z + Math.sin(a) * (rz + 0.35)];
      if (i % 2 === 0) { root.add(cyl(0.09, 0.09, 2.7, brass, p[0], P + 0.7, p[1], 8)); const k = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 7), brass); k.position.set(p[0], P + 3.4, p[1]); root.add(k); }
      if (last) for (const h of [2.1, 3.4]) root.add(bar([last[0], P + h, last[1]], [p[0], P + h, p[1]], 0.075, brass));
      last = p;
    }
  }

  // --- Slides ---------------------------------------------------------------------------
  for (const s of SLIDES) buildSlide(ctx, s);

  // --- Swinging rings, trapezes: hung from the trusses over the great tank -------------------
  const ringGeo = new THREE.TorusGeometry(0.42, 0.07, 6, 14);
  const iron = mat('#3c3a38', { metalness: 0.5, roughness: 0.5 });
  const hang = (x: number, z: number, y: number, top: number, w: number) => {
    const g = new THREE.Group();
    g.position.set(x, top, z);
    g.userData.dynamic = true;
    const pick = (o: THREE.Object3D) => { o.userData.noPick = true; (o as THREE.Mesh).castShadow = false; g.add(o); };
    if (w) {
      for (const s of [-w, w]) pick(cyl(0.05, 0.05, top - y, rope, s, y - top, 0, 5));
      pick(bx(-w - 0.3, w + 0.3, y - top - 0.1, y - top + 0.1, -0.1, 0.1, wood));
    } else {
      pick(cyl(0.05, 0.05, top - y, rope, 0, y - top, 0, 5));
      const r = new THREE.Mesh(ringGeo, iron);
      r.position.y = y - top - 0.42;
      pick(r);
    }
    root.add(g);
    const ph = x * 0.7 + z * 1.3, amp = w ? 0.1 : 0.05;
    ctx.animate((_dt, t) => { g.rotation.x = Math.sin(t * 0.9 + ph) * amp; });
  };
  for (const n of [8, 9, 10]) for (let i = 0; i < 10; i++) hang(12 + i * 6.2, bayZ(n), 9.5, 46.6, 0);
  for (const [x, n] of [[100, 5], [118, 5], [109, 4]] as const) hang(x, bayZ(n), 13, 46.6, 1.3);

  // --- Spring-boards and the high dive ---------------------------------------------------
  const board = (x: number, z: number, dx: number, dz: number, y: number) => {
    const px = -dz, pz = dx;
    root.add(beam([x - dx * 3, y, z - dz * 3], [x + dx * 8, y + 0.35, z + dz * 8], 1.6, 0.22, wood));
    for (const s of [-0.6, 0.6]) root.add(beam([x + px * s, P, z + pz * s], [x + px * s, y, z + pz * s], 0.35, 0.35, wood));
  };
  board(3.4, -130, 1, 0, 7); board(3.4, -205, 1, 0, 7); board(3.4, -280, 1, 0, 7);
  board(74, -167, -1, 0, 5.9); board(86, GREAT.outline[7][1], 0, 1, 5.9); board(56, -79.6, 0, -1, 7);
  board(48, N + 14.5, 0, 1, 7);
  // the diving tower at the north end of the long arm: two stages above the gallery, after the tinted print
  {
    const x = 34, z = N + 8, h = 38;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) root.add(beam([x + sx * 3.2, P - 0.5, z + sz * 2.8], [x + sx * 2.4, h, z + sz * 2.2], 0.5, 0.5, wood));
    for (let y = 12; y < h - 3; y += 7) for (const sz of [-1, 1]) { root.add(beam([x - 3, y, z + sz * 2.6], [x + 3, y, z + sz * 2.6], 0.3, 0.4, wood), beam([x - 3, y, z + sz * 2.6], [x + 2.7, y + 6.6, z + sz * 2.4], 0.25, 0.3, wood)); }
    for (const y of [24, 34]) {
      root.add(bx(x - 3.4, x + 3.4, y - 0.4, y, z - 3, z + 3.4, deck), beam([x, y, z + 1], [x, y + 0.35, z + 12.5], 1.7, 0.25, mat('#b98d58')));
      for (const sx of [-3.2, 3.2]) root.add(beam([x + sx, y + 3, z - 3], [x + sx, y + 3, z + 3.2], 0.2, 0.25, wood), bx(x + sx - 0.15, x + sx + 0.15, y, y + 3, z + 2.9, z + 3.2, wood));
    }
    for (const o of [-0.8, 0.8]) root.add(beam([x + o, P, z - 4.4], [x + o, h - 1, z - 3], 0.22, 0.4, wood));
    for (let y = P + 1; y < h - 2; y += 1.05) root.add(bx(x - 0.8, x + 0.8, y - 0.07, y + 0.07, z - 4.4 + (y - P) * 0.043, z - 4.25 + (y - P) * 0.043, wood));
    ctx.solid(x - 3.4, x + 3.4, z - 4.6, z + 3, P, h);
  }

  // --- Rafts --------------------------------------------------------------------------
  for (const [x, z, a] of [[30, -120, 0.2], [112, -136, -0.3], [36, -236, 0.1], [56, -186, 0.5]] as const) {
    const g = new THREE.Group();
    g.userData.dynamic = true;
    g.position.set(x, GREAT.water, z);
    for (let i = -3; i <= 3; i++) { const p = bx(-6, 6, 0.25, 0.5, i * 1.15 - 0.52, i * 1.15 + 0.52, mat('#c1a070')); g.add(p); }
    for (const k of [-4.6, 4.6]) g.add(bx(k - 0.7, k + 0.7, -0.9, 0.25, -4, 4, wood));
    root.add(g);
    ctx.animate((_dt, t) => {
      g.position.y = GREAT.water + Math.sin(t * 0.8 + x) * 0.07;
      g.rotation.set(Math.sin(t * 0.7 + z) * 0.012, a + Math.sin(t * 0.13 + x) * 0.08, Math.sin(t * 0.9 + x) * 0.012);
    });
    ctx.solid(x - 5, x + 5, z - 4, z + 4, -9, 1);
  }

  // --- Depth boards on the columns that stand in the water -----------------------------------
  for (let n = 3; n < 7; n++) {
    const z = bayZ(n) , d = Math.round(depthAt(GREAT, 0, z));
    for (const s of [-1, 1]) {
      const b = sign([String(d), 'FEET'], 1.7, 2, { bg: '#efe8d4', fg: '#1f2a2a', size: 0.9 });
      b.position.set(HALL.cols[0] + s * 1.02, 5.4, z);
      b.rotation.y = (s * Math.PI) / 2;
      root.add(b);
    }
  }

  // --- Bathers sitting on the edges with their feet over the water ------------------------------
  {
    const r = rng(12);
    for (const t of TANKS) t.outline.forEach(([ax, az], i) => {
      const [bx1, bz] = t.outline[(i + 1) % t.outline.length], len = Math.hypot(bx1 - ax, bz - az);
      for (let d = 6; d < len - 6; d += 3) {
        if (r() > (t.id === 'great-tank' ? 0.09 : 0.13)) continue;
        const x = ax + ((bx1 - ax) * d) / len, z = az + ((bz - az) * d) / len;
        // which side is the water?
        const nx = (bz - az) / len, nz = -(bx1 - ax) / len, s = inside(t.outline, x + nx, z + nz) ? 1 : -1;
        if (onDeck(x + nx * s * 2, z + nz * s * 2) || underSlide(x, z)) continue;
        ctx.seats.push({ x: x - nx * s * 0.2, y: P + 0.12, z: z - nz * s * 0.2, ry: Math.atan2(nx * s, nz * s), bather: true });
      }
    });
  }
  return { great: waters[0], still: waters.slice(1) };
}
