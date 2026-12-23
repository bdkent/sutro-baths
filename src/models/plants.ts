import * as THREE from 'three';
import type { BuildCtx } from '../kit';
import { rng } from './common';

// Potted palms along the promenade, the planted terraces of the Grand Staircase,
// and the Monterey cypresses of Sutro Heights, as instanced foliage in two levels
// of detail.

type V = THREE.Vector3;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Gathers coloured triangles with their own normals, so leaves can catch the light like leaves. */
class Leaves {
  pos: number[] = []; nor: number[] = []; col: number[] = [];
  private c = new THREE.Color();
  tri(a: V, b: V, d: V, n: V | [V, V, V], ca: THREE.Color, cb = ca, cd = ca) {
    const N = Array.isArray(n) ? n : [n, n, n];
    for (const p of [a, b, d]) this.pos.push(p.x, p.y, p.z);
    for (const p of N) this.nor.push(p.x, p.y, p.z);
    for (const p of [ca, cb, cd]) this.col.push(p.r, p.g, p.b);
  }
  /** Any geometry in one colour, darkened by `shade` of its points. */
  add(g: THREE.BufferGeometry, color: string, shade?: (p: V, n: V) => number) {
    const s = g.index ? g.toNonIndexed() : g, p = s.attributes.position, n = s.attributes.normal, a = v3(0, 0, 0), b = v3(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(n, i);
      this.c.set(color).multiplyScalar(shade ? shade(a, b) : 1);
      this.pos.push(a.x, a.y, a.z); this.nor.push(b.x, b.y, b.z); this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/** A feather-shaped frond from `at`, heading `yaw`: a grooved stalk with leaflets that fold and hang. */
function frond(L: Leaves, at: V, yaw: number, o: { len: number; rise: number; droop: number; leaf: number; n: number; width: number; tone: number; stalk: number; r: () => number }) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), up = v3(0, 1, 0);
  const spine = (t: number) => { const d = o.len * (t - 0.12 * t * t), y = o.rise * Math.sin(t * Math.PI * 0.62) - o.droop * t ** 2.2; return v3(at.x + cy * d, at.y + y, at.z + sy * d); };
  const deep = new THREE.Color().setRGB(0.032, 0.085, 0.026).multiplyScalar(o.tone), pale = new THREE.Color().setRGB(0.16, 0.25, 0.07).multiplyScalar(o.tone), tip = new THREE.Color().setRGB(0.24, 0.27, 0.09).multiplyScalar(o.tone), stem = new THREE.Color().setRGB(0.17, 0.2, 0.075);
  const side = v3(-sy, 0, cy);
  const m = Math.max(3, Math.round(o.n / 3));
  for (let i = 0; i < m; i++) {
    const a = spine(i / m), b = spine((i + 1) / m), w0 = 0.055 * o.stalk * (1 - 0.8 * (i / m)), w1 = 0.055 * o.stalk * (1 - 0.8 * ((i + 1) / m));
    for (const s of [-1, 1]) {
      const n = side.clone().multiplyScalar(s * 0.7).add(up).normalize(), under = v3(0, -0.05 * o.stalk, 0);
      const a1 = a.clone().addScaledVector(side, s * w0).add(under), b1 = b.clone().addScaledVector(side, s * w1).add(under);
      if (s > 0) { L.tri(a, b, a1, n, stem); L.tri(b, b1, a1, n, stem); } else { L.tri(a, a1, b, n, stem); L.tri(b, a1, b1, n, stem); }
    }
  }
  const T = v3(0, 0, 0), out = v3(0, 0, 0), wide = v3(0, 0, 0);
  for (let i = 0; i < o.n; i++) {
    const t = 0.16 + (0.84 * (i + 0.5)) / o.n, p = spine(t);
    T.subVectors(spine(Math.min(1, t + 0.02)), spine(t - 0.02)).normalize();
    const l = o.leaf * (0.22 + 0.78 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.8)) ** 0.8) * (0.9 + o.r() * 0.2), ahead = 0.42 + 0.9 * t * t;
    for (const s of [-1, 1]) {
      // out and forward from the stalk, lifted a little, then hanging by its own weight
      out.copy(side).multiplyScalar(s).addScaledVector(T, ahead).addScaledVector(up, 0.3 - 0.15 * t + (o.r() - 0.5) * 0.16).normalize();
      wide.crossVectors(out, up).normalize();
      const w = o.width * (0.65 + 0.5 * Math.sin(Math.PI * t)), k = 0.42;
      const mid = p.clone().addScaledVector(out, l * k), end = p.clone().addScaledVector(out, l * 0.94);
      mid.y -= l * 0.05; end.y -= l * (0.3 + 0.22 * o.r());
      const m0 = mid.clone().addScaledVector(wide, w), m1 = mid.clone().addScaledVector(wide, -w);
      const n0 = v3(0, 1, 0).addScaledVector(side, s * 0.35).addScaledVector(wide, 0.45).normalize(), n1 = v3(0, 1, 0).addScaledVector(side, s * 0.35).addScaledVector(wide, -0.45).normalize(), nt = v3(0, 0.75, 0).addScaledVector(out, 0.66).normalize();
      const flip = v3(0, 0, 0).crossVectors(v3(0, 0, 0).subVectors(m0, p), v3(0, 0, 0).subVectors(m1, p)).y < 0;
      const mix = deep.clone().lerp(pale, 0.35 + 0.5 * o.r());
      if (flip) { L.tri(p, m1, m0, [up, n1, n0], deep, mix, mix); L.tri(m0, m1, end, [n0, n1, nt], mix, mix, tip); }
      else { L.tri(p, m0, m1, [up, n0, n1], deep, mix, mix); L.tri(m1, m0, end, [n1, n0, nt], mix, mix, tip); }
    }
  }
}

/** A staved tub with iron hoops and a parlour palm growing in it. */
function palm(far: boolean) {
  const L = new Leaves(), r = rng(5), S = far ? 9 : 20;
  const stave = (p: V) => 0.78 + 0.3 * Math.abs(Math.sin(Math.floor(((Math.atan2(p.z, p.x) + Math.PI) / (Math.PI * 2)) * S - 0.01) * 2.7));
  L.add(new THREE.CylinderGeometry(1.02, 0.82, 1.5, S, 1, true).translate(0, 0.75, 0), '#7a4d2e', stave);
  if (!far) {
    L.add(new THREE.CylinderGeometry(0.93, 0.93, 0.02, S).translate(0, 1.32, 0), '#2a1d13');
    for (const [y, R] of [[0.28, 0.875], [1.16, 0.985]] as const) L.add(new THREE.CylinderGeometry(R + 0.022, R, 0.13, S, 1, true).translate(0, y, 0), '#2f2b28');
    L.add(new THREE.TorusGeometry(0.98, 0.055, 5, S).rotateX(Math.PI / 2).translate(0, 1.5, 0), '#8a5a36');
    // the trunk, ringed with the stumps of old leaves
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 18; i++) { const t = i / 18; prof.push(new THREE.Vector2((0.36 - 0.14 * t) * (i % 2 ? 1.14 : 0.92), 1.3 + t * 2.1)); }
    L.add(new THREE.LatheGeometry(prof, 9), '#6d5538', (p) => 0.7 + 0.35 * Math.abs(Math.sin(p.y * 13 + Math.atan2(p.z, p.x) * 2)));
  } else {
    L.add(new THREE.CircleGeometry(0.95, S).rotateX(-Math.PI / 2).translate(0, 1.4, 0), '#2a1d13');
    L.add(new THREE.CylinderGeometry(0.22, 0.38, 2.2, 5).translate(0, 2.3, 0), '#5f4b32');
  }
  const N = far ? 11 : 16;
  for (let i = 0; i < N; i++) {
    // young leaves stand up in the middle, old ones arch over the rim
    const age = i / (N - 1);
    frond(L, v3(0, 3.3 - age * 0.35, 0), i * 2.4 + r() * 0.3, { len: 3.4 + age * 1.9 + r() * 0.6, rise: 4.3 - age * 2.5, droop: 0.8 + age * 2.6, leaf: 1.35 + r() * 0.2, n: far ? 9 : 25, width: far ? 0.2 : 0.075, tone: 0.95 + (1 - age) * 0.35 + r() * 0.15, stalk: 1, r });
  }
  return L.build();
}

function fern(far: boolean) {
  const L = new Leaves(), r = rng(11), N = far ? 8 : 15;
  for (let i = 0; i < N; i++) frond(L, v3(0, 0, 0), i * 2.4 + r() * 0.4, { len: 1.7 + r() * 0.9, rise: 0.8 + r() * 1.2, droop: 0.7 + r() * 0.7, leaf: 0.55, n: far ? 6 : 17, width: far ? 0.1 : 0.05, tone: 1.15 + r() * 0.5, stalk: 0.45, r });
  return L.build();
}

/** A wind-shaped Monterey cypress: a leaning trunk forking under flat plates of dark foliage. */
function cypress() {
  const L = new Leaves(), r = rng(23);
  const limb = (a: V, b: V, r0: number, r1: number) => {
    const d = v3(0, 0, 0).subVectors(b, a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 6, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.clone().normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    L.add(g, '#57483a', (p) => 0.75 + 0.3 * Math.abs(Math.sin(p.x * 5 + p.y * 2 + p.z * 4)));
  };
  const fork = v3(1.2, 8.5, 0);
  limb(v3(0, -1, 0), fork, 1.15, 0.75);
  const dark = new THREE.Color('#1c2a17'), lit = new THREE.Color('#46592f'), c0 = new THREE.Color(), c1 = new THREE.Color();
  for (let i = 0; i < 11; i++) {
    const h = 10.5 + i * 1.55, w = (8.2 - i * 0.42) * (0.55 + r() * 0.3), a = r() * 6.28, reach = (6.5 - i * 0.4) * (0.35 + r() * 0.65);
    const c = v3(2 + i * 0.35 + Math.cos(a) * reach, h, Math.sin(a) * reach);
    if (i % 2 === 0) limb(i < 4 ? fork : v3(1.6 + i * 0.3, h - 3, 0), v3(c.x, c.y - 0.6, c.z), 0.42, 0.16);
    // the shaded heart of the plate, then sprays standing out of it
    const core = new THREE.IcosahedronGeometry(1, 1), p = core.attributes.position;
    for (let k = 0; k < p.count; k++) { const n = 0.72 + 0.3 * Math.abs(Math.sin(p.getX(k) * 7.1 + p.getY(k) * 5.3 + p.getZ(k) * 6.7 + i)); p.setXYZ(k, p.getX(k) * n * w, p.getY(k) * n * 1.7, p.getZ(k) * n * w); }
    core.computeVertexNormals(); core.translate(c.x, c.y, c.z);
    L.add(core, '#1f2c19', (q) => 0.8 + 0.4 * THREE.MathUtils.smoothstep(q.y - c.y, -1, 1.5));
    for (let k = 0; k < 62; k++) {
      const t = r() * 6.28, q = Math.sqrt(r()), e = q * w * 1.02, y = (1 - q * q) * 1.9 - 0.3;
      const b = v3(c.x + Math.cos(t) * e, c.y + y - 0.35, c.z + Math.sin(t) * e), out = v3(Math.cos(t) * (0.3 + q), 0.75 + (1 - q) * 0.6, Math.sin(t) * (0.3 + q)).normalize(), s = 0.75 + r() * 0.85;
      const wide = v3(-out.z + (r() - 0.5), (r() - 0.5) * 0.6, out.x + (r() - 0.5)).normalize(), tip = b.clone().addScaledVector(out, s * 1.5);
      c0.copy(dark).multiplyScalar(0.8 + r() * 0.5); c1.copy(lit).multiplyScalar(0.7 + r() * 0.6);
      const n = out.clone().multiplyScalar(0.7).add(v3(0, 0.5, 0)).normalize();
      L.tri(b.clone().addScaledVector(wide, s * 0.55), b.clone().addScaledVector(wide, -s * 0.55), tip, n, c0, c0, c1);
    }
  }
  return L.build();
}

export function buildPlants(ctx: BuildCtx) {
  const kinds = { palm: [palm(false), palm(true)], fern: [fern(false), fern(true)], tree: [cypress()] };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62 });
  material.userData.noLook = material.userData.foliage = true;
  // Leaves let light through: the side away from the sun glows a little rather than going black.
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * vec3( 0.16, 0.2, 0.05 ) * step( diffuseColor.r, diffuseColor.g );');
  };
  material.customProgramCacheKey = () => 'foliage';
  const r = rng(31);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = v3(0, 1, 0);
  for (const k of ['palm', 'fern', 'tree'] as const) {
    // in short groups, so far-off ones can be culled or drawn more simply
    const groups = new Map<number, BuildCtx['plants']>(), span = k === 'tree' ? 300 : 62;
    for (const p of ctx.plants) if (p.kind === k) {
      const key = Math.floor(p.z / span) * 100 + Math.floor(p.x / span);
      (groups.get(key) ?? groups.set(key, []).get(key)!).push(p);
    }
    for (const list of groups.values()) {
      const c = v3(0, 0, 0); for (const p of list) c.add(v3(p.x, p.y + 3, p.z).multiplyScalar(1 / list.length));
      const mats = list.map((p) => { q.setFromAxisAngle(up, k === 'tree' ? r() * 0.8 : r() * Math.PI * 2); return m4.compose(v3(p.x - c.x, p.y - c.y, p.z - c.z), q, v3(p.size, p.size * (0.9 + r() * 0.2), p.size)).clone(); });
      const tones = list.map(() => new THREE.Color().setScalar(0.85 + r() * 0.35));
      const lod = new THREE.LOD();
      lod.position.copy(c);
      kinds[k].forEach((geo, i) => {
        const mesh = new THREE.InstancedMesh(geo, material, list.length);
        mats.forEach((m, j) => { mesh.setMatrixAt(j, m); mesh.setColorAt(j, tones[j]); });
        mesh.castShadow = k !== 'fern' || i === 0;
        mesh.receiveShadow = true;
        mesh.userData.noPick = true;
        mesh.computeBoundingSphere();
        lod.addLevel(mesh, i ? 95 : 0);
      });
      ctx.root.add(lod);
    }
  }
  // the pots are solid
  for (const p of ctx.plants) if (p.kind === 'palm') ctx.solid(p.x - 0.7 * p.size, p.x + 0.7 * p.size, p.z - 0.7 * p.size, p.z + 0.7 * p.size, p.y, p.y + 3);
}
