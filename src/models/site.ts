import * as THREE from 'three';
import { HALL, LEVEL, SETTLING } from '../siteplan';
import { beam, bx, C, cyl, mat, planks, Skin, type BuildCtx } from '../kit';
import { flight, rng, sign } from './common';
import { buildGround, buildRocks, groundAt, groundMaterial, ROAD, ROCKS, standable } from './terrain';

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
  wallRun(-48, -112, -48, -474, 9, 9.5);
  wallRun(-48, -474, -236, -508, 11, 11);
  ctx.balusters.run(root, rail, -44.4, -118, -44.4, -470, 9.5, 9.5, 8);
  // steps up onto it from the beach
  flight(ctx, 'z', -99, -111.4, -51, -45, Math.max(1, groundAt(-48, -99)), 9.5, { tread: stone, fillTo: -4 });

  // --- Settling pond: a curved wall, a plank walk, a sluice --------------------------------------
  {
    const { x, z, r: R } = SETTLING, y = 8.4;
    const w = new THREE.Mesh(new THREE.CircleGeometry(R, 40), new THREE.MeshStandardMaterial({ color: '#33463f', roughness: 0.2 }));
    w.rotation.x = -Math.PI / 2; w.position.set(x, y, z); w.receiveShadow = true; root.add(w);
    w.material.userData.noLook = true;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2, b = ((i + 1) / 40) * Math.PI * 2;
      root.add(beam([x + Math.cos(a) * R, y - 1.6, z + Math.sin(a) * R], [x + Math.cos(b) * R, y - 1.6, z + Math.sin(b) * R], 2.4, 6, stone));
    }
    root.add(bx(x - R - 2, x + R + 2, y + 1.4, y + 1.75, z - 2.2, z + 2.2, deck));
    for (let k = -R; k <= R; k += 8) for (const s of [-1.9, 1.9]) root.add(bx(x + k - 0.25, x + k + 0.25, y - 6, y + 4.6, z + s - 0.2, z + s + 0.2, wood));
    for (const s of [-1.9, 1.9]) root.add(bx(x - R, x + R, y + 4.5, y + 4.8, z + s - 0.15, z + s + 0.15, wood));
    floors.rect(x - R - 2, x + R + 2, z - 1.8, z + 1.8, y + 1.75);
    floors.rect(x - R - 5, x - R - 2, z - 1.8, z + 1.8, y + 0.4); floors.rect(x + R + 2, x + R + 5, z - 1.8, z + 1.8, y + 0.4);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R;
      if (Math.abs(pz - z) > 5) ctx.solid(px - 4, px + 4, pz - 4, pz + 4, 0, y + 1);
    }
    // timber flume from the pond to the great tank
    root.add(bx(24, 30, 5.5, 8.2, z + R - 1, -HALL.d - 0.8, wood));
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
  root.add(bx(120, 330, S - 1.2, S + 0.06, 99.5, 110, deck));
  floors.rect(120, 330, 99.5, 110, S);
  const steel = mat('#5a5650', { metalness: 0.6, roughness: 0.45 }), tie = mat('#5f4d3a');
  for (let i = 0; i < 4; i++) {
    const [ax, az, ay] = ROAD[i], [bx1, bz, by] = ROAD[i + 1];
    if (bx1 < 250) break;
    const len = Math.hypot(bx1 - ax, bz - az), nx = (bz - az) / len, nz = -(bx1 - ax) / len;
    for (const o of [-8.4, -3.6, 3.6, 8.4]) root.add(beam([ax + nx * o, ay + 0.12, az + nz * o], [bx1 + nx * o, by + 0.12, bz + nz * o], 0.3, 0.24, steel));
    for (let d = 0; d < Math.min(len, 380); d += 5) { const f = d / len; for (const o of [-6, 6]) { const m = bx(-4, 4, -0.2, 0.08, -0.45, 0.45, tie); m.position.set(bx1 + (ax - bx1) * f + nx * o, by + (ay - by) * f + 0.04, bz + (az - bz) * f + nz * o); m.rotation.y = Math.atan2(-nz, nx); root.add(m); } }
  }
  // the depot of Sutro's electric line, a long shed open to the road
  {
    const x0 = 270, x1 = 476, z0 = 62, z1 = 98;
    root.add(bx(x0, x1, S - 14, S + 0.5, z0, z1, mat('#b7ab92', { surface: 'paving' })), bx(x0, x1, S, S + 16, z0, z0 + 0.8, wall));
    for (const x of [x0, x1 - 0.8]) root.add(bx(x, x + 0.8, S, S + 16, z0, z1, wall));
    floors.rect(x0, x1, z0 + 1, z1, S + 0.5);
    for (let x = x0; x <= x1; x += 20.6) {
      root.add(bx(x - 0.6, x + 0.6, S, S + 15, z1 - 1.2, z1, trim));
      ctx.solid(x - 0.6, x + 0.6, z1 - 1.2, z1, S, S + 15);
      root.add(bx(x - 0.3, x + 0.3, S + 14, S + 15, z0, z1, mat(C.truss)));
      for (const s of [-1, 1]) root.add(beam([x + s * 0.5, S + 10, z1 - 0.6], [x + s * 4, S + 14, z1 - 0.6], 0.4, 0.4, trim));
    }
    root.add(bx(x0 - 2, x1 + 2, S + 14.6, S + 16.4, z1 - 1.4, z1 + 1.4, trim));
    const roof = new Skin(), zm = (z0 + z1) / 2;
    roof.quad([x0 - 3, S + 16, z1 + 3], [x1 + 3, S + 16, z1 + 3], [x1 + 3, S + 27, zm], [x0 - 3, S + 27, zm]);
    roof.quad([x1 + 3, S + 16, z0 - 3], [x0 - 3, S + 16, z0 - 3], [x0 - 3, S + 27, zm], [x1 + 3, S + 27, zm]);
    roof.tri([x0 - 1, S + 16, z0], [x0 - 1, S + 16, z1], [x0 - 1, S + 26.4, zm]); roof.tri([x1 + 1, S + 16, z1], [x1 + 1, S + 16, z0], [x1 + 1, S + 26.4, zm]);
    root.add(roof.mesh(mat(C.slate, { side: THREE.DoubleSide })));
    const s = sign('SUTRO RAILROAD', 40, 3, { bg: '#e9dfc6', fg: '#4a2c24' });
    s.position.set((x0 + x1) / 2, S + 18.4, z1 + 1.9); root.add(s, bx((x0 + x1) / 2 - 20.4, (x0 + x1) / 2 + 20.4, S + 16.6, S + 20.2, z1 + 1.2, z1 + 1.8, trim));
    ctx.solid(x0, x1, z0, z0 + 0.8, S - 2, S + 16); ctx.solid(x0 - 0.5, x0 + 0.8, z0, z1, S - 2, S + 16); ctx.solid(x1 - 0.8, x1, z0, z1, S - 2, S + 16);
    for (let x = x0 + 14; x < x1 - 8; x += 26) { root.add(bx(x - 5, x + 5, S + 1.9, S + 2.2, z0 + 4, z0 + 6, mat(C.bench))); for (const k of [-4, 4]) root.add(bx(x + k - 0.2, x + k + 0.2, S + 0.5, S + 1.9, z0 + 4, z0 + 6, mat(C.bench))); for (const k of [-2.6, 0.4, 2.8]) if (r() < 0.6) ctx.seats.push({ x: x + k, y: S + 2.2, z: z0 + 5, ry: 0 }); }
  }
  streetcar(ctx, 352, 128, 94.9, 0.03);
  carriage(ctx, 120, 134, S, -Math.PI / 2); carriage(ctx, 66, 138, S, Math.PI / 2 + 0.2); carriage(ctx, -20, 262, groundAt(-20, 262), 0.1); carriage(ctx, 246, 142, S, Math.PI / 2);

  // --- Sutro Heights: parapet, lookout, cypresses ------------------------------------------------
  const para: [number, number][] = [[62, 300], [92, 262], [150, 246], [230, 242], [330, 246]];
  for (let i = 0; i < para.length - 1; i++) {
    const [ax, az] = para[i], [bx1, bz] = para[i + 1], ya = groundAt(ax, az) + 1, yb = groundAt(bx1, bz) + 1;
    const n = Math.max(2, Math.round(Math.hypot(bx1 - ax, bz - az) / 9));
    root.add(beam([ax, ya - 4, az], [bx1, yb - 4, bz], 2.4, 10, mat('#b5aa92')), beam([ax, ya + 1.2, az], [bx1, yb + 1.2, bz], 3, 0.6, trim));
    for (let k = 0; k <= n; k++) { const f = k / n; root.add(bx(ax + (bx1 - ax) * f - 1, ax + (bx1 - ax) * f + 1, ya + (yb - ya) * f, ya + (yb - ya) * f + 3.4, az + (bz - az) * f - 1, az + (bz - az) * f + 1, trim)); }
  }
  {
    const x = 176, z = 268, y = groundAt(x, z) - 2;
    root.add(bx(x - 9, x + 9, y, y + 26, z - 9, z + 9, wall), bx(x - 10.5, x + 10.5, y + 26, y + 27.4, z - 10.5, z + 10.5, trim));
    for (const sx of [-8, 8]) for (const sz of [-8, 8]) root.add(bx(x + sx - 0.6, x + sx + 0.6, y + 27, y + 38, z + sz - 0.6, z + sz + 0.6, trim));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(15, 11, 4), slate); roof.rotation.y = Math.PI / 4; roof.position.set(x, y + 43.5, z); roof.castShadow = true;
    root.add(roof, cyl(0.25, 0.15, 14, trim, x, y + 48, z, 6));
    for (const zz of [-9.2]) for (const k of [-4.5, 0, 4.5]) for (const h of [5, 16]) root.add(bx(x + k - 1.2, x + k + 1.2, y + h, y + h + 6.5, z + zz, z + zz + 0.4, mat('#39454a', { roughness: 0.3 })));
  }
  for (let i = 0; i < 95; i++) {
    const x = 70 + r() * 560, z = 262 + r() * 280;
    if (Math.abs(x - 176) < 22 && z < 300) continue;
    ctx.plants.push({ x, y: groundAt(x, z) - 1, z, kind: 'tree', size: 1.1 + r() * 0.8 });
  }
  for (let i = 0; i < 26; i++) { const x = 380 + r() * 420, z = -420 + r() * 380; ctx.plants.push({ x, y: groundAt(x, z) - 1, z, kind: 'tree', size: 0.6 + r() * 0.5 }); }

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
