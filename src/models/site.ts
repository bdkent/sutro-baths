import * as THREE from 'three';
import { DEPOT, depotAt, HALL, LEVEL, POWERHOUSE, SETTLING } from '../siteplan';
import { asGlass, beam, bx, C, cyl, glass, mat, planks, Skin, slab, type BuildCtx } from '../kit';
import { flight, rng, sign } from './common';
import { buildGround, buildRocks, groundAt, groundMaterial, ROAD, ROCKS, standable, YARD_POND } from './terrain';

// Everything outdoors but the Cliff House: ground, rocks and sea lions, the
// seawall and breakwater, the settling pond, the road with its streetcar
// tracks and depot, and Sutro Heights above.

export function buildSite(ctx: BuildCtx) {
  const { root, floors } = ctx;
  const gm = groundMaterial();
  root.add(buildGround(gm), buildRocks(gm));
  floors.always(standable);
  const stone = mat(C.concrete), deck = planks(), wood = mat('#7d6547'), wall = mat(C.cream), trim = mat(C.trim), slate = mat(C.slate), rail = mat(C.rail);
  const r = rng(17);

  // --- Seawall along the cove, and the breakwater out to Fisherman's Rock --------------------------
  const wallRun = (x0: number, z0: number, x1: number, z1: number, w: number, top: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0);
    const n = Math.ceil(len / 30);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const m = bx(-w / 2, w / 2, -16, top - 0.8, -len / n / 2, len / n / 2, stone);
      m.position.set(x0 + (x1 - x0) * f, (top - 0.8 - 16) / 2, z0 + (z1 - z0) * f); m.rotation.y = a; root.add(m);
      const c = bx(-w / 2 - 0.6, w / 2 + 0.6, 0, 0.8, -len / n / 2, len / n / 2 - 0.25, stone);
      c.position.set(x0 + (x1 - x0) * f, top - 0.4, z0 + (z1 - z0) * f); c.rotation.y = a; root.add(c);
    }
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
    floors.fn(Math.min(x0, x1) - w, Math.max(x0, x1) + w, Math.min(z0, z1) - w, Math.max(z0, z1) + w, (x, z) => {
      const t = (x - x0) * ux + (z - z0) * uz, d = Math.abs((x - x0) * uz - (z - z0) * ux);
      return t >= -1 && t <= len + 1 && d <= w / 2 ? top : null;
    });
  };
  wallRun(-48, -112, -48, -326, 9, 9.5);
  wallRun(-48, -326, -236, -360, 11, 11);
  ctx.balusters.run(root, rail, -44.4, -118, -44.4, -322, 9.5, 9.5, 8);
  // steps up onto it from the beach
  flight(ctx, 'z', -99, -111.4, -51, -45, Math.max(1, groundAt(-48, -99)), 9.5, { tread: stone, fillTo: -4 });

  // --- Settling pond: the corner between the hall, the boiler house and a curved wall ------------
  const still = new THREE.MeshStandardMaterial({ color: '#3a5248', roughness: 0.18 });
  still.userData.noLook = true;
  const pond = (pts: [number, number][], y: number) => {
    const w = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))), still);
    w.rotation.x = -Math.PI / 2; w.position.y = y; w.receiveShadow = true; root.add(w);
  };
  {
    const { x, z, rx, rz, water } = SETTLING, edge = -HALL.d - 0.9, east = POWERHOUSE.x0;
    // walk the ellipse from the hall's north wall round to the boiler house
    const a0 = Math.PI - Math.asin((edge - z) / rz), a1 = 2 * Math.PI - Math.acos(Math.min(1, (east - x) / rx));
    const at = (f: number, k = 1): [number, number] => { const a = a0 + (a1 - a0) * f; return [x + Math.cos(a) * rx * k, z + Math.sin(a) * rz * k]; };
    const n = 34, rim = Array.from({ length: n + 1 }, (_, i) => at(i / n));
    pond([...rim.filter(([, pz]) => pz < edge), [east, Math.min(edge, rim[n][1])], [east, edge], [rim[0][0], edge]], water);
    for (let i = 0; i < n; i++) {
      const [ax, az] = rim[i], [bx1, bz] = rim[i + 1];
      root.add(beam([ax, 5, az], [bx1, 5, bz], 3.6, 9, stone), beam([ax, 9.4, az], [bx1, 9.4, bz], 4.4, 0.7, stone));
    }
    for (let i = 0; i <= 18; i++) { const [px, pz] = at(i / 18, 0.98); ctx.solid(px - 5, px + 5, pz - 5, pz + 5, 0, 10); }
    // the sluice house at the corner of the hall
    root.add(bx(-10, 5, 2, 10.6, -HALL.d - 12.5, -HALL.d - 0.8, stone), bx(-4.5, 0.5, 10.6, 14.4, -HALL.d - 9.5, -HALL.d - 4.1, wood), bx(-5.2, 1.2, 14.4, 14.9, -HALL.d - 10.2, -HALL.d - 3.5, deck));
    ctx.solid(-10, 5, -HALL.d - 12.5, -HALL.d, 0, 15);
  }
  // --- The half-round pond before the pavilion, with a broad coping ------------------------------
  {
    const { x, z, r: R, water } = YARD_POND, n = 26;
    const rim = Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = -Math.PI / 2 + (i / n) * Math.PI; return [x + Math.cos(a) * R, z + Math.sin(a) * R]; });
    pond([...rim].reverse(), water);
    const all: [number, number][] = [...rim, rim[0]];
    for (let i = 0; i < all.length - 1; i++) root.add(beam([all[i][0], 43.2, all[i][1]], [all[i + 1][0], 43.2, all[i + 1][1]], 2.4, 4, mat(C.trim)));
    for (let i = 0; i < 14; i++) { const a = -Math.PI / 2 + ((i + 0.5) / 14) * Math.PI; ctx.solid(x + Math.cos(a) * (R - 5) - 5, x + Math.cos(a) * (R - 5) + 5, z + Math.sin(a) * (R - 5) - 5, z + Math.sin(a) * (R - 5) + 5, 38, 46); }
    ctx.solid(x - 1, x + 30, z - 30, z + 30, 38, 46);
    for (const k of [-34, -20, 20, 34]) ctx.plants.push({ x: x - 5, y: 44, z: z + k, kind: 'palm', size: 0.9 });
  }

  // --- Wooden stairs down the bluff from the road to the beach ------------------------------------
  {
    const x0 = -31, x1 = -25;
    const top = groundAt(-28, 98);
    const n: [number, number, number, number][] = [[96, 67, top, 63], [62, 33, 63, 35], [28, 2, 35, Math.max(8, groundAt(-28, 0) + 0.4)]];
    n.forEach(([a, b, ya, yb], i) => {
      flight(ctx, 'z', a, b, x0, x1, ya, yb, { tread: wood, rails: [0, 1], railMat: wood });
      for (const f of [0.3, 0.7]) { const z = a + (b - a) * f, y = ya + (yb - ya) * f; for (const x of [x0 + 0.3, x1 - 0.3]) root.add(bx(x - 0.3, x + 0.3, groundAt(x, z) - 3, y - 0.4, z - 0.3, z + 0.3, wood)); }
      const next = n[i + 1];
      if (next) { root.add(bx(x0, x1, yb - 0.4, yb, next[0], b, wood)); floors.rect(x0, x1, next[0], b, yb); for (const x of [x0 + 0.3, x1 - 0.3]) root.add(bx(x - 0.3, x + 0.3, groundAt(x, b) - 3, yb, b - 2, b - 1.4, wood)); }
    });
    root.add(bx(x0, x1, top - 0.5, top, 96, 101, wood)); floors.rect(x0, x1, 96, 102, top);
  }

  // --- The road: plank sidewalk at the entrance, streetcar tracks, depot, a few carriages ----------
  const S = LEVEL.street;
  {
    const walk: [number, number][] = [[120, 99.5], [221.8, 99.5], [221.8, 84], depotAt(1, 0), depotAt(DEPOT.len, 0), depotAt(DEPOT.len, 13), depotAt(24, 13), [120, 110]];
    root.add(slab(walk.reverse(), S + 0.06, 1.2, deck));
    floors.fn(120, 450, -40, 112, (x, z) => (inside(walk, x, z) ? S : null));
  }
  const steel = mat('#5a5650', { metalness: 0.6, roughness: 0.45 }), tie = mat('#5f4d3a');
  for (let i = 0; i < 4; i++) {
    const [ax, az, ay] = ROAD[i], [bx1, bz, by] = ROAD[i + 1];
    if (bx1 < 200) break;
    const len = Math.hypot(bx1 - ax, bz - az), nx = (bz - az) / len, nz = -(bx1 - ax) / len;
    for (const o of [-8.4, -3.6, 3.6, 8.4]) root.add(beam([ax + nx * o, ay + 0.12, az + nz * o], [bx1 + nx * o, by + 0.12, bz + nz * o], 0.3, 0.24, steel));
    for (let d = 0; d < Math.min(len, 380); d += 5) { const f = d / len; for (const o of [-6, 6]) { const m = bx(-4, 4, -0.2, 0.08, -0.45, 0.45, tie); m.position.set(bx1 + (ax - bx1) * f + nx * o, by + (ay - by) * f + 0.04, bz + (az - bz) * f + nz * o); m.rotation.y = Math.atan2(-nz, nx); root.add(m); } }
  }
  depot(ctx);
  { const [x, z] = depotAt(128, 30); streetcar(ctx, x, z, S + 0.05, DEPOT.turn); }
  carriage(ctx, 120, 134, S, -Math.PI / 2); carriage(ctx, 100, 168, groundAt(100, 168), 0.35); carriage(ctx, 78, 226, groundAt(78, 226), 0.1); { const [x, z] = depotAt(34, 47); carriage(ctx, x, z, S, Math.PI / 2 + DEPOT.turn); }

  // --- The board fence along the car line above the yard ---------------------------------------------
  {
    const run: [number, number][] = [depotAt(DEPOT.len + 6, 9), [560, -56], [700, -98], [900, -158], [1100, -214]], white = mat(C.trim);
    for (let i = 0; i < run.length - 1; i++) {
      const [ax, az] = run[i], [bx1, bz] = run[i + 1], n = Math.ceil(Math.hypot(bx1 - ax, bz - az) / 9);
      for (let k = 0; k < n; k++) {
        const p = (f: number): [number, number, number] => { const x = ax + (bx1 - ax) * f, z = az + (bz - az) * f; return [x, groundAt(x, z), z]; };
        const a = p(k / n), b = p((k + 1) / n);
        root.add(beam([a[0], a[1] + 2.6, a[2]], [b[0], b[1] + 2.6, b[2]], 0.3, 5.6, white), bx(a[0] - 0.4, a[0] + 0.4, a[1] - 2, a[1] + 6.2, a[2] - 0.4, a[2] + 0.4, white));
      }
    }
  }

  // --- Sutro Heights: parapet, lookout, cypresses ------------------------------------------------
  const para: [number, number][] = [[356, 694], [262, 594], [184, 512], [186, 430], [204, 350], [262, 316], [380, 302], [448, 313], [560, 313]];
  for (let i = 0; i < para.length - 1; i++) {
    const [ax, az] = para[i], [bx1, bz] = para[i + 1], ya = groundAt(ax, az) + 1, yb = groundAt(bx1, bz) + 1;
    const n = Math.max(2, Math.round(Math.hypot(bx1 - ax, bz - az) / 9));
    root.add(beam([ax, ya - 4, az], [bx1, yb - 4, bz], 2.4, 10, mat('#b5aa92')), beam([ax, ya + 1.2, az], [bx1, yb + 1.2, bz], 3, 0.6, trim));
    for (let k = 0; k <= n; k++) { const f = k / n; root.add(bx(ax + (bx1 - ax) * f - 1, ax + (bx1 - ax) * f + 1, ya + (yb - ya) * f, ya + (yb - ya) * f + 2.9, az + (bz - az) * f - 1, az + (bz - az) * f + 1, trim)); }
  }
  {
    const x = 501, z = 372, y = groundAt(x, z) + 14; // where the 1907 postcard from the north sights it
    root.add(bx(x - 9, x + 9, y - 18, y + 26, z - 9, z + 9, wall), bx(x - 10.5, x + 10.5, y + 26, y + 27.4, z - 10.5, z + 10.5, trim));
    for (const sx of [-8, 8]) for (const sz of [-8, 8]) root.add(bx(x + sx - 0.6, x + sx + 0.6, y + 27, y + 38, z + sz - 0.6, z + sz + 0.6, trim));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(15, 11, 4), slate); roof.rotation.y = Math.PI / 4; roof.position.set(x, y + 43.5, z); roof.castShadow = true;
    root.add(roof, cyl(0.25, 0.15, 14, trim, x, y + 48, z, 6));
    for (const zz of [-9.2]) for (const k of [-4.5, 0, 4.5]) for (const h of [-8, 4, 16]) root.add(bx(x + k - 1.2, x + k + 1.2, y + h, y + h + 6.5, z + zz, z + zz + 0.4, mat('#39454a', { roughness: 0.3 })));
  }
  for (let i = 0; i < 95; i++) {
    const x = 300 + r() * 560, z = 372 + r() * 300;
    if (Math.abs(x - 501) < 24 && z < 410) continue;
    ctx.plants.push({ x, y: groundAt(x, z) - 1, z, kind: 'tree', size: 1.1 + r() * 0.8 });
  }
  for (let i = 0; i < 26; i++) { const x = 760 + r() * 420, z = -330 + r() * 300; ctx.plants.push({ x, y: groundAt(x, z) - 1, z, kind: 'tree', size: 0.6 + r() * 0.5 }); }

  // --- Sea lions on Seal Rocks, gulls over them ---------------------------------------------------
  {
    const body = new THREE.CapsuleGeometry(1.5, 5.2, 4, 10).rotateZ(Math.PI / 2 - 0.22);
    const list = ROCKS.filter((k) => k.white), N = 74;
    const m = new THREE.InstancedMesh(body, mat('#4b3b2e', { roughness: 0.6 }), N);
    const rc = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const rocks = root.children.find((o) => (o as THREE.Group).isGroup && o.userData.dynamic) as THREE.Group;
    rocks.updateMatrixWorld(true);
    for (let i = 0; i < N; i++) {
      const R = list[i % list.length], a = r() * Math.PI * 2, d = Math.sqrt(r()) * R.r * 0.62, x = R.x + Math.cos(a) * d, z = R.z + Math.sin(a) * d;
      rc.set(new THREE.Vector3(x, 200, z), down);
      const hit = rc.intersectObject(rocks, true)[0];
      const y = hit && hit.point.y > 2 ? hit.point.y + 0.9 : -20;
      m.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set((r() - 0.5) * 0.3, r() * 6.3, (r() - 0.5) * 0.4)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.7 + r() * 0.6)));
    }
    m.castShadow = true; m.userData.noPick = true; root.add(m);
  }
  {
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, 0, 0, -0.5, 2.4, 0.5, -0.35, 0, 0, 0.5, 2.4, 0.5, -0.35, 1.2, 0.42, 0.35, 0, 0, -0.5, 0, 0, 0.5, -2.4, 0.5, -0.35, 0, 0, 0.5, -1.2, 0.42, 0.35, -2.4, 0.5, -0.35, -0.18, 0, 1.1, 0.18, 0, 1.1, 0, 0, -1.2], 3));
    wing.computeVertexNormals();
    const N = 46, m = new THREE.InstancedMesh(wing, new THREE.MeshStandardMaterial({ color: '#f1f1ec', side: THREE.DoubleSide, roughness: 0.8 }), N);
    (m.material as THREE.Material).userData.noLook = true;
    const g = Array.from({ length: N }, (_, i) => ({ cx: i < 26 ? -640 + r() * 160 : -120 + r() * 160, cz: i < 26 ? 200 + r() * 220 : -420 + r() * 700, R: 30 + r() * 120, y: 46 + r() * 120, w: (0.1 + r() * 0.16) * (r() < 0.5 ? -1 : 1), p: r() * 6.3 }));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    m.frustumCulled = false; m.userData.noPick = m.userData.dynamic = true; root.add(m);
    ctx.animate((_dt, t) => {
      g.forEach((b, i) => {
        const a = b.p + t * b.w, s = Math.sign(b.w);
        const flap = 1 + Math.max(0, Math.sin(t * 0.4 + b.p * 3)) * Math.sin(t * 9 + b.p) * 0.9;
        m.setMatrixAt(i, m4.compose(new THREE.Vector3(b.cx + Math.cos(a) * b.R, b.y + Math.sin(a * 2 + b.p) * 6, b.cz + Math.sin(a) * b.R), q.setFromEuler(e.set(0, -a + (s > 0 ? Math.PI : 0), -0.35)), new THREE.Vector3(1.1, 1.1 * flap, 1.1)));
      });
      m.instanceMatrix.needsUpdate = true;
    });
  }
}

const inside = (poly: [number, number][], x: number, z: number) => {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i], [cx, cz] = poly[j];
    if (az > z !== cz > z && x < ((cx - ax) * (z - az)) / (cz - az) + ax) odd = !odd;
  }
  return odd;
};

/** Building in a frame turned about (ox, oz): x' runs along the turned front and z' out from it. */
function turned(ctx: BuildCtx, ox: number, oz: number, turn: number) {
  const c = Math.cos(turn), s = Math.sin(turn), root = new THREE.Group();
  root.position.set(ox, 0, oz); root.rotation.y = turn; ctx.root.add(root);
  const at = (x: number, z: number): [number, number] => [ox + x * c + z * s, oz - x * s + z * c];
  return {
    root,
    /** A floor given by a function of the frame's own x and z. */
    floor(f: (x: number, z: number) => number | null) {
      ctx.floors.fn(ox - 40, ox + 260, oz - 160, oz + 20, (X, Z) => f((X - ox) * c - (Z - oz) * s, (X - ox) * s + (Z - oz) * c));
    },
    arcLamp(x: number, y: number, z: number, hang?: number) { const [X, Z] = at(x, z); ctx.arcLamp(X, y, Z, hang); },
    seats: { push(q: { x: number; y: number; z: number; ry: number }) { const [X, Z] = at(q.x, q.z); ctx.seats.push({ ...q, x: X, z: Z, ry: q.ry + turn }); } },
    /** Solids stay square to the world's grid, so a long wall goes in as a row of small ones. */
    solid(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) {
      const n = Math.max(1, Math.ceil((x1 - x0) / 3)), m = Math.max(1, Math.ceil((z1 - z0) / 3)), a = (x1 - x0) / n / 2, b = (z1 - z0) / m / 2;
      for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
        const [X, Z] = at(x0 + a * (2 * i + 1), z0 + b * (2 * k + 1)), hx = (a * c + b * s) * 0.9, hz = (a * s + b * c) * 0.9;
        ctx.solid(X - hx, X + hx, Z - hz, Z + hz, y0, y1);
      }
    },
  };
}

/**
 * The depot of Sutro's electric line: one long painted front continuing the
 * entrance, after a 1907 postcard. The waiting room behind the wide doorway can
 * be walked into; a rockwork grotto, for a side entrance, stands beside the temple.
 */
function depot(whole: BuildCtx) {
  // built in its own frame: x along the front from the entrance's corner, z out toward the road
  const ctx = turned(whole, DEPOT.x, DEPOT.z, DEPOT.turn);
  const D = { x0: 0, x1: DEPOT.len, z0: -DEPOT.depth, z1: 0, step: DEPOT.step }, IN = 50;
  const { root } = ctx, S = LEVEL.street, top = S + DEPOT.h;
  const wall = mat(C.cream), trim = mat(C.trim), wood = mat(C.truss), bench = mat(C.bench), pane = mat('#39454a', { roughness: 0.3 }), roofing = mat(C.redroof, { side: THREE.DoubleSide }), rock = mat('#7a4a38', { roughness: 1 });
  const DOOR = { x0: 36, x1: 56, h: 15.4 }, GROT = { x: 11, r: 7 };
  const r = rng(9);
  // the west end is cut off slantwise to clear the entrance buildings
  const plan: [number, number][] = [[GROT.x + GROT.r, 0], [D.x1, 0], [D.x1, D.z0], [IN, D.z0], [42, -25]];
  root.add(slab(plan, S + 0.5, 54, mat('#b7ab92', { surface: 'paving' })));
  ctx.floor((x, z) => (z < 0.6 && z > D.z0 + 1 && x < D.x1 - 1 && x > (z > -25 ? 20 - z * 0.92 : 43 - (z + 25) * 0.62) ? S + 0.5 : null));
  root.add(bx(IN, D.x1, S - 53, top - 2, D.z0, D.z0 + 0.8, wall), bx(D.x1 - 0.8, D.x1, S - 1, top, D.z0, D.z1, wall));
  ctx.solid(IN, D.x1, D.z0, D.z0 + 0.8, S - 4, top); ctx.solid(D.x1 - 0.8, D.x1, D.z0, D.z1, S - 4, top);
  for (const [a, b] of [[plan[4], plan[3]], [plan[0], plan[4]]] as const) {
    const n = 5;
    root.add(beam([a[0], S + 10.8, a[1]], [b[0], S + 10.8, b[1]], 0.8, 23.6, wall));
    for (let i = 0; i < n; i++) { const x = a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, z = a[1] + ((b[1] - a[1]) * (i + 0.5)) / n; ctx.solid(x - 2, x + 2, z - 2, z + 2, S - 4, top); }
  }
  for (let x = IN + 12; x < D.x1 - 6; x += 16) root.add(bx(x - 2.4, x + 2.4, S + 5, S + 13, D.z0 - 0.3, D.z0 + 1.1, trim), bx(x - 1.9, x + 1.9, S + 5.5, S + 12.5, D.z0 - 0.4, D.z0 + 1.2, pane));

  // the front, in two lengths; the eastern one steps forward a foot and a half
  for (const [x0, x1, z, text] of [[D.x0 + 1, D.step, D.z1, 'TAKE THE  ELECTRIC CARS  FOR  GOLDEN GATE PARK  AND  CITY'], [D.step, D.x1, D.z1 + 1.6, 'SUTRO  RAILROAD  CO.']] as const) {
    let runs: [number, number][] = [[x0, x1]];
    if (x0 < D.step) runs = [[x0, GROT.x - GROT.r], [GROT.x + GROT.r, DOOR.x0], [DOOR.x1, x1]];
    for (const [a, b] of runs) { root.add(bx(a, b, S - 1, S + 16, z - 0.8, z, wall)); ctx.solid(a, b, z - 1, z + 0.2, S - 2, top); }
    root.add(bx(x0, x1, S + 16, top, z - 0.8, z, wall));
    // plinth, frieze, cornice, and a parapet of little balusters
    for (const [a, b] of runs) root.add(bx(a, b, S - 0.5, S + 1.6, z, z + 0.3, trim));
    root.add(bx(x0, x1, S + 16, S + 16.6, z, z + 0.5, trim), bx(x0 - 0.4, x1 + 0.4, S + 21, S + 22.2, z, z + 1.3, trim), bx(x0 - 0.2, x1 + 0.2, top + 2.4, top + 3, z - 1, z + 0.5, trim), bx(x0, x1, top, top + 0.4, z - 0.9, z + 0.3, trim));
    for (let x = x0 + 0.8; x < x1; x += 1.5) root.add(bx(x - 0.3, x + 0.3, top + 0.4, top + 2.4, z - 0.6, z, trim));
    const n = Math.round((x1 - x0) / 24);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      if (x > DOOR.x0 - 2 && x < DOOR.x1 + 2 || Math.abs(x - GROT.x) < GROT.r + 2) continue;
      root.add(bx(x - 0.9, x + 0.9, S - 0.5, S + 16, z, z + 0.6, trim), bx(x - 1.2, x + 1.2, S + 15, S + 16, z, z + 0.8, trim));
    }
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
      if (x > DOOR.x0 - 6 && x < DOOR.x1 + 6 || Math.abs(x - GROT.x) < GROT.r + 5) continue;
      root.add(bx(x - 4, x + 4, S + 3.6, S + 11.4, z, z + 0.35, trim));
      for (const k of [-1.9, 1.9]) root.add(bx(x + k - 1.5, x + k + 1.5, S + 4.2, S + 10.8, z + 0.3, z + 0.45, pane), bx(x + k - 1.5, x + k + 1.5, S + 7.4, S + 7.7, z + 0.4, z + 0.55, trim), bx(x + k - 1.5, x + k + 1.5, S + 4.2, S + 10.8, z - 0.95, z - 0.85, pane));
    }
    const w = x0 < D.step ? 100 : 58, t = sign(text, w, 2.9, { bg: C.cream, fg: '#4a2c24' });
    t.position.set((x0 + x1) / 2 + (x0 < D.step ? 9 : -6), S + 18.6, z + 0.12); root.add(t);
  }
  root.add(bx(D.step - 0.8, D.step, S - 1, top, D.z1 - 0.8, D.z1 + 1.6, wall), bx(D.x1 - 0.8, D.x1, S - 1, top, D.z1, D.z1 + 1.6, wall));
  // the doorway to the cars
  for (const x of [DOOR.x0, DOOR.x1]) root.add(bx(x - 1, x + 1, S, S + DOOR.h, D.z1 - 1, D.z1 + 0.7, trim));
  // the grotto: a ring of rough rock round a dark arch
  {
    const { x, r: R } = GROT, z = D.z1;
    root.add(bx(x - R, x + R, S, S + 16, z - 5, z - 4.4, mat('#2a1d18')));
    const stone = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 64; i++) {
      const a = (r() * 1.24 - 0.12) * Math.PI, k = R - 1.4 + r() * 2.4, m = new THREE.Mesh(stone, rock), s = 0.9 + r() * 1.1;
      m.scale.set(s, s * 0.8, s); m.rotation.set(r() * 3, r() * 3, r() * 3);
      m.position.set(x + Math.cos(a) * k, S + Math.max(0.4, 6.4 + Math.sin(a) * k), z - 1.5 + r() * 2); m.castShadow = m.receiveShadow = true; root.add(m);
    }
    for (const s of [-1, 1]) for (let y = 0; y < 7; y += 1.5) { const m = new THREE.Mesh(stone, rock); m.scale.set(1.5, 1, 1.4); m.rotation.y = y * 2; m.position.set(x + s * (R - 0.4), S + y + 0.5, z - 0.6); m.castShadow = true; root.add(m); }
    ctx.solid(x - R, x + R, z - 4.6, z + 0.6, S - 2, S + 14);
  }
  // inside: posts, a boarded ceiling line, benches, a long glazed ridge
  for (let x = 72; x < D.x1 - 10; x += 24) { root.add(bx(x - 0.45, x + 0.45, S, top - 2, -19.4, -18.6, wood)); ctx.solid(x - 0.5, x + 0.5, -19.5, -18.5, S, top); }
  for (let x = IN + 4; x < D.x1; x += 12) root.add(bx(x - 0.3, x + 0.3, top - 2.8, top - 2, D.z0, D.z1, wood));
  for (let x = 72; x < 210; x += 24) { root.add(bx(x - 7, x + 7, S + 1.9, S + 2.2, D.z0 + 4, D.z0 + 6, bench)); for (const k of [-6, 6]) root.add(bx(x + k - 0.2, x + k + 0.2, S + 0.5, S + 1.9, D.z0 + 4, D.z0 + 6, bench)); for (const k of [-4.6, -1.6, 1.4, 4.4]) if (r() < 0.6) ctx.seats.push({ x: x + k, y: S + 2.2, z: D.z0 + 5, ry: 0 }); }
  for (const x of [54, 96, 144, 192]) ctx.arcLamp(x, S + 13, -16, 8);
  // the red roof, hipped at the far end, glazed along the ridge
  root.add(slab([[D.x0 + 6, -0.8], [IN + 0.2, -0.8], [IN + 0.2, D.z0], [IN, D.z0], [42, -25]], top - 0.6, 0.8, roofing));
  const roof = new Skin(), lights = new Skin(), zm = (D.z0 + D.z1) / 2, ze = D.z1 - 0.8, zb = D.z0 - 2, y0 = top - 1.2, y1 = top + 8, g = 0.72;
  const zf = ze + (zm - ze) * g, zk = zb + (zm - zb) * g, yg = y0 + (y1 - y0) * g;
  roof.quad([IN, y0, ze], [D.x1, y0, ze], [D.x1, yg, zf], [IN, yg, zf]); roof.quad([D.x1, y0, zb], [IN, y0, zb], [IN, yg, zk], [D.x1, yg, zk]);
  lights.quad([IN, yg, zf], [D.x1, yg, zf], [D.x1, y1, zm], [IN, y1, zm], [0, 0, 80, 2]); lights.quad([D.x1, yg, zk], [IN, yg, zk], [IN, y1, zm], [D.x1, y1, zm], [0, 0, 80, 2]);
  for (const x of [IN + 0.1, D.x1 - 0.1]) roof.tri([x, y0, zb], [x, y0, ze], [x, y1, zm]);
  root.add(roof.mesh(roofing), asGlass(lights.mesh(glass(), false)), bx(IN, D.x1, y1 - 0.2, y1 + 0.4, zm - 0.4, zm + 0.4, trim), bx(IN, D.x1, yg - 0.2, yg + 0.3, zf - 0.3, zf + 0.3, trim), bx(IN, D.x1, yg - 0.2, yg + 0.3, zk - 0.3, zk + 0.3, trim));
}

/** One of the line's electric cars, waiting at the depot. */
function streetcar(ctx: BuildCtx, x: number, z: number, y: number, ry: number) {
  const g = new THREE.Group();
  const body = mat('#7d2f27'), cream = mat('#ead9ae'), dark = mat('#2a2622'), roof = mat('#8f8a7c'), glassy = mat('#4b5a5e', { roughness: 0.2 });
  g.add(bx(-13, 13, 2.4, 5.6, -3.9, 3.9, body), bx(-13, 13, 5.6, 9.6, -3.7, 3.7, glassy), bx(-13.2, 13.2, 9.4, 10.4, -4.1, 4.1, cream), bx(-16.5, 16.5, 10.4, 11, -4.3, 4.3, roof), bx(-12, 12, 11, 12.2, -2, 2, cream), bx(-12.6, 12.6, 12.2, 12.6, -2.5, 2.5, roof), bx(-17, 17, 1.9, 2.4, -3.9, 3.9, dark));
  for (let k = -13; k <= 13; k += 3.25) for (const s of [-1, 1]) g.add(bx(k - 0.25, k + 0.25, 5.4, 9.6, s * 3.75 - 0.15, s * 3.75 + 0.15, cream));
  for (const e of [-1, 1]) { g.add(bx(e * 16.8 - 0.15, e * 16.8 + 0.15, 2.4, 5.6, -3.4, 3.4, body)); for (const s of [-3.3, 3.3]) g.add(bx(e * 16.6 - 0.15, e * 16.6 + 0.15, 5.4, 10.4, s - 0.15, s + 0.15, cream)); }
  for (const a of [-8, 8]) for (const s of [-2.4, 2.4]) { const w = cyl(1.4, 1.4, 0.4, dark, a, 1.2, s, 16); w.rotation.x = Math.PI / 2; w.position.y = 1.4; g.add(w); }
  g.add(beam([0, 12.6, 0], [-14, 21, 0], 0.18, 0.18, dark));
  g.position.set(x, y, z); g.rotation.y = ry;
  ctx.root.add(g);
  ctx.solid(x - 17, x + 17, z - 5, z + 5, y - 2, y + 12);
}

/** A hack with its horse. */
function carriage(ctx: BuildCtx, x: number, z: number, y: number, ry: number) {
  const g = new THREE.Group();
  const dark = mat('#231f1d'), red = mat('#6a2a24'), hide = mat(x % 2 ? '#5a3d28' : '#3a2b20');
  g.add(bx(-2.3, 2.3, 2.8, 5, -3, 3, dark), bx(-2.2, 2.2, 5, 8.4, -2.6, 1.6, mat('#2d2b2c')), bx(-2.5, 2.5, 8.4, 8.8, -2.9, 1.9, dark), bx(-1.8, 1.8, 5, 5.5, 2, 3.2, red));
  for (const [a, b, R] of [[-2.7, -2.4, 2.2], [2.7, -2.4, 2.2], [-2.7, 3, 1.7], [2.7, 3, 1.7]] as const) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.12, 6, 22), dark); t.rotation.y = Math.PI / 2; t.position.set(a, R, b); t.castShadow = true; g.add(t);
    for (let k = 0; k < 5; k++) { const s = bx(-0.05, 0.05, -R, R, -0.05, 0.05, red); s.position.set(a, R, b); s.rotation.x = (k / 5) * Math.PI; g.add(s); }
  }
  for (const s of [-1, 1]) g.add(beam([s * 1.1, 3.4, 3.6], [s * 1.1, 3.6, 11.5], 0.16, 0.16, dark));
  // the horse
  const add = (geo: THREE.BufferGeometry, px: number, py: number, pz: number, rx = 0) => { const m = new THREE.Mesh(geo, hide); m.position.set(px, py, pz); m.rotation.x = rx; m.castShadow = true; g.add(m); };
  add(new THREE.CapsuleGeometry(0.98, 3.4, 5, 12), 0, 4.5, 8.4, Math.PI / 2);
  add(new THREE.CapsuleGeometry(0.46, 2.1, 4, 8), 0, 6.1, 11.4, 0.62); add(new THREE.CapsuleGeometry(0.34, 1.1, 4, 8), 0, 7.2, 12.6, 2);
  for (const s of [-0.6, 0.6]) for (const k of [6.6, 10.2]) { add(new THREE.CylinderGeometry(0.3, 0.17, 4, 7), s, 2, k); }
  add(new THREE.ConeGeometry(0.28, 2.6, 6), 0, 3.9, 6, 0.3 + Math.PI);
  g.position.set(x, y, z); g.rotation.y = ry;
  ctx.root.add(g);
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), cx = x + Math.sin(ry) * 4.5, cz = z + Math.cos(ry) * 4.5;
  ctx.solid(cx - 3 * c - 8.5 * s, cx + 3 * c + 8.5 * s, cz - 8.5 * c - 3 * s, cz + 8.5 * c + 3 * s, y - 1, y + 8);
}
