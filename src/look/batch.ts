import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The world is built from well over a thousand small meshes (every cornice,
// column and baluster rail). Drawn one by one, that is several thousand draw
// calls a frame once shadows and the tank's reflection are counted, too many for
// a phone. This merges static meshes that share a material into one mesh per
// map cell, so frustum culling still works but draw calls drop by an order of
// magnitude.
//
// Anything a module animates must be marked `userData.dynamic = true` (on the
// mesh or any parent) so it is left alone. Meshes with `userData.noPick`,
// transparent materials, instancing or multi-materials are also skipped.

// Small detailed things (chairs, show cases, rivets) are marked `userData.fine`, on
// the mesh or a parent: they go in small cells of their own, and lod.ts
// simplifies those much sooner.

const CELL = 220, FINE = 44;

/** Returns the merged meshes, for lod.ts. */
export function batchStatic(root: THREE.Object3D): THREE.Mesh[] {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const local = new THREE.Matrix4();
  type Bucket = { mat: THREE.Material; fine: boolean; cast: boolean; recv: boolean; geos: THREE.BufferGeometry[] };
  const buckets = new Map<string, Bucket>();
  const merged: THREE.Mesh[] = [];
  const center = new THREE.Vector3();

  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (Array.isArray(m.material) || m.userData.noPick || m.userData.dynamic || !m.visible) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.isMeshStandardMaterial || mat.transparent) return;
    let fine = !!m.userData.fine;
    for (let p = m.parent; p && p !== root; p = p.parent) { if (p.userData.dynamic || !p.visible) return; if (p.userData.fine) fine = true; }
    const g = m.geometry;
    if (!g.attributes.position || !g.attributes.normal || g.morphAttributes.position) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    center.copy(g.boundingSphere!.center).applyMatrix4(m.matrixWorld);
    const radius = g.boundingSphere!.radius * m.matrixWorld.getMaxScaleOnAxis();
    // Big things (roofs, the long walls) go in a cell of their own.
    const size = fine ? FINE : CELL;
    const cell = radius > CELL ? 'big' : `${size},${Math.floor(center.x / size)},${Math.floor(center.z / size)}`;
    const key = `${mat.uuid}|${m.castShadow}|${m.receiveShadow}|${cell}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { mat, fine, cast: m.castShadow, recv: m.receiveShadow, geos: [] }));
    const geo = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(geo.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv' && !(name === 'color' && mat.vertexColors)) geo.deleteAttribute(name);
    }
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.applyMatrix4(local.multiplyMatrices(toRoot, m.matrixWorld));
    geo.clearGroups();
    b.geos.push(geo);
    merged.push(m);
  });

  let calls = 0;
  const out: THREE.Mesh[] = [];
  for (const b of buckets.values()) {
    const g = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos);
    if (!g) continue;
    g.computeBoundingSphere();
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    mesh.matrixAutoUpdate = false;
    if (b.fine) mesh.userData.fine = true;
    root.add(mesh);
    out.push(mesh);
    calls++;
    if (b.geos.length > 1) for (const x of b.geos) x.dispose();
  }
  for (const m of merged) m.removeFromParent();
  console.info(`[sutro] batched ${merged.length} meshes into ${calls}`);
  return out;
}
