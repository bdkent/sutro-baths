import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildCtx } from '../kit';
import { rng } from './common';

// Potted palms along the promenade, the planted terraces of the Grand Staircase,
// and the Monterey cypresses of Sutro Heights, as instanced foliage.

/** An arching frond with leaflets down both sides, growing from the origin toward +x. */
function frond(len: number, rise: number, droop: number, leaf: number, n: number) {
  const pos: number[] = [], col: number[] = [];
  const spine = (t: number) => new THREE.Vector3(len * t, rise * Math.sin(t * Math.PI * 0.6) - droop * t * t, 0);
  const shade = (g: number) => col.push(0.1 * g, 0.21 * g, 0.075 * g);
  for (let i = 0; i < n; i++) {
    const t = 0.12 + (0.86 * i) / n, p = spine(t), q = spine(Math.min(1, t + 0.42 / n));
    const l = leaf * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) + leaf * 0.12;
    for (const s of [-1, 1]) {
      const tip = new THREE.Vector3(p.x + l * 0.62, p.y - l * 0.42, s * l);
      pos.push(p.x, p.y, p.z, q.x, q.y, q.z, tip.x, tip.y, tip.z);
      shade(0.75 + 0.3 * t); shade(0.8 + 0.3 * t); shade(1.25);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function colored(g: THREE.BufferGeometry, c: string) {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  n.deleteAttribute('normal');
  const k = new THREE.Color(c), a = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return n;
}

function palm() {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colored(new THREE.CylinderGeometry(1, 0.78, 1.5, 12).translate(0, 0.75, 0), '#7a4a2c'));
  parts.push(colored(new THREE.CylinderGeometry(1.06, 1.06, 0.18, 12).translate(0, 1.45, 0), '#5b3620'));
  parts.push(colored(new THREE.CylinderGeometry(0.22, 0.38, 2, 7).translate(0, 2.3, 0), '#6d5636'));
  const r = rng(5);
  for (let i = 0; i < 15; i++) {
    const f = frond(4.6 + r() * 1.6, 2.6 + (i % 3) * 0.9, 1.6 + r() * 1.2 - (i % 3) * 0.7, 1.35, 24);
    f.rotateY((i / 15) * Math.PI * 2 * 2.4 + r() * 0.4);
    f.translate(0, 3.2, 0);
    parts.push(f);
  }
  return finish(parts);
}

function fern() {
  const parts: THREE.BufferGeometry[] = [];
  const r = rng(11);
  for (let i = 0; i < 11; i++) {
    const f = frond(2 + r() * 0.8, 1.1 + r() * 0.5, 0.9 + r() * 0.4, 0.55, 14);
    f.rotateY((i / 11) * Math.PI * 2 + r() * 0.4);
    parts.push(f);
  }
  return finish(parts);
}

/** A wind-shaped cypress: a leaning trunk under ragged plates of foliage. */
function cypress() {
  const parts: THREE.BufferGeometry[] = [];
  const r = rng(23);
  parts.push(colored(new THREE.CylinderGeometry(0.5, 1.1, 14, 7).rotateZ(-0.12).translate(0.8, 7, 0), '#4a3b2c'));
  for (let i = 0; i < 10; i++) {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const n = 0.8 + 0.4 * Math.abs(Math.sin(p.getX(k) * 7.1 + p.getY(k) * 5.3 + p.getZ(k) * 6.7 + i));
      p.setXYZ(k, p.getX(k) * n, p.getY(k) * n, p.getZ(k) * n);
    }
    const h = 11 + i * 1.7, w = 8.5 - i * 0.45;
    g.scale(w * (0.7 + r() * 0.4), 2.6 + r(), w * (0.6 + r() * 0.4));
    g.translate(1.5 + (r() - 0.3) * 6 + i * 0.35, h, (r() - 0.5) * 7);
    parts.push(colored(g, i % 2 ? '#26361f' : '#2f4226'));
  }
  return finish(parts);
}

function finish(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts.map((p) => { const n = p.index ? p.toNonIndexed() : p; n.deleteAttribute('normal'); return n; }))!;
  g.computeVertexNormals();
  return g;
}

export function buildPlants(ctx: BuildCtx) {
  const kinds = { palm: palm(), fern: fern(), tree: cypress() };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 });
  material.userData.noLook = material.userData.foliage = true;
  const r = rng(31);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const k of ['palm', 'fern', 'tree'] as const) {
    // split along the hall so far-off groups can be culled
    const groups = new Map<number, BuildCtx['plants']>();
    for (const p of ctx.plants) if (p.kind === k) {
      const key = k === 'tree' ? 0 : Math.floor(p.z / 130);
      (groups.get(key) ?? groups.set(key, []).get(key)!).push(p);
    }
    for (const list of groups.values()) {
      const mesh = new THREE.InstancedMesh(kinds[k], material, list.length);
      list.forEach((p, i) => {
        q.setFromAxisAngle(up, k === 'tree' ? r() * 0.8 : r() * Math.PI * 2);
        mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.size, p.size * (0.9 + r() * 0.2), p.size)));
        mesh.setColorAt(i, new THREE.Color().setScalar(0.85 + r() * 0.35));
      });
      mesh.castShadow = k !== 'fern';
      mesh.receiveShadow = true;
      mesh.userData.noPick = true;
      mesh.computeBoundingSphere();
      ctx.root.add(mesh);
    }
  }
  // the pots are solid
  for (const p of ctx.plants) if (p.kind === 'palm') ctx.solid(p.x - 0.7 * p.size, p.x + 0.7 * p.size, p.z - 0.7 * p.size, p.z + 0.7 * p.size, p.y, p.y + 3);
}
