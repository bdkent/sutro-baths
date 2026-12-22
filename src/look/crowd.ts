import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { inside } from '../floors';
import type { Collider, World } from '../world';
import { groundAt } from '../models/terrain';
import { DEPOT, depotAt, GALLERY, HALL, LEVEL, MUSEUM, PAVILION, PLUNGE, SEA_WATER, STAIR, TANKS } from '../siteplan';
import { addInsideLight } from './inside';
import type { Quality } from './quality';

// Summer 1896: bathers in the black wool suits the Baths hired out, in the
// tanks and on the walks round them, and spectators in street clothes on the
// promenade, the benches and the stairs (men in dark or light suits under straw
// boaters and derbies, women in shirtwaists, long skirts and broad hats,
// children in sailor suits). Each costume is three instanced meshes: the full
// figure for people near the viewer, a coarse one (a fifth of the triangles, no
// ears or hat flowers) further off, and a rough one (a twentieth) in the
// distance; people beyond FAR are not drawn at all. Legs and arms swing in the
// vertex shader.

/** Distances (ft) at which people switch to the coarse and rough figures, and beyond which they are not drawn. */
const NEAR = 75, MID = 240, FAR = 900;
/** Detail level the shape helpers below build: 0 full, 1 coarse, 2 rough. */
let LOW = 0;
const seg = (n: number, min: number) => (LOW ? Math.max(LOW > 1 ? 3 : min, Math.round(n / (LOW > 1 ? 6 : 4))) : n);

const SKIN = '#d9b08c';
const TINT = 'tint';
type Col = string | typeof TINT;

interface Part {
  geo: THREE.BufferGeometry;
  color: Col;
  /** Swing amplitude (radians, signed) and pivot height. */
  swing?: [number, number];
}

function part(geo: THREE.BufferGeometry, color: Col, x: number, y: number, z: number, swing?: [number, number]): Part {
  geo.translate(x, y, z);
  return { geo, color, swing };
}

function build(parts: Part[]) {
  if (LOW) {
    // Drop the little things (ears, tie, flowers) nobody sees from a distance.
    parts = parts.filter((p) => {
      p.geo.computeBoundingSphere();
      return p.geo.boundingSphere!.radius > (LOW > 1 ? 0.3 : 0.2);
    });
  }
  const geos = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const tint = new Float32Array(n);
    const swing = new Float32Array(n * 2);
    const c = new THREE.Color(p.color === TINT ? '#ffffff' : p.color);
    for (let i = 0; i < n; i++) {
      col.set([c.r, c.g, c.b], i * 3);
      tint[i] = p.color === TINT ? 1 : 0;
      swing[i * 2] = p.swing?.[0] ?? 0;
      swing[i * 2 + 1] = p.swing?.[1] ?? 0;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(tint, 1));
    g.setAttribute('aSwing', new THREE.BufferAttribute(swing, 2));
    return g;
  });
  return mergeGeometries(geos)!;
}

const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const Cyl = (rt: number, rb: number, h: number, s = 8) => new THREE.CylinderGeometry(rt, rb, h, seg(s, 4));
const Sph = (r: number, ws = 10, hs = 7) => new THREE.SphereGeometry(r, seg(ws, 4), Math.max(2, seg(hs, 3) - (LOW > 1 ? 1 : 0)));
/** Ellipsoid. */
const Ell = (rx: number, ry: number, rz: number, ws = 10, hs = 7) => new THREE.SphereGeometry(1, seg(ws, 4), Math.max(2, seg(hs, 3) - (LOW > 1 ? 1 : 0))).scale(rx, ry, rz);
/** Body of revolution from [radius, height] pairs, bottom to top; squashed front-to-back by `depth`. */
function lathe(profile: [number, number][], segs = 12, depth = 1, forward = 0) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg(segs, 5));
  g.scale(1, 1, depth);
  if (forward) {
    // Lean the upper part forward (the curve of a corset, a man's chest).
    const p = g.attributes.position;
    const y0 = profile[0][1], y1 = profile[profile.length - 1][1];
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) - y0) / (y1 - y0);
      p.setZ(i, p.getZ(i) + Math.sin(t * Math.PI) * forward);
    }
    g.computeVertexNormals();
  }
  return g;
}
/** A limb: a tapered tube with rounded ends, from `top` down by `len`. */
function limb(r0: number, r1: number, len: number) {
  const g = new THREE.CapsuleGeometry((r0 + r1) / 2, len - (r0 + r1), LOW ? 1 : 3, seg(8, 4));
  // Taper toward the far end.
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i) / len; // 0 at top, 1 at bottom
    const k = (r0 + (r1 - r0) * Math.min(1, Math.max(0, t))) / ((r0 + r1) / 2);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  g.translate(0, -len / 2, 0);
  return g;
}
const HAIR = ['#2a1c14', '#4a3222', '#6b4a2e', '#1c1612', '#8a6a48'];

function man(hat: 'boater' | 'derby', hatColor: string, hair = HAIR[0], seated = false) {
  const hip = 2.85, sh = 4.8;
  const legs: Part[] = seated
    ? [-0.25, 0.25].flatMap((x) => [
      // Thighs forward along the seat, shins straight down, feet flat.
      part(limb(0.26, 0.21, 1.85).rotateX(-Math.PI / 2), TINT, x, hip - 0.05, -0.05),
      part(limb(0.21, 0.17, 2.45), TINT, x, hip - 0.1, 1.62),
      part(Ell(0.2, 0.13, 0.4, 8, 5), '#17130f', x, 0.35, 1.8),
    ])
    : [
      // Trousers and shoes.
      part(limb(0.25, 0.18, 2.85), TINT, -0.25, hip, 0, [0.45, hip]),
      part(limb(0.25, 0.18, 2.85), TINT, 0.25, hip, 0, [-0.45, hip]),
      part(Ell(0.2, 0.13, 0.4, 8, 5), '#17130f', -0.25, 0.1, 0.12, [0.45, hip]),
      part(Ell(0.2, 0.13, 0.4, 8, 5), '#17130f', 0.25, 0.1, 0.12, [-0.45, hip]),
    ];
  const parts: Part[] = [
    ...legs,
    // Sack coat: skirts over the hips, nipped waist, full chest, sloping shoulders.
    part(lathe([[0.6, 2.35], [0.6, 2.8], [0.56, 3.3], [0.64, 4.0], [0.66, 4.45], [0.5, 4.85], [0.22, 5.0]], 14, 0.66, 0.06), TINT, 0, 0, 0),
    // Shirt front, collar and tie in the V of the lapels.
    part(B(0.3, 0.5, 0.05), '#f2efe8', 0, 4.68, 0.4),
    part(Cyl(0.2, 0.21, 0.2, 10), '#f2efe8', 0, 5.0, 0.02),
    part(B(0.09, 0.36, 0.04), '#3a2a30', 0, 4.66, 0.43),
    // Arms with hands.
    part(Sph(0.19, 8, 6), TINT, -0.52, 4.7, 0, [-0.35, sh]),
    part(Sph(0.19, 8, 6), TINT, 0.52, 4.7, 0, [0.35, sh]),
    part(limb(0.18, 0.14, 2.0).rotateZ(-0.06), TINT, -0.6, 4.75, 0, [-0.35, sh]),
    part(limb(0.18, 0.14, 2.0).rotateZ(0.06), TINT, 0.6, 4.75, 0, [0.35, sh]),
    part(Ell(0.1, 0.19, 0.14, 6, 5), SKIN, -0.7, 2.7, 0.02, [-0.35, sh]),
    part(Ell(0.1, 0.19, 0.14, 6, 5), SKIN, 0.7, 2.7, 0.02, [0.35, sh]),
    // Neck, head, ears, hair at the back and sides under the hat.
    part(Cyl(0.15, 0.17, 0.3, 8), SKIN, 0, 5.12, 0),
    part(Ell(0.34, 0.43, 0.39, 12, 9), SKIN, 0, 5.52, 0.02),
    part(Ell(0.06, 0.11, 0.05, 5, 4), SKIN, -0.34, 5.5, -0.02),
    part(Ell(0.06, 0.11, 0.05, 5, 4), SKIN, 0.34, 5.5, -0.02),
    part(Ell(0.355, 0.3, 0.38, 10, 6).translate(0, 0, -0.06), hair, 0, 5.62, 0),
  ];
  if (hat === 'boater') {
    parts.push(part(Cyl(0.68, 0.68, 0.05, 18), hatColor, 0, 5.82, 0.02));
    parts.push(part(Cyl(0.4, 0.41, 0.3, 16), hatColor, 0, 5.98, 0.02));
    parts.push(part(Cyl(0.413, 0.413, 0.11, 16), '#1c1c22', 0, 5.89, 0.02));
  } else {
    // Derby: curled brim, domed crown.
    parts.push(part(lathe([[0.4, 0.0], [0.56, 0.0], [0.6, 0.06], [0.56, 0.03], [0.4, 0.02]], 18), hatColor, 0, 5.8, 0.02));
    parts.push(part(lathe([[0.4, 0], [0.41, 0.2], [0.36, 0.36], [0.2, 0.45], [0.0, 0.47]], 16), hatColor, 0, 5.8, 0.02));
  }
  return build(parts);
}

function woman(hatColor: string, trim: string, parasol: boolean, hair = HAIR[1], seated = false) {
  const sh = 4.4;
  const skirt: Part[] = seated
    ? [
      // Seated: the skirt over the lap, then falling from the knees to the floor.
      part(Ell(0.62, 0.42, 1.08, 14, 8), TINT, 0, 3.0, 0.5),
      part(lathe([[0.0, 0.3], [0.86, 0.3], [0.8, 0.6], [0.66, 2.0], [0.6, 2.95], [0.0, 3.0]], 16, 0.62), TINT, 0, 0, 1.2),
      part(Ell(0.14, 0.1, 0.3, 6, 4), '#1a1512', -0.22, 0.32, 1.8),
      part(Ell(0.14, 0.1, 0.3, 6, 4), '#1a1512', 0.22, 0.32, 1.8),
    ]
    : [
      // Gored walking skirt, flared at the hem and sweeping the ground.
      part(lathe([[0.0, 0.02], [1.08, 0.02], [1.05, 0.25], [0.86, 1.2], [0.62, 2.4], [0.44, 3.2], [0.0, 3.21]], 18, 0.92), TINT, 0, 0, 0),
    ];
  const parts: Part[] = [
    ...skirt,
    part(Cyl(0.45, 0.45, 0.16, 12).scale(1, 1, 0.8), '#2a2420', 0, 3.22, 0),
    // Shirtwaist: the full front of the nineties, small waist, narrow shoulders.
    part(lathe([[0.44, 3.2], [0.5, 3.55], [0.6, 3.95], [0.55, 4.25], [0.42, 4.45], [0.16, 4.62]], 14, 0.72, 0.16), '#f3f0e8', 0, 0, 0),
    part(Cyl(0.15, 0.16, 0.24, 10), '#f3f0e8', 0, 4.66, 0.02),
    // Leg-of-mutton sleeves.
    part(Ell(0.24, 0.42, 0.24, 8, 6), '#f3f0e8', -0.55, 4.05, 0, [0.25, sh]),
    part(limb(0.15, 0.12, 1.25), '#f3f0e8', -0.6, 3.8, 0, [0.25, sh]),
    part(Ell(0.09, 0.17, 0.13, 6, 5), SKIN, -0.62, 2.57, 0.02, [0.25, sh]),
    part(Ell(0.24, 0.42, 0.24, 8, 6), '#f3f0e8', 0.55, 4.05, 0, [-0.25, sh]),
    part(Cyl(0.15, 0.16, 0.24, 8), SKIN, 0, 4.78, 0.02),
    part(Ell(0.3, 0.38, 0.34, 12, 9), SKIN, 0, 5.1, 0.03),
    // Gibson-girl pompadour, full at the sides with a knot at the back.
    part(Ell(0.37, 0.28, 0.4, 10, 7), hair, 0, 5.28, -0.04),
    part(Sph(0.18, 8, 6), hair, 0, 5.3, -0.36),
    // Broad hat, tilted forward, with flowers.
    part(Cyl(1.0, 1.0, 0.05, 20).rotateX(0.08), hatColor, 0, 5.47, 0.06),
    part(Cyl(0.4, 0.44, 0.26, 14), hatColor, 0, 5.6, 0.02),
    part(Sph(0.22, 7, 5), trim, 0.32, 5.66, 0.22),
    part(Sph(0.17, 7, 5), trim, -0.12, 5.7, 0.33),
    part(Sph(0.14, 7, 5), trim, 0.1, 5.72, 0.36),
  ];
  if (parasol && !seated) {
    parts.push(part(limb(0.15, 0.12, 1.0).rotateX(-1.2), '#f3f0e8', 0.6, 3.95, 0.05));
    parts.push(part(Ell(0.09, 0.17, 0.13, 6, 5), SKIN, 0.62, 3.75, 0.85));
    parts.push(part(Cyl(0.03, 0.03, 3.4, 5), '#3a2c20', 0.62, 5.35, 0.85));
    // Ribbed canopy: a shallow cone with scalloped ribs.
    const canopy = new THREE.ConeGeometry(1.75, 0.65, seg(16, 8), 1, true);
    const cp = canopy.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const ang = Math.atan2(cp.getZ(i), cp.getX(i));
      if (cp.getY(i) < 0) cp.setY(i, cp.getY(i) + Math.abs(Math.sin(ang * 4)) * 0.12);
    }
    canopy.computeVertexNormals();
    parts.push(part(canopy, '#f4f0e4', 0.62, 7.1, 0.85));
  } else {
    parts.push(part(limb(0.15, 0.12, 1.25), '#f3f0e8', 0.6, 3.8, 0, [-0.25, sh]));
    parts.push(part(Ell(0.09, 0.17, 0.13, 6, 5), SKIN, 0.62, 2.57, 0.02, [-0.25, sh]));
  }
  return build(parts);
}

/**
 * A bather in the hired suit: dark knitted wool to the knee and the upper arm,
 * the women's with a short skirt, a sailor collar and a cap. Standing, or
 * stretched out to swim (the instance is then laid on its front).
 */
function bather(sex: 'man' | 'woman', hair: string, pose: 'stand' | 'swim' | 'sit' = 'stand') {
  const hip = 2.75, sh = 4.65, swim = pose === 'swim';
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    if (pose === 'sit') {
      parts.push(part(limb(0.27, 0.2, 1.75).rotateX(-Math.PI / 2), TINT, s * 0.25, hip - 0.05, -0.05));
      parts.push(part(limb(0.19, 0.11, 2.2), SKIN, s * 0.25, hip - 0.1, 1.6), part(Ell(0.13, 0.1, 0.32, 8, 5), SKIN, s * 0.25, 0.48, 1.75));
      continue;
    }
    const a = (swim ? 0.3 : 0.45) * -s;
    parts.push(part(limb(0.27, 0.21, 1.5), TINT, s * 0.23, hip, 0, [a, hip]));
    parts.push(part(limb(0.18, 0.1, 1.5), SKIN, s * 0.23, hip - 1.25, 0, [a, hip]));
    parts.push(part(Ell(0.13, 0.1, 0.32, 8, 5), SKIN, s * 0.23, 0.1, swim ? -0.06 : 0.1, [a, hip]));
  }
  const waist = sex === 'man' ? 0.52 : 0.46;
  parts.push(part(lathe([[0.5, 2.45], [0.54, 2.8], [waist, 3.3], [0.58, 3.95], [0.56, 4.3], [0.4, 4.65], [0.18, 4.78]], 14, 0.62, 0.05), TINT, 0, 0, 0));
  if (sex === 'woman') {
    parts.push(part(pose === 'sit' ? Ell(0.62, 0.36, 0.95, 12, 7) : lathe([[0.86, 1.55], [0.7, 2.4], [0.47, 3.25]], 16, 0.8), TINT, 0, pose === 'sit' ? 2.85 : 0, pose === 'sit' ? 0.45 : 0));
    parts.push(part(lathe([[0.62, 4.15], [0.5, 4.5], [0.2, 4.72]], 12, 0.66), '#e9e4d6', 0, 0, 0));
    parts.push(part(Cyl(0.48, 0.48, 0.12, 12).scale(1, 1, 0.7), '#e9e4d6', 0, 3.27, 0));
  } else parts.push(part(Cyl(0.22, 0.24, 0.08, 10), '#d9d4c6', 0, 4.72, 0.02));
  for (const s of [-1, 1]) {
    const a = (swim ? 1.35 : 0.35) * s, up = swim ? 0.5 : 0;
    parts.push(part(limb(0.2, 0.17, 0.8).rotateZ(s * (0.08 + up)), TINT, s * 0.56, 4.55, 0, [a, sh]));
    const ex = Math.sin(0.08 + up) * 0.7 * s, ey = -Math.cos(0.08 + up) * 0.7;
    parts.push(part(limb(0.13, 0.09, 1.5).rotateZ(s * (0.08 + up * 0.6)), SKIN, s * 0.56 + ex, 4.55 + ey, 0, [a, sh]));
    parts.push(part(Ell(0.09, 0.17, 0.12, 6, 5), SKIN, s * 0.56 + ex + Math.sin(0.08 + up * 0.6) * 1.5 * s, 4.55 + ey - 1.5, 0.02, [a, sh]));
  }
  // swimming, the head is held back out of the water
  const hy = swim ? 5.12 : 5.3, hz = swim ? -0.32 : 0.02;
  parts.push(part(Cyl(0.15, 0.17, 0.34, 8), SKIN, 0, 4.9, swim ? -0.12 : 0));
  parts.push(part(Ell(0.33, 0.42, 0.38, 12, 9), SKIN, 0, hy, hz));
  if (sex === 'man') parts.push(part(Ell(0.35, 0.3, 0.39, 10, 6), hair, 0, hy + 0.13, hz - 0.07));
  else {
    parts.push(part(Ell(0.4, 0.34, 0.43, 12, 7), '#3a2226', 0, hy + 0.14, hz - 0.07));
    parts.push(part(Ell(0.42, 0.08, 0.45, 12, 5), '#e9e4d6', 0, hy + 0.04, hz - 0.04));
  }
  return build(parts);
}

/** Rotate the swinging parts (arms) forward about their pivots, for people sitting with hands in their laps. */
function pose(geo: THREE.BufferGeometry, armForward: number) {
  const p = geo.attributes.position, n = geo.attributes.normal, sw = geo.attributes.aSwing;
  const c = Math.cos(armForward), s = Math.sin(armForward);
  for (let i = 0; i < p.count; i++) {
    if (sw.getX(i) === 0) continue;
    const py = sw.getY(i), y = p.getY(i) - py, z = p.getZ(i);
    p.setY(i, py + y * c - z * s); p.setZ(i, y * s + z * c);
    const ny = n.getY(i), nz = n.getZ(i);
    n.setY(i, ny * c - nz * s); n.setZ(i, ny * s + nz * c);
  }
  return geo;
}

/** Pick a reasonably safe random generator so the crowd is the same every load. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

type Wardrobe = 'street' | 'bather' | 'swimmer' | 'seated' | 'seated-bather';

interface Zone {
  /** Random point in the zone, with the height to look for a floor at; null to try again. */
  sample(): [number, number, number] | null;
  wear: Wardrobe;
  /** Walking directions to pick from (unit x, z). */
  dirs: [number, number][];
  weight: number;
  walkers: number; // fraction that walk
  maxRun: number;
  /** Walking pace, 1 = a stroll. */
  pace?: number;
}

interface Person {
  mesh: number;
  ox: number; oz: number; // origin of the walk line
  dx: number; dz: number; // walking direction
  t: number; // position along the line
  a: number; b: number; // walk interval along the line
  x: number; z: number; y: number;
  dir: number; // +1 / -1
  speed: number;
  pause: number;
  yaw: number;
  targetYaw: number;
  scale: number;
  /** In the water: bobs, and lies forward when swimming. */
  wet?: number;
  still?: boolean;
  /** Stride rate and phase for the vertex shader, and the tinted costume color. */
  walk?: [number, number];
  color?: THREE.Color;
}

/** Quick "is something solid here" over all levels, by map cell. */
function occupancy(colliders: Collider[]) {
  const S = 12;
  const bins = new Map<number, Collider[]>();
  const key = (i: number, j: number) => (i + 5000) * 10007 + (j + 5000);
  for (const c of colliders) {
    for (let i = Math.floor((c.minX - 1.5) / S); i <= Math.floor((c.maxX + 1.5) / S); i++) for (let j = Math.floor((c.minZ - 1.5) / S); j <= Math.floor((c.maxZ + 1.5) / S); j++) {
      const k = key(i, j), b = bins.get(k);
      if (b) b.push(c); else bins.set(k, [c]);
    }
  }
  return (x: number, z: number, y: number) => {
    const b = bins.get(key(Math.floor(x / S), Math.floor(z / S)));
    if (b) for (const c of b) {
      if (c.minY < y + 5 && c.maxY > y + 0.5 && x > c.minX - 1.3 && x < c.maxX + 1.3 && z > c.minZ - 1.3 && z < c.maxZ + 1.3) return true;
    }
    return false;
  };
}

export interface Crowd {
  group: THREE.Group;
  /** Advance the crowd; people right on top of the viewer step out of sight. */
  update(dt: number, viewer: THREE.Vector3): void;
}

export function buildCrowd(world: World, q: Quality): Crowd {
  const r = rng(1896);
  const blocked = occupancy(world.colliders);
  const rect = (x0: number, x1: number, z0: number, z1: number, y: number) => (): [number, number, number] => [x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), y];
  const onGround = (x0: number, x1: number, z0: number, z1: number) => (): [number, number, number] => { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); return [x, z, groundAt(x, z)]; };
  /** On the depot's floor or the road before it: u along its front, v out from it. */
  const byDepot = (u0: number, u1: number, v0: number, v1: number) => (): [number, number, number] => { const [x, z] = depotAt(u0 + r() * (u1 - u0), v0 + r() * (v1 - v0)); return [x, z, v1 < 0 ? L.street + 0.5 : v1 < 14 ? L.street : groundAt(x, z)]; };
  const EW: [number, number][] = [[1, 0]], NS: [number, number][] = [[0, 1]], ANY: [number, number][] = [[1, 0], [0, 1]];
  const L = LEVEL, D = -HALL.d;
  /** A point in one of the tanks, a head's depth below its water. */
  const inTank = (pick: () => number, up: number) => (): [number, number, number] | null => {
    const t = TANKS[pick()], xs = t.outline.map((p) => p[0]), zs = t.outline.map((p) => p[1]);
    const x = Math.min(...xs) + 2 + r() * (Math.max(...xs) - Math.min(...xs) - 4), z = Math.min(...zs) + 2 + r() * (Math.max(...zs) - Math.min(...zs) - 4);
    return inside(t.outline, x, z) ? [x, z, t.water + up] : null;
  };
  const anyTank = () => (r() < 0.62 ? 0 : 1 + Math.floor(r() * 5));
  const zones: Zone[] = [
    // Spectators: the promenade, the upper level, the stairs, the museum
    { sample: rect(155.5, 160.8, D + 8, -148, L.promenade), wear: 'street', dirs: NS, weight: 0.15, walkers: 0.6, maxRun: 260 },
    { sample: rect(4, 134, -71, -64.5, L.promenade), wear: 'street', dirs: EW, weight: 0.05, walkers: 0.55, maxRun: 130 },
    { sample: rect(155.5, 174, -145, -85, 15), wear: 'street', dirs: NS, weight: 0.03, walkers: 0.4, maxRun: 60 },
    { sample: rect(218, 239, D + 8, -150, L.suits), wear: 'street', dirs: NS, weight: 0.07, walkers: 0.5, maxRun: 260 },
    { sample: rect(50, 248, -20, -3, L.suits), wear: 'street', dirs: EW, weight: 0.03, walkers: 0.5, maxRun: 180 },
    { sample: rect(256, PAVILION.x1 - 3, STAIR.z - 16, STAIR.z + 16, L.suits), wear: 'street', dirs: ANY, weight: 0.02, walkers: 0.3, maxRun: 40 },
    { sample: () => { const x = 197 + r() * 67; return [x, STAIR.z - 4 + r() * 8, 22 + ((x - 196) / 69) * 26]; }, wear: 'street', dirs: EW, weight: 0.025, walkers: 0.75, maxRun: 80 },
    { sample: rect(188, 195, STAIR.z - 28, STAIR.z + 28, L.stand), wear: 'street', dirs: NS, weight: 0.01, walkers: 0.4, maxRun: 50 },
    { sample: rect(GALLERY.x0 + 2, GALLERY.x1 - 2, MUSEUM.z0 + 3, -3, L.museum), wear: 'street', dirs: ANY, weight: 0.075, walkers: 0.4, maxRun: 120 },
    { sample: rect(178, 212, 3, 34, L.museum), wear: 'street', dirs: NS, weight: 0.012, walkers: 0.5, maxRun: 40 },
    // Outdoors: the road, the depot, the beach and the seawall
    { sample: rect(125, 222, 100, 109, L.street), wear: 'street', dirs: EW, weight: 0.016, walkers: 0.7, maxRun: 90 },
    { sample: byDepot(2, 232, 2, 12), wear: 'street', dirs: [[Math.cos(DEPOT.turn), -Math.sin(DEPOT.turn)]], weight: 0.022, walkers: 0.7, maxRun: 200 },
    { sample: onGround(84, 224, 112, 142), wear: 'street', dirs: EW, weight: 0.014, walkers: 0.7, maxRun: 130 },
    { sample: byDepot(-6, 330, 15, 56), wear: 'street', dirs: [[Math.cos(DEPOT.turn), -Math.sin(DEPOT.turn)]], weight: 0.02, walkers: 0.75, maxRun: 240 },
    { sample: byDepot(40, 232, -34, -3), wear: 'street', dirs: [[Math.cos(DEPOT.turn), -Math.sin(DEPOT.turn)]], weight: 0.01, walkers: 0.3, maxRun: 80 },
    { sample: onGround(-90, 70, 600, 1240), wear: 'street', dirs: ANY, weight: 0.03, walkers: 0.4, maxRun: 120 },
    { sample: onGround(66, 110, 160, 330), wear: 'street', dirs: NS, weight: 0.01, walkers: 0.7, maxRun: 160 },
    { sample: onGround(-105, -50, -110, 10), wear: 'street', dirs: NS, weight: 0.012, walkers: 0.4, maxRun: 90 },
    { sample: rect(-51, -45, -322, -115, 9.5), wear: 'street', dirs: NS, weight: 0.008, walkers: 0.6, maxRun: 200 },
    // Bathers: on the walks round the tanks, standing and wading in them, swimming
    { sample: rect(0.5, 153, D + 1, -72.5, L.platform), wear: 'bather', dirs: ANY, weight: 0.16, walkers: 0.4, maxRun: 120 },
    { sample: inTank(anyTank, -4.7), wear: 'bather', dirs: ANY, weight: 0.17, walkers: 0.45, maxRun: 60, pace: 0.3 },
    { sample: inTank(() => (r() < 0.85 ? 0 : 5), -4.7), wear: 'swimmer', dirs: ANY, weight: 0.075, walkers: 1, maxRun: 90, pace: 0.55 },
    { sample: () => [PLUNGE.x + (r() - 0.5) * 24, PLUNGE.z + (r() - 0.5) * 15, PLUNGE.water - 4.6], wear: 'bather', dirs: ANY, weight: 0.006, walkers: 0, maxRun: 0 },
  ];

  // Walk like the visitor does: onto the highest floor within a step of where you
  // stand. Climbs stairs, stays on a deck, never steps off an edge.
  const STEP = 1.6;
  const floorNear = (x: number, z: number, y: number) => {
    let best = NaN;
    for (const f of world.floorsAt(x, z)) if (f <= y + STEP && f >= y - STEP && !(f <= best)) best = f;
    return best;
  };
  const free = (x: number, z: number, y: number) => {
    const f = floorNear(x, z, y);
    return !Number.isNaN(f) && !blocked(x, z, f);
  };

  // Costumes: [geometry, palette for the tinted part, share of the people who wear that wardrobe]
  const suits = ['#1d1f26', '#24262b', '#2e2b28', '#3a3733', '#4a4236', '#2a3140', '#5b5546', '#d9d2bf', '#8a8270', '#3d3a44'];
  const skirts = ['#1f1f24', '#2b2d3a', '#cfc8b6', '#7d3f3a', '#4a3f36', '#3c4a5c', '#e6e0d2', '#5a5048', '#44573f'];
  const sailor = ['#f0ede4', '#1f2a4a', '#f0ede4'];
  const wool = ['#15161b', '#1a1b22', '#1c2030', '#17171a', '#22202a'];
  const seat = (g: THREE.BufferGeometry) => pose(g, -0.62);
  interface Costume { geo: THREE.BufferGeometry; palette: string[]; wear: Wardrobe; share: number; scale: [number, number]; seatH?: number }
  const makeCostumes = (): Costume[] => [
    { geo: man('boater', '#dcc47e', HAIR[0]), palette: suits, wear: 'street', share: 0.24, scale: [0.95, 1.06] },
    { geo: man('derby', '#1e1c1c', HAIR[1]), palette: suits, wear: 'street', share: 0.22, scale: [0.95, 1.05] },
    { geo: woman('#f1ede2', '#c9a7a0', false, HAIR[1]), palette: skirts, wear: 'street', share: 0.22, scale: [0.94, 1.03] },
    { geo: woman('#2a2626', '#8d6b8f', false, HAIR[3]), palette: skirts, wear: 'street', share: 0.2, scale: [0.94, 1.03] },
    { geo: man('boater', '#e8e2d2', HAIR[4]), palette: sailor, wear: 'street', share: 0.12, scale: [0.55, 0.7] },
    { geo: bather('man', HAIR[0]), palette: wool, wear: 'bather', share: 0.4, scale: [0.96, 1.07] },
    { geo: bather('man', HAIR[4]), palette: wool, wear: 'bather', share: 0.32, scale: [0.66, 1.03] },
    { geo: bather('woman', HAIR[1]), palette: wool, wear: 'bather', share: 0.28, scale: [0.93, 1.02] },
    { geo: bather('man', HAIR[3], 'swim'), palette: wool, wear: 'swimmer', share: 0.72, scale: [0.9, 1.06] },
    { geo: bather('woman', HAIR[1], 'swim'), palette: wool, wear: 'swimmer', share: 0.28, scale: [0.93, 1.02] },
    { geo: seat(man('boater', '#dcc47e', HAIR[2], true)), palette: suits, wear: 'seated', share: 0.27, scale: [0.95, 1.05], seatH: 2.62 },
    { geo: seat(man('derby', '#1e1c1c', HAIR[1], true)), palette: suits, wear: 'seated', share: 0.27, scale: [0.95, 1.05], seatH: 2.62 },
    { geo: seat(woman('#f1ede2', '#c9a7a0', false, HAIR[1], true)), palette: skirts, wear: 'seated', share: 0.24, scale: [0.94, 1.03], seatH: 2.8 },
    { geo: seat(woman('#2a2626', '#7f9a6b', false, HAIR[3], true)), palette: skirts, wear: 'seated', share: 0.22, scale: [0.94, 1.03], seatH: 2.8 },
    { geo: seat(bather('man', HAIR[2], 'sit')), palette: wool, wear: 'seated-bather', share: 0.7, scale: [0.9, 1.05], seatH: 2.5 },
    { geo: seat(bather('woman', HAIR[1], 'sit')), palette: wool, wear: 'seated-bather', share: 0.3, scale: [0.93, 1.02], seatH: 2.5 },
  ];
  const costumes = makeCostumes();
  // The same costumes again, coarse and rough, for people further off.
  const lodGeos = [1, 2].map((level) => {
    LOW = level;
    const geos = makeCostumes().map((c) => c.geo);
    LOW = 0;
    return geos;
  });

  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  material.userData.noLook = false;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float tint;
        attribute vec2 aSwing;
        attribute vec2 aWalk;
        uniform float uTime;`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3( position );
        {
          float ang = sin( uTime * aWalk.x + aWalk.y ) * aSwing.x * step( 0.01, aWalk.x );
          float py = aSwing.y;
          float yy = transformed.y - py, zz = transformed.z;
          float c = cos( ang ), s = sin( ang );
          transformed.y = py + yy * c - zz * s;
          transformed.z = yy * s + zz * c;
        }`)
      .replace('#include <color_vertex>', `
        vColor = vec4( 1.0 );
        vColor.rgb *= color;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, tint );
        #endif`);
  };
  material.customProgramCacheKey = () => 'crowd';
  addInsideLight(material);

  // Lay people out zone by zone.
  const people: Person[] = [];
  const totalW = zones.reduce((s, z) => s + z.weight, 0);
  const pickCostume = (wear: Wardrobe) => {
    let t = r(), last = 0;
    for (let i = 0; i < costumes.length; i++) {
      if (costumes[i].wear !== wear) continue;
      last = i;
      if (t < costumes[i].share) return i;
      t -= costumes[i].share;
    }
    return last;
  };
  for (const zone of zones) {
    const n = Math.round((zone.weight / totalW) * q.crowd);
    const swim = zone.wear === 'swimmer';
    let tries = 0, made = 0;
    while (made < n && tries < n * 30) {
      tries++;
      const at = zone.sample();
      if (!at) continue;
      const [x, z, zy] = at;
      if (!free(x, z, zy)) continue;
      const walking = r() < zone.walkers;
      const mesh = pickCostume(zone.wear);
      const [s0, s1] = costumes[mesh].scale;
      const [dx, dz] = zone.dirs[Math.floor(r() * zone.dirs.length)];
      const y0 = floorNear(x, z, zy);
      const water = zone.wear !== 'street' && y0 < L.platform - 1 ? 1 : 0;
      const p: Person = {
        mesh, ox: x, oz: z, dx, dz, t: 0, a: 0, b: 0, x, z, y: y0, dir: r() < 0.5 ? -1 : 1,
        speed: 0, pause: 0, yaw: r() * Math.PI * 2, targetYaw: 0, scale: s0 + r() * (s1 - s0),
        wet: swim ? 2 : water,
      };
      if (walking) {
        // Find the free stretch of the walk line through this point: march out both
        // ways, carrying the height along, so it only includes ground reachable step
        // by step (up stairs, not off decks).
        const march = (dirn: number) => {
          let t = 0, y = y0;
          while (Math.abs(t) < zone.maxRun) {
            const nt = t + dirn * 2;
            const ny = floorNear(x + dx * nt, z + dz * nt, y);
            if (Number.isNaN(ny) || blocked(x + dx * nt, z + dz * nt, ny)) break;
            if (p.wet && ny > SEA_WATER + 0.6) break; // the steps out of the tank
            t = nt; y = ny;
          }
          return t;
        };
        let a = march(-1), b = march(1);
        if (b - a > zone.maxRun) { a = Math.max(a, -zone.maxRun / 2); b = a + zone.maxRun; }
        if (b - a > (p.wet ? 12 : 24)) {
          p.a = a + (swim ? 4 : 0); p.b = b - (swim ? 4 : 0);
          p.speed = (3.2 + r() * 1.6) * (zone.pace ?? 1) * (p.scale < 0.8 ? 1.15 : 1);
          p.yaw = Math.atan2(dx * p.dir, dz * p.dir);
        } else if (swim) continue;
      }
      p.targetYaw = p.yaw;
      people.push(p);
      made++;
      // Standing people often come in twos and threes.
      if (!p.speed && r() < 0.55) {
        const k = 1 + Math.floor(r() * 2);
        for (let i = 0; i < k && made < n; i++) {
          const ang = r() * Math.PI * 2;
          const qx = x + Math.cos(ang) * 2.6, qz = z + Math.sin(ang) * 2.6;
          if (!free(qx, qz, y0)) continue;
          const m2 = pickCostume(zone.wear);
          const [t0, t1] = costumes[m2].scale;
          const yaw = Math.atan2(x - qx, z - qz);
          people.push({ ...p, mesh: m2, ox: qx, oz: qz, x: qx, z: qz, y: floorNear(qx, qz, y0), yaw, targetYaw: yaw, scale: t0 + r() * (t1 - t0) });
          made++;
          p.yaw = p.targetYaw = Math.atan2(qx - x, qz - z);
        }
      }
    }
  }
  // People sitting down
  const sit = Math.min(world.seats.length, Math.round(q.crowd * 0.85));
  for (const s of world.seats.slice(0, sit)) {
    const mesh = pickCostume(s.bather ? 'seated-bather' : 'seated'), [s0, s1] = costumes[mesh].scale, scale = s0 + r() * (s1 - s0);
    const yaw = s.ry + (r() - 0.5) * 0.5;
    people.push({ mesh, ox: s.x, oz: s.z, dx: 1, dz: 0, t: 0, a: 0, b: 0, x: s.x, z: s.z, y: s.y - costumes[mesh].seatH! * scale, dir: 1, speed: 0, pause: 0, yaw, targetYaw: yaw, scale, still: true });
  }

  // Three instanced meshes per costume, near to far; people are dealt into them
  // by distance every frame.
  const group = new THREE.Group();
  group.name = 'crowd';
  const byMesh = costumes.map(() => [] as Person[]);
  for (const p of people) byMesh[p.mesh].push(p);
  type Slot = { mesh: THREE.InstancedMesh; walk: THREE.InstancedBufferAttribute };
  const slots: Slot[][] = [];
  costumes.forEach((c, i) => {
    const list = byMesh[i];
    for (const p of list) p.walk = [p.wet === 2 ? 2.4 + r() * 0.6 : p.speed ? (p.speed * 1.55) / p.scale / (p.wet ? 0.6 : 1) : 0, r() * Math.PI * 2];
    for (const p of list) p.color = new THREE.Color(c.palette[Math.floor(r() * c.palette.length)]);
    const levels = [c.geo, lodGeos[0][i], lodGeos[1][i]].map((g0, lod): Slot => {
      const geo = g0.clone();
      const walk = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, list.length) * 2), 2);
      walk.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aWalk', walk);
      const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
      mesh.count = 0;
      mesh.setColorAt(0, new THREE.Color());
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = q.peopleCastShadows;
      mesh.receiveShadow = lod === 0;
      mesh.frustumCulled = false;
      mesh.userData.noPick = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh);
      return { mesh, walk };
    });
    slots.push(levels);
  });

  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const eye = new THREE.Vector3(1e9, 0, 0);
  const lay = new THREE.Euler(0, 0, 0, 'YXZ');
  /** Swimmers ride at the surface of whichever pool their floor belongs to. */
  const SWIM_Y = (floor: number) => (floor > -1.5 ? TANKS[5].water : SEA_WATER) - 0.95;
  function write() {
    // From high up (the seats, the museum) the near ring widens a little.
    const lift = 1 + Math.max(0, eye.y - 30) / 300;
    const k = lift * q.detailDistance;
    const near2 = (NEAR * k) ** 2, mid2 = (MID * k) ** 2, far2 = (FAR * Math.max(1, q.detailDistance * 0.7)) ** 2;
    byMesh.forEach((list, i) => {
      const n = [0, 0, 0];
      for (const p of list) {
        const dx = eye.x - p.x, dz = eye.z - p.z, dy = eye.y - p.y;
        const d2 = dx * dx + dz * dz + dy * dy;
        if (d2 > far2) continue;
        // People right on top of the viewer step out of sight.
        if (Math.abs(dy - 5) < 6 && dx * dx + dz * dz < 3.5 * 3.5) continue;
        const lod = d2 < near2 ? 0 : d2 < mid2 ? 1 : 2;
        const { mesh, walk } = slots[i][lod];
        const j = n[lod]++;
        const bob = p.wet ? Math.sin(uniforms.uTime.value * 1.3 + p.walk![1]) * 0.12 : 0;
        if (p.wet === 2) {
          // laid on the water, head up, feet trailing
          quat.setFromEuler(lay.set(1.36 + bob * 0.4, p.yaw, 0));
          pos.set(p.x - Math.sin(p.yaw) * 2.6, SWIM_Y(p.y) + bob, p.z - Math.cos(p.yaw) * 2.6);
        } else {
          quat.setFromAxisAngle(up, p.yaw);
          pos.set(p.x, p.y + bob, p.z);
        }
        scl.setScalar(p.scale);
        mesh.setMatrixAt(j, m4.compose(pos, quat, scl));
        mesh.setColorAt(j, p.color!);
        walk.setXY(j, p.walk![0], p.walk![1]);
      }
      for (let lod = 0; lod < 3; lod++) {
        const { mesh, walk } = slots[i][lod];
        mesh.count = n[lod];
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, n[lod] * 16);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.clearUpdateRanges();
        mesh.instanceColor!.addUpdateRange(0, n[lod] * 3);
        mesh.instanceColor!.needsUpdate = true;
        walk.clearUpdateRanges();
        walk.addUpdateRange(0, n[lod] * 2);
        walk.needsUpdate = true;
      }
    });
  }
  write();

  function update(dt: number, viewer: THREE.Vector3) {
    eye.copy(viewer);
    uniforms.uTime.value += dt;
    if (dt <= 0) { write(); return; }
    for (const p of people) {
      if (p.still) continue;
      if (!p.speed) {
        // Standing: now and then turn to look at something else.
        if (r() < dt * 0.02) p.targetYaw = p.yaw + (r() - 0.5) * 2;
      } else if (p.pause > 0) {
        p.pause -= dt;
      } else {
        let t = p.t + p.dir * p.speed * dt;
        if (t > p.b || t < p.a) {
          t = THREE.MathUtils.clamp(t, p.a, p.b);
          p.dir = -p.dir;
          p.pause = 0.5 + r() * 3;
          p.targetYaw = Math.atan2(p.dx * p.dir, p.dz * p.dir);
        }
        p.t = t;
        p.x = p.ox + p.dx * t;
        p.z = p.oz + p.dz * t;
        const f = floorNear(p.x, p.z, p.y);
        if (!Number.isNaN(f)) p.y = f;
      }
      // Turn smoothly toward the target heading.
      let d = p.targetYaw - p.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      p.yaw += d * Math.min(1, dt * 3);
    }
    write();
  }

  console.info(`[sutro] ${people.length} people`);
  return { group, update };
}

