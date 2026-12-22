import * as THREE from 'three';
import { bayZ, GREAT, HALL, LEVEL, PLUNGE, STAIR, TANKS, type Tank } from '../siteplan';
import { beam, bx, C, cyl, mat, planks, Skin, slab, type BuildCtx } from '../kit';
import { inside } from '../floors';
import { flight, rng, sign } from './common';
import { eye, registerRide } from '../rides';

// The seven pools and everything in and over them: walks, steps, slides, rafts,
// swinging rings, trapezes and spring-boards.

const P = LEVEL.platform;
/** Treading water: how far below the surface a swimmer's "feet" are, so the eyes stay just clear. */
const TREAD = 4.7;

/** Depth of a tank at (x, z), below its water. */
export function depthAt(t: Tank, _x: number, z: number) {
  if (t.id === 'great-tank') {
    // shallow at the north end of the long leg, deepest under the slides, rising to the south steps
    const u = z < -230 ? (z + 485) / 255 : 1 + (z + 230) / 154 * -0.55;
    return THREE.MathUtils.lerp(t.shallow, t.deep, THREE.MathUtils.clamp(u, 0, 1));
  }
  const zs = t.outline.map((p) => p[1]);
  const n = Math.min(...zs), s = Math.max(...zs);
  return THREE.MathUtils.lerp(t.shallow, t.deep, (z - n) / (s - n));
}

/** Decks laid over part of tanks 2 and 3. */
const DECKS = [
  { x0: 112, x1: 149, z0: -342.5, z1: -316.5 },
  { x0: 124, x1: 149, z0: -372.5, z1: -346.5 },
];
const onDeck = (x: number, z: number) => DECKS.some((d) => x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1);

/** The seven slides: foot of the ladder, the top, the way down. Lengths and places read from photographs. */
export interface Slide {
  id: string; name: string; tall: boolean;
  /** Where the slide starts, and the horizontal way it goes. */
  x: number; z: number; y: number; dx: number; dz: number; len: number; water: number;
  /** The steps up: axis, from, to, and cross extents. */
  up: { axis: 'x' | 'z'; from: number; to: number; c0: number; c1: number };
}
export const SLIDES: Slide[] = [
  { id: 'slide-tall', name: 'The Tall Slide', tall: true, x: 131, z: -314, y: 27, dx: 0, dz: 1, len: 38, water: GREAT.water, up: { axis: 'z', from: -341, to: -319, c0: 129, c1: 133 } },
  { id: 'slide-mid', name: 'The Middle Slide', tall: true, x: 96, z: -312, y: 17, dx: 0, dz: 1, len: 24, water: GREAT.water, up: { axis: 'x', from: 111, to: 98.5, c0: -316.3, c1: -313.3 } },
  { id: 'slide-north', name: 'The North Slide', tall: true, x: 38, z: -485.5, y: 24, dx: 0, dz: 1, len: 33, water: GREAT.water, up: { axis: 'x', from: 14, to: 35.5, c0: -490, c1: -486.5 } },
  { id: 'slide-east', name: 'The East Slide', tall: false, x: 150, z: -250, y: 17, dx: -1, dz: 0, len: 24, water: GREAT.water, up: { axis: 'z', from: -266, to: -252.5, c0: 151, c1: 153.8 } },
  { id: 'slide-6', name: 'The Slide at Tank 6', tall: false, x: 100, z: -482.6, y: 14, dx: 0, dz: 1, len: 17, water: 4.1, up: { axis: 'x', from: 114, to: 102.5, c0: -486.8, c1: -483.8 } },
  { id: 'slide-5', name: 'The Slide at Tank 5', tall: false, x: 149, z: -420.5, y: 13, dx: -1, dz: 0, len: 15, water: 4.1, up: { axis: 'z', from: -433, to: -423, c0: 151, c1: 153.8 } },
  { id: 'slide-4', name: 'The Slide at Tank 4', tall: false, x: 149, z: -390, y: 13, dx: -1, dz: 0, len: 15, water: 4.1, up: { axis: 'z', from: -377.5, to: -387.5, c0: 151, c1: 153.8 } },
];

/** Height of the slide bed a fraction t of the way along: a level start, a straight run, a kick-out over the water. */
function slideY(s: Slide, t: number) {
  const end = s.water + 1.1;
  const f = t < 0.08 ? t * 0.35 : t > 0.82 ? 1 - ((1 - t) ** 2) * 1.55 : 0.028 + ((t - 0.08) / 0.74) * 0.922;
  return s.y + (end - s.y) * Math.min(1, f);
}

function buildSlide(ctx: BuildCtx, s: Slide) {
  const { root } = ctx;
  const wood = mat('#b98d58'), bed = mat('#d3b27c', { roughness: 0.45 }), post = mat(C.truss);
  const N = 16, w = s.tall ? 1.7 : 1.35;
  const px = -s.dz, pz = s.dx; // across
  const at = (t: number, off: number, up: number): [number, number, number] =>
    [s.x + s.dx * s.len * t + px * off, slideY(s, t) + up, s.z + s.dz * s.len * t + pz * off];
  const skin = new Skin();
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N;
    skin.quad(at(a, -w, 0), at(b, -w, 0), at(b, w, 0), at(a, w, 0));
    for (const o of [-w, w]) root.add(beam(at(a, o, 0.55), at(b, o, 0.55), 0.2, 1.3, wood));
  }
  root.add(skin.mesh(mat('#d3b27c', { roughness: 0.45, side: THREE.DoubleSide })));
  // trestles
  for (let t = 0.12; t < 0.86; t += s.tall ? 0.18 : 0.3) {
    const y = slideY(s, t);
    for (const o of [-w - 0.3, w + 0.3]) root.add(beam(at(t, o, 0), [at(t, o * 1.25, 0)[0], -6, at(t, o * 1.25, 0)[2]], 0.5, 0.5, post));
    root.add(beam([at(t, -w - 0.4, 0)[0], y - 0.4, at(t, -w - 0.4, 0)[2]], [at(t, w + 0.4, 0)[0], y - 0.4, at(t, w + 0.4, 0)[2]], 0.4, 0.5, post));
    if (y > 9) root.add(beam([at(t, -w - 0.7, 0)[0], y * 0.45, at(t, -w - 0.7, 0)[2]], [at(t, w + 0.7, 0)[0], y - 1.5, at(t, w + 0.7, 0)[2]], 0.3, 0.3, post));
  }
  // steps up and the platform at the top
  const u = s.up;
  flight(ctx, u.axis, u.from, u.to, u.c0, u.c1, P, s.y, { tread: wood });
  const far = u.axis === 'x' ? s.x - Math.sign(u.from - u.to) * 2.4 : s.z - Math.sign(u.from - u.to) * 0;
  const [tx0, tx1, tz0, tz1] = u.axis === 'x'
    ? [Math.min(u.to, far), Math.max(u.to, far), u.c0, s.z + 0.2]
    : s.dz ? [u.c0, u.c1, u.to, s.z + 0.2] : [s.x - 0.2, u.c1, s.z - 2.5, s.z + 2.5];
  root.add(bx(tx0, tx1, s.y - 0.5, s.y, tz0, tz1, wood));
  ctx.floors.rect(tx0, tx1, tz0, tz1, s.y);
  for (const x of [tx0 + 0.3, tx1 - 0.3]) for (const z of [tz0 + 0.3, tz1 - 0.3]) root.add(bx(x - 0.3, x + 0.3, P - 1, s.y + 3.4, z - 0.3, z + 0.3, post));
  const rail = (x0: number, z0: number, x1: number, z1: number, h: number) => root.add(beam([x0, s.y + h, z0], [x1, s.y + h, z1], 0.3, 0.3, post));
  for (const h of [1.8, 3.3]) {
    if (u.axis === 'x') { rail(tx0, tz0, tx1, tz0, h); rail(far, tz0, far, tz1, h); }
    else if (s.dz) { rail(tx0, tz0, tx0, tz1, h); rail(tx1, tz0, tx1, tz1, h); }
    else { rail(tx1, tz0, tx1, tz1, h); const z = Math.abs(u.to - tz0) < 1 ? tz1 : tz0; rail(tx0, z, tx1, z, h); }
  }
  // stair rails and a mid brace
  for (const c of [u.c0, u.c1]) {
    const a: [number, number, number] = u.axis === 'x' ? [u.from, P + 3, c] : [c, P + 3, u.from];
    const b: [number, number, number] = u.axis === 'x' ? [u.to, s.y + 3, c] : [c, s.y + 3, u.to];
    root.add(beam(a, b, 0.2, 0.25, post));
    for (const f of [0.25, 0.6]) {
      const v = u.from + (u.to - u.from) * f, y = P + (s.y - P) * f;
      root.add(u.axis === 'x' ? bx(v - 0.2, v + 0.2, P - 0.5, y + 3, c - 0.2, c + 0.2, post) : bx(c - 0.2, c + 0.2, P - 0.5, y + 3, v - 0.2, v + 0.2, post));
    }
  }

  // --- The bathers who use it, and the visitor's turn ---------------------------------
  const rider = slidingBather(s.tall ? '#1c2230' : '#2b2022');
  root.add(rider);
  const seat = eye(rider, 0, 2.3, 0.1, Math.PI);
  const splash = splashMesh();
  root.add(splash);
  const run = s.tall ? 2.6 : 1.7, idle = 7 + (s.x % 5);
  let clock = (s.x * 0.37) % idle, mine = false, done = false, splashT = 9;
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
    const y = u01 < 1 ? slideY(s, t) + 0.25 : THREE.MathUtils.lerp(slideY(s, 1), s.water - 1.6, Math.min(1, past * 2.2));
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
  const stand = u.axis === 'x'
    ? { x: (tx0 + tx1) / 2, y: s.y, z: (tz0 + tz1) / 2 - 0.6 }
    : s.dz ? { x: (tx0 + tx1) / 2, y: s.y, z: tz0 + 1.6 } : { x: (tx0 + tx1) / 2 + 0.6, y: s.y, z: s.z };
  const yaw = Math.atan2(-s.dx, -s.dz);
  registerRide({
    id: s.id, name: s.name,
    note: s.tall ? `A wooden toboggan slide from ${Math.round(s.y - P)} ft above the walk into the tank below.` : 'One of the smaller toboggan slides, into a heated tank.',
    board: [{ ...stand, r: 4.5 }],
    stand: { ...stand, yaw },
    exit: { x: s.x + s.dx * (s.len + 6), y: Math.max(s.water - depthAt(tankAt(s), 0, s.z + s.dz * s.len), s.water - TREAD), z: s.z + s.dz * (s.len + 6), yaw },
    begin() { clock = 0; mine = true; done = false; rider.visible = false; },
    seat() { if (done) { mine = false; done = false; return null; } return seat; },
    end() { mine = false; done = false; },
  });
}
const tankAt = (s: Slide) => TANKS.find((t) => inside(t.outline, s.x + s.dx * (s.len + 2), s.z + s.dz * (s.len + 2))) ?? GREAT;

/** A bather sitting back with the legs out in front, facing local +z. */
function slidingBather(suit: string) {
  const g = new THREE.Group();
  g.userData.dynamic = true;
  g.userData.noPick = true;
  const cloth = mat(suit), skin = mat('#d3a583');
  const part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.x = rx;
    o.castShadow = true;
    o.userData.noPick = true;
    g.add(o);
  };
  part(new THREE.CapsuleGeometry(0.5, 1.2, 4, 10), cloth, 0, 1.05, -0.35, -0.45);
  for (const s of [-1, 1]) {
    part(new THREE.CapsuleGeometry(0.22, 1.1, 3, 8), cloth, s * 0.26, 0.3, 0.75, Math.PI / 2);
    part(new THREE.CapsuleGeometry(0.16, 1.2, 3, 8), skin, s * 0.24, 0.26, 2.05, Math.PI / 2);
    part(new THREE.CapsuleGeometry(0.13, 1.5, 3, 8), skin, s * 0.62, 1.75, 0.1, 0.9);
  }
  part(new THREE.SphereGeometry(0.4, 12, 9), skin, 0, 2.3, -0.75);
  part(new THREE.SphereGeometry(0.42, 12, 7, 0, Math.PI * 2, 0, 1.6), mat('#2f2018'), 0, 2.38, -0.82);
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
  const lining = mat(C.tank, { side: THREE.DoubleSide, roughness: 0.7 });
  const deck = planks(), stone = mat(C.concrete), wood = mat(C.truss), rope = mat('#8a7a5c');

  // --- Bathers' walks at the 5 ft level, round and between the tanks -----------------------
  const holes = TANKS.map((t) => t.outline);
  root.add(slab([[0, -72], [154, -72], [154, -HALL.d], [0, -HALL.d]], P, 0.9, deck, holes));
  floors.fn(0, 154, -HALL.d, -72, (x, z) => (TANKS.some((t) => inside(t.outline, x, z)) && !onDeck(x, z) ? null : P));
  for (const d of DECKS) {
    root.add(bx(d.x0, d.x1, P - 0.7, P, d.z0, d.z1, deck));
    for (let x = d.x0 + 1; x < d.x1; x += 9) root.add(bx(x - 0.4, x + 0.4, -3, P - 0.7, d.z0 + 0.5, d.z0 + 1.3, wood));
  }

  // --- Tank linings, copings and floors ------------------------------------------------
  const waters: THREE.Mesh[] = [];
  const waterMat = new THREE.MeshStandardMaterial({ color: '#4f8c8f' });
  for (const t of TANKS) {
    const n = t.outline.length;
    const wall = new Skin(), floor = new Skin();
    for (let i = 0; i < n; i++) {
      const [ax, az] = t.outline[i], [bx1, bz] = t.outline[(i + 1) % n];
      const len = Math.hypot(bx1 - ax, bz - az), k = Math.ceil(len / 24);
      for (let j = 0; j < k; j++) {
        const f0 = j / k, f1 = (j + 1) / k;
        const p0 = [ax + (bx1 - ax) * f0, az + (bz - az) * f0], p1 = [ax + (bx1 - ax) * f1, az + (bz - az) * f1];
        const y0 = t.water - depthAt(t, p0[0], p0[1]), y1 = t.water - depthAt(t, p1[0], p1[1]);
        wall.quad([p0[0], y0 - 0.3, p0[1]], [p1[0], y1 - 0.3, p1[1]], [p1[0], P - 0.1, p1[1]], [p0[0], P - 0.1, p0[1]]);
      }
      // a stone kerb just inside the edge, flush with the walk
      root.add(beam([ax, P - 0.35, az], [bx1, P - 0.35, bz], 1.1, 0.8, stone));
    }
    // the bottom, in strips from north to south so it can slope
    const zs = t.outline.map((p) => p[1]), xs = t.outline.map((p) => p[0]);
    const z0 = Math.min(...zs), z1 = Math.max(...zs), rows = Math.ceil((z1 - z0) / 12);
    for (let j = 0; j < rows; j++) {
      const a = z0 + ((z1 - z0) * j) / rows, b = z0 + ((z1 - z0) * (j + 1)) / rows;
      const wide = t.id !== 'great-tank' || (a + b) / 2 > -311.5;
      const x0 = Math.min(...xs), x1 = wide ? Math.max(...xs) : 74;
      const ya = t.water - depthAt(t, 0, a), yb = t.water - depthAt(t, 0, b);
      floor.quad([x0, ya, a], [x0, yb, b], [x1, yb, b], [x1, ya, a]);
    }
    root.add(wall.mesh(lining), floor.mesh(lining));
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
  // the broad steps from the fresh-water plunge
  into('x', 150, -1, STAIR.z - 6, STAIR.z + 6, GREAT.water, 15);
  // pairs of stairs from the walks on the south and west sides of the small tanks
  into('z', -311.5, 1, 78, 84, GREAT.water, 14);
  into('z', -311.5, 1, 112, 118, GREAT.water, 14);
  into('x', 74, -1, -368, -362, GREAT.water, 14);
  into('x', 74, -1, -443, -437, GREAT.water, 14);
  into('z', -485, 1, 8, 14, GREAT.water, 12);
  for (const t of TANKS.slice(1)) {
    const zs = t.outline.map((p) => p[1]);
    const z = (Math.min(...zs) + Math.max(...zs)) / 2;
    into('x', 80, 1, z - 2.5, z + 2.5, t.water, 8);
  }
  // handrails beside the broad steps
  for (const z of [STAIR.z - 6.2, STAIR.z + 6.2]) {
    root.add(beam([150, P + 3, z], [137, -1.2, z], 0.25, 0.25, mat(C.iron)));
    for (const [x, y] of [[149.5, P], [143, 0.6]] as const) root.add(bx(x - 0.12, x + 0.12, y - 2, y + 2.8, z - 0.12, z + 0.12, mat(C.iron)));
  }

  // --- The fresh-water plunge under the stairs ----------------------------------------------
  {
    const { x, z, rx, rz, water, depth } = PLUNGE;
    const oval: [number, number][] = Array.from({ length: 40 }, (_, i) => [x + Math.cos((i / 40) * Math.PI * 2) * rx, z + Math.sin((i / 40) * Math.PI * 2) * rz]);
    root.add(slab([[154, -97], [203, -97], [203, -133], [154, -133]], P, 0.9, mat('#d8d2c2', { surface: 'paving' }), [oval]));
    const wall = new Skin();
    oval.forEach((a, i) => {
      const b = oval[(i + 1) % oval.length];
      wall.quad([a[0], water - depth - 0.2, a[1]], [b[0], water - depth - 0.2, b[1]], [b[0], P, b[1]], [a[0], P, a[1]]);
      root.add(beam([a[0], P + 0.35, a[1]], [b[0], P + 0.35, b[1]], 1.2, 0.8, stone));
    });
    root.add(wall.mesh(lining));
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(1, 40), lining);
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
    floors.fn(154, 203, -133, -97, (px, pz) => (isIn(px, pz) ? Math.max(water - depth, water - TREAD) : P));
    into('x', x - rx + 0.5, 1, z - 2.5, z + 2.5, water, 7);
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
  for (const [x, n] of [[100, 9], [118, 9], [109, 10]] as const) hang(x, bayZ(n), 13, 46.6, 1.3);

  // --- Spring-boards and the high dive ---------------------------------------------------
  const board = (x: number, z: number, dx: number, dz: number, y: number) => {
    const px = -dz, pz = dx;
    root.add(beam([x - dx * 3, y, z - dz * 3], [x + dx * 8, y + 0.35, z + dz * 8], 1.6, 0.22, wood));
    for (const s of [-0.6, 0.6]) root.add(beam([x + px * s, P, z + pz * s], [x + px * s, y, z + pz * s], 0.35, 0.35, wood));
  };
  board(3.4, -180, 1, 0, 7); board(3.4, -290, 1, 0, 7); board(3.4, -400, 1, 0, 7);
  board(40, -76, 0, -1, 7); board(70, -76, 0, -1, 7); board(150, -200, -1, 0, 7);
  board(60, -485, 0, 1, 7);
  // high dive on the south walk: a braced frame with a ladder
  {
    const x = 96, z = -74.4, y = 22;
    for (const sx of [-1.6, 1.6]) for (const sz of [-1.2, 1.2]) root.add(beam([x + sx * 1.3, P, z + sz], [x + sx, y, z + sz], 0.4, 0.4, wood));
    for (let h = P + 1.2; h < y; h += 1.2) root.add(bx(x - 1.9, x + 1.9, h - 0.08, h + 0.08, z + 1.1, z + 1.3, wood));
    root.add(bx(x - 1.9, x + 1.9, y - 0.3, y, z - 7, z + 1.6, wood));
  }

  // --- Rafts --------------------------------------------------------------------------
  for (const [x, z, a] of [[30, -150, 0.2], [112, -178, -0.3], [36, -352, 0.1], [58, -252, 0.5]] as const) {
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
  for (let n = 4; n < 12; n++) {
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
        if (onDeck(x + nx * s * 2, z + nz * s * 2)) continue;
        ctx.seats.push({ x: x - nx * s * 0.2, y: P + 0.12, z: z - nz * s * 0.2, ry: Math.atan2(nx * s, nz * s), bather: true });
      }
    });
  }
  return { great: waters[0], still: waters.slice(1) };
}
