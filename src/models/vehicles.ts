import * as THREE from 'three';
import { bx, beam, cyl, layPane, mat, pane, type BuildCtx } from '../kit';
import { dress, man, SEAT } from '../look/figures';
import { hideMat, horse } from './animals';

// What stood about the entrance: hired hacks and open buggies with their horses,
// and an electric car of the line that ran out to the depot. Built from general
// types of the time, as no close photograph of the hacks at the Baths was found.

const add = (g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o;
};

/** An iron-tyred spoked wheel standing in the y-z plane, its dished face toward `side`. */
function wheel(g: THREE.Group, x: number, z: number, R: number, side: number, spokes: number, paint: THREE.Material, iron: THREE.Material) {
  const w = new THREE.Group();
  const rim = new THREE.LatheGeometry([[R - 0.17, -0.07], [R - 0.17, 0.07], [R - 0.03, 0.08], [R - 0.03, -0.08], [R - 0.17, -0.07]].map(([a, b]) => new THREE.Vector2(a, b)), 40);
  const tyre = new THREE.LatheGeometry([[R - 0.03, -0.09], [R - 0.03, 0.09], [R, 0.085], [R, -0.085], [R - 0.03, -0.09]].map(([a, b]) => new THREE.Vector2(a, b)), 40);
  const hub = new THREE.LatheGeometry([[0, -0.32], [0.09, -0.32], [0.11, -0.2], [0.19, -0.12], [0.2, 0.1], [0.13, 0.18], [0.12, 0.34], [0.07, 0.38], [0, 0.38]].map(([a, b]) => new THREE.Vector2(a, b)), 14);
  for (const [geo, m] of [[rim, paint], [tyre, iron], [hub, paint]] as const) add(w, geo, m, 0, 0, 0, 0, 0, -Math.PI / 2 * side);
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2, s = new THREE.CylinderGeometry(0.035, 0.055, R - 0.3, 6);
    s.translate(0, (R - 0.3) / 2 + 0.14, 0);
    add(w, s, paint, 0, 0, 0, a, 0, 0);
  }
  w.position.set(x, R, z);
  g.add(w);
}

/** A flat side profile (z forward, y up) given thickness across the carriage. */
function profile(pts: [number, number][] | THREE.Shape, half: number, bevel = 0.05) {
  const s = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: half * 2 - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -half + bevel); g.rotateY(-Math.PI / 2);
  return g;
}

/** A leaf spring: two bowed plates between a pair of eyes. */
function spring(g: THREE.Group, x: number, y: number, z: number, len: number, iron: THREE.Material) {
  for (const s of [-1, 1]) {
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, -len / 2), new THREE.Vector3(0, s * 0.42, 0), new THREE.Vector3(0, 0, len / 2));
    add(g, new THREE.TubeGeometry(c, 8, 0.05, 4), iron, x, y, z);
  }
}

function driver(g: THREE.Group, x: number, y: number, z: number, cloth: string) {
  const geo = dress(man({ level: 1, seated: true }, { hat: 'derby', hatColor: '#171616', face: { hair: 'short', beard: 'handlebar' } }), { cloth });
  add(g, geo, hideMat(), x, y - SEAT, z);
}

const COATS: [string, string][] = [['#5b3520', '#17110e'], ['#2a1f19', '#120e0c'], ['#7a4a2a', '#6a3d22'], ['#8d8479', '#4a443d']];
const horses = new Map<number, THREE.BufferGeometry>();
const steed = (i: number) => horses.get(i) ?? horses.set(i, horse(...COATS[i % COATS.length])).get(i)!;

/** A closed hack behind one horse, facing +z. */
export function hack(ctx: BuildCtx, x: number, z: number, y: number, ry: number, i: number, driven = true) {
  const g = new THREE.Group(), iron = mat('#1c1a19', { roughness: 0.5 }), lacquer = mat(['#17191d', '#221a1c', '#18211c'][i % 3], { roughness: 0.3 }), gear = mat(['#6a2a24', '#7a5a24', '#2f2b28'][i % 3], { roughness: 0.42 }), leather = mat('#211c19', { roughness: 0.55 }), glassy = pane(), brass = mat('#b58f45', { metalness: 0.8, roughness: 0.35 });
  for (const s of [-1, 1]) {
    wheel(g, s * 2.45, -2.3, 2.05, s, 14, gear, iron); wheel(g, s * 2.35, 3.15, 1.62, s, 12, gear, iron);
    spring(g, s * 1.7, 2.15, -2.3, 3.3, iron); spring(g, s * 1.55, 1.95, 3.15, 2.6, iron);
    // wings over the wheels
    for (const [wz, R] of [[-2.3, 2.05], [3.15, 1.62]]) { const w = new THREE.CylinderGeometry(R + 0.22, R + 0.22, 0.75, 14, 1, true, -1.05, 2.1); add(g, w, mat('#17191d', { roughness: 0.3, side: THREE.DoubleSide }), s * 2.4, R, wz, 0, 0, Math.PI / 2).rotation.set(-Math.PI / 2, 0, Math.PI / 2); }
    // lamps by the box, a step below the door, the door handle
    g.add(bx(s * 2.15 - 0.16, s * 2.15 + 0.16, 5.5, 6.2, 1.55, 1.87, brass), bx(s * 2.15 - 0.1, s * 2.15 + 0.1, 6.2, 6.5, 1.62, 1.8, iron), bx(s * 1.9 - 0.4, s * 1.9 + 0.4, 1.55, 1.62, -0.35, 0.45, iron), bx(s * 1.98 - 0.02, s * 1.98 + 0.02, 1.6, 2.6, 0, 0.08, iron), bx(s * 1.97 - 0.05, s * 1.97 + 0.08, 4.35, 4.42, 0.45, 0.75, brass));
  }
  for (const [az, R] of [[-2.3, 2.05], [3.15, 1.62]]) { const a = cyl(0.09, 0.09, 4.6, iron, 0, R - 2.3, az, 8); a.rotation.z = Math.PI / 2; a.position.set(0, R, az); g.add(a); }
  g.add(beam([0, 2.0, -2.3], [0, 1.75, 3.15], 0.22, 0.2, gear));
  // the body: a curved boat below, an upright cabin above, dropped between the axles
  const low = new THREE.Shape();
  low.moveTo(-3.1, 4.7); low.quadraticCurveTo(-3.25, 3.4, -1.7, 2.75); low.quadraticCurveTo(-1.1, 2.2, -0.5, 2.15); low.lineTo(0.8, 2.15); low.quadraticCurveTo(1.35, 2.3, 1.65, 3.1); low.lineTo(1.9, 4.7); low.closePath();
  add(g, profile(low, 1.95), lacquer);
  add(g, profile([[-3.0, 4.7], [1.78, 4.7], [1.55, 7.55], [-2.75, 7.55]], 1.85, 0.04), lacquer);
  const roof = new THREE.Shape(); roof.moveTo(-3.05, 7.5); roof.lineTo(1.95, 7.5); roof.lineTo(1.9, 7.62); roof.quadraticCurveTo(-0.6, 8.0, -3.0, 7.62); roof.closePath();
  add(g, profile(roof, 2.02, 0.04), leather);
  for (const s of [-1, 1]) {
    for (const [a, b] of [[-0.42, 1.0], [-2.35, -0.95]]) g.add(bx(s * 1.87 - 0.02, s * 1.87 + 0.02, 5.05, 7.15, a, b, glassy), bx(s * 1.9 - 0.04, s * 1.9 + 0.04, 4.95, 5.07, a - 0.08, b + 0.08, gear), bx(s * 1.9 - 0.04, s * 1.9 + 0.04, 7.12, 7.22, a - 0.08, b + 0.08, gear), bx(s * 1.9 - 0.04, s * 1.9 + 0.04, 5.0, 7.2, a - 0.09, a, gear), bx(s * 1.9 - 0.04, s * 1.9 + 0.04, 5.0, 7.2, b, b + 0.09, gear));
    // the door's edge, and a fine line along the belt
    g.add(bx(s * 1.955 - 0.012, s * 1.955 + 0.012, 2.4, 7.3, -0.72, -0.69, iron), bx(s * 1.955 - 0.012, s * 1.955 + 0.012, 2.4, 7.3, 1.2, 1.23, iron), bx(s * 1.96 - 0.02, s * 1.96 + 0.02, 4.62, 4.7, -3.0, 1.8, gear));
  }
  g.add(bx(-1.3, 1.3, 5.3, 7.1, 1.66, 1.72, glassy));
  // the box seat, raised over the fore wheels, with its rail, dash and footboard
  add(g, profile([[1.6, 4.2], [3.0, 3.4], [4.2, 3.4], [4.2, 3.55], [3.3, 3.6], [3.3, 5.15], [2.0, 5.15]], 1.55, 0.05), lacquer);
  add(g, profile([[4.15, 3.45], [4.75, 4.75], [4.68, 4.8], [4.05, 3.55]], 1.6, 0.03), leather);
  g.add(bx(-1.5, 1.5, 5.15, 5.42, 1.95, 3.35, leather)); for (const s of [-1, 1]) g.add(beam([s * 1.5, 5.4, 2.0], [s * 1.5, 5.95, 2.0], 0.05, 0.05, iron), beam([s * 1.5, 5.4, 3.2], [s * 1.5, 5.75, 2.9], 0.05, 0.05, iron), beam([s * 1.5, 5.95, 2.0], [s * 1.5, 5.75, 2.9], 0.05, 0.05, iron));
  if (driven) driver(g, 0.35, 5.45, 2.55, ['#24262b', '#3a3733', '#2e2b28'][i % 3]);
  // shafts, then the horse
  const hz = 9.0;
  for (const s of [-1, 1]) add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.2, 1.9, 3.6], [1.12, 2.5, 5.0], [1.08, 3.75, 7.2], [1.06, 4.05, 9.6], [0.95, 4.2, 11.3]].map(([a, b, c]) => new THREE.Vector3(s * a, b, c))), 18, 0.075, 6), gear);
  add(g, steed(i), hideMat(), 0, 0, hz);
  place(ctx, g, x, z, y, ry, 4.5, 8.5);
}

/** An open buggy with its hood down, facing +z. */
export function buggy(ctx: BuildCtx, x: number, z: number, y: number, ry: number, i: number) {
  const g = new THREE.Group(), iron = mat('#1c1a19', { roughness: 0.5 }), lacquer = mat('#17191d', { roughness: 0.3 }), gear = mat('#6a2a24', { roughness: 0.42 }), leather = mat('#3a2620', { roughness: 0.55 });
  for (const s of [-1, 1]) { wheel(g, s * 2.35, -1.6, 2.05, s, 14, gear, iron); wheel(g, s * 2.35, 2.9, 1.85, s, 14, gear, iron); }
  for (const [az, R] of [[-1.6, 2.05], [2.9, 1.85]]) { const a = cyl(0.07, 0.07, 4.5, iron, 0, R, az, 8); a.rotation.z = Math.PI / 2; a.position.set(0, R, az); g.add(a); spring(g, 0, R + 0.42, az, 2.4, iron); }
  g.add(beam([0, 2.0, -1.6], [0, 1.85, 2.9], 0.18, 0.16, gear));
  add(g, profile([[-2.5, 2.75], [2.9, 2.75], [2.9, 3.15], [1.0, 3.15], [0.7, 3.9], [-2.4, 3.9]], 1.45, 0.05), lacquer);
  add(g, profile([[2.85, 2.8], [3.3, 4.3], [3.24, 4.34], [2.75, 2.9]], 1.4, 0.03), leather);
  g.add(bx(-1.5, 1.5, 3.9, 4.25, -1.2, 0.75, leather));
  add(g, profile([[-1.55, 4.0], [-1.15, 4.0], [-1.5, 5.7], [-1.8, 5.6]], 1.5, 0.08), leather);
  // the hood, folded back in pleats
  for (let k = 0; k < 5; k++) add(g, new THREE.TorusGeometry(1.62, 0.11, 6, 16, Math.PI), leather, 0, 4.4, -1.5, -1.0 - k * 0.13, 0, 0);
  driver(g, -0.5, 4.28, -0.1, '#4a4236');
  for (const s of [-1, 1]) add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.2, 1.9, 3.0], [1.12, 2.5, 4.4], [1.08, 3.75, 6.6], [1.06, 4.05, 9.0], [0.95, 4.2, 10.7]].map(([a, b, c]) => new THREE.Vector3(s * a, b, c))), 18, 0.065, 6), gear);
  add(g, steed(i), hideMat(), 0, 0, 8.4);
  place(ctx, g, x, z, y, ry, 4, 8);
}

function place(ctx: BuildCtx, g: THREE.Group, x: number, z: number, y: number, ry: number, mid: number, half: number) {
  g.position.set(x, y, z); g.rotation.y = ry;
  ctx.root.add(g);
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), cx = x + Math.sin(ry) * mid, cz = z + Math.cos(ry) * mid;
  ctx.solid(cx - 3 * c - half * s, cx + 3 * c + half * s, cz - half * c - 3 * s, cz + half * c + 3 * s, y - 1, y + 8);
}

/** A closed electric car with open platforms and a clerestory roof, along x. */
export function streetcar(ctx: BuildCtx, x: number, z: number, y: number, ry: number) {
  const g = new THREE.Group();
  const body = mat('#7d2f27', { roughness: 0.42 }), cream = mat('#ead9ae', { roughness: 0.5 }), dark = mat('#2a2622'), iron = mat('#24211f', { roughness: 0.5 }), roof = mat('#8f8a7c'), glassy = pane(), gilt = mat('#c79a3e', { roughness: 0.4 }), wood = mat('#7a5a3c'), brass = mat('#b58f45', { metalness: 0.8, roughness: 0.35 });
  const L = 12.5, W = 3.8;
  // sills and lower panels: tumbled in below the belt, with gilt lining
  const side = new THREE.Shape(); side.moveTo(-W + 0.25, 2.5); side.quadraticCurveTo(-W - 0.02, 3.4, -W, 5.45); side.lineTo(W, 5.45); side.quadraticCurveTo(W + 0.02, 3.4, W - 0.25, 2.5); side.closePath();
  const low = new THREE.ExtrudeGeometry(side, { depth: L * 2, bevelEnabled: false, curveSegments: 6 }); low.translate(0, 0, -L); low.rotateY(Math.PI / 2);
  add(g, low, body);
  g.add(bx(-L, L, 5.45, 5.62, -W - 0.06, W + 0.06, cream), bx(-L - 0.05, L + 0.05, 9.0, 10.1, -W - 0.02, W + 0.02, cream), bx(-L, L, 2.2, 2.55, -W + 0.2, W - 0.2, dark));
  for (const s of [-1, 1]) {
    const f = s * W;
    g.add(bx(-L + 0.4, L - 0.4, 4.86, 4.91, f - 0.03, f + 0.03, gilt), bx(-L + 0.4, L - 0.4, 3.3, 3.35, f * 0.985 - 0.03, f * 0.985 + 0.03, gilt));
    const n = 8, bay = (L * 2) / n;
    for (let k = 0; k <= n; k++) { const a = -L + k * bay; g.add(bx(a - 0.17, a + 0.17, 5.55, 9.1, f - 0.08, f + 0.08, cream)); }
    for (let k = 0; k < n; k++) {
      const a = -L + k * bay + 0.17, b = a + bay - 0.34, p = f - s * 0.05;
      g.add(bx(a, b, 5.62, 9.0, p - 0.03, p + 0.03, glassy), bx(a, b, 7.35, 7.47, p - 0.06, p + 0.06, wood), bx(a, a + 0.09, 5.62, 9, p - 0.06, p + 0.06, wood), bx(b - 0.09, b, 5.62, 9, p - 0.06, p + 0.06, wood));
      // arched light over each window
      const arch = new THREE.Shape(); arch.moveTo(-(b - a) / 2, 0); arch.quadraticCurveTo(0, 0.95, (b - a) / 2, 0); arch.closePath();
      const m = add(g, layPane(new THREE.ShapeGeometry(arch, 8)), glassy, (a + b) / 2, 9.12, f + s * 0.045); if (s < 0) m.rotation.y = Math.PI;
    }
    // side bearers, trucks and their springs
    g.add(bx(-6.6, 6.6, 1.35, 1.62, s * 2.75 - 0.1, s * 2.75 + 0.1, iron));
    for (const a of [-5.4, 5.4]) {
      const w = new THREE.LatheGeometry([[0, -0.2], [0.3, -0.2], [0.34, -0.08], [1.05, -0.05], [1.15, -0.2], [1.38, -0.2], [1.38, 0.12], [1.5, 0.14], [1.5, 0.24], [1.15, 0.24], [0.3, 0.12], [0, 0.2]].map(([p, q]) => new THREE.Vector2(p, q)), 26);
      add(g, w, iron, a, 1.5, s * 2.4, s * -Math.PI / 2);
      g.add(bx(a - 0.45, a + 0.45, 1.1, 1.9, s * 2.62, s * 2.95, iron));
      for (const q of [-1.1, 1.1]) add(g, new THREE.CylinderGeometry(0.2, 0.2, 0.7, 8), iron, a + q, 1.95, s * 2.75);
    }
  }
  // roof with a raised clerestory, bowed down over the platforms
  const hood = (half: number, y0: number, rise: number, len: number, m: THREE.Material) => {
    const s = new THREE.Shape(); s.moveTo(-half, y0); s.quadraticCurveTo(-half * 0.6, y0 + rise, 0, y0 + rise * 1.1); s.quadraticCurveTo(half * 0.6, y0 + rise, half, y0); s.closePath();
    const e = new THREE.ExtrudeGeometry(s, { depth: len * 2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.3, bevelSegments: 3, curveSegments: 12 }); e.translate(0, 0, -len); e.rotateY(Math.PI / 2); add(g, e, m);
  };
  hood(4.3, 10.05, 0.95, 17, roof); hood(2.35, 11.75, 0.6, 12.4, roof);
  g.add(bx(-12, 12, 10.6, 11.8, -2, 2, cream));
  for (const s of [-1, 1]) for (let k = 0; k < 12; k++) g.add(bx(-11.6 + k * 1.95, -10.1 + k * 1.95, 11.15, 11.7, s * 2.0 - 0.03, s * 2.0 + 0.03, glassy));
  for (const e of [-1, 1]) {
    // platforms: floor, dash with its rail, corner posts, brake and controller, fender, headlamp, steps
    g.add(bx(Math.min(e * L, e * 16.8), Math.max(e * L, e * 16.8), 2.15, 2.4, -3.3, 3.3, wood));
    const dash = new THREE.CylinderGeometry(4.2, 4.2, 3.0, 18, 1, true, -0.86, 1.72);
    add(g, dash, mat('#7d2f27', { roughness: 0.42, side: THREE.DoubleSide }), e * 13.9, 3.9, 0, 0, e * Math.PI / 2);
    add(g, new THREE.TorusGeometry(4.2, 0.08, 6, 24, 1.72), brass, e * 13.9, 5.42, 0).rotation.set(Math.PI / 2, 0, e > 0 ? -0.86 : Math.PI - 0.86);
    for (const s of [-1, 1]) {
      g.add(cyl(0.09, 0.09, 7.8, cream, e * 16.6, 2.4, s * 3.1, 8), beam([e * 13, 5.4, s * 3.62], [e * 13, 8.6, s * 3.62], 0.07, 0.07, brass));
      g.add(bx(Math.min(e * 13, e * 15.6), Math.max(e * 13, e * 15.6), 1.05, 1.15, s * 3.35 - 0.45, s * 3.35 + 0.45, wood));
    }
    g.add(bx(e * L - 0.05, e * L + 0.05, 2.5, 9.6, -3.6, 3.6, cream), bx(e * (L + 0.08) - 0.03, e * (L + 0.08) + 0.03, 2.6, 8.7, -1.1, 1.1, wood), bx(e * (L + 0.12) - 0.03, e * (L + 0.12) + 0.03, 5.6, 8.3, -0.85, 0.85, glassy), bx(e * (L + 0.12) - 0.03, e * (L + 0.12) + 0.03, 5.7, 8.5, 1.5, 3.2, glassy), bx(e * (L + 0.12) - 0.03, e * (L + 0.12) + 0.03, 5.7, 8.5, -3.2, -1.5, glassy));
    g.add(cyl(0.05, 0.05, 3.6, brass, e * 16.7, 2.4, 1.2, 8), bx(e * 16.4 - 0.45, e * 16.4 + 0.45, 2.4, 5.6, -1.3, -0.4, iron));
    add(g, new THREE.TorusGeometry(0.42, 0.045, 5, 14), brass, e * 16.7, 6.0, 1.2, Math.PI / 2);
    const lamp = add(g, new THREE.CylinderGeometry(0.42, 0.3, 0.5, 16), brass, e * 18.2, 4.7, 0); lamp.rotation.z = -e * Math.PI / 2;
    add(g, new THREE.CircleGeometry(0.36, 18), mat('#f4ead0', { roughness: 0.2 }), e * 18.46, 4.7, 0, 0, e * Math.PI / 2);
    for (let k = -3; k <= 3; k++) g.add(beam([e * 18.1, 1.5, k * 0.95], [e * 20.0, 0.55, k * 0.95], 0.07, 0.07, iron));
    g.add(beam([e * 18.1, 1.5, -2.9], [e * 18.1, 1.5, 2.9], 0.1, 0.1, iron), beam([e * 20.0, 0.55, -2.9], [e * 20.0, 0.55, 2.9], 0.1, 0.1, iron));
    g.add(bx(e * 15.2 - 1.6, e * 15.2 + 1.6, 11.25, 12.05, -0.05, 0.05, body));
  }
  // the trolley pole on its sprung base
  g.add(bx(-1.2, 1.2, 12.35, 12.7, -0.6, 0.6, iron), cyl(0.28, 0.2, 0.6, iron, 0, 12.7, 0, 10), beam([0, 13.1, 0], [-14, 21, 0], 0.13, 0.13, iron), beam([0, 13.1, 0], [3.2, 13.0, 0], 0.16, 0.16, iron));
  g.position.set(x, y, z); g.rotation.y = ry;
  ctx.root.add(g);
  ctx.solid(x - 17, x + 17, z - 5, z + 5, y - 2, y + 12);
}
