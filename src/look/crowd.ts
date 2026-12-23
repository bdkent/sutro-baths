import * as THREE from 'three';
import { inside } from '../floors';
import type { Collider, World } from '../world';
import { groundAt, waterline } from '../models/terrain';
import { DEPOT, depotAt, GALLERY, HALL, LEVEL, MUSEUM, PAVILION, PLUNGE, SEA_WATER, STAIR, TANKS } from '../siteplan';
import { bather, child, man, SEAT, woman, type Face } from './figures';
import { addInsideLight } from './inside';
import type { Quality } from './quality';

// Summer 1896: bathers in the black wool suits the Baths hired out, in the
// tanks and on the walks round them, and spectators in street clothes on the
// promenade, the benches and the stairs. The figures are modelled in figures.ts.
// Each costume is four instanced meshes, from full detail beside the viewer to a
// rough one in the distance; people beyond FAR are not drawn at all. Every
// person's cloth, second garment, skin and hair are their own, and legs, knees,
// arms and elbows move in the vertex shader.

/** Distances (ft) at which people switch to the next coarser figure, and beyond which they are not drawn. */
const NEAR = 20, NEARISH = 55, MID = 150, FAR = 900;
const LODS = 4;

/** Pick a reasonably safe random generator so the crowd is the same every load. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

type Wardrobe = 'street' | 'outdoors' | 'bather' | 'swimmer' | 'seated' | 'seated-bather' | 'ground';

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
  /** Stride rate and phase, skin and hair shade for the vertex shader; the two dyed garments. */
  walk?: [number, number, number, number];
  color?: THREE.Color;
  second?: THREE.Color;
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
  update(dt: number, camera: THREE.PerspectiveCamera): void;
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
    { sample: rect(125, 222, 100, 109, L.street), wear: 'outdoors', dirs: EW, weight: 0.016, walkers: 0.7, maxRun: 90 },
    { sample: byDepot(2, 232, 2, 12), wear: 'outdoors', dirs: [[Math.cos(DEPOT.turn), -Math.sin(DEPOT.turn)]], weight: 0.022, walkers: 0.7, maxRun: 200 },
    { sample: onGround(84, 224, 112, 142), wear: 'outdoors', dirs: EW, weight: 0.014, walkers: 0.7, maxRun: 130 },
    { sample: byDepot(-6, 330, 15, 56), wear: 'outdoors', dirs: [[Math.cos(DEPOT.turn), -Math.sin(DEPOT.turn)]], weight: 0.02, walkers: 0.75, maxRun: 240 },
    { sample: byDepot(40, 232, -34, -3), wear: 'street', dirs: [[Math.cos(DEPOT.turn), -Math.sin(DEPOT.turn)]], weight: 0.01, walkers: 0.3, maxRun: 80 },
    { sample: onGround(-90, 70, 600, 1240), wear: 'outdoors', dirs: ANY, weight: 0.018, walkers: 0.4, maxRun: 120 },
    { sample: () => { const z = 640 + r() * 780, x = waterline(z) + 22 + r() ** 1.5 * 130; return [x, z, groundAt(x, z)]; }, wear: 'outdoors', dirs: NS, weight: 0.045, walkers: 0.55, maxRun: 160 },
    { sample: onGround(66, 110, 160, 330), wear: 'outdoors', dirs: NS, weight: 0.01, walkers: 0.7, maxRun: 160 },
    { sample: onGround(-105, -50, -110, 10), wear: 'outdoors', dirs: NS, weight: 0.012, walkers: 0.4, maxRun: 90 },
    { sample: rect(-51, -45, -322, -115, 9.5), wear: 'outdoors', dirs: NS, weight: 0.008, walkers: 0.6, maxRun: 200 },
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

  // Costumes: the figure, colours for its cloth and its second garment (tie, shirtwaist
  // or cap), and the share of the people in that wardrobe who wear it
  const suits = ['#1d1f26', '#24262b', '#2e2b28', '#3a3733', '#4a4236', '#2a3140', '#5b5546', '#cfc6b0', '#8a8270', '#3d3a44', '#45453c'];
  const skirts = ['#1f1f24', '#2b2d3a', '#cfc8b6', '#7d3f3a', '#4a3f36', '#3c4a5c', '#e6e0d2', '#5a5048', '#44573f'];
  const costume = ['#2b2d3a', '#5a4636', '#4a5a4a', '#6d3a3a', '#3c4a5c', '#8a7a62', '#53424f'];
  const waists = ['#f3f0e8', '#f3f0e8', '#ece4d2', '#dfe4e8', '#e8d3cd', '#e9dfb8'];
  const ties = ['#1d1b22', '#5a2323', '#27344f', '#3b4a34', '#6b5a33'];
  const sailor = ['#f0ede4', '#1f2a4a', '#f0ede4'], frocks = ['#f4f1ea', '#f4f1ea', '#e7d6d2', '#d5dde4'];
  const wool = ['#15161b', '#1a1b22', '#1c2030', '#17171a', '#22202a'], caps = ['#3a2226', '#1c1c22', '#7a2f2b', '#cfc7b2', '#2c3a55'];
  const straw = '#dcc47e', felt = '#1e1c1c';
  const clean: Face = { hair: 'short' }, tash: Face = { hair: 'short', beard: 'moustache' }, wax: Face = { hair: 'short', beard: 'handlebar' }, beard: Face = { hair: 'short', beard: 'full' }, knot: Face = { hair: 'up', soft: 1 }, wet: Face = { hair: 'wet' }, wetTash: Face = { hair: 'wet', beard: 'handlebar' }, tucked: Face = { hair: 'wet', soft: 1 };
  type Level = 0 | 1 | 2 | 3;
  interface Costume { make: (level: Level) => THREE.BufferGeometry; palette: string[]; second?: string[]; wear: Partial<Record<Wardrobe, number>>; scale: [number, number]; seatH?: number }
  const M: [number, number] = [0.95, 1.06], W: [number, number] = [0.95, 1.04];
  const costumes: Costume[] = [
    { make: (level) => man({ level }, { hat: 'boater', hatColor: straw, face: tash }), palette: suits, second: ties, wear: { street: 0.2, outdoors: 0.13 }, scale: M },
    { make: (level) => man({ level }, { hat: 'boater', hatColor: '#e2d3a0', face: clean, bow: true }), palette: suits, second: ties, wear: { street: 0.1, outdoors: 0.08 }, scale: M },
    { make: (level) => man({ level }, { hat: 'derby', hatColor: felt, face: wax }), palette: suits, second: ties, wear: { street: 0.16, outdoors: 0.13 }, scale: M },
    { make: (level) => man({ level }, { hat: 'derby', hatColor: '#3a2f26', face: beard, cane: true }), palette: suits, second: ties, wear: { street: 0.07, outdoors: 0.09 }, scale: M },
    { make: (level) => woman({ level }, { hatColor: '#f1ede2', trim: '#c99a94', hat: 0, face: knot }), palette: skirts, second: waists, wear: { street: 0.17, outdoors: 0.13 }, scale: W },
    { make: (level) => woman({ level }, { hatColor: '#d8c48a', trim: '#7f9a6b', hat: 1, face: knot }), palette: skirts, second: waists, wear: { street: 0.1, outdoors: 0.07 }, scale: W },
    { make: (level) => woman({ level }, { hatColor: '#2a2626', trim: '#8d6b8f', hat: 2, jacket: true, face: knot }), palette: costume, second: waists, wear: { street: 0.1, outdoors: 0.1 }, scale: W },
    { make: (level) => woman({ level }, { hatColor: '#f1ede2', trim: '#6d8bb0', hat: 0, parasol: '#f1ead8', face: knot }), palette: skirts, second: waists, wear: { outdoors: 0.17 }, scale: W },
    { make: (level) => child({ level }, false, '#e8e2d2'), palette: sailor, wear: { street: 0.05, outdoors: 0.05 }, scale: [0.9, 1.15] },
    { make: (level) => child({ level }, true, '#e8e2d2'), palette: frocks, wear: { street: 0.05, outdoors: 0.05 }, scale: [0.85, 1.12] },
    { make: (level) => bather({ level, pose: 'stand' }, 'man', wet), palette: wool, wear: { bather: 0.44 }, scale: [0.7, 1.05] },
    { make: (level) => bather({ level, pose: 'stand' }, 'man', wetTash), palette: wool, wear: { bather: 0.28 }, scale: M },
    { make: (level) => bather({ level, pose: 'stand' }, 'woman', tucked), palette: wool, second: caps, wear: { bather: 0.28 }, scale: W },
    { make: (level) => bather({ level, pose: 'swim' }, 'man', wet), palette: wool, wear: { swimmer: 0.72 }, scale: [0.9, 1.06] },
    { make: (level) => bather({ level, pose: 'swim' }, 'woman', tucked), palette: wool, second: caps, wear: { swimmer: 0.28 }, scale: W },
    { make: (level) => man({ level, seated: true }, { hat: 'boater', hatColor: straw, face: wax }), palette: suits, second: ties, wear: { seated: 0.28 }, scale: M, seatH: SEAT },
    { make: (level) => man({ level, seated: true }, { hat: 'derby', hatColor: felt, face: tash }), palette: suits, second: ties, wear: { seated: 0.27 }, scale: M, seatH: SEAT },
    { make: (level) => woman({ level, seated: true }, { hatColor: '#f1ede2', trim: '#c99a94', hat: 1, face: knot }), palette: skirts, second: waists, wear: { seated: 0.25 }, scale: W, seatH: SEAT },
    { make: (level) => woman({ level, seated: true }, { hatColor: '#2a2626', trim: '#7f9a6b', hat: 0, jacket: true, face: knot }), palette: costume, second: waists, wear: { seated: 0.2 }, scale: W, seatH: SEAT },
    { make: (level) => man({ level, ground: true }, { hat: 'derby', hatColor: felt, face: tash }), palette: suits, second: ties, wear: { ground: 0.24 }, scale: M, seatH: 0 },
    { make: (level) => man({ level, ground: true }, { hat: 'boater', hatColor: straw, face: clean, bow: true }), palette: suits, second: ties, wear: { ground: 0.2 }, scale: M, seatH: 0 },
    { make: (level) => woman({ level, ground: true }, { hatColor: '#f1ede2', trim: '#c99a94', hat: 1, face: knot }), palette: skirts, second: waists, wear: { ground: 0.36 }, scale: W, seatH: 0 },
    { make: (level) => woman({ level, ground: true }, { hatColor: '#2a2626', trim: '#6d8bb0', hat: 0, jacket: true, parasol: '#efe6d2', face: knot }), palette: costume, second: waists, wear: { ground: 0.2 }, scale: W, seatH: 0 },
    { make: (level) => bather({ level, pose: 'sit' }, 'man', wet), palette: wool, wear: { 'seated-bather': 0.7 }, scale: [0.9, 1.05], seatH: SEAT },
    { make: (level) => bather({ level, pose: 'sit' }, 'woman', tucked), palette: wool, second: caps, wear: { 'seated-bather': 0.3 }, scale: W, seatH: SEAT },
  ];

  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float tint;
        attribute vec4 aSwing;
        attribute vec4 aWalk;
        attribute vec3 aSecond;
        uniform float uTime;
        varying float vSkin;
        // Swing about the hip or shoulder, after bending at the knee or elbow.
        void limb( inout vec3 p, inout vec3 n ) {
          if ( aWalk.x < 0.01 || aSwing.x == 0.0 ) return;
          float ph = uTime * aWalk.x + aWalk.y, side = sign( aSwing.x );
          float a = sin( ph ) * aSwing.x;
          // a knee folds as its leg comes forward, an elbow a little all the time
          float b = aSwing.z > 0.0 ? aSwing.z * max( 0.0, -cos( ph ) * side ) : aSwing.z * ( 0.6 + 0.4 * sin( ph ) * side );
          float w = 1.0 - smoothstep( aSwing.w - 0.16, aSwing.w + 0.16, p.y );
          b *= w;
          float c = cos( b ), s = sin( b ), y = p.y - aSwing.w, z = p.z;
          if ( w > 0.0 ) { p.y = aSwing.w + y * c - z * s; p.z = y * s + z * c; n.yz = vec2( n.y * c - n.z * s, n.y * s + n.z * c ); }
          c = cos( a ); s = sin( a ); y = p.y - aSwing.y; z = p.z;
          p.y = aSwing.y + y * c - z * s; p.z = y * s + z * c; n.yz = vec2( n.y * c - n.z * s, n.y * s + n.z * c );
        }`)
      .replace('#include <beginnormal_vertex>', `
        vec3 objectNormal = normal, limbed = position;
        limb( limbed, objectNormal );
        // the hips sink a little at full stride
        if ( aWalk.x > 0.01 ) limbed.y -= 0.12 * abs( sin( uTime * aWalk.x + aWalk.y ) );
      `)
      .replace('#include <begin_vertex>', 'vec3 transformed = limbed;')
      .replace('#include <color_vertex>', `
        vColor = vec4( color, 1.0 );
        #ifdef USE_INSTANCING_COLOR
          vec3 hair = aWalk.w < 0.4 ? mix( vec3( 0.012, 0.008, 0.006 ), vec3( 0.045, 0.021, 0.01 ), aWalk.w * 2.5 ) : aWalk.w < 0.82 ? mix( vec3( 0.045, 0.021, 0.01 ), vec3( 0.23, 0.11, 0.045 ), ( aWalk.w - 0.4 ) * 2.4 ) : vec3( 0.33, 0.3, 0.27 );
          vec3 skin = mix( vec3( 0.8, 0.46, 0.31 ), vec3( 0.52, 0.25, 0.14 ), aWalk.z );
          vColor.rgb *= tint < 0.5 ? vec3( 1.0 ) : tint < 1.5 ? instanceColor.rgb : tint < 2.5 ? skin : tint < 3.5 ? hair : aSecond;
        #endif
        vSkin = step( 1.5, tint ) * step( tint, 2.5 );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSkin;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.55, vSkin );')
      .replace('#include <emissivemap_fragment>', `
        // a little light carried through the skin
        totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.09, 0.025, 0.012 ) * vSkin;
        #include <emissivemap_fragment>`);
  };
  material.customProgramCacheKey = () => 'crowd';
  addInsideLight(material);

  // Lay people out zone by zone.
  const people: Person[] = [];
  const totalW = zones.reduce((s, z) => s + z.weight, 0);
  const pickCostume = (wear: Wardrobe) => {
    let t = r() * costumes.reduce((n, c) => n + (c.wear[wear] ?? 0), 0), last = 0;
    for (let i = 0; i < costumes.length; i++) {
      const share = costumes[i].wear[wear];
      if (!share) continue;
      last = i;
      if (t < share) return i;
      t -= share;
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
      const water = zone.wear !== 'street' && zone.wear !== 'outdoors' && y0 < L.platform - 1 ? 1 : 0;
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
  const beach = world.seats.filter((s) => s.ground), benches = world.seats.filter((s) => !s.ground);
  const taken = [...benches.slice(0, Math.round(q.crowd * 0.85)), ...beach.slice(0, Math.ceil(beach.length * Math.min(1, q.crowd / 1400)))];
  for (const s of taken) {
    const mesh = pickCostume(s.ground ? 'ground' : s.bather ? 'seated-bather' : 'seated'), [s0, s1] = costumes[mesh].scale, scale = s0 + r() * (s1 - s0);
    const yaw = s.ry + (r() - 0.5) * 0.5;
    people.push({ mesh, ox: s.x, oz: s.z, dx: 1, dz: 0, t: 0, a: 0, b: 0, x: s.x, z: s.z, y: s.y - costumes[mesh].seatH! * scale, dir: 1, speed: 0, pause: 0, yaw, targetYaw: yaw, scale, still: true });
  }

  // Four instanced meshes per costume, near to far; people are dealt into them
  // by distance every frame.
  const group = new THREE.Group();
  group.name = 'crowd';
  const byMesh = costumes.map(() => [] as Person[]);
  for (const p of people) byMesh[p.mesh].push(p);
  type Slot = { mesh: THREE.InstancedMesh; walk: THREE.InstancedBufferAttribute; second: THREE.InstancedBufferAttribute; near: number };
  const slots: Slot[][] = [];
  costumes.forEach((c, i) => {
    const list = byMesh[i];
    const pick = (from: string[]) => new THREE.Color(from[Math.floor(r() * from.length)]);
    for (const p of list) {
      // skin from fair to weathered; hair from black through brown to a few greys
      p.walk = [p.wet === 2 ? 2.4 + r() * 0.6 : p.speed ? (p.speed * 1.35) / p.scale / (p.wet ? 0.6 : 1) : 0, r() * Math.PI * 2, r() ** 2, r()];
      p.color = pick(c.palette).multiplyScalar(0.85 + r() * 0.3);
      p.second = pick(c.second ?? ['#ffffff']);
    }
    const size = Math.max(1, list.length);
    const levels = ([0, 1, 2, 3] as Level[]).map((lod): Slot => {
      const geo = c.make(lod);
      const add = (name: string, n: number) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(size * n), n);
        a.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute(name, a);
        return a;
      };
      const walk = add('aWalk', 4), second = add('aSecond', 3);
      const mesh = new THREE.InstancedMesh(geo, material, size);
      mesh.count = 0;
      mesh.setColorAt(0, new THREE.Color());
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = q.peopleCastShadows;
      mesh.receiveShadow = lod < 2;
      mesh.frustumCulled = false;
      mesh.userData.noPick = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const slot: Slot = { mesh, walk, second, near: 0 };
      let drawn = 0;
      mesh.onBeforeShadow = (_r, _o, _c, shadowCamera) => { drawn = mesh.count; if ((shadowCamera as THREE.OrthographicCamera).right <= q.shadowNear) mesh.count = slot.near; };
      mesh.onAfterShadow = () => { mesh.count = drawn; };
      group.add(mesh);
      return slot;
    });
    slots.push(levels);
  });

  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const eye = new THREE.Vector3(1e9, 0, 0);
  const ahead = new THREE.Vector3(0, 0, -1);
  let view = new THREE.PerspectiveCamera(70, 1.6);
  const lay = new THREE.Euler(0, 0, 0, 'YXZ');
  /** Swimmers ride at the surface of whichever pool their floor belongs to. */
  const SWIM_Y = (floor: number) => (floor > -1.5 ? TANKS[5].water : SEA_WATER) - 0.95;
  function write() {
    // From high up (the seats, the museum) the near ring widens a little.
    const lift = 1 + Math.max(0, eye.y - 30) / 300;
    const k = lift * q.detailDistance;
    const d0 = (NEAR * q.detailDistance) ** 2, d1 = (NEARISH * k) ** 2, d2 = (MID * k) ** 2, far2 = (FAR * Math.max(1, q.detailDistance * 0.7)) ** 2;
    // Only people within the sweep of the view are drawn, and those close by, whose shadows may
    // fall into it. The test is level, so that whoever shows in the water is kept too.
    const vf = Math.tan(THREE.MathUtils.degToRad(view.fov / 2)), hf = vf * view.aspect, level = Math.hypot(ahead.x, ahead.z);
    const low = Math.max(0.05, level - Math.abs(ahead.y) * vf), half = Math.atan(hf / low) + 0.12, all = half > 1.4 ? -2 : Math.cos(half);
    const ax = ahead.x / (level || 1), az = ahead.z / (level || 1);
    // the sun's near shadow box (look/sun.ts)
    const box = q.shadowNear, bx = eye.x + ahead.x * box * 0.72, bz = eye.z + ahead.z * box * 0.72, reach = (box * 1.42 + 8) ** 2;
    byMesh.forEach((list, i) => {
      const n = [0, 0, 0, 0];
      // those who stand in the near shadow box go first, so that box can draw them alone
      for (const inBox of [true, false]) {
      for (const p of list) {
        const dx = eye.x - p.x, dz = eye.z - p.z, dy = eye.y - p.y;
        const dd = dx * dx + dz * dz + dy * dy;
        if (dd > far2 || ((p.x - bx) ** 2 + (p.z - bz) ** 2 < reach) !== inBox) continue;
        if (dd > 1800 && -dx * ax - dz * az < all * Math.sqrt(dx * dx + dz * dz)) continue;
        // People right on top of the viewer step out of sight.
        if (Math.abs(dy - 5) < 6 && dx * dx + dz * dz < 3.5 * 3.5) continue;
        const lod = dd < d0 ? 0 : dd < d1 ? 1 : dd < d2 ? 2 : 3;
        const { mesh, walk, second } = slots[i][lod];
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
        walk.setXYZW(j, ...p.walk!);
        second.setXYZ(j, p.second!.r, p.second!.g, p.second!.b);
      }
      if (inBox) n.forEach((k, lod) => { slots[i][lod].near = k; });
      }
      for (let lod = 0; lod < LODS; lod++) {
        const { mesh, walk, second } = slots[i][lod];
        mesh.count = n[lod];
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, n[lod] * 16);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.clearUpdateRanges();
        mesh.instanceColor!.addUpdateRange(0, n[lod] * 3);
        mesh.instanceColor!.needsUpdate = true;
        for (const a of [walk, second]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, n[lod] * a.itemSize);
          a.needsUpdate = true;
        }
      }
    });
  }
  write();

  function update(dt: number, camera: THREE.PerspectiveCamera) {
    camera.updateMatrixWorld();
    view = camera;
    eye.setFromMatrixPosition(camera.matrixWorld);
    ahead.set(0, 0, -1).transformDirection(camera.matrixWorld);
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

