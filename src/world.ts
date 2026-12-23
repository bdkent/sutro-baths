import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createSun, type Sun } from './look/sun';
import { Balusters, Bulbs, C, circleTexture, glassGlow, labelSprite, mat, type BuildCtx, type SeatSpot } from './kit';
import { FloorPlan } from './floors';
import { BAY, BLOCKS, HALL, NICHE, type Block } from './siteplan';
import { buildShell } from './models/shell';
import { buildTanks } from './models/tanks';
import { buildStands } from './models/stands';
import { buildStairHall } from './models/stairhall';
import { buildMuseum } from './models/museum';
import { buildPowerhouse } from './models/powerhouse';
import { buildBeach } from './models/beach';
import { buildSite } from './models/site';
import { buildCliffHouse } from './models/cliffhouse';
import { buildPlants } from './models/plants';
import { rng } from './models/common';

/** Axis-aligned solid the visitor cannot walk through. */
export interface Collider { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number }

export interface Label { sprite: THREE.Sprite; block: Block | null }

export interface World {
  root: THREE.Group;
  colliders: Collider[];
  labels: Label[];
  /** Every walkable floor height at (x, z). */
  floorsAt(x: number, z: number): number[];
  setNight(night: boolean): void;
  update(dt: number): void;
  sun: Sun;
  /** The great tank, the smaller pools and the sea, restyled by src/look/water.ts. */
  water: THREE.Mesh;
  still: THREE.Mesh[];
  ocean: THREE.Mesh;
  /** People sitting: benches, restaurant, depot. */
  seats: SeatSpot[];
  /** Flagpole feet. */
  poles: [number, number, number][];
}

export function buildWorld(): World {
  const root = new THREE.Group();
  const colliders: Collider[] = [];
  const labels: Label[] = [];
  const animated: ((dt: number, t: number) => void)[] = [];
  const nightFns: ((night: boolean) => void)[] = [];
  const lamps: [number, number, number, number][] = [];
  const ctx: BuildCtx = {
    root,
    bulbs: new Bulbs(),
    balusters: new Balusters(),
    floors: new FloorPlan(),
    seats: [],
    plants: [],
    arcLamp(x, y, z, hang = 0) { lamps.push([x, y, z, hang]); },
    solid(x0, x1, z0, z1, y0, y1) {
      colliders.push({ minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), minY: y0, maxY: y1 });
    },
    animate(fn) { animated.push(fn); },
    onNight(fn) { nightFns.push(fn); },
  };

  // The ground first: later modules rest things on it, and sea lions look for their rocks.
  buildSite(ctx);
  buildBeach(ctx);
  const { poles } = buildShell(ctx);
  const tanks = buildTanks(ctx);
  buildStands(ctx);
  buildStairHall(ctx);
  poles.push(...buildMuseum(ctx).poles);
  buildPowerhouse(ctx);
  poles.push(...buildCliffHouse(ctx).poles, [-272, 34, -364]);

  // Arc lamps over the tanks and the seats: 56 of them, by the published count,
  // with those on the staircase and in the museum
  for (let n = 1; n < HALL.bays; n++) for (const x of n % 2 ? [22, 98, 136] : [58, 117]) lamps.push([x, 38, -n * BAY, 8]);
  for (let n = 7; n < HALL.bays; n += 2) lamps.push([195, 62, -n * BAY, 8]);
  for (let n = 7; n < HALL.bays; n += 2) lamps.push([160.5, 24, -n * BAY, 22]);
  // An enclosed arc lamp as in the photographs of 1896: a broad enamelled reflector, the
  // clockwork that fed the carbons in a can above it, and an opal globe held by two rods.
  const globe = mat('#f3f0e6', { roughness: 0.2 }), iron = mat('#2f2c2a', { metalness: 0.4, roughness: 0.5 }), pan = mat('#d8d4c6', { side: THREE.DoubleSide, roughness: 0.4 });
  const lathe = (p: [number, number][], n: number) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n);
  const globeGeo = lathe([[0.02, -0.74], [0.3, -0.68], [0.55, -0.48], [0.7, -0.18], [0.71, 0.1], [0.6, 0.38], [0.42, 0.58], [0.36, 0.66]], 18);
  const hoodGeo = lathe([[2.05, 0.4], [2.11, 0.44], [2.08, 0.49], [1.9, 0.56], [1.45, 0.74], [1.0, 0.92], [0.62, 1.02], [0.44, 1.05]], 28);
  const canGeo = lathe([[0.02, -0.86], [0.1, -0.84], [0.13, -0.76], [0.05, -0.7], [0.36, 0.64], [0.4, 0.72], [0.4, 1.04], [0.47, 1.06], [0.47, 1.16], [0.42, 1.2], [0.42, 1.85], [0.46, 1.88], [0.46, 1.96], [0.42, 2.0], [0.42, 2.62], [0.5, 2.66], [0.5, 2.74], [0.3, 2.92], [0.09, 3.02], [0.06, 3.2], [0.02, 3.22]].slice(4) as [number, number][], 16);
  const cage = mergeGeometries([...[-1, 1].map((s) => new THREE.CylinderGeometry(0.03, 0.03, 1.62, 6).translate(s * 0.78, -0.1, 0)), new THREE.BoxGeometry(1.62, 0.06, 0.08).translate(0, -0.86, 0), new THREE.CylinderGeometry(0.12, 0.16, 0.14, 10).translate(0, -0.8, 0), new THREE.TorusGeometry(0.17, 0.035, 6, 12).translate(0, 3.36, 0)])!;
  const rodGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 6);
  let turn = 0;
  for (const [x, y, z, hang] of lamps) {
    const put = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = m !== globe; root.add(o); };
    turn += 0.7;
    put(globeGeo, globe); put(hoodGeo, pan); put(canGeo, iron); put(cage, iron);
    if (hang) { const r = new THREE.Mesh(rodGeo, iron); r.scale.y = hang - 1; r.position.set(x, y + 3 + hang / 2, z); root.add(r); }
    // several points per arc, so the light map knows how much brighter they are than a carbon lamp
    for (let k = 0; k < 9; k++) ctx.bulbs.add(x + Math.cos(k * 0.7) * k * 1.1, k < 1 ? y : -500 + Math.min(y, 40), z + Math.sin(k * 0.7) * k * 1.1);
  }
  // some 750 carbon lamps along the galleries and the staircase
  const { bulbs } = ctx;
  bulbs.line({ x: 154, y: 12.2, z: -146 }, { x: 154, y: 12.2, z: -HALL.d + 10 }, 8);
  bulbs.line({ x: 4, y: 12.2, z: -72.4 }, { x: 134, y: 12.2, z: -72.4 }, 8);
  bulbs.line({ x: 217, y: 47, z: -150 }, { x: 217, y: 47, z: -HALL.d + 10 }, 8);
  for (const y of [38, 50, 61]) for (const z of [-96.6, -133.4]) bulbs.line({ x: 197, y, z: z < -115 ? z + 0.8 : z - 0.8 }, { x: 253, y, z: z < -115 ? z + 0.8 : z - 0.8 }, 5);
  bulbs.line({ x: 4, y: 12.4, z: -HALL.d + 10.2 }, { x: 154, y: 12.4, z: -HALL.d + 10.2 }, 5);
  for (let i = 0; i <= 14; i++) { const a = Math.PI - (i / 14) * Math.PI; bulbs.add(NICHE.x + Math.cos(a) * 8.6, 26 + Math.sin(a) * 6, -HALL.d + 4.6); }
  for (const y of [23.6, 34.6]) { bulbs.line({ x: 2, y, z: -50.8 }, { x: 31, y, z: -50.8 }, 5); }

  buildPlants(ctx);
  root.add(...ctx.balusters.build());

  // --- The sea --------------------------------------------------------------------------
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), new THREE.MeshStandardMaterial({ color: '#3d6e7e' }));
  ocean.rotation.x = -Math.PI / 2;
  root.add(ocean);

  // --- Name labels -----------------------------------------------------------------------
  const labelY: Record<string, number> = { museum: 84, entrance: 122, 'cliff-house': 250, powerhouse: 84, settling: 20, seats: 44, 'south-seats': 44, stairs: 60, orchestrion: 48, restaurant: 44, suits: 60, plunge: 13, promenade: 24, slides: 36 };
  for (const b of BLOCKS) {
    const s = labelSprite(b.name.replace(/^The /, ''), b.confidence === 'guess' ? 'position guessed' : undefined);
    const outdoors = ['cliff-house', 'entrance', 'powerhouse', 'settling'].includes(b.id);
    if (outdoors) s.scale.multiplyScalar(b.id === 'cliff-house' ? 3 : 1.6);
    s.position.set(b.id === 'seats' ? 190 : b.x, labelY[b.id] ?? 12, b.id === 'seats' ? -245 : b.z);
    root.add(s);
    labels.push({ sprite: s, block: b });
  }

  // --- Lamps as points of light --------------------------------------------------------------
  const vis: number[] = [];
  for (let i = 0; i < bulbs.pts.length; i += 3) if (bulbs.pts[i + 1] > -100) vis.push(bulbs.pts[i], bulbs.pts[i + 1], bulbs.pts[i + 2]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vis, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffd9a0', size: 1.1, sizeAttenuation: true, map: circleTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  points.frustumCulled = false;
  points.userData.glow = bulbs.pts.map((v, i) => (i % 3 === 1 && v < -100 ? v + 500 : v));
  root.add(points);

  const sun = createSun();
  root.add(sun);

  // A few real lights for shape at night; the rest is a baked map of the lamps (look/surfaces.ts)
  const nightLights: THREE.PointLight[] = [];
  for (const [x, y, z, k] of [[60, 34, -130, 1], [90, 34, -215, 1], [40, 34, -280, 1], [120, 30, -318, 0.8], [190, 50, -200, 1], [190, 50, -300, 1], [225, 58, -115, 0.6], [195, 86, -60, 0.7]] as const) {
    const l = new THREE.PointLight('#ffc98a', 60 * k, 190, 1);
    l.position.set(x, y, z);
    l.userData.k = k;
    l.visible = false;
    root.add(l);
    nightLights.push(l);
  }

  function setNight(night: boolean) {
    points.visible = night;
    glassGlow.value = night ? 1 : 0;
    for (const l of nightLights) l.visible = night;
    for (const fn of nightFns) fn(night);
  }

  let t = 0;
  function update(dt: number) {
    t += dt;
    for (const fn of animated) fn(dt, t);
  }

  // shuffle the seats so any share of them is spread over the whole hall
  const r = rng(5);
  for (let i = ctx.seats.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ctx.seats[i], ctx.seats[j]] = [ctx.seats[j], ctx.seats[i]]; }
  return {
    root, colliders, labels, floorsAt: (x, z) => ctx.floors.at(x, z), setNight, update, sun,
    water: tanks.great, still: tanks.still, ocean, seats: ctx.seats, poles,
  };
}
