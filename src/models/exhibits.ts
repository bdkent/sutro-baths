import * as THREE from 'three';
import { beam, bx, C, cyl, mat, moulding, type BuildCtx } from '../kit';
import { dress, Figure } from '../look/figures';
import { hideMat, seaLion } from './animals';
import { rng } from './common';

// What stood in the museum's cases: mounted animals, birds on branches, Egyptian
// coffins and the wrapped dead in them, and the show kiosks bought from the 1894
// Midwinter Fair. The kinds are recorded; the individual pieces are types of the time.

type R5 = [x: number, y: number, z: number, wide: number, high: number];
const UP: [number, number, number] = [0, 1, 0];
const { smoothstep } = THREE.MathUtils;

function stand(root: THREE.Object3D, g: THREE.BufferGeometry, x: number, y: number, z: number, ry: number, s = 1, m: THREE.Material = hideMat()) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); o.castShadow = o.receiveShadow = true; root.add(o);
  return o;
}

/** Fur: a coat that is never one colour, darker underneath and along the back. */
const fur = (base: string, back: string, belly: string, seed: number) => {
  const a = new THREE.Color(base), b = new THREE.Color(back), c = new THREE.Color(belly), k = new THREE.Color();
  return (u: number, v: number): [number, number, number] => {
    const top = Math.cos(u * Math.PI * 2), tuft = 0.88 + 0.16 * Math.sin(u * 61 + v * 23 + seed) * Math.sin(v * 47 + u * 17);
    k.copy(a).lerp(b, smoothstep(top, 0.5, 1) * 0.7).lerp(c, smoothstep(-top, 0.45, 1) * 0.8).multiplyScalar(tuft);
    return [k.r, k.g, k.b];
  };
};
const shag = (amount: number) => (a: number, t: number) => 1 + amount * (Math.sin(a * 9 + t * 31) * Math.sin(t * 43 + a * 5) + 0.6 * Math.sin(a * 17 - t * 57));

function eyesAndNose(F: Figure, x: number, y: number, z: number, nose: R5) {
  for (const s of [-1, 1]) F.ball(s * x, y, z, 0.04, 0.045, 0.045, 8, 6, { color: '#120c08' });
  F.ball(nose[0], nose[1], nose[2], nose[3], nose[4], 0.05, 8, 5, { color: '#15100e' });
}

/** Legs with toes: `z` of the hip, the ring list from hip to foot. */
function leg(F: Figure, side: number, rings: R5[], color: ReturnType<typeof fur>, mod: (a: number, t: number) => number, paw: [number, number]) {
  F.tube(rings.map(([x, y, z, a, b]) => [side * x, y, z, a, b]), 12, 16, { color, mod });
  const [x, , z] = rings[rings.length - 1];
  for (let k = -1.5; k <= 1.5; k++) F.ball(side * x + k * paw[0] * 0.5, 0.1, z + paw[1], paw[0] * 0.3, 0.1, paw[0] * 0.42, 6, 4, { color });
}

export function lion() {
  const F = new Figure(0), coat = fur('#b98a4c', '#9c6f38', '#d2b27c', 1), mane = fur('#6e4422', '#3f2614', '#8a5a2c', 2), m = shag(0.012);
  F.tube([[0, 3.05, -2.4, 0.16, 0.22], [0, 3.02, -2.1, 0.48, 0.55], [0, 2.92, -1.3, 0.56, 0.68], [0, 2.8, -0.2, 0.54, 0.62], [0, 2.85, 0.8, 0.6, 0.78], [0, 3.05, 1.5, 0.52, 0.78], [0, 3.25, 2.0, 0.36, 0.55]] as R5[], 28, 26, { ref: UP, color: coat, mod: m });
  F.tube([[0, 2.95, 1.0, 0.42, 0.62], [0, 3.12, 1.35, 0.74, 0.95], [0, 3.45, 1.85, 0.88, 1.08], [0, 3.78, 2.3, 0.84, 0.98], [0, 3.95, 2.62, 0.64, 0.74], [0, 4.0, 2.78, 0.42, 0.46]] as R5[], 40, 30, { ref: [0, 0.9, -0.4], color: mane, mod: shag(0.06) });
  F.tube([[0, 3.98, 2.45, 0.36, 0.38], [0, 4.02, 2.75, 0.41, 0.43], [0, 3.95, 3.02, 0.35, 0.36], [0, 3.8, 3.28, 0.235, 0.225], [0, 3.75, 3.52, 0.2, 0.18], [0, 3.72, 3.62, 0.12, 0.1]] as R5[], 18, 16, { ref: [0, 1, 0.2], color: coat });
  F.tube([[0, 3.6, 2.9, 0.18, 0.1], [0, 3.52, 3.3, 0.15, 0.08], [0, 3.52, 3.48, 0.09, 0.05]] as R5[], 10, 6, { ref: UP, color: '#c9ab78' });
  eyesAndNose(F, 0.19, 4.08, 3.1, [0, 3.83, 3.62, 0.09, 0.06]);
  for (const s of [-1, 1]) {
    F.ball(s * 0.36, 4.34, 2.62, 0.13, 0.15, 0.07, 10, 7, { color: '#a87a40' });
    leg(F, s, [[0.38, 2.95, 1.35, 0.25, 0.4], [0.4, 2.1, 1.38, 0.19, 0.25], [0.4, 1.35, 1.3, 0.15, 0.17], [0.4, 0.6, 1.32, 0.125, 0.14], [0.4, 0.22, 1.4, 0.18, 0.2], [0.4, 0.02, 1.46, 0.2, 0.26]], coat, m, [0.2, 0.22]);
    leg(F, s, [[0.36, 3.0, -1.7, 0.26, 0.56], [0.38, 2.2, -1.5, 0.22, 0.38], [0.38, 1.55, -1.85, 0.14, 0.2], [0.38, 1.1, -2.05, 0.12, 0.15], [0.38, 0.5, -1.92, 0.115, 0.13], [0.38, 0.2, -1.84, 0.17, 0.2], [0.38, 0.02, -1.78, 0.19, 0.26]], coat, m, [0.2, 0.22]);
    for (let k = 0; k < 4; k++) F.tube([[s * 0.13, 3.74 - k * 0.03, 3.5, 0.006], [s * 0.42, 3.72 - k * 0.09, 3.48, 0.003]], 3, 1, { color: '#e9e2d0' });
  }
  F.tube([[0, 3.2, -2.35, 0.08], [0.05, 2.9, -2.75, 0.07], [0.12, 2.1, -3.0, 0.055], [0.1, 1.4, -3.05, 0.05], [0.02, 1.0, -3.2, 0.05]], 8, 14, { color: coat });
  F.ball(0, 0.85, -3.26, 0.11, 0.25, 0.12, 10, 8, { color: mane, rough: 0.2 });
  return dress(F.build(), {});
}

export function bear(white: boolean) {
  const F = new Figure(0), coat = white ? fur('#e6dfca', '#efe9d8', '#cfc4a6', 3) : fur('#4a3423', '#33231a', '#5a4230', 4), m = shag(white ? 0.016 : 0.03), muzzle = white ? '#e2d9c2' : '#8a6a4a';
  F.tube([[0, 3.1, -2.6, 0.24, 0.34], [0, 3.15, -2.2, 0.74, 0.88], [0, 3.05, -1.2, 0.95, 1.08], [0, 3.0, 0, 0.98, 1.1], [0, 3.2, 1.1, 0.92, 1.12], [0, 3.4, 1.75, 0.66, 0.84], [0, 3.42, 2.2, 0.3, 0.36]] as R5[], 32, 28, { ref: UP, color: coat, mod: m });
  F.tube([[0, 3.35, 1.7, 0.6, 0.72], [0, 3.42, 2.3, 0.5, 0.58], [0, 3.46, 2.75, 0.45, 0.47], [0, 3.36, 3.1, 0.34, 0.35], [0, 3.24, 3.42, 0.22, 0.22], [0, 3.18, 3.75, 0.17, 0.165], [0, 3.16, 3.88, 0.1, 0.09]] as R5[], 20, 22, { ref: UP, color: (u, v) => (v > 0.72 ? muzzle : coat(u, v)), mod: (a, t) => 1 + (t < 0.6 ? 1 : 0.2) * (m(a, t) - 1) });
  F.tube([[0, 3.02, 3.0, 0.16, 0.1], [0, 2.94, 3.4, 0.14, 0.07], [0, 2.94, 3.66, 0.08, 0.04]] as R5[], 10, 6, { ref: UP, color: muzzle });
  eyesAndNose(F, 0.2, 3.52, 3.18, [0, 3.24, 3.89, 0.09, 0.07]);
  for (const s of [-1, 1]) {
    F.ball(s * 0.36, 3.86, 2.7, 0.14, 0.15, 0.08, 10, 7, { color: white ? '#dcd2ba' : '#3a281c' });
    leg(F, s, [[0.6, 3.1, 1.3, 0.4, 0.55], [0.62, 2.1, 1.35, 0.33, 0.38], [0.6, 1.2, 1.35, 0.26, 0.28], [0.6, 0.5, 1.4, 0.24, 0.26], [0.6, 0.2, 1.52, 0.28, 0.36], [0.6, 0.02, 1.56, 0.29, 0.4]], coat, m, [0.3, 0.34]);
    leg(F, s, [[0.56, 3.1, -1.7, 0.42, 0.75], [0.6, 2.1, -1.6, 0.38, 0.52], [0.6, 1.25, -1.85, 0.27, 0.32], [0.6, 0.55, -1.9, 0.24, 0.26], [0.6, 0.2, -1.72, 0.28, 0.38], [0.6, 0.02, -1.66, 0.29, 0.44]], coat, m, [0.3, 0.38]);
  }
  F.ball(0, 3.4, -2.72, 0.15, 0.17, 0.15, 8, 6, { color: coat });
  return dress(F.build(), {});
}

/** A bull elk with a full head. */
export function elk() {
  const F = new Figure(0), coat = fur('#a07a4e', '#86623a', '#6a4a30', 5), neck = fur('#5c3f28', '#4a3220', '#432c1c', 6), dark = fur('#4a3322', '#3c281a', '#4a3322', 7), m = shag(0.008), horn = '#b9a27a';
  F.tube([[0, 4.2, -2.3, 0.16, 0.26], [0, 4.2, -2.0, 0.46, 0.58], [0, 4.1, -1.2, 0.56, 0.72], [0, 3.98, 0, 0.56, 0.76], [0, 4.05, 0.9, 0.52, 0.82], [0, 4.25, 1.5, 0.4, 0.68], [0, 4.4, 1.9, 0.26, 0.42]] as R5[], 26, 24, { ref: UP, color: (u, v) => (v < 0.1 ? '#d2bd94' : coat(u, v)), mod: m });
  F.tube([[0, 4.2, 1.1, 0.34, 0.66], [0, 4.8, 1.75, 0.31, 0.58], [0, 5.5, 2.2, 0.24, 0.42], [0, 6.05, 2.42, 0.19, 0.3]] as R5[], 20, 16, { ref: [0, 0.6, -0.8], color: neck, mod: shag(0.035) });
  F.tube([[0, 6.2, 2.3, 0.16, 0.18], [0, 6.22, 2.5, 0.215, 0.27], [0, 6.1, 2.85, 0.2, 0.25], [0, 5.88, 3.25, 0.13, 0.17], [0, 5.7, 3.6, 0.115, 0.13], [0, 5.65, 3.72, 0.08, 0.09]] as R5[], 16, 18, { ref: [0, 1, 0.4], color: (u, v) => (v > 0.85 ? '#2a1d14' : coat(u, v)) });
  eyesAndNose(F, 0.18, 6.24, 2.9, [0, 5.72, 3.71, 0.07, 0.06]);
  for (const s of [-1, 1]) {
    F.tube([[s * 0.17, 6.35, 2.35, 0.05, 0.05], [s * 0.42, 6.42, 2.3, 0.06, 0.12], [s * 0.66, 6.4, 2.28, 0.01, 0.02]], 8, 6, { ref: UP, color: '#7a5a3a' });
    // antlers: a sweeping beam with six tines
    const main: [number, number, number, number][] = [[0.1, 6.42, 2.45, 0.075], [0.45, 6.95, 2.15, 0.07], [1.0, 7.75, 1.75, 0.062], [1.28, 8.6, 1.4, 0.052], [1.2, 9.35, 1.25, 0.035], [1.02, 9.8, 1.35, 0.008]];
    F.tube(main.map(([x, y, z, r]) => [s * x, y, z, r]), 9, 26, { color: horn });
    for (const [x, y, z, dx, dy, dz] of [[0.14, 6.5, 2.42, 0.12, 0.35, 1.15], [0.3, 6.72, 2.28, 0.2, 0.45, 1.0], [0.78, 7.42, 1.92, 0.3, 0.35, 0.9], [1.14, 8.05, 1.62, 0.4, 0.75, 0.5], [1.27, 8.75, 1.36, 0.35, 0.8, -0.25]] as const) F.tube([[s * x, y, z, 0.055], [s * (x + dx * 0.6), y + dy * 0.35, z + dz * 0.6, 0.042], [s * (x + dx), y + dy, z + dz, 0.006]], 7, 8, { color: (_u, v) => (v > 0.7 ? '#e4d8bc' : horn) });
    F.tube([[s * 0.32, 4.15, 1.2, 0.2, 0.4], [s * 0.32, 3.2, 1.25, 0.14, 0.2], [s * 0.31, 2.1, 1.28, 0.095, 0.11], [s * 0.31, 1.2, 1.24, 0.062, 0.075], [s * 0.31, 0.6, 1.25, 0.07, 0.09], [s * 0.31, 0.28, 1.33, 0.065, 0.08]] as R5[], 10, 18, { color: dark });
    F.tube([[s * 0.32, 4.1, -1.65, 0.26, 0.58], [s * 0.33, 3.1, -1.45, 0.19, 0.36], [s * 0.32, 2.25, -1.85, 0.1, 0.17], [s * 0.32, 1.85, -2.05, 0.085, 0.13], [s * 0.32, 1.1, -1.95, 0.065, 0.08], [s * 0.32, 0.55, -1.92, 0.072, 0.09], [s * 0.32, 0.28, -1.84, 0.065, 0.08]] as R5[], 10, 18, { color: dark });
    for (const [z0, z1] of [[1.33, 1.42], [-1.84, -1.74]]) for (const o of [-0.05, 0.05]) F.tube([[s * 0.32 + o, 0.3, z0, 0.045, 0.08], [s * 0.32 + o * 1.3, 0, z1, 0.055, 0.12]], 8, 2, { color: '#1c1511' });
  }
  return dress(F.build(), {});
}

const birds = new Map<string, THREE.BufferGeometry>();
/** A perching bird in three colours: back, breast, and head. */
export function bird(root: THREE.Object3D, x: number, y: number, z: number, s: number, ry: number, [back, breast, crown]: [string, string, string], long = false) {
  const key = back + breast + crown + long;
  let g = birds.get(key);
  if (!g) {
    const F = new Figure(1), col = (u: number, v: number) => (v > 0.72 ? crown : Math.cos(u * Math.PI * 2) > -0.1 ? back : breast);
    F.tube([[0, 0.32, -0.42, 0.06, 0.05], [0, 0.44, -0.22, 0.2, 0.17], [0, 0.56, 0.02, 0.25, 0.25], [0, 0.76, 0.18, 0.2, 0.2], [0, 0.95, 0.26, 0.15, 0.15], [0, 1.06, 0.34, 0.15, 0.15], [0, 1.1, 0.46, 0.07, 0.07]] as R5[], 18, 24, { ref: [0, 0.8, -0.5], color: col });
    F.tube([[0, 1.07, 0.44, 0.05, 0.06], [0, 1.05, 0.58, 0.035, 0.035], [0, 1.0, 0.68, 0.005, 0.005]], 8, 4, { ref: UP, color: '#c99a3a' });
    F.tube([[0, 0.38, -0.36, 0.1, 0.04], [0, 0.2, -0.75, 0.1, 0.03], [0, long ? -0.5 : 0.02, long ? -1.35 : -1.1, long ? 0.07 : 0.13, 0.015]], 8, 5, { ref: UP, color: back });
    for (const e of [-1, 1]) {
      F.tube([[e * 0.17, 0.78, 0.12, 0.04, 0.1], [e * 0.25, 0.62, -0.06, 0.05, 0.2], [e * 0.2, 0.4, -0.38, 0.04, 0.14], [e * 0.09, 0.22, -0.78, 0.015, 0.04]], 8, 9, { ref: UP, color: (_u, v) => (v > 0.55 ? '#2a2724' : back), });
      F.ball(e * 0.125, 1.1, 0.39, 0.022, 0.026, 0.026, 6, 4, { color: '#0c0a09' });
      F.tube([[e * 0.08, 0.36, 0.02, 0.022], [e * 0.08, 0.03, 0.06, 0.016]], 5, 1, { color: '#8a6a3a' });
    }
    birds.set(key, (g = dress(F.build(), {})));
  }
  stand(root, g, x, y, z, ry, s);
}

/** Ben Butler, the great sea lion, on a painted rock. */
export function benButler(root: THREE.Object3D, x: number, y: number, z: number) {
  const rock = new THREE.IcosahedronGeometry(1, 3), p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + 0.14 * Math.sin(a * 7 + c * 5) * Math.sin(b * 6 + a * 3); p.setXYZ(i, a * 5.4 * k, Math.max(0, b) * 0.95 * k, c * 2.5 * k); }
  rock.computeVertexNormals();
  stand(root, rock, x, y, z, 0, 1, mat('#7d7468', { finish: 'stone' }));
  stand(root, seaLion(true, '#4a3426', '#6d5038'), x + 0.9, y + 0.55, z, -Math.PI / 2, 1.32);
}

const paints = new Map<string, THREE.Texture>();
/** The painted lid of a coffin, or the wrappings of a mummy: u round the body (0.5 the front), v up it. */
function caseTexture(kind: 'black' | 'yellow' | 'linen') {
  let t = paints.get(kind);
  if (t) return t;
  const W = 512, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!, r = rng(kind.length * 7 + 3), Y = (v: number) => H * (1 - v);
  if (kind === 'linen') {
    g.fillStyle = '#a98f66'; g.fillRect(0, 0, W, H);
    // bandages wound round and round, each edge catching the light over the one below
    for (let y = H + 40; y > -60; y -= 26) for (const s of [1, -1]) {
      const k = 0.78 + r() * 0.34, sl = s * (14 + r() * 26);
      g.save(); g.beginPath(); g.moveTo(-10, y); g.quadraticCurveTo(W / 2, y + sl, W + 10, y); g.lineTo(W + 10, y - 30); g.quadraticCurveTo(W / 2, y + sl - 30, -10, y - 30); g.closePath();
      g.fillStyle = `rgba(${188 * k},${164 * k},${122 * k},0.82)`; g.fill(); g.strokeStyle = 'rgba(66,48,28,0.55)'; g.lineWidth = 2; g.stroke(); g.restore();
    }
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(70,46,24,${0.05 + r() * 0.14})`; g.beginPath(); g.ellipse(r() * W, r() * H, 8 + r() * 46, 6 + r() * 30, r() * 3, 0, 7); g.fill(); }
  } else {
    const ground = kind === 'black' ? '#1d1a17' : '#c79a45', gold = '#d0a040', red = '#a23c26', blue = '#2d5f78', green = '#4c7a55', ink = kind === 'black' ? '#d9b45c' : '#2a2018';
    g.fillStyle = ground; g.fillRect(0, 0, W, H);
    const glyphs = (x0: number, x1: number, v0: number, v1: number, step: number) => {
      g.strokeStyle = g.fillStyle = ink; g.lineWidth = 2.4;
      for (let y = Y(v1) + step * 0.6; y < Y(v0); y += step) { const x = (x0 + x1) / 2 + (r() - 0.5) * (x1 - x0) * 0.2, w = (x1 - x0) * 0.3; g.beginPath(); switch (Math.floor(r() * 7)) {
        case 0: g.arc(x, y, w * 0.6, 0, 7); g.stroke(); break; // the sun
        case 1: g.ellipse(x, y, w, w * 0.4, 0, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, w * 0.25, 0, 7); g.fill(); break; // an eye
        case 2: for (let k = -4; k <= 4; k++) g.lineTo(x + (k * w) / 4, y + (k % 2 ? 4 : -4)); g.stroke(); break; // water
        case 3: g.moveTo(x - w * 0.8, y + 6); g.quadraticCurveTo(x - w * 0.2, y - 12, x + w * 0.4, y - 4); g.lineTo(x + w * 0.9, y - 8); g.lineTo(x + w * 0.4, y + 2); g.lineTo(x + w * 0.2, y + 9); g.closePath(); g.fill(); break; // a bird
        case 4: g.rect(x - w * 0.7, y - 6, w * 1.4, 12); g.stroke(); break;
        case 5: g.ellipse(x, y - 5, w * 0.35, 6, 0, 0, 7); g.moveTo(x, y); g.lineTo(x, y + 11); g.moveTo(x - w * 0.5, y + 3); g.lineTo(x + w * 0.5, y + 3); g.stroke(); break; // the ankh
        default: g.arc(x, y + 5, w * 0.7, Math.PI, 0); g.closePath(); g.fill();
      } }
    };
    // columns of writing down the front, bands across, gods standing in panels at the sides
    for (const k of [-1, 0, 1]) { const x = W / 2 + k * 44; g.fillStyle = kind === 'black' ? '#26221d' : '#e0bd70'; g.fillRect(x - 19, Y(0.56), 38, Y(0.06) - Y(0.56)); g.strokeStyle = gold; g.lineWidth = 3; g.strokeRect(x - 19, Y(0.56), 38, Y(0.06) - Y(0.56)); glyphs(x - 19, x + 19, 0.07, 0.555, 30); }
    for (const v of [0.05, 0.18, 0.31, 0.44, 0.57]) { let x = 0; while (x < W) { for (const col of [red, gold, blue, gold, green, gold]) { g.fillStyle = col; g.fillRect(x, Y(v) - 9, 8, 18); x += 8; } } g.fillStyle = gold; g.fillRect(0, Y(v) - 12, W, 3); g.fillRect(0, Y(v) + 9, W, 3); }
    for (const v of [0.07, 0.2, 0.33, 0.46]) for (const s of [-1, 1]) for (const o of [118, 190]) {
      const x = W / 2 + s * o, y = Y(v) - 6; g.fillStyle = [red, green, blue][Math.floor(r() * 3)]; g.fillRect(x - 11, y - 62, 22, 58); g.fillStyle = '#8a4a2c'; g.beginPath(); g.arc(x + s * -2, y - 74, 11, 0, 7); g.fill(); g.fillStyle = ink; g.fillRect(x - s * 22, y - 84, 3, 80); g.fillRect(x - 10, y - 92, 20, 8);
    }
    // the wings of Nut across the breast, and the great collar
    for (const s of [-1, 1]) for (let k = 0; k < 15; k++) { g.fillStyle = [blue, green, red, gold][k % 4]; g.save(); g.translate(W / 2 + s * 12, Y(0.625)); g.rotate(s * (0.12 + k * 0.045)); g.fillRect(s > 0 ? 10 + k * 3 : -150 + k * 5, -4 + k * 2.4, 140 - k * 7, 6); g.restore(); }
    for (let k = 9; k >= 0; k--) { g.fillStyle = [gold, blue, gold, red, gold, green][k % 6]; g.beginPath(); g.ellipse(W / 2, Y(0.8), 62 + k * 13, 14 + k * 9.5, 0, 0, Math.PI); g.fill(); }
    // the striped headcloth
    for (let k = 0; k < 26; k++) { g.fillStyle = k % 2 ? gold : blue; g.fillRect(0, Y(1) + k * 8.4, W, 8.4); }
    g.fillStyle = ground; g.globalAlpha = 0.2; for (let i = 0; i < 160; i++) { g.beginPath(); g.ellipse(r() * W, r() * H, 2 + r() * 12, 1 + r() * 8, r() * 3, 0, 7); g.fill(); } g.globalAlpha = 1;
    g.strokeStyle = 'rgba(40,26,14,0.5)'; g.lineWidth = 1.3; for (let i = 0; i < 40; i++) { let x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) g.lineTo((x += (r() - 0.5) * 20), (y += r() * 26)); g.stroke(); }
  }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping;
  paints.set(kind, t);
  return t;
}

/** A standing coffin, its lid painted, or a wrapped mummy leaning in its case. Faces +z before turning. */
export function mummy(root: THREE.Object3D, x: number, y: number, z: number, ry: number, kind: 'black' | 'yellow' | 'linen') {
  const linen = kind === 'linen', k = linen ? 0.8 : 1;
  // height, half-width, depth before and behind
  const prof: [number, number, number, number][] = linen
    ? [[0, 0.3, 0.42, 0.2], [0.25, 0.34, 0.44, 0.22], [0.5, 0.3, 0.26, 0.22], [1.5, 0.36, 0.28, 0.26], [2.6, 0.46, 0.34, 0.32], [3.1, 0.52, 0.36, 0.34], [3.8, 0.55, 0.4, 0.32], [4.5, 0.62, 0.4, 0.32], [4.85, 0.54, 0.3, 0.28], [5.02, 0.24, 0.24, 0.24], [5.2, 0.27, 0.3, 0.27], [5.55, 0.31, 0.33, 0.31], [5.85, 0.24, 0.25, 0.25], [5.98, 0.02, 0.02, 0.02]]
    : [[0, 0.5, 0.62, 0.3], [0.45, 0.52, 0.64, 0.3], [0.7, 0.52, 0.42, 0.3], [2, 0.68, 0.46, 0.34], [3.3, 0.84, 0.52, 0.38], [4.4, 0.98, 0.56, 0.4], [4.85, 0.9, 0.5, 0.4], [5.12, 0.6, 0.42, 0.38], [5.4, 0.56, 0.4, 0.38], [5.8, 0.56, 0.38, 0.38], [6.15, 0.46, 0.32, 0.34], [6.34, 0.24, 0.18, 0.2], [6.4, 0.02, 0.02, 0.02]];
  const H = prof[prof.length - 1][0], nu = 40, nv = 64, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const at = (h: number, i: number) => { let j = 0; while (j < prof.length - 2 && prof[j + 1][0] < h) j++; const a = prof[Math.max(0, j - 1)], b = prof[j], c = prof[j + 1], d = prof[Math.min(prof.length - 1, j + 2)], t = (h - b[0]) / (c[0] - b[0]); return 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t); };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const h = (j / nv) * H, a = (i / nu - 0.5) * Math.PI * 2, ca = Math.cos(a), w = Math.max(0.01, at(h, 1)), d = Math.max(0.01, at(h, ca > 0 ? 2 : 3));
    // arms folded on the breast show through the wrappings
    const arm = linen ? 0.05 * Math.exp(-(((Math.abs(Math.sin(a) * w) - (h - 3.55) * 0.55) / 0.11) ** 2)) * smoothstep(h, 3.5, 3.8) * (1 - smoothstep(h, 4.4, 4.6)) * (ca > 0 ? 1 : 0) : 0;
    pos.push(Math.sin(a) * w, h, Math.sign(ca) * Math.abs(ca) ** 0.85 * (d + arm)); uv.push(i / nu, j / nv);
    if (i < nu && j < nv) { const p = j * (nu + 1) + i, q = p + nu + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const o = new THREE.Group(), body = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: caseTexture(kind), roughness: linen ? 0.95 : 0.5 }));
  body.castShadow = body.receiveShadow = true; o.add(body);
  if (!linen) {
    // the carved face, false beard, and hands crossed on the breast
    const F = new Figure(0), skin = kind === 'black' ? '#c9963e' : '#b9743c';
    F.ball(0, 5.6, 0.2, 0.3, 0.37, 0.3, 22, 16, { color: skin });
    F.tube([[0, 5.72, 0.5, 0.03, 0.03], [0, 5.62, 0.53, 0.04, 0.05], [0, 5.55, 0.52, 0.055, 0.045], [0, 5.52, 0.49, 0.03, 0.02]], 10, 8, { color: skin });
    F.ball(0, 5.42, 0.46, 0.085, 0.025, 0.04, 10, 5, { color: '#8a4a2c' });
    for (const s of [-1, 1]) {
      F.ball(s * 0.115, 5.69, 0.465, 0.062, 0.027, 0.03, 10, 6, { color: '#efe8d6' }); F.ball(s * 0.115, 5.69, 0.487, 0.025, 0.027, 0.015, 8, 5, { color: '#0d0a08' });
      F.tube([[s * 0.04, 5.745, 0.49, 0.014], [s * 0.12, 5.765, 0.48, 0.018], [s * 0.22, 5.73, 0.4, 0.012]], 5, 6, { color: '#17110d' });
      F.ball(s * 0.29, 5.6, 0.16, 0.035, 0.085, 0.06, 8, 6, { color: skin });
      F.tube([[s * 0.34, 4.38, 0.5, 0.09, 0.05], [s * 0.08, 4.52, 0.58, 0.085, 0.05], [-s * 0.08, 4.58, 0.57, 0.06, 0.04]], 10, 8, { ref: [0, 1, 0], color: skin });
    }
    F.tube([[0, 5.28, 0.42, 0.05, 0.05], [0, 5.08, 0.5, 0.055, 0.05], [0, 4.86, 0.56, 0.065, 0.055]], 10, 4, { color: '#2d5f78' });
    stand(o, dress(F.build(), {}), 0, 0, 0, 0);
  }
  o.scale.setScalar(k * (linen ? 1.2 : 1)); o.position.set(x, y, z); o.rotation.y = ry;
  root.add(o);
}

/** An eight-sided kiosk from the Midwinter Fair, reused as a show case. `glass` closes it. */
export function kiosk(ctx: BuildCtx, x: number, Y: number, z: number, style: 'moorish' | 'pagoda', glass: (g: THREE.BufferGeometry, x: number, y: number, z: number) => void) {
  const { root } = ctx, moor = style === 'moorish';
  const body = mat(moor ? '#d9c08c' : '#8a3a2c'), gilt = mat(C.gold, { metalness: 0.4, roughness: 0.5 }), panel = mat(moor ? '#7a3428' : '#2e4a40'), roof = mat(moor ? '#6f9484' : '#35564a', { roughness: 0.5 }), R = 4.6;
  const oct = (r: number, i: number): [number, number] => { const a = ((i + 0.5) / 8) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; };
  const ring = (r: number, y: number, prof: [number, number][], m: THREE.Material) => { for (let i = 0; i < 8; i++) { const [ax, az] = oct(r, i + 1), [bx1, bz] = oct(r, i); root.add(moulding(prof, [ax, y, az], [bx1, y, bz], m)); } };
  root.add(cyl(R, R, 2.4, body, x, Y, z, 8).rotateY(Math.PI / 8 + Math.PI / 8));
  for (let i = 0; i < 8; i++) {
    // sunk panels in the base, a column at each corner and an arch or fret between them
    const a = (i / 8) * Math.PI * 2 + Math.PI / 4, ap = R * Math.cos(Math.PI / 8), side = 2 * R * Math.sin(Math.PI / 8), g = new THREE.Group();
    g.position.set(x + Math.cos(a) * ap, Y, z + Math.sin(a) * ap); g.rotation.y = Math.PI / 2 - a; root.add(g);
    g.add(bx(-side / 2 + 0.4, side / 2 - 0.4, 0.5, 2.05, -0.05, 0.07, panel));
    for (const [p, q, u, v] of [[-side / 2 + 0.3, side / 2 - 0.3, 0.4, 0.52], [-side / 2 + 0.3, side / 2 - 0.3, 2.0, 2.12], [-side / 2 + 0.3, -side / 2 + 0.42, 0.4, 2.12], [side / 2 - 0.42, side / 2 - 0.3, 0.4, 2.12]] as const) g.add(bx(p, q, u, v, 0, 0.12, gilt));
    if (moor) {
      // a horseshoe arch in a pierced spandrel
      const s = new THREE.Shape([[-side / 2 + 0.15, 5.6], [side / 2 - 0.15, 5.6], [side / 2 - 0.15, 8], [-side / 2 + 0.15, 8]].map(([p, q]) => new THREE.Vector2(p, q))), h = new THREE.Path(), rr = side / 2 - 0.42;
      h.moveTo(-rr * 0.86, 5.6); h.absarc(0, 6.15, rr, Math.PI * 1.12, -Math.PI * 0.12, true); h.lineTo(rr * 0.86, 5.6); s.holes.push(h);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false, curveSegments: 14 }), body); m.position.z = -0.25; m.castShadow = true; g.add(m);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(rr + 0.05, 0.05, 6, 20, Math.PI * 1.24), gilt); rim.position.set(0, 6.15, -0.08); rim.rotation.z = -Math.PI * 0.12; g.add(rim);
    } else {
      for (let k = -2; k <= 2; k++) g.add(bx(k * 0.6 - 0.04, k * 0.6 + 0.04, 7.0, 8, -0.2, -0.12, gilt));
      for (const v of [7.0, 7.45]) g.add(bx(-side / 2 + 0.2, side / 2 - 0.2, v, v + 0.08, -0.2, -0.12, gilt));
    }
    const [px, pz] = oct(R - 0.25, i), prof: [number, number][] = [[0.24, 0], [0.24, 0.16], [0.17, 0.24], [0.19, 0.32], [0.13, 0.42], [0.145, 2.2], [0.12, 4.75], [0.17, 4.82], [0.13, 4.9], [0.26, 5.25], [0.28, 5.4]];
    const col = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([p, q]) => new THREE.Vector2(p, q)), 12), moor ? body : panel); col.position.set(px, Y + 2.6, pz); col.castShadow = true; root.add(col);
  }
  const wide: [number, number][] = [[-0.2, -0.14], [0.16, -0.14], [0.2, -0.04], [0.32, 0.02], [0.34, 0.12], [0.2, 0.16], [-0.2, 0.16]];
  ring(R + 0.02, Y + 0.16, wide, gilt); ring(R + 0.02, Y + 2.5, wide, gilt); ring(R + 0.05, Y + 8.05, [[-0.3, -0.12], [0.1, -0.12], [0.22, 0.05], [0.5, 0.12], [0.58, 0.3], [0.62, 0.42], [-0.3, 0.42]], gilt);
  root.add(cyl(R, R, 0.2, body, x, Y + 8.1, z, 8).rotateY(Math.PI / 8));
  const pane = new THREE.CylinderGeometry(R - 0.45, R - 0.45, 5.3, 8, 1, true); pane.rotateY(Math.PI / 8); glass(pane, x, Y + 5.2, z);
  if (moor) {
    // an onion dome, gored, on a drum with a band of stars, and a crescent over it
    const prof: [number, number][] = [[3.75, 0], [3.8, 0.5], [4.3, 1.1], [4.45, 1.8], [4.15, 2.6], [3.4, 3.4], [2.3, 4.1], [1.25, 4.7], [0.55, 5.3], [0.24, 5.9], [0.1, 6.5]];
    const d = new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(30), 64), p = d.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.035 * (1 - Math.abs(Math.sin(a * 8))) ** 2; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    d.computeVertexNormals(); stand(root, d, x, Y + 8.45, z, 0, 1, roof);
    root.add(cyl(0.16, 0.05, 1.2, gilt, x, Y + 14.8, z, 8)); const moon = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 6, 18, 4.4), gilt); moon.position.set(x, Y + 16.3, z); moon.rotation.z = -0.65; root.add(moon);
  } else for (const [r0, h, rise] of [[6.1, 8.4, 1.9], [4.2, 10.9, 1.7], [2.5, 13.1, 2.1]] as const) {
    // three roofs, each sweeping up at the corners, with a bell at every tip
    const n = 8, seg = 6, pos: number[] = [];
    const pt = (i: number, f: number, t: number): [number, number, number] => { const a0 = ((i + 0.5) / 8) * Math.PI * 2, a1 = ((i + 1.5) / 8) * Math.PI * 2, r = r0 * (1 - t) + r0 * 0.3 * t, corner = Math.abs(f * 2 - 1) ** 3; const px = Math.cos(a0) * (1 - f) + Math.cos(a1) * f, pz = Math.sin(a0) * (1 - f) + Math.sin(a1) * f; const rr = r * (1 + 0.07 * corner * (1 - t)); return [px * rr, rise * t ** 0.62 + 0.55 * corner * (1 - t) ** 2, pz * rr]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) for (let k = 0; k < 5; k++) { const a = pt(i, j / seg, k / 5), b = pt(i, (j + 1) / seg, k / 5), c = pt(i, (j + 1) / seg, (k + 1) / 5), e = pt(i, j / seg, (k + 1) / 5); pos.push(...a, ...e, ...b, ...b, ...e, ...c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    stand(root, g, x, Y + h, z, 0, 1, mat('#35564a', { roughness: 0.5, side: THREE.DoubleSide }));
    for (let i = 0; i < 8; i++) { const [a, b, c] = pt(i, 0, 0), [p, q, s] = pt(i, 0, 1); root.add(beam([x + a, Y + h + b + 0.05, z + c], [x + p, Y + h + q + 0.05, z + s], 0.12, 0.16, gilt)); const bell = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 8), gilt); bell.position.set(x + a, Y + h + b - 0.2, z + c); root.add(bell); }
    if (r0 > 3) root.add(cyl(r0 * 0.42, r0 * 0.42, 1, body, x, Y + h + rise - 0.15, z, 8).rotateY(Math.PI / 8)); else root.add(cyl(0.2, 0.03, 1.9, gilt, x, Y + h + rise, z, 8));
  }
  // shelves of shells and minerals
  const r = rng(x * 3 + z), shell = shells();
  for (const h of [2.7, 4.2, 5.7]) {
    root.add(cyl(R - 1.2, R - 1.2, 0.1, mat('#5a3d28'), x, Y + h, z, 8));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + r() * 0.2, d = 2.4 + r() * 0.6, s = 0.2 + r() * 0.26, k = Math.floor(r() * 3);
      const o = new THREE.Mesh(shell[k], mat(['#e7d8c4', '#c98f77', '#8fa3a8', '#b7a0c0', '#d8c27a', '#efe6d8'][i % 6], { roughness: 0.4 })); o.position.set(x + Math.cos(a) * d, Y + h + 0.1, z + Math.sin(a) * d); o.scale.setScalar(s); o.rotation.y = r() * 6.3; o.castShadow = true; root.add(o);
    }
  }
  ctx.solid(x - R, x + R, z - R, z + R, Y, Y + 9);
}

let shellSet: THREE.BufferGeometry[] | null = null;
/** A whelk, a scallop, and a cluster of crystals, each about a unit high. */
function shells() {
  if (shellSet) return shellSet;
  const F = new Figure(1);
  F.surf(16, 34, (u, v) => { const t = v * 5.2 * Math.PI, r = 0.62 * Math.exp(-v * 2.6), a = u * Math.PI * 2, d = r * 0.95; return new THREE.Vector3((d + r * Math.cos(a)) * Math.cos(t), 0.45 + v * 1.0 + r * Math.sin(a) * 0.9 - 0.3 * (1 - v), (d + r * Math.cos(a)) * Math.sin(t)); }, { closed: true });
  const whelk = dress(F.build(), {}); whelk.deleteAttribute('color');
  const S = new Figure(1);
  S.surf(26, 6, (u, v) => { const a = (u - 0.5) * 2.7, r = v * (1.05 + 0.03 * Math.cos(u * 26 * Math.PI)); return new THREE.Vector3(Math.sin(a) * r * 0.8, Math.cos(a) * r * 0.95 + 0.12, 0.34 * Math.sin(v * Math.PI * 0.6) * Math.cos(a * 0.5) + 0.035 * v * Math.cos(u * 26 * Math.PI)); }, { from: new THREE.Vector3(0, 0.6, -3) });
  S.surf(26, 6, (u, v) => { const a = (u - 0.5) * 2.7, r = v * 1.02; return new THREE.Vector3(Math.sin(a) * r * 0.8, Math.cos(a) * r * 0.93 + 0.12, 0.3 * Math.sin(v * Math.PI * 0.6) * Math.cos(a * 0.5) - 0.03); }, { from: new THREE.Vector3(0, 0.6, 3) });
  const scallop = dress(S.build(), {}); scallop.deleteAttribute('color');
  const G = new Figure(0), r = rng(77);
  for (let i = 0; i < 9; i++) { const a = r() * 6.3, l = 0.5 + r() * 0.7, k = r() * 0.5; G.tube([[Math.cos(a) * k * 0.6, 0, Math.sin(a) * k * 0.6, 0.15], [Math.cos(a) * k * 1.3, l * 0.85, Math.sin(a) * k * 1.3, 0.13], [Math.cos(a) * k * 1.4, l, Math.sin(a) * k * 1.4, 0.01]], 6, 2, {}); }
  const crystal = dress(G.build(), {}); crystal.deleteAttribute('color');
  return (shellSet = [whelk, scallop, crystal]);
}
