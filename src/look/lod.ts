import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

// Level of detail for the batched static world (see batch.ts). Each merged
// map-cell mesh with enough triangles becomes a THREE.LOD with two coarser
// copies made by meshoptimizer's simplifier: the carved garlands, eagles,
// capitals and balusters that make up most of the triangles melt into simpler
// shapes once they are too far off to see, while walls, roofs and silhouettes
// stay put (the simplifier keeps attribute seams, so flat-shaded edges hold).
//
// The coarse copies are made after the first frame, a few meshes at a time in
// idle time (see idle.ts), so they cost nothing at load.

/** Geometric error allowed for each coarse level, in feet. */
const LEVEL_ERROR = [0.35, 1.6];
/** The same for cells of small things (see batch.ts). */
const FINE_ERROR = [0.04, 0.11, 0.3];
/** On-screen error (pixels on a 1440-px-tall view, 70° fov) at which a level switches in. */
const PIXEL_ERROR = 1.5;
/** Meshes with fewer triangles than this are left as they are. */
const MIN_TRIS = 2500, FINE_TRIS = 700;

const focal = 1440 / (2 * Math.tan(THREE.MathUtils.degToRad(35)));

let ready = false;
// Some hosts forbid WebAssembly; then every mesh is simply drawn in full.
const whenReady = MeshoptSimplifier.ready.then(() => { ready = true; }, () => console.info('[sutro] no WebAssembly here: far-off copies are not simplified'));

/** Make an LOD for one merged mesh, if it is worth it. Returns the number of triangles saved at the coarsest level. */
export function makeLod(mesh: THREE.Mesh, distanceScale = 1): number {
  if (!ready || !mesh.parent) return 0;
  const src = mesh.geometry;
  const tris = (src.index ? src.index.count : src.attributes.position.count) / 3;
  const fine = !!mesh.userData.fine;
  if (tris < (fine ? FINE_TRIS : MIN_TRIS)) return 0;
  const geo = src.index ? src : weld(src);
  const pos = geo.attributes.position.array as Float32Array;
  const index = new Uint32Array(geo.index!.array);
  geo.computeBoundingSphere();
  const center = geo.boundingSphere!.center;
  const radius = geo.boundingSphere!.radius;

  const lod = new THREE.LOD();
  lod.name = mesh.name;
  lod.userData = { ...mesh.userData, lod: true };
  lod.layers.mask = mesh.layers.mask;
  // LOD measures distance from its own origin: put it at the middle of the cell.
  lod.position.copy(center).applyMatrix4(mesh.matrix);
  const full = new THREE.Mesh(geo, mesh.material);
  copyFlags(mesh, full, center);
  lod.addLevel(full, 0);
  let last = tris;
  for (const err of fine ? FINE_ERROR : LEVEL_ERROR) {
    const [idx] = MeshoptSimplifier.simplify(index, pos, 3, 0, err, ['ErrorAbsolute', ...(err > 1 || (fine && err > 0.1) ? (['Prune'] as const) : [])]);
    const n = idx.length / 3;
    if (n > last * 0.8) continue; // not worth a level
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = geo.boundingSphere;
    g.boundingBox = geo.boundingBox;
    const m = new THREE.Mesh(g, mesh.material);
    copyFlags(mesh, m, center);
    // Switch when the error would show as about PIXEL_ERROR pixels at the cell's near edge.
    lod.addLevel(m, ((err * focal) / PIXEL_ERROR) * distanceScale + radius * 0.6);
    last = n;
  }
  if (last === tris) return 0;
  lod.updateMatrix();
  lod.matrixAutoUpdate = false;
  mesh.parent.add(lod);
  mesh.removeFromParent();
  if (geo !== src) src.dispose();
  return tris - last;
}

function copyFlags(from: THREE.Mesh, to: THREE.Mesh, center: THREE.Vector3) {
  to.castShadow = from.castShadow;
  to.receiveShadow = from.receiveShadow;
  to.layers.mask = from.layers.mask;
  to.userData = from.userData;
  // The geometry stays in the batch's coordinates; offset it back from the LOD's origin.
  to.position.copy(center).negate();
  to.updateMatrix();
  to.matrixAutoUpdate = false;
}

/**
 * Index a non-indexed geometry, sharing vertices whose position, normal and uv
 * all match. Like BufferGeometryUtils.mergeVertices, but hashes numbers instead
 * of building strings, which makes it many times faster on the big batches.
 */
function weld(src: THREE.BufferGeometry) {
  const names = ['position', 'normal', 'uv', 'color'].filter((n) => src.attributes[n]);
  const arrays = names.map((n) => src.attributes[n].array as Float32Array);
  const sizes = names.map((n) => src.attributes[n].itemSize);
  const width = sizes.reduce((a, b) => a + b, 0);
  const count = src.attributes.position.count;
  const q = new Int32Array(width);
  const table = new Map<number, number[]>();
  const out = new Float32Array(count * width); // packed unique vertices
  const keys = new Int32Array(count * width);
  const index = new Uint32Array(count);
  let unique = 0;
  for (let i = 0; i < count; i++) {
    let k = 0, h = 2166136261;
    for (let a = 0; a < arrays.length; a++) {
      const arr = arrays[a], sz = sizes[a];
      for (let c = 0; c < sz; c++, k++) {
        q[k] = Math.round(arr[i * sz + c] * 1e4);
        h = Math.imul(h ^ q[k], 16777619);
      }
    }
    let list = table.get(h);
    let found = -1;
    if (list) {
      for (const u of list) {
        let same = true;
        for (let c = 0; c < width; c++) if (keys[u * width + c] !== q[c]) { same = false; break; }
        if (same) { found = u; break; }
      }
    } else {
      table.set(h, (list = []));
    }
    if (found < 0) {
      found = unique++;
      list.push(found);
      keys.set(q, found * width);
      let o = found * width;
      for (let a = 0; a < arrays.length; a++) {
        const arr = arrays[a], sz = sizes[a];
        for (let c = 0; c < sz; c++) out[o++] = arr[i * sz + c];
      }
    }
    index[i] = found;
  }
  const geo = new THREE.BufferGeometry();
  let off = 0;
  names.forEach((n, a) => {
    const sz = sizes[a];
    const arr = new Float32Array(unique * sz);
    for (let u = 0; u < unique; u++) for (let c = 0; c < sz; c++) arr[u * sz + c] = out[u * width + off + c];
    geo.setAttribute(n, new THREE.BufferAttribute(arr, sz));
    off += sz;
  });
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

/** Wait for the simplifier's WebAssembly to load. */
export function lodReady() {
  return whenReady;
}
