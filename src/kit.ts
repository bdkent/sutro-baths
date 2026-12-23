import * as THREE from 'three';
import type { FloorPlan } from './floors';
import { HALL } from './siteplan';

// Shared building blocks: materials, primitives, lamps, railings.
//
// Building modules use plain `mat(color)` calls and simple boxes; the look layer
// (src/look/) textures them, merges them per material and adds detail levels.

export const matCache = new Map<string, THREE.MeshStandardMaterial>();
export const nightTinted: THREE.MeshStandardMaterial[] = [];

export function mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> & { surface?: string; finish?: string } = {}) {
  const key = color + JSON.stringify(opts);
  let m = matCache.get(key);
  if (!m) {
    const { surface, finish, ...o } = opts;
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
    if (surface) m.userData.surface = surface;
    if (finish) m.userData.finish = finish;
    matCache.set(key, m);
    nightTinted.push(m);
  }
  return m;
}

// The palette. No colour photograph of the 1896 building is known. The May Day 1896
// photographs show columns and roof timbers in one middling tone, and the tinted
// lithographs of about 1900 make that green, so green it is: see docs/research.md.
export const C = {
  iron: '#65755c', // columns
  truss: '#8f9c7a', // roof timbers
  green: '#8c9a86', // ironwork and trim: grey-green
  cream: '#e9dfc6', // walls
  trim: '#f3ecd9', // window frames, balusters
  clapboard: '#d9d3c2', // the boiler house, a shade grayer than the hall
  boards: '#c9b48c', // boarded walls
  plank: '#b8946a',
  bench: '#a3835a',
  concrete: '#cdc7b6',
  tank: '#b9c4b4',
  dark: '#4a3a2c',
  shingle: '#8d7a5c',
  brick: '#9a5a44',
  slate: '#5c6066',
  redroof: '#8e4436', // tile-red roofing, as on the tinted postcards
  gold: '#c9a24a',
  rail: '#8a4d38', // brick red, after the tinted lithograph of the interior
};

export const planks = () => mat(C.plank, { surface: 'planks', roughness: 0.9 });
export const paving = () => mat('#c3bcab', { surface: 'paving', roughness: 0.95 });

/** Lamp positions: drawn as one point cloud, and used to build the night light map. */
export class Bulbs {
  pts: number[] = [];
  add(x: number, y: number, z: number) { this.pts.push(x, y, z); }
  line(a: THREE.Vector3Like, b: THREE.Vector3Like, spacing = 2.5) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const n = Math.max(1, Math.round(Math.hypot(dx, dy, dz) / spacing));
    for (let i = 0; i <= n; i++) this.add(a.x + (dx * i) / n, a.y + (dy * i) / n, a.z + (dz * i) / n);
  }
}

export function circleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,240,210,0.9)');
  grad.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function labelSprite(text: string, sub?: string) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(18,30,32)';
  g.beginPath();
  g.roundRect(4, 4, 504, 120, 18);
  g.fill();
  g.fillStyle = '#eef3e6';
  g.font = '600 44px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, sub ? 52 : 64, 480);
  if (sub) {
    g.font = '26px Georgia, serif';
    g.fillStyle = '#a9c4bd';
    g.fillText(sub, 256, 96, 480);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, fog: false, toneMapped: false }));
  s.scale.set(18, 4.5, 1);
  s.renderOrder = 10;
  return s;
}

function shade<T extends THREE.Mesh>(m: T, cast = true, recv = true) {
  m.castShadow = cast;
  m.receiveShadow = recv;
  return m;
}

let cut = 0;
/**
 * Lay a box's UVs in feet, u along its longest side, so timber can show grain that
 * follows the piece. A large v marks them (look/surfaces.ts), and every piece starts
 * somewhere else in the grain.
 */
function feet(g: THREE.BufferGeometry, w: number, h: number, d: number) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const dims = [w, h, d], long = dims.indexOf(Math.max(...dims));
  const off = (cut = (cut * 7 + 3) % 101) * 0.73;
  for (let i = 0; i < p.count; i++) {
    const c = [p.getX(i), p.getY(i), p.getZ(i)];
    const face = Math.abs(n.getX(i)) > 0.5 ? 0 : Math.abs(n.getY(i)) > 0.5 ? 1 : 2;
    // end grain: just across the piece
    const u = face === long ? 0 : c[long], across = c[face === long ? (long + 1) % 3 : 3 - face - long];
    uv.setXY(i, u + off, 64 + (off * 3.1) % 17 + across + dims[face] * 0.37);
  }
  return g;
}

/** A box given by its extents, which is how a plan reads. */
export function bx(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material) {
  const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0), g = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(m.userData.window ? layPane(g) : (m as THREE.MeshStandardMaterial).map ? g : feet(g, w, h, d), m);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return shade(mesh);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();

/** A straight timber or iron member from a to b, `w` wide and `h` deep. */
export function beam(a: [number, number, number], b: [number, number, number], w: number, h: number, m: THREE.Material) {
  _a.set(...a); _b.set(...b);
  _d.subVectors(_b, _a);
  const len = _d.length();
  const g = new THREE.BoxGeometry(w, h, len);
  const mesh = new THREE.Mesh((m as THREE.MeshStandardMaterial).map ? g : feet(g, w, h, len), m);
  // keep the depth of the member as near upright as its slope allows
  _z.copy(_d).normalize();
  _y.set(0, 1, 0);
  if (Math.abs(_z.y) > 0.999) _y.set(1, 0, 0);
  _x.crossVectors(_y, _z).normalize();
  _y.crossVectors(_z, _x);
  mesh.quaternion.copy(_q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)));
  mesh.position.addVectors(_a, _b).multiplyScalar(0.5);
  return shade(mesh);
}

/**
 * A moulded run from a to b: `profile` is its section, [across, up] pairs going round
 * anticlockwise seen from b, smoothed where neighbouring faces turn by less than 50 degrees.
 */
export function moulding(profile: [number, number][], a: [number, number, number], b: [number, number, number], m: THREE.Material) {
  _a.set(...a); _b.set(...b); _d.subVectors(_b, _a);
  const len = _d.length(), n = profile.length, pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const dir = profile.map(([x, y], i) => { const [u, v] = profile[(i + 1) % n], l = Math.hypot(u - x, v - y) || 1; return [(v - y) / l, (x - u) / l]; });
  const off = (cut = (cut * 7 + 3) % 101) * 0.73;
  let run = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = profile[i], q = profile[j], d = dir[i], w = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const soft = (e: number[]) => (e[0] * d[0] + e[1] * d[1] > 0.64 ? [e[0] + d[0], e[1] + d[1]] : d);
    const np = soft(dir[(i + n - 1) % n]), nq = soft(dir[j]), v = 64 + (off * 3.1) % 17 + run;
    const V: [number[], number[], number, number, number][] = [[p, np, -len / 2, 0, v], [q, nq, -len / 2, 0, v + w], [q, nq, len / 2, len, v + w], [p, np, len / 2, len, v]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const [c, e, z, u, t] = V[k], l = Math.hypot(e[0], e[1]); pos.push(c[0], c[1], z); nor.push(e[0] / l, e[1] / l, 0); uv.push(u + off, t); }
    run += w;
  }
  for (const s of [-1, 1]) for (let i = 1; i < n - 1; i++) for (const k of s > 0 ? [0, i, i + 1] : [0, i + 1, i]) { pos.push(profile[k][0], profile[k][1], (s * len) / 2); nor.push(0, 0, s); uv.push(off, 64 + profile[k][0]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(g, m);
  _z.copy(_d).normalize(); _y.set(0, 1, 0);
  if (Math.abs(_z.y) > 0.999) _y.set(1, 0, 0);
  _x.crossVectors(_y, _z).normalize(); _y.crossVectors(_z, _x);
  mesh.quaternion.copy(_q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)));
  mesh.position.addVectors(_a, _b).multiplyScalar(0.5);
  return shade(mesh);
}

/** A square post with a moulded foot and cap, its corners taken off. */
export function newel(x: number, y: number, z: number, h: number, w: number, m: THREE.Material) {
  // [half-width, height] up the post; the section is a square with a small chamfer
  const rows: [number, number][] = [[w + 0.07, 0], [w + 0.07, 0.42], [w + 0.02, 0.5], [w, 0.52], [w, h - 0.42], [w + 0.05, h - 0.38], [w + 0.05, h - 0.3], [w + 0.01, h - 0.27], [w + 0.03, h - 0.2], [w + 0.13, h - 0.12], [w + 0.13, h - 0.02], [w * 0.75, h + 0.13], [0.02, h + 0.24]];
  const ring = ([r, y0]: [number, number]) => { const c = r * 0.86; return ([[r, -c], [r, c], [c, r], [-c, r], [-r, c], [-r, -c], [-c, -r], [c, -r]] as const).map(([a, b]) => new THREE.Vector3(a, y0, b)); };
  const pos: number[] = [], uv: number[] = [], off = (cut = (cut * 7 + 3) % 101) * 0.73;
  for (let i = 0; i < rows.length - 1; i++) {
    const A = ring(rows[i]), B = ring(rows[i + 1]);
    for (let k = 0; k < 8; k++) { const j = (k + 1) % 8; for (const p of [A[k], B[k], B[j], A[k], B[j], A[j]]) { pos.push(p.x, p.y, p.z); uv.push(p.y + off, 64 + (off * 3.1) % 17 + p.x + p.z); } }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z);
  return shade(mesh);
}

export function cyl(r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), m);
  mesh.position.set(x, y + h / 2, z);
  return shade(mesh);
}

/** A round bar or pipe from a to b. */
export function pipe(a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material, seg = 8) {
  _a.set(...a); _b.set(...b); _d.subVectors(_b, _a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, _d.length(), seg), m);
  mesh.quaternion.setFromUnitVectors(_y.set(0, 1, 0), _d.normalize());
  mesh.position.addVectors(_a, _b).multiplyScalar(0.5);
  return shade(mesh);
}

/** A flat floor from a polygon in (x, z), its top at height y. */
export function slab(outline: [number, number][], y: number, thick: number, m: THREE.Material, holes: [number, number][][] = []) {
  const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y - thick, 0);
  return shade(new THREE.Mesh(g, m));
}

/** Outline of a round-headed arch, bottom centre at the origin. */
export function roundArchShape(w: number, h: number, segs = 14) {
  const r = w / 2;
  const s = new THREE.Shape();
  s.moveTo(-r, 0);
  s.lineTo(-r, h - r);
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI - (i / segs) * Math.PI;
    s.lineTo(Math.cos(a) * r, h - r + Math.sin(a) * r);
  }
  s.lineTo(r, 0);
  s.lineTo(-r, 0);
  return s;
}

const HANDRAIL: [number, number][] = [[-0.16, -0.17], [0.16, -0.17], [0.16, -0.06], [0.25, -0.02], [0.26, 0.06], [0.19, 0.14], [0.08, 0.18], [-0.08, 0.18], [-0.19, 0.14], [-0.26, 0.06], [-0.25, -0.02], [-0.16, -0.06]];

/** Railings gathered from everywhere: the balusters are drawn as two instanced meshes, one white and one the colour of the rails. */
export class Balusters {
  private white: number[] = [];
  private dark: number[] = [];
  /** A balustrade from a to b at height y (3.2 ft to the rail), y1 at the far end if it slopes. */
  run(root: THREE.Object3D, railMat: THREE.Material, x0: number, z0: number, x1: number, z1: number, y: number, y1 = y, spacing = 0.95) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.2) return;
    const n = Math.max(1, Math.round(len / spacing)), pts = railMat === mat(C.trim) ? this.white : this.dark;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(x0 + (x1 - x0) * t, y + (y1 - y) * t, z0 + (z1 - z0) * t);
    }
    // a rounded handrail on a square top rail, and the bottom rail with its weathered top
    root.add(moulding(HANDRAIL, [x0, y + 3.15, z0], [x1, y1 + 3.15, z1], railMat));
    root.add(moulding([[-0.17, -0.1], [0.17, -0.1], [0.17, 0.04], [0, 0.11], [-0.17, 0.04]], [x0, y + 0.18, z0], [x1, y1 + 0.18, z1], railMat));
    // newels
    const k = Math.max(1, Math.round(len / 12.5));
    for (let i = 0; i <= k; i++) {
      const t = i / k, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t, py = y + (y1 - y) * t;
      root.add(newel(px, py, pz, 3.6, 0.26, railMat));
    }
  }
  build() {
    // square stick balusters, as in the photographs of the promenade
    const geo = new THREE.CylinderGeometry(0.098, 0.098, 2.9, 8, 1, true, -Math.PI * 0.085);
    {
      // a square stick with its corners eased: pull alternate pairs of the eight together
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = i % 9, a = Math.round((k + 0.01) / 2 - 0.5) * (Math.PI / 2) + Math.PI / 4 + (k % 2 ? 0.17 : -0.17); p.setX(i, Math.sin(a) * 0.107); p.setZ(i, Math.cos(a) * 0.107); }
      geo.computeVertexNormals();
    }
    geo.translate(0, 1.6, 0);
    return [[this.white, C.trim], [this.dark, C.rail]].map(([p, color]) => {
      const pts = p as number[], n = pts.length / 3;
      const mesh = new THREE.InstancedMesh(geo, mat(color as string), n);
      const m = new THREE.Matrix4();
      for (let i = 0; i < n; i++) mesh.setMatrixAt(i, m.makeTranslation(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    });
  }
}

/** Someone sitting still: seat height, and the way they face (0 = +z). `ground`: on the ground itself, at y. */
export interface SeatSpot { x: number; y: number; z: number; ry: number; bather?: boolean; ground?: boolean }

/** What a model builder needs from the world. */
export interface BuildCtx {
  root: THREE.Object3D;
  bulbs: Bulbs;
  balusters: Balusters;
  floors: FloorPlan;
  seats: SeatSpot[];
  /** Potted palms and beds of ferns, drawn together by models/plants.ts. */
  plants: { x: number; y: number; z: number; kind: 'palm' | 'fern' | 'tree' | 'tuft' | 'scrub'; size: number }[];
  /** Hanging arc lamps, lit after dark. */
  arcLamp(x: number, y: number, z: number, hang?: number): void;
  /** Add a solid box the visitor can't walk through. */
  solid(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): void;
  /** Run every frame. */
  animate(fn: (dt: number, time: number) => void): void;
  /** Run when the lamps go on or off. */
  onNight(fn: (night: boolean) => void): void;
}

type P3 = [number, number, number];

/** Gathers quads and triangles into one mesh: roofs, glass, terraces. */
export class Skin {
  private pos: number[] = [];
  private uv: number[] = [];
  /** Corners in order round the face, counter-clockwise from the side that is seen. */
  quad(a: P3, b: P3, c: P3, d: P3, uv: [number, number, number, number] = [0, 0, 1, 1]) {
    const [u0, v0, u1, v1] = uv;
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  tri(a: P3, b: P3, c: P3) {
    this.pos.push(...a, ...b, ...c);
    this.uv.push(0, 0, 1, 0, 0, 1);
  }
  mesh(m: THREE.Material, cast = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    return shade(new THREE.Mesh(g, m), cast);
  }
}

let glassMat: THREE.MeshStandardMaterial | null = null, paneMat: THREE.MeshStandardMaterial | null = null;
/** Seen from outside after dark, lit glass glows; look/index.ts sets this. */
export const glassGlow = { value: 0 };
/** The sky that windows mirror; look/index.ts sets it for the time of day. */
export const paneSky = { uPaneHorizon: { value: new THREE.Color('#cfdce6') }, uPaneZenith: { value: new THREE.Color('#4f86c4') } };

/**
 * A window you can't enter: old, slightly wavy glass that mirrors the sky, with
 * curtains, a half-drawn blind and a dim room behind it, and lamplight at night.
 * Boxes from `bx` lay it out by themselves; other shapes need `layPane`.
 */
export function pane() {
  if (paneMat) return paneMat;
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12 });
  m.userData.noLook = m.userData.window = true;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, paneSky, { uGlassGlow: glassGlow });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPane; varying vec3 vPW, vPN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPane = uv; vPW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vPN = normalize( mat3( modelMatrix ) * objectNormal );');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vPane; varying vec3 vPW, vPN;
        uniform float uGlassGlow; uniform vec3 uPaneHorizon, uPaneZenith;
        float ph( float n ) { return fract( sin( n * 78.233 + 1.7 ) * 43758.5453 ); }
        float paneCloth, paneLit;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float id = floor( vPane.x ), wide = max( floor( vPane.y ) / 10.0, 0.5 );
          vec2 p = fract( vPane );
          vec3 n = normalize( vPN ), ray = normalize( vPW - cameraPosition ), side = normalize( vec3( n.z, 1e-4, -n.x ) );
          float skew = dot( ray, side ) / max( dot( -ray, n ), 0.2 );
          // drapes gathered back at either side, a third of a foot behind the glass
          float u = p.x + skew * 0.3 / wide, e = min( u, 1.0 - u );
          float open = 0.13 + 0.17 * ph( id ), waist = 1.0 - 0.45 * exp( -pow( ( p.y - 0.36 ) / 0.14, 2.0 ) );
          float fold = 0.5 + 0.5 * sin( u * wide * 13.0 + 2.0 * sin( p.y * 3.0 + id ) );
          float drape = ( 1.0 - smoothstep( open * waist - 0.015, open * waist + 0.015, e ) ) * step( 0.25, ph( id + 5.0 ) );
          float blind = smoothstep( 0.0, 0.012, p.y - ( 1.0 - 0.08 - 0.42 * ph( id + 11.0 ) * ph( id + 3.0 ) ) );
          float hem = blind * ( 1.0 - smoothstep( 0.0, 0.02, abs( p.y - ( 1.0 - 0.08 - 0.42 * ph( id + 11.0 ) * ph( id + 3.0 ) ) - 0.025 ) ) );
          // a dim room: paler toward the ceiling, a dado, something hung on the far wall
          float ru = p.x + skew * 9.0 / wide, rv = p.y + ray.y / max( dot( -ray, n ), 0.2 ) * 1.2;
          vec3 room = mix( vec3( 0.012, 0.012, 0.011 ), vec3( 0.05, 0.044, 0.034 ), smoothstep( 0.1, 1.0, rv ) ) * ( 0.7 + 0.6 * ph( floor( ru * 0.7 ) + id ) );
          vec3 cloth = mix( vec3( 0.42, 0.39, 0.33 ), vec3( 0.36, 0.22, 0.17 ), step( 0.72, ph( id + 8.0 ) ) ) * ( 0.45 + 0.55 * fold );
          vec3 shade = mix( vec3( 0.42, 0.36, 0.24 ), vec3( 0.26, 0.31, 0.24 ), step( 0.6, ph( id + 21.0 ) ) ) * ( 1.0 - 0.35 * hem );
          paneCloth = max( drape, blind );
          diffuseColor.rgb = mix( mix( room, cloth, drape ), shade, blind );
          paneLit = step( 0.42, ph( id + 31.0 ) );
        }`)
      .replace('#include <emissivemap_fragment>', `
        {
          vec3 n = normalize( vPN ), v = normalize( cameraPosition - vPW );
          float id = floor( vPane.x );
          // hand-blown sheets: each hangs a hair out of true and ripples a little
          vec3 w = vec3( ph( id + 2.0 ) - 0.5, ph( id + 4.0 ) - 0.5, ph( id + 6.0 ) - 0.5 ) * 0.03
            + 0.012 * vec3( sin( vPW.y * 2.3 + id ), sin( ( vPW.x + vPW.z ) * 1.9 + id * 2.0 ), sin( vPW.y * 1.7 - id ) );
          vec3 r = reflect( -v, normalize( n + w ) );
          float c = clamp( dot( n, v ), 0.0, 1.0 ), F = 0.09 + 0.91 * pow( 1.0 - c, 4.0 );
          vec3 sky = mix( uPaneHorizon, uPaneZenith, pow( clamp( r.y, 0.0, 1.0 ), 0.6 ) );
          vec3 below = uPaneHorizon * vec3( 0.34, 0.31, 0.25 );
          totalEmissiveRadiance += mix( below, sky, smoothstep( -0.05, 0.04, r.y ) ) * F;
          totalEmissiveRadiance += uGlassGlow * paneLit * mix( vec3( 1.0, 0.62, 0.3 ) * 0.5, vec3( 1.0, 0.72, 0.42 ) * ( 0.35 + 1.1 * diffuseColor.r ), paneCloth );
        }`);
  };
  m.customProgramCacheKey = () => 'pane';
  return (paneMat = m);
}

let sash = 0;
/** Give a flat or boxy piece of glass the coordinates `pane` reads: across it and up it, with its number and its width. */
export function layPane<T extends THREE.BufferGeometry>(g: T): T {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const id = (sash = (sash + 7) % 61), f = (v: number, a: number, b: number) => 0.002 + 0.996 * THREE.MathUtils.clamp((v - a) / Math.max(b - a, 1e-6), 0, 1);
  for (let i = 0; i < p.count; i++) {
    const nx = n.getX(i), nz = n.getZ(i), sideways = Math.abs(nx) > Math.abs(nz);
    const a = sideways ? f(p.getZ(i), min.z, max.z) : f(p.getX(i), min.x, max.x), w = sideways ? max.z - min.z : max.x - min.x;
    // read left to right from outside
    uv.setXY(i, id + ((sideways ? nx > 0 : nz < 0) ? 1 - a : a), Math.round(Math.min(w, 60) * 10) + f(p.getY(i), min.y, max.y));
  }
  return g;
}

/**
 * Small panes in wooden glazing bars. One texture tile is a pane 2 ft by 3 ft;
 * give UVs in panes. Light comes through (it casts no shadow) and the outside
 * catches the sky.
 */
export function glass() {
  if (glassMat) return glassMat;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 192;
  const g = c.getContext('2d')!;
  // four panes to the tile, each a slightly different old glass
  const tones = ['rgba(196,214,208,0.20)', 'rgba(206,220,214,0.26)', 'rgba(188,210,206,0.17)', 'rgba(212,222,212,0.23)'];
  for (let i = 0; i < 4; i++) {
    g.fillStyle = tones[i];
    g.fillRect((i % 2) * 64, Math.floor(i / 2) * 96, 64, 96);
  }
  g.fillStyle = 'rgba(226,218,196,1)';
  for (const x of [0, 64]) g.fillRect(x - 3, 0, 6, 192);
  g.fillRect(125, 0, 3, 192);
  for (const y of [0, 96]) g.fillRect(0, y - 3, 128, 6);
  g.fillRect(0, 189, 128, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.repeat.set(0.5, 0.5);
  const m = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.22, metalness: 0, envMapIntensity: 1.2, forceSinglePass: true,
  });
  m.userData.noLook = true;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uGlassGlow = glassGlow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlassGlow;\nvarying vec3 vGW;')
      .replace('#include <emissivemap_fragment>', `
        // From outside at night the hall shines through its own roof.
        bool within = cameraPosition.x > 0.0 && cameraPosition.x < 292.0 && cameraPosition.z < 0.0 && cameraPosition.z > ${(-HALL.d).toFixed(2)};
        if ( !within ) {
          totalEmissiveRadiance += vec3( 1.0, 0.72, 0.42 ) * uGlassGlow * ( 0.8 + 0.4 * fract( sin( dot( floor( vMapUv * 2.0 ), vec2( 12.9, 78.2 ) ) ) * 437.5 ) );
          diffuseColor.a = max( diffuseColor.a, uGlassGlow * 0.55 );
          // Glancing daylight: old glass mirrors the sky.
          float fr = pow( 1.0 - abs( dot( normalize( vViewPosition ), normal ) ), 3.0 );
          diffuseColor.a = mix( diffuseColor.a, 0.85, fr * 0.8 );
        }`);
  };
  m.customProgramCacheKey = () => 'baths-glass';
  return (glassMat = m);
}

/** Finish a glass mesh: no shadow, kept out of the merge and the ambient occlusion. */
export function asGlass<T extends THREE.Mesh>(m: T) {
  m.castShadow = false;
  m.receiveShadow = false;
  m.userData.noPick = true;
  m.userData.noAO = true;
  m.renderOrder = 3;
  return m;
}
