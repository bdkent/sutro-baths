import * as THREE from 'three';
import type { FloorPlan } from './floors';
import { HALL } from './siteplan';

// Shared building blocks: materials, primitives, lamps, railings.
//
// Building modules use plain `mat(color)` calls and simple boxes; the look layer
// (src/look/) textures them, merges them per material and adds detail levels.

export const matCache = new Map<string, THREE.MeshStandardMaterial>();
export const nightTinted: THREE.MeshStandardMaterial[] = [];

export function mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> & { surface?: string } = {}) {
  const key = color + JSON.stringify(opts);
  let m = matCache.get(key);
  if (!m) {
    const { surface, ...o } = opts;
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
    if (surface) m.userData.surface = surface;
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

/** A box given by its extents, which is how a plan reads. */
export function bx(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), m);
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
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), m);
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

export function cyl(r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), m);
  mesh.position.set(x, y + h / 2, z);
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
    root.add(beam([x0, y + 3.15, z0], [x1, y1 + 3.15, z1], 0.5, 0.3, railMat));
    root.add(beam([x0, y + 0.18, z0], [x1, y1 + 0.18, z1], 0.35, 0.2, railMat));
    // newels
    const k = Math.max(1, Math.round(len / 12.5));
    for (let i = 0; i <= k; i++) {
      const t = i / k, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t, py = y + (y1 - y) * t;
      root.add(bx(px - 0.28, px + 0.28, py, py + 3.65, pz - 0.28, pz + 0.28, railMat));
    }
  }
  build() {
    // square stick balusters, as in the photographs of the promenade
    const geo = new THREE.BoxGeometry(0.16, 2.9, 0.16);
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

/** Someone sitting still: seat height, and the way they face (0 = +z). */
export interface SeatSpot { x: number; y: number; z: number; ry: number; bather?: boolean }

/** What a model builder needs from the world. */
export interface BuildCtx {
  root: THREE.Object3D;
  bulbs: Bulbs;
  balusters: Balusters;
  floors: FloorPlan;
  seats: SeatSpot[];
  /** Potted palms and beds of ferns, drawn together by models/plants.ts. */
  plants: { x: number; y: number; z: number; kind: 'palm' | 'fern' | 'tree'; size: number }[];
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

let glassMat: THREE.MeshStandardMaterial | null = null;
/** Seen from outside after dark, lit glass glows; look/index.ts sets this. */
export const glassGlow = { value: 0 };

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
