import * as THREE from 'three';

// The people of 1896, modelled from lofted sections: a run of oval sections along
// a path for limbs, coats and skirts, and a sculpted head with a face. Everything
// is built at a chosen level of detail (0 near, 3 far); the crowd (crowd.ts)
// draws them instanced and swings their limbs in the vertex shader.

type V3 = [number, number, number];
/** What an instance may recolour: nothing, the main cloth, skin, hair, a second garment. */
export enum Dye { Fixed, Cloth, Skin, Hair, Second }

/** Limb motion: swing at a pivot height, then bend at a second one (knee or elbow). */
export type Swing = [amp: number, pivot: number, bend: number, joint: number];

interface Ring { p: V3; rx: number; rz: number; /** squareness: 2 an ellipse, more a rounded box */ e?: number }

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const gauss = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s));
const spow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

function catmull(a: number, b: number, c: number, d: number, t: number) {
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}

/** A smooth surface through sections; `at` finds points on it, so lapels and buttons can be laid on. */
export class Loft {
  constructor(private rings: Ring[], private ref: V3 = [0, 0, 1], private mod?: (a: number, t: number) => number) {}
  private ring(t: number) {
    const R = this.rings, n = R.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
    const q = [R[Math.max(0, i - 1)], R[i], R[i + 1], R[Math.min(n, i + 2)]];
    const v = (g: (r: Ring) => number) => catmull(g(q[0]), g(q[1]), g(q[2]), g(q[3]), k);
    return { x: v((r) => r.p[0]), y: v((r) => r.p[1]), z: v((r) => r.p[2]), rx: Math.max(0.001, v((r) => r.rx)), rz: Math.max(0.001, v((r) => r.rz)), e: v((r) => r.e ?? 2) };
  }
  /** Point at angle `a` round the section (0 toward the reference direction) and `t` along, lifted by `off`. */
  at(a: number, t: number, off = 0, out = new THREE.Vector3()) {
    const r = this.ring(t), d = 0.004, p = this.ring(t - d), q = this.ring(t + d);
    const T = new THREE.Vector3(q.x - p.x, q.y - p.y, q.z - p.z).normalize();
    const Z = new THREE.Vector3(...this.ref); Z.addScaledVector(T, -Z.dot(T)).normalize();
    const X = new THREE.Vector3().crossVectors(T.y < 0 ? Z : T, T.y < 0 ? T : Z).normalize();
    const m = this.mod ? this.mod(a, t) : 1, s = spow(Math.sin(a), 2 / r.e), c = spow(Math.cos(a), 2 / r.e);
    const px = s * r.rx * m, pz = c * r.rz * m, l = Math.hypot(px / r.rx ** 2, pz / r.rz ** 2) || 1;
    return out.set(r.x, r.y, r.z).addScaledVector(X, px + (off * px) / r.rx ** 2 / l).addScaledVector(Z, pz + (off * pz) / r.rz ** 2 / l);
  }
  middle(t: number) { const r = this.ring(t); return new THREE.Vector3(r.x, r.y, r.z); }
  /** How far along an upright loft the height y is. */
  up(y: number) {
    let a = 0, b = 1;
    const dir = this.ring(1).y > this.ring(0).y;
    for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (this.ring(m).y < y === dir) a = m; else b = m; }
    return (a + b) / 2;
  }
}

/** Collects the surfaces of one figure. */
export class Figure {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private dye: number[] = [];
  private swing: number[] = [];
  private idx: number[] = [];
  constructor(readonly level: 0 | 1 | 2 | 3) {}

  /** Segments at this level of detail. */
  seg(n: number, min = 3) { return Math.max(min, Math.round(n * [1, 0.52, 0.3, 0.17][this.level])); }

  /**
   * A grid surface f(u, v). `closed` joins u = 1 to u = 0. It faces away from `from`
   * (by default the middle of its own points), or toward it with `flip`.
   */
  surf(nu: number, nv: number, f: (u: number, v: number) => THREE.Vector3, o: { closed?: boolean; color?: string | ((u: number, v: number, p: THREE.Vector3) => string | [number, number, number]); dye?: Dye; k?: number; swing?: Swing; flip?: boolean; from?: THREE.Vector3 } = {}) {
    const base = this.pos.length / 3, W = nu + 1, P: THREE.Vector3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(o.closed && i === nu ? 0 : i / nu, j / nv).clone());
    const at = (i: number, j: number) => P[clamp(j, 0, nv) * W + (o.closed ? (i + nu) % nu : clamp(i, 0, nu))];
    const du = new THREE.Vector3(), dv = new THREE.Vector3(), n = new THREE.Vector3(), c0 = new THREE.Vector3(), c = new THREE.Color();
    const mid = o.from ?? new THREE.Vector3();
    if (!o.from) P.forEach((p) => mid.addScaledVector(p, 1 / P.length));
    let volume = 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = P[j * W + i], b = P[j * W + i + 1], d = P[(j + 1) * W + i], e = P[(j + 1) * W + i + 1];
      volume += n.crossVectors(du.subVectors(b, d), dv.subVectors(e, a)).dot(c0.addVectors(a, e).multiplyScalar(0.5).sub(mid));
    }
    const back = volume < 0 !== !!o.flip;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = P[j * W + i];
      du.subVectors(at(i + 1, j), at(i - 1, j)); dv.subVectors(at(i, j + 1), at(i, j - 1));
      n.crossVectors(du, dv);
      if (n.lengthSq() < 1e-14) n.subVectors(p, mid); // a closed tip
      else if (back) n.negate();
      n.normalize();
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z);
      const k = typeof o.color === 'function' ? o.color(i / nu, j / nv, p) : o.color ?? '#ffffff';
      if (typeof k === 'string') c.set(k); else c.setRGB(...k);
      c.multiplyScalar(o.k ?? 1);
      this.col.push(c.r, c.g, c.b); this.dye.push(o.dye ?? Dye.Fixed); this.swing.push(...(o.swing ?? [0, 0, 0, 0]));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * W + i, b = a + 1, d = a + W, e = d + 1;
      for (const t of [[a, b, e], [a, e, d]]) {
        const [x, y, z] = t.map((q) => P[q - base]);
        if (x.distanceToSquared(y) < 1e-10 || y.distanceToSquared(z) < 1e-10 || z.distanceToSquared(x) < 1e-10) continue;
        if (back) this.idx.push(t[0], t[2], t[1]); else this.idx.push(...t);
      }
    }
  }

  /** A closed loft, with flat or rounded ends. */
  loft(L: Loft, nu: number, nv: number, o: Parameters<Figure['surf']>[3] & { min?: number; ends?: boolean } = {}) {
    const n = this.seg(nu, o.min ?? 5), m = this.seg(nv, 2);
    this.surf(n, m, (u, v) => L.at(-u * Math.PI * 2, v), { closed: true, ...o });
    if (o.ends === false || this.level === 3) return;
    for (const v of [0, 1]) {
      const c = new THREE.Vector3(), tmp = new THREE.Vector3();
      for (let i = 0; i < 8; i++) c.addScaledVector(L.at((i / 8) * Math.PI * 2, v, 0, tmp), 1 / 8);
      const inner = L.middle(v ? 0.8 : 0.2);
      this.surf(n, 1, (u, w) => L.at(-u * Math.PI * 2, v, 0, tmp).lerp(c, w), { ...o, closed: true, from: inner, k: (o.k ?? 1) * 0.8 });
    }
  }

  tube(rings: [x: number, y: number, z: number, rx: number, rz?: number][], nu: number, nv: number, o: Parameters<Figure['loft']>[3] & { ref?: V3; e?: number; mod?: (a: number, t: number) => number } = {}) {
    const L = new Loft(rings.map(([x, y, z, rx, rz]) => ({ p: [x, y, z], rx, rz: rz ?? rx, e: o.e })), o.ref ?? [0, 0, 1], o.mod);
    this.loft(L, nu, nv, o);
    return L;
  }

  /** An ellipsoid. */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, nu: number, nv: number, o: Parameters<Figure['surf']>[3] & { rough?: number } = {}) {
    const p = new THREE.Vector3();
    this.surf(this.seg(nu, 4), this.seg(nv, 2), (u, v) => {
      const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI, k = 1 + (o.rough ?? 0) * Math.sin(a * 5 + v * 9) * Math.sin(v * 17 + a * 2);
      return p.set(x + Math.sin(a) * Math.cos(b) * rx * k, y + Math.sin(b) * ry * k, z + Math.cos(a) * Math.cos(b) * rz * k);
    }, { closed: true, ...o });
  }

  /** A patch laid on a loft: corners in (angle, height) as f(u, v). */
  patch(L: Loft, nu: number, nv: number, f: (u: number, v: number) => [number, number], off: number, o: Parameters<Figure['surf']>[3] = {}) {
    const p = new THREE.Vector3();
    this.surf(this.seg(nu, 1), this.seg(nv, 1), (u, v) => { const [a, y] = f(u, v); return L.at(a, L.up(y), off, p); }, { from: L.middle(L.up(f(0.5, 0.5)[1])), ...o });
  }

  /** A patch laid on a loft that need not stand upright: (angle, distance along) as f(u, v). */
  patch3(L: Loft, nu: number, nv: number, f: (u: number, v: number) => [number, number], off: number, o: Parameters<Figure['surf']>[3] = {}) {
    const p = new THREE.Vector3();
    this.surf(this.seg(nu, 2), this.seg(nv, 1), (u, v) => { const [a, t] = f(u, v); return L.at(a, t, off, p); }, { from: L.middle(f(0.5, 0.5)[1]), ...o });
  }

  /** Turned shapes: [radius, height] pairs, oval by `sx`, `sz`; `wave` lifts the height by angle and radius. */
  turned(prof: [number, number][], n: number, x: number, y: number, z: number, o: Parameters<Figure['surf']>[3] & { sx?: number; sz?: number; tilt?: number; wave?: (a: number, r: number) => number; mod?: (a: number, v: number) => number } = {}) {
    const p = new THREE.Vector3(), ct = Math.cos(o.tilt ?? 0), st = Math.sin(o.tilt ?? 0);
    this.surf(this.seg(n, 6), prof.length - 1, (u, v) => {
      const a = -u * Math.PI * 2, [r, h] = prof[Math.round(v * (prof.length - 1))], m = o.mod ? o.mod(a, v) : 1;
      const lx = Math.sin(a) * r * m * (o.sx ?? 1), lz = Math.cos(a) * r * m * (o.sz ?? 1), ly = h + (o.wave ? o.wave(a, r) : 0);
      return p.set(x + lx, y + ly * ct - lz * st, z + ly * st + lz * ct);
    }, { closed: true, ...o });
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.dye, 1));
    g.setAttribute('aSwing', new THREE.Float32BufferAttribute(this.swing, 4));
    g.setIndex(this.idx);
    return g;
  }
}

// --- The head -----------------------------------------------------------------------------

/** A head of unit build (half-width 0.262 ft) as a surface over longitude a (0 = face) and latitude b. */
function headAt(a: number, b: number, out: THREE.Vector3, soft = 0) {
  const cb = Math.cos(b), Y = Math.sin(b);
  let x = 0.262 * cb * Math.sin(a), y = 0.388 * Y, z = 0.318 * cb * Math.cos(a);
  const front = smoothstep(Math.cos(a) * cb, 0.1, 0.6), dome = 1 + 0.13 * gauss(Y - 0.78, 0.2);
  x *= dome; z *= dome; if (Y > 0) y *= 1 - 0.07 * Y * Y;
  // the skull is fuller behind, the jaw narrower, the nape tucked in
  if (z < 0) z *= 1.1 - 0.42 * smoothstep(-Y, 0.05, 0.75);
  const low = smoothstep(-Y, 0.12, 0.95);
  x *= 1 - (0.3 - soft * 0.02) * low + 0.03 * gauss(Y - 0.15, 0.3);
  z += front * low * 0.055 - front * 0.012;
  const g = (cx: number, cy: number, sx: number, sy: number) => gauss(Math.abs(x) - cx, sx) * gauss(y - cy, sy);
  let d = 0;
  d -= 0.036 * g(0.098, 0.05, 0.05, 0.034); // sockets
  d += (0.013 - soft * 0.008) * g(0.09, 0.108, 0.07, 0.02); // brows
  d += 0.016 * g(0.15, -0.045, 0.045, 0.05); // cheekbones
  // the nose grows from the bridge to its tip
  const down = clamp((0.085 - y) / 0.145, 0, 1.2), under = 1 - smoothstep(-y, 0.062, 0.092);
  d += (0.012 + (0.082 - soft * 0.014) * down ** 1.25) * under * gauss(x, 0.017 + 0.014 * down) * (y < 0.12 ? 1 : gauss(y - 0.12, 0.03));
  d += 0.022 * g(0.034, -0.062, 0.016, 0.017); // nostrils
  d += (0.016 + soft * 0.004) * gauss(x, 0.05) * (gauss(y + 0.13, 0.013) + 1.1 * gauss(y + 0.163, 0.014)); // lips
  d -= 0.012 * gauss(x, 0.055) * gauss(y + 0.147, 0.006);
  d -= 0.012 * gauss(x, 0.05) * gauss(y + 0.2, 0.016);
  d += 0.03 * gauss(x, 0.062) * gauss(y + 0.262, 0.04); // chin
  z += d * front;
  return out.set(x, y, z);
}

export interface Face { hair: 'short' | 'up' | 'wet' | 'long' | 'none'; beard?: 'moustache' | 'handlebar' | 'full' | 'none'; soft?: number; bald?: boolean }

/** Head, face, ears and hair, centred at (0, y, z); `size` scales it and `tilt` leans it back. */
function head(F: Figure, y: number, z: number, size: number, face: Face, tilt = 0) {
  const soft = face.soft ?? 0, p = new THREE.Vector3(), ct = Math.cos(tilt), st = Math.sin(tilt);
  const place = (q: THREE.Vector3) => { const yy = q.y, zz = q.z; return q.set(q.x * size, y + (yy * ct + zz * st) * size, z + (zz * ct - yy * st) * size); };
  // crowd the grid toward the face, where the features are
  const lon = (u: number) => { const s = 1 - u * 2; return Math.PI * (0.34 * s + 0.66 * s ** 3); };
  const lat = (v: number) => { const s = v * 2 - 1; return -0.16 * (1 - s * s) + (Math.PI / 2) * (0.5 * s + 0.5 * s ** 3); };
  const nu = F.level === 0 ? 38 : F.level === 1 ? 14 : F.level === 2 ? 8 : 5, nv = F.level === 0 ? 30 : F.level === 1 ? 10 : F.level === 2 ? 5 : 3;
  F.surf(nu, nv, (u, v) => place(headAt(lon(u), lat(v), p, soft)), {
    dye: Dye.Skin, closed: false,
    color: (u, v) => {
      const q = headAt(lon(u), lat(v), new THREE.Vector3(), soft), ax = Math.abs(q.x), f = q.z > 0.1 ? 1 : 0;
      const lips = f * gauss(q.x, 0.034) * (gauss(q.y + 0.13, 0.011) + gauss(q.y + 0.162, 0.013)) * (F.level < 2 ? 1 : 0);
      const blush = f * (gauss(ax - 0.13, 0.045) * gauss(q.y + 0.055, 0.05) * 0.5 + gauss(q.x, 0.03) * gauss(q.y + 0.055, 0.03) * 0.25);
      const shadow = f * (gauss(ax - 0.098, 0.042) * gauss(q.y - 0.05, 0.026) * 0.3 + gauss(q.x, 0.05) * gauss(q.y + 0.147, 0.005) * 0.5);
      const stubble = soft ? 0 : f * smoothstep(-q.y, 0.09, 0.17) * 0.12;
      const k = 1 - shadow - stubble;
      return [k * (1 - 0.18 * lips), k * (1 - 0.46 * lips - 0.17 * blush), k * (1 - 0.44 * lips - 0.2 * blush)];
    },
  });
  if (F.level < 2) {
    for (const s of [-1, 1]) {
      // eyes: the ball, its iris, the lid and the brow
      const e = place(p.set(s * 0.094, 0.045, 0.243)).clone(), r = 0.036 * size;
      const nE = F.level ? 6 : 12;
      F.surf(nE, F.level ? 3 : 7, (u, v) => { const a = (0.5 - u) * Math.PI * 1.15, b = (v - 0.5) * 1.5; return p.set(e.x + Math.sin(a) * Math.cos(b) * r, e.y + Math.sin(b) * r * 0.74, e.z + Math.cos(a) * Math.cos(b) * r); },
        { from: e, color: (u, v) => { const d = Math.hypot((u - 0.5 - s * 0.02) * 1.15, (v - 0.47) * 0.62); return d < 0.17 ? '#1a130e' : d < 0.22 ? '#4a3a2c' : '#cfc3b4'; } });
      if (F.level === 0) {
        const strip = (y0: number, h: number, out: number, dye: Dye, color: string, arch: number, x0: number, x1: number) => F.surf(7, 1, (u, v) => {
          const x = lerp(x0, x1, u), yy = y0 + arch * Math.sin(u * Math.PI) - (u > 0.6 ? (u - 0.6) * 0.03 : 0) + (v - 0.5) * h * (1 - 0.6 * u);
          const a = Math.asin(clamp(x / 0.27, -1, 1)), q = headAt(a, Math.asin(clamp(yy / 0.388, -1, 1)), p, soft);
          return place(p.set(s * x, yy, Math.max(q.z, out > 0.012 ? 0 : 0.27) + out));
        }, { color, dye, from: new THREE.Vector3(0, y, z) });
        strip(0.076, 0.012, 0.004, Dye.Fixed, '#3a2a20', 0.012, 0.05, 0.142);
        strip(0.112, soft ? 0.013 : 0.022, 0.014, Dye.Hair, '#ffffff', 0.014, 0.04, 0.165);
      }
      // ears
      if (face.hair !== 'up') F.surf(F.seg(9, 5), F.seg(6, 3), (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI; return place(p.set(s * (0.262 + 0.034 * Math.sin(b) * (0.5 + 0.5 * Math.cos(a)) + 0.012), 0.005 + Math.sin(a) * Math.sin(b) * 0.085, -0.03 + Math.cos(a) * -Math.sin(b) * 0.05 + (1 - Math.cos(b)) * 0.012)); }, { closed: true, dye: Dye.Skin, k: 0.94 });
    }
  }
  if (face.hair !== 'none') {
    // The hair is the skull again, a little larger where hair grows and tucked inside it elsewhere.
    const wide = face.hair === 'up' ? 0.115 : face.hair === 'wet' ? 0.022 : face.hair === 'long' ? 0.06 : 0.03;
    F.surf(F.level === 0 ? 30 : F.seg(30, 6), F.level === 0 ? 18 : F.seg(18, 4), (u, v) => {
      const a = lon(u), b = lerp(-1.15, Math.PI / 2, v), aa = Math.abs(a);
      const line = aa < 0.75 ? lerp(0.8, 0.72, aa / 0.75) : aa < 1.25 ? lerp(0.72, 0.02, (aa - 0.75) / 0.5) : aa < 1.6 ? 0.02 - (aa - 1.25) * 0.4 : lerp(-0.12, face.hair === 'long' ? -1.2 : -0.72, smoothstep(aa, 1.6, 2.2));
      const on = smoothstep(b, line - 0.1, line + 0.05), tuft = 1 + (F.level ? 0 : 0.16 * Math.sin(a * 19 + b * 4) + 0.1 * Math.sin(a * 43));
      headAt(a, b, p, soft);
      let k = on * wide * tuft - (1 - on) * 0.05;
      if (face.hair === 'up') k += on * 0.05 * gauss(b - 0.75, 0.4) * gauss(aa, 1.2);
      if (face.bald && b > 0.7) k = -0.04;
      const l = p.length();
      return place(p.multiplyScalar(1 + k / l));
    }, { dye: Dye.Hair, color: (u) => { const s = 0.92 + 0.14 * Math.sin(u * 61); return [s, s, s]; } });
    if (face.hair === 'up') F.ball(0, y + 0.13 * size, z - 0.4 * size, 0.16 * size, 0.15 * size, 0.12 * size, 12, 8, { dye: Dye.Hair, rough: 0.05 });
  }
  const m = face.beard ?? 'none';
  if (m !== 'none' && F.level < 3) {
    const L = new Loft([-1, -0.6, -0.25, 0, 0.25, 0.6, 1].map((s) => {
      const q = place(p.set(s * (m === 'handlebar' ? 0.125 : 0.095), -0.102 - Math.abs(s) * 0.03 + (m === 'handlebar' && Math.abs(s) > 0.8 ? 0.04 : 0), 0.338 - s * s * 0.075));
      const r = (s === 0 ? 0.021 : Math.abs(s) === 1 ? 0.004 : 0.028) * size;
      return { p: [q.x, q.y, q.z] as V3, rx: r, rz: r * 0.95 };
    }), [0, 1, 0]);
    F.loft(L, 7, 10, { dye: Dye.Hair, min: 4 });
  }
  if (m === 'full') F.surf(F.seg(20, 6), F.seg(9, 3), (u, v) => {
    const a = (1 - 2 * u) * 1.5, b = lerp(-1.45, -0.12, v);
    headAt(a, b, p, soft);
    const on = smoothstep(-p.y, 0.1 - Math.abs(a) * 0.05, 0.16) * (1 - 0.7 * gauss(p.x, 0.045) * gauss(p.y + 0.146, 0.02));
    const l = p.length();
    p.multiplyScalar(1 + (on * 0.05 - (1 - on) * 0.03) / l); p.y -= on * 0.035 * gauss(a, 0.9);
    return place(p);
  }, { dye: Dye.Hair, from: new THREE.Vector3(0, y, z) });
}

// --- Hands and feet ---------------------------------------------------------------------------

/** A hand hanging from the wrist at p, fingers along `dir`, palm toward the body. `s` is the side. */
function hand(F: Figure, p: V3, dir: V3, s: number, o: { swing?: Swing; curl?: number; size?: number; dye?: Dye; color?: string } = {}) {
  const k = o.size ?? 1, d = new THREE.Vector3(...dir).normalize(), fwd = new THREE.Vector3(0, 0, 1);
  if (Math.abs(d.z) > 0.8) fwd.set(-s, 0.35, 0);
  fwd.addScaledVector(d, -fwd.dot(d)).normalize();
  const flat = new THREE.Vector3().crossVectors(d, fwd).multiplyScalar(-s).normalize(); // out of the back of the hand
  const q = (along: number, across: number, out: number): V3 => [p[0] + (d.x * along + fwd.x * across + flat.x * out) * k, p[1] + (d.y * along + fwd.y * across + flat.y * out) * k, p[2] + (d.z * along + fwd.z * across + flat.z * out) * k];
  const skin = { dye: o.dye ?? Dye.Skin, swing: o.swing, color: o.color }, ref: V3 = [fwd.x, fwd.y, fwd.z];
  const tube = (r: [V3, number, number][], nu: number, nv: number) => F.loft(new Loft(r.map(([c, rx, rz]) => ({ p: c, rx: rx * k, rz: rz * k })), ref), nu, nv, { ...skin, min: 4 });
  const c = o.curl ?? 0.05;
  if (F.level === 3) { tube([[q(-0.05, 0, 0), 0.05, 0.07], [q(0.36, 0, -c * 2), 0.03, 0.07]], 3, 1); return; }
  if (F.level > 0) { tube([[q(-0.04, 0, 0), 0.05, 0.075], [q(0.1, 0.005, 0), 0.05, 0.12], [q(0.24, 0.0, -c), 0.045, 0.11], [q(0.36, 0, -c * 2.2), 0.025, 0.07]], 8, 5); return; }
  tube([[q(-0.05, 0, 0), 0.052, 0.07], [q(0.04, 0.005, 0), 0.05, 0.095], [q(0.13, 0.005, 0), 0.05, 0.13], [q(0.23, 0, -0.005), 0.042, 0.13]], 10, 5);
  for (let i = 0; i < 4; i++) {
    const a = 0.095 - i * 0.062, l = [0.2, 0.225, 0.205, 0.16][i];
    tube([[q(0.19, a, 0), 0.032, 0.032], [q(0.21 + l * 0.45, a, -c * 0.5), 0.031, 0.03], [q(0.21 + l * 0.8, a * 0.95, -c * 1.8), 0.027, 0.026], [q(0.2 + l, a * 0.93, -c * 2.8), 0.013, 0.013]], 6, 4);
  }
  tube([[q(0.02, 0.08, -0.01), 0.036, 0.036], [q(0.11, 0.155, -0.035), 0.035, 0.035], [q(0.2, 0.175, -0.05), 0.028, 0.028], [q(0.25, 0.17, -0.06), 0.012, 0.012]], 6, 4);
}

/** A shoe or a bare foot under the ankle at (x, z). */
function foot(F: Figure, x: number, y: number, z: number, o: { bare?: boolean; swing?: Swing; size?: number; color?: string } = {}) {
  const k = o.size ?? 1;
  if (F.level === 3) { F.ball(x, y + 0.1 * k, z + 0.12 * k, 0.1 * k, 0.1 * k, 0.34 * k, 4, 2, { swing: o.swing, dye: o.bare ? Dye.Skin : Dye.Fixed, color: o.color ?? (o.bare ? '#ffffff' : '#1c1613') }); return; }
  const r = o.bare
    ? [[-0.2, 0.06, 0.07, 0.075], [-0.12, 0.11, 0.085, 0.11], [0, 0.13, 0.085, 0.13], [0.16, 0.085, 0.1, 0.085], [0.32, 0.05, 0.115, 0.05], [0.44, 0.035, 0.085, 0.032]]
    : [[-0.22, 0.09, 0.075, 0.09], [-0.13, 0.13, 0.1, 0.13], [0.0, 0.15, 0.105, 0.15], [0.16, 0.105, 0.115, 0.105], [0.34, 0.07, 0.12, 0.07], [0.48, 0.05, 0.07, 0.048]];
  F.loft(new Loft(r.map(([dz, cy, rx, rz]) => ({ p: [x, y + cy * k, z + dz * k] as V3, rx: rx * k, rz: rz * k, e: 2.3 })), [0, 1, 0]), 10, 8, { swing: o.swing, dye: o.bare ? Dye.Skin : Dye.Fixed, color: o.color ?? (o.bare ? '#ffffff' : '#1c1613') });
  if (!o.bare && F.level === 0) F.tube([[x, y + 0.02, z - 0.2 * k, 0.09 * k, 0.03], [x, y + 0.02, z + 0.1 * k, 0.11 * k, 0.03], [x, y + 0.02, z + 0.36 * k, 0.12 * k, 0.03], [x, y + 0.02, z + 0.49 * k, 0.07 * k, 0.025]], 8, 4, { ref: [0, 1, 0], color: '#0f0c0a', swing: o.swing });
}

// --- Hats ---------------------------------------------------------------------------------------

function boater(F: Figure, y: number, z: number, straw: string, band: string, k = 1) {
  const o = { sx: 0.92, sz: 1.08, tilt: -0.05 };
  const weave = (_u: number, v: number) => { const c = new THREE.Color(straw).multiplyScalar(0.94 + 0.09 * Math.sin(v * 40)); return [c.r, c.g, c.b] as [number, number, number]; };
  F.turned([[0.29 * k, -0.02], [0.6 * k, -0.035], [0.615 * k, -0.015], [0.6 * k, 0.008], [0.45 * k, 0.012], [0.343 * k, 0.015], [0.34 * k, 0.12 * k], [0.333 * k, 0.27 * k], [0.31 * k, 0.295 * k], [0.16 * k, 0.303 * k], [0, 0.304 * k]], 30, 0, y, z, { ...o, color: weave });
  if (F.level < 3) F.turned([[0.347 * k, 0.012], [0.35 * k, 0.03], [0.346 * k, 0.12 * k], [0.34 * k, 0.13 * k]], 30, 0, y, z, { ...o, color: band });
  if (F.level === 0) for (const s of [-1, 1]) F.ball(-0.33 * k, y + 0.075 * k, z + s * 0.06 * k, 0.02, 0.05 * k, 0.07 * k, 6, 4, { color: band });
}

function derby(F: Figure, y: number, z: number, felt: string, k = 1) {
  const curl = (a: number, r: number) => (r > 0.35 * k ? (r / k - 0.35) * (0.42 * Math.sin(a) ** 2 - 0.12) : 0);
  F.turned([[0.3 * k, -0.01], [0.42 * k, -0.02], [0.53 * k, 0.005], [0.555 * k, 0.03], [0.54 * k, 0.045], [0.44 * k, 0.015], [0.345 * k, 0.025], [0.345 * k, 0.16 * k], [0.325 * k, 0.29 * k], [0.26 * k, 0.385 * k], [0.14 * k, 0.43 * k], [0, 0.442 * k]], 28, 0, y, z, { sx: 0.9, sz: 1.1, tilt: -0.04, wave: curl, color: felt });
  if (F.level < 2) F.turned([[0.35 * k, 0.02], [0.353 * k, 0.03], [0.351 * k, 0.12 * k], [0.345 * k, 0.125 * k]], 28, 0, y, z, { sx: 0.9, sz: 1.1, tilt: -0.04, color: '#0e0d0d' });
}

/** A woman's broad hat: a dipping brim, ribbon, flowers and a plume. */
function pictureHat(F: Figure, y: number, z: number, straw: string, trim: string, style: 0 | 1 | 2) {
  const R = [0.82, 0.7, 0.92][style], dip = (a: number, r: number) => (r > 0.36 ? (r - 0.36) * (0.2 * Math.cos(2 * a + style) - 0.12 * Math.cos(a) + (style === 2 ? 0.3 * Math.max(0, Math.sin(a)) : 0)) : 0);
  const o = { sx: 0.98, sz: 1.04, tilt: 0.1, wave: dip };
  F.turned([[0.3, 0], [R * 0.75, -0.012], [R, 0.012], [R * 0.995, 0.032], [R * 0.7, 0.022], [0.36, 0.03], [0.34, 0.14], [0.32, 0.25], [0.27, 0.29], [0, 0.3]], 32, 0, y, z, { ...o, color: straw });
  if (F.level < 3) F.turned([[0.375, 0.03], [0.37, 0.1], [0.345, 0.15]], 24, 0, y, z, { ...o, color: trim, k: 0.75 });
  const at = (a: number, r: number, h: number): V3 => [Math.sin(a) * r, y + h - Math.cos(a) * r * 0.1, z + Math.cos(a) * r];
  if (F.level === 0) {
    const n = style === 1 ? 6 : 9;
    for (let i = 0; i < n; i++) {
      // roses: a ball of petals each, in a wreath toward the front and one side
      const [x, yy, zz] = at(-0.9 + i * 0.36 + (i % 3) * 0.05, 0.42 + (i % 2) * 0.05, 0.1 + (i % 3) * 0.05), r = 0.07 + (i % 3) * 0.018;
      F.ball(x, yy, zz, r, r * 0.8, r, 8, 6, { color: trim, k: 0.78 + (i % 4) * 0.12, rough: 0.16 });
      if (i % 2) F.ball(x * 1.12, yy - 0.05, zz * 1.05, 0.08, 0.018, 0.05, 6, 3, { color: '#4d6139' });
    }
  } else if (F.level < 3) for (const a of [-0.6, 0.3, 1.1]) { const [x, yy, zz] = at(a, 0.42, 0.13); F.ball(x, yy, zz, 0.14, 0.11, 0.14, 7, 5, { color: trim }); }
  if (style !== 1 && F.level < 2) {
    // an ostrich plume sweeping back over the brim
    const side = style ? -1 : 1, L = new Loft([[0.2, 0.16, 0.2], [0.34, 0.42, 0.05], [0.42, 0.44, -0.25], [0.48, 0.26, -0.55], [0.5, 0.06, -0.7]].map(([x, h, d], i) => ({ p: [side * x, y + h, z + d] as V3, rx: [0.03, 0.05, 0.055, 0.05, 0.02][i], rz: [0.05, 0.13, 0.16, 0.13, 0.03][i] })), [side * 0.8, 0.6, 0], (a, t) => 1 + 0.22 * Math.sin(t * 50 + a));
    F.loft(L, 8, 18, { color: style ? '#efe9dc' : '#26211f' });
  }
}

// --- Clothes ----------------------------------------------------------------------------------------

/** `seated` on a bench, or `ground`: on the sand, with the soles of the shoes at height 0 too. */
export interface Build { level: 0 | 1 | 2 | 3; seated?: boolean; ground?: boolean }
const arms = (F: Figure, s: number, path: [number, number, number, number, number?][], o: { swing?: Swing; dye?: Dye; color?: string; cuff?: string; mod?: (a: number, t: number) => number; nv?: number; curl?: number; bare?: boolean; k?: number; fist?: boolean }) => {
  const P = path.map(([x, y, z, r, r2]) => [s * x, y, z, r, r2 ?? r] as [number, number, number, number, number]);
  F.tube(P, 11, o.nv ?? 12, { ref: [1, 0, 0.02], dye: o.dye ?? Dye.Cloth, color: o.color, swing: o.swing, mod: o.mod, k: o.k });
  const e = P[P.length - 1], b = P[P.length - 2], d = new THREE.Vector3(e[0] - b[0], e[1] - b[1], e[2] - b[2]).normalize();
  if (o.cuff && F.level < 2) F.tube([[e[0] - d.x * 0.03, e[1] - d.y * 0.03, e[2] - d.z * 0.03, e[3] * 0.82], [e[0] + d.x * 0.06, e[1] + d.y * 0.06, e[2] + d.z * 0.06, e[3] * 0.8]], 9, 1, { ref: [1, 0, 0.02], color: o.cuff, swing: o.swing });
  const gap = o.dye === Dye.Skin ? 0.02 : 0.07;
  if (!o.bare) hand(F, [e[0] + d.x * gap, e[1] + d.y * gap, e[2] + d.z * gap], [d.x, d.y, d.z], s, { swing: o.swing, curl: o.curl ?? 0.05 });
  return { e: new THREE.Vector3(e[0], e[1], e[2]), d };
};
/** Creases of cloth round a bent joint. */
const creases = (at: number, k = 0.05) => (a: number, t: number) => 1 + k * gauss(t - at, 0.13) * Math.sin(t * 58 + a * 2) + k * 0.4 * Math.sin(a * 3 + t * 7);

export interface ManStyle { hat: 'boater' | 'derby' | 'none'; hatColor: string; face: Face; cane?: boolean; bow?: boolean; tie?: string }

/** A man in a sack suit. */
export function man(b: Build, st: ManStyle) {
  const F = new Figure(b.level), low0 = !!b.ground, sit = !!b.seated || low0, dy = low0 ? -2.56 : sit ? -1.12 : 0, dz = low0 ? -0.2 : sit ? -0.12 : 0, sh = 4.62;
  for (const s of [-1, 1]) {
    const swing: Swing = sit ? [0, 0, 0, 0] : [0.42 * s, 2.9, 0.75, 1.62];
    if (low0) {
      // knees drawn up
      F.tube([[s * 0.2, 0.3, -0.32, 0.27], [s * 0.25, 0.42, 0.1, 0.27], [s * 0.3, 0.92, 0.6, 0.24], [s * 0.33, 1.4, 1.0, 0.215], [s * 0.33, 1.34, 1.3, 0.2], [s * 0.31, 0.86, 1.56, 0.18], [s * 0.29, 0.26, 1.82, 0.17, 0.19]], 12, 18, { ref: [1, 0, 0], dye: Dye.Cloth, mod: creases(0.55, 0.035), k: 0.94 });
      foot(F, s * 0.29, 0, 1.86);
    } else if (sit) {
      F.tube([[s * 0.2, 1.84, -0.3, 0.27], [s * 0.24, 1.85, 0.25, 0.27], [s * 0.27, 1.86, 0.85, 0.235], [s * 0.285, 1.78, 1.32, 0.215], [s * 0.285, 1.4, 1.5, 0.2], [s * 0.28, 0.9, 1.47, 0.18], [s * 0.275, 0.24, 1.42, 0.175, 0.2]], 12, 18, { ref: [1, 0, 0], dye: Dye.Cloth, mod: creases(0.6, 0.035), k: 0.94 });
      foot(F, s * 0.28, 0, 1.44);
    } else {
      F.tube([[s * 0.2, 3.05, -0.01, 0.25, 0.3], [s * 0.225, 2.55, 0, 0.25, 0.28], [s * 0.23, 2.05, 0.02, 0.215, 0.235], [s * 0.225, 1.6, 0.03, 0.185, 0.2], [s * 0.22, 1.1, -0.01, 0.175, 0.195], [s * 0.215, 0.6, -0.02, 0.165, 0.19], [s * 0.215, 0.2, 0.01, 0.16, 0.21]], 13, 16, { ref: [0, 0, 1], dye: Dye.Cloth, swing, mod: creases(0.92, 0.04), k: 0.94 });
      foot(F, s * 0.215, 0, 0.0, { swing });
    }
  }
  // the coat
  const low = sit ? 2.6 : 2.38;
  const ring = (y: number, rx: number, rz: number, cz = 0, e = 2.3): Ring => ({ p: [0, y + dy, cz + dz], rx, rz, e });
  const coat = new Loft([ring(low, 0.52, 0.385), ring(2.8, 0.535, 0.4), ring(3.15, 0.51, 0.385, 0.01), ring(3.5, 0.485, 0.365, 0.01), ring(3.95, 0.545, 0.4, 0.02), ring(4.3, 0.6, 0.405, 0.02), ring(4.55, 0.625, 0.36, 0, 2.5), ring(4.74, 0.52, 0.285, -0.02, 2.3), ring(4.88, 0.33, 0.225, -0.02), ring(4.97, 0.21, 0.19, -0.01)], [0, 0, 1],
    b.level ? undefined : (a, t) => 1 + 0.012 * Math.sin(a * 5 + t * 14) * (1 - t) + 0.02 * gauss(t - 0.36, 0.08) * Math.sin(t * 90 + a * 3));
  F.loft(coat, 26, 20, { dye: Dye.Cloth });
  if (b.level < 2) {
    const v0 = 4.02 + dy, v1 = 4.9 + dy;
    const vee = (y: number) => 0.36 * smoothstep(y, v0 - 0.1, v1) ** 0.8;
    // waistcoat and shirt in the opening, then the lapels over them
    F.patch(coat, 5, 7, (u, v) => { const y = lerp(v0 + 0.02, v1 + 0.02, v); return [(0.5 - u) * 2 * vee(y), y]; }, 0.014, { color: '#f0ece2' });
    F.patch(coat, 4, 3, (u, v) => { const y = lerp(v0 + 0.02, v0 + 0.3, v); return [(0.5 - u) * 2 * vee(y), y]; }, 0.02, { dye: Dye.Cloth, k: 0.82 });
    for (const s of [-1, 1]) F.patch(coat, 3, 9, (u, v) => {
      const y = lerp(v0 - 0.02, v1 + 0.03, v), w = 0.2 * Math.sin(Math.min(1, v * 1.35 + 0.08) * Math.PI * 0.62);
      return [s * (vee(y) + (s > 0 ? 1 - u : u) * w), y];
    }, 0.03, { dye: Dye.Cloth, k: 1.1 });
    if (!st.bow) F.patch(coat, 3, 6, (u, v) => { const y = lerp(v0 + 0.16, v1 + 0.02, v); return [(0.5 - u) * (v > 0.86 ? 0.2 : 0.11 + 0.05 * (1 - v)), y]; }, 0.028, { dye: Dye.Second });
    else for (const s of [-1, 1]) F.ball(s * 0.075, 4.93 + dy, 0.215 + dz, 0.075, 0.04, 0.025, 8, 5, { dye: Dye.Second });
  }
  if (b.level === 0) {
    // the closing edge, buttons, pockets, a watch chain
    F.patch(coat, 1, 8, (u, v) => { const y = lerp(low + dy, 4.04 + dy, v); return [0.02 + (0.5 - u) * 0.028 - 0.28 * (1 - v) ** 4, y]; }, 0.006, { dye: Dye.Cloth, k: 0.45 });
    for (const y of [3.05, 3.4, 3.75]) { const q = coat.at(-0.07, coat.up(y + dy), 0.006); F.ball(q.x, q.y, q.z, 0.024, 0.024, 0.01, 7, 4, { color: '#15120f' }); }
    for (const s of [-1, 1]) F.patch(coat, 4, 1, (u, v) => [s * (0.62 + (s > 0 ? 1 - u : u) * 0.42), 2.98 + dy + v * 0.1], 0.014, { dye: Dye.Cloth, k: 0.84 });
    F.patch(coat, 3, 1, (u, v) => [0.72 - u * 0.24, 4.16 + dy + v * 0.045], 0.01, { dye: Dye.Cloth, k: 0.72 });
    F.ball(0.27, 4.23 + dy, 0.37 + dz, 0.035, 0.03, 0.012, 5, 3, { color: '#f0ece2' });
  }
  F.tube([[0, 4.84 + dy, -0.02 + dz, 0.245, 0.225], [0, 5.0 + dy, -0.02 + dz, 0.2, 0.2]], 14, 1, { dye: Dye.Cloth, k: 1.08, ends: false });
  F.tube([[0, 4.86 + dy, 0 + dz, 0.185, 0.19], [0, 5.03 + dy, 0.0 + dz, 0.172, 0.18]], 14, 1, { color: '#f4f0e6' });
  F.tube([[0, 4.9 + dy, -0.01 + dz, 0.15, 0.16], [0, 5.16 + dy, 0.0 + dz, 0.148, 0.165]], 10, 2, { dye: Dye.Skin, ends: false, k: 0.9 });
  for (const s of [-1, 1]) {
    if (low0) arms(F, s, [[0.36, 4.42 + dy, dz, 0.08], [0.5, 4.5 + dy, dz, 0.155], [0.63, 4.4 + dy, dz + 0.02, 0.18], [0.72, 4.12 + dy, dz + 0.2, 0.165], [0.73, 3.92 + dy, dz + 0.55, 0.155], [0.6, 3.95 + dy, dz + 1.0, 0.14], [0.3, 3.98 + dy, dz + 1.42, 0.12]], { cuff: '#f0ece2', mod: creases(0.62), curl: 0.12 });
    else if (sit) arms(F, s, [[0.36, 4.42 + dy, dz, 0.08], [0.5, 4.5 + dy, dz, 0.155], [0.63, 4.4 + dy, dz, 0.18], [0.71, 4.1 + dy, dz - 0.05, 0.165], [0.74, 3.72 + dy, dz - 0.04, 0.155], [0.66, 3.42 + dy, dz + 0.3, 0.14], [0.45, 3.28 + dy, dz + 0.78, 0.12]], { cuff: '#f0ece2', mod: creases(0.62), curl: 0.1 });
    else if (st.cane && s > 0) {
      const { e } = arms(F, s, [[0.36, 4.42, 0, 0.08], [0.5, 4.5, 0, 0.155], [0.63, 4.4, 0, 0.18], [0.72, 4.08, -0.06, 0.165], [0.78, 3.72, -0.08, 0.155], [0.78, 3.42, 0.2, 0.14], [0.76, 3.24, 0.5, 0.125]], { cuff: '#f0ece2', mod: creases(0.62), curl: 0.16 });
      F.tube([[e.x + 0.01, 0.02, e.z + 0.42, 0.028], [e.x, 1.6, e.z + 0.3, 0.033], [e.x, e.y - 0.02, e.z + 0.19, 0.036]], 7, 3, { color: '#3a2415' });
      F.ball(e.x, e.y + 0.02, e.z + 0.19, 0.05, 0.05, 0.05, 8, 5, { color: '#b9a468' });
    } else arms(F, s, [[0.36, 4.42, 0, 0.08], [0.5, 4.5, 0, 0.155], [0.63, 4.4, 0, 0.18], [0.7, 4.1, -0.03, 0.165], [0.735, 3.72, -0.04, 0.155], [0.735, 3.35, 0.03, 0.142], [0.715, 3.0, 0.13, 0.125]], { cuff: '#f0ece2', mod: creases(0.55), swing: [-0.34 * s, sh, -0.42, 3.72] });
  }
  const hy = 5.37 + dy, hz = 0.05 + dz;
  head(F, hy, hz, 0.98, st.face);
  if (st.hat === 'boater') boater(F, hy + 0.2, hz - 0.02, st.hatColor, st.tie ?? '#1b1b22');
  else if (st.hat === 'derby') derby(F, hy + 0.17, hz - 0.02, st.hatColor);
  return F.build();
}

export interface WomanStyle { hatColor: string; trim: string; hat: 0 | 1 | 2; jacket?: boolean; parasol?: string; face: Face }

/** A woman in a gored skirt and shirtwaist (or a matching jacket) with leg-of-mutton sleeves. */
export function woman(b: Build, st: WomanStyle) {
  const F = new Figure(b.level), low0 = !!b.ground, sit = !!b.seated || low0, dy = low0 ? -2.86 : sit ? -1.28 : 0, dz = sit ? -0.1 : 0;
  const top = st.jacket ? Dye.Cloth : Dye.Second;
  if (low0) {
    // the skirt spread over her legs, which are folded to one side
    F.tube([[0, 0.26, -0.55, 0.22, 0.4], [0, 0.34, -0.2, 0.34, 0.62], [0.02, 0.36, 0.3, 0.36, 0.76], [0.08, 0.34, 0.9, 0.34, 0.84], [0.2, 0.27, 1.5, 0.27, 0.84], [0.34, 0.18, 2.0, 0.18, 0.8], [0.46, 0.1, 2.35, 0.09, 0.72]], 30, 18, { ref: [1, 0, 0.001], dye: Dye.Cloth, mod: (a, t) => 1 + 0.07 * smoothstep(t, 0.25, 1) * Math.cos(a * 11) + 0.03 * Math.sin(a * 5 + t * 8) });
    foot(F, 0.62, 0, 2.3, { size: 0.86 });
  } else if (sit) {
    F.tube([[0, 1.84, -0.42, 0.26, 0.42], [0, 1.88, 0.0, 0.32, 0.52], [0, 1.88, 0.6, 0.27, 0.54], [0, 1.78, 1.2, 0.26, 0.55], [0, 1.42, 1.52, 0.25, 0.57], [0, 0.85, 1.58, 0.31, 0.66], [0, 0.1, 1.58, 0.44, 0.8]], 26, 18, { ref: [1, 0, 0.001], dye: Dye.Cloth, mod: (a, t) => 1 + 0.07 * smoothstep(t, 0.45, 1) * Math.cos(a * 9) + 0.02 * Math.sin(a * 4 + t * 9) });
    for (const s of [-1, 1]) foot(F, s * 0.2, 0, 1.75, { size: 0.86 });
  } else {
    // gores fall from the hips and open into folds, deepest behind
    const folds = (a: number, t: number) => { const f = 1 - t; return 1 + f ** 1.6 * (0.055 * Math.cos(a * 11) + 0.09 * smoothstep(-Math.cos(a), 0, 0.9) * Math.cos(a * 14 + 0.6)); };
    F.tube([[0, 0.05, -0.12, 1.0, 0.98], [0, 0.4, -0.1, 0.93, 0.9], [0, 1.1, -0.06, 0.76, 0.73], [0, 1.9, -0.02, 0.61, 0.57], [0, 2.6, 0, 0.5, 0.45], [0, 3.02, 0, 0.415, 0.355], [0, 3.27, 0.01, 0.335, 0.275]], 44, 14, { dye: Dye.Cloth, mod: b.level < 2 ? folds : undefined, min: 7 });
    if (b.level === 0) for (const y of [0.32, 0.46]) F.tube([[0, y, -0.105, 0.95, 0.92], [0, y + 0.05, -0.1, 0.942, 0.912]], 44, 1, { dye: Dye.Cloth, mod: (a, t) => folds(a, 0.1 + t * 0) * 1.004, ends: false, k: 0.7 });
    if (b.level === 0) for (const s of [-1, 1]) foot(F, s * 0.2, 0, 0.42, { size: 0.86 });
  }
  const ring = (y: number, rx: number, rz: number, cz = 0, e = 2.1): Ring => ({ p: [0, y + dy, cz + dz], rx, rz, e });
  const bodice = new Loft([ring(3.2, 0.33, 0.27, 0.01), ring(3.3, 0.345, 0.285, 0.02), ring(3.45, 0.405, 0.345, 0.05), ring(3.72, 0.45, 0.375, 0.065), ring(3.98, 0.48, 0.38, 0.07), ring(4.2, 0.485, 0.315, 0.02), ring(4.36, 0.4, 0.24, -0.01), ring(4.48, 0.25, 0.185, -0.01), ring(4.55, 0.165, 0.16, 0)], [0, 0, 1],
    b.level ? undefined : (a, t) => 1 + 0.03 * gauss(t - 0.12, 0.12) * Math.cos(a * 16) + 0.012 * Math.cos(a * 22) * (1 - t));
  F.loft(bodice, 26, 16, { dye: top });
  F.tube([[0, 3.2 + dy, 0.015 + dz, 0.366, 0.306], [0, 3.33 + dy, 0.025 + dz, 0.37, 0.313]], 22, 1, { color: '#231c18', ends: false });
  if (b.level < 2) {
    if (st.jacket) {
      F.patch(bodice, 4, 7, (u, v) => { const y = lerp(3.62, 4.5, v) + dy; return [(0.5 - u) * 0.95 * v ** 0.8, y]; }, 0.016, { dye: Dye.Second });
      for (const s of [-1, 1]) F.patch(bodice, 3, 8, (u, v) => [s * (0.47 * v ** 0.8 + (s > 0 ? 1 - u : u) * (0.1 + 0.42 * v * (v < 0.9 ? 1 : 0.6))), lerp(3.55, 4.46, v) + dy], 0.03, { dye: Dye.Cloth, k: 1.12 });
    } else F.patch(bodice, 2, 7, (u, v) => [(0.5 - u) * 0.17, lerp(3.32, 4.5, v) + dy], 0.012, { dye: Dye.Second, k: 0.93 });
  }
  if (b.level === 0) {
    for (let i = 0; i < 5; i++) { const q = bodice.at(0, bodice.up(3.5 + i * 0.21 + dy), 0.022); F.ball(q.x, q.y, q.z, 0.018, 0.018, 0.008, 6, 3, { color: st.jacket ? '#1a1613' : '#d8cfba' }); }
    const q = bodice.at(0, bodice.up(3.27 + dy), 0.02); F.ball(q.x, q.y, q.z + 0.022, 0.06, 0.055, 0.014, 8, 4, { color: '#b99b56' });
  }
  F.tube([[0, 4.48 + dy, 0 + dz, 0.158, 0.16], [0, 4.7 + dy, 0.01 + dz, 0.146, 0.156]], 14, 2, { color: st.jacket ? '#f1ece0' : '#efe9da', ends: false });
  F.tube([[0, 4.55 + dy, 0 + dz, 0.13, 0.14], [0, 4.8 + dy, 0.01 + dz, 0.13, 0.145]], 10, 2, { dye: Dye.Skin, ends: false, k: 0.92 });
  if (b.level < 2) for (const s of [-1, 1]) F.ball(s * 0.08, 4.56 + dy, 0.17 + dz, 0.085, 0.05, 0.03, 8, 5, { color: st.trim, k: 0.8 });
  for (const s of [-1, 1]) {
    const puff = (a: number, t: number) => 1 + 0.09 * smoothstep(t, 0, 0.08) * (1 - smoothstep(t, 0.5, 0.64)) * Math.cos(a * 9) + 0.025 * Math.sin(t * 60) * smoothstep(t, 0.6, 0.7);
    const up: [number, number, number, number, number?][] = [[0.3, 4.1 + dy, dz, 0.06], [0.42, 4.24 + dy, dz, 0.17], [0.54, 4.2 + dy, dz, 0.265], [0.62, 3.98 + dy, dz, 0.275], [0.625, 3.74 + dy, dz - 0.02, 0.2], [0.61, 3.53 + dy, dz - 0.03, 0.13]];
    if (st.parasol && s > 0 && (!sit || low0)) {
      const { e } = arms(F, s, [...up, [0.58, 3.5 + dy, 0.2, 0.11], [0.56, 3.62 + dy, 0.52, 0.09]], { dye: top, mod: puff, nv: 16, curl: 0.16 });
      const px = e.x, pz = e.z + 0.17;
      F.tube([[px, 2.95 + dy, pz + 0.12, 0.022], [px, 4.6 + dy, pz - 0.05, 0.024], [px, 6.75 + dy, pz - 0.28, 0.02]], 6, 3, { color: '#4a3020' });
      const canopy: [number, number][] = [[1.66, -0.62], [1.35, -0.36], [0.9, -0.14], [0.4, -0.02], [0.03, 0.06]];
      const sc = (a: number, r: number) => (r > 0.3 ? -0.05 * (r / 1.66) * (1 - Math.abs(Math.cos(a * 4))) + 0.0 : 0);
      for (const flip of [false, true]) F.turned(canopy, 32, px, 6.72 + dy, pz - 0.28, { from: new THREE.Vector3(px, 5 + dy, pz), color: st.parasol, wave: sc, tilt: -0.1, mod: (a, v) => 1 - 0.05 * (1 - v) * (1 - Math.abs(Math.cos(a * 4))), flip, k: flip ? 0.72 : 1 });
      F.ball(px, 6.86 + dy, pz - 0.29, 0.02, 0.1, 0.02, 5, 4, { color: '#4a3020' });
    } else if (sit) arms(F, s, [...up, [0.5, 3.4 + dy, dz + 0.28, 0.11], [0.26, 3.32 + dy, dz + 0.66, 0.088]], { dye: top, mod: puff, nv: 16, curl: 0.1 });
    else arms(F, s, [...up, [0.6, 3.22, 0.05, 0.11], [0.57, 2.88, 0.17, 0.088]], { dye: top, mod: puff, nv: 16, swing: [-0.2 * s, 4.3, -0.3, 3.56] });
  }
  const hy = 4.98 + dy, hz = 0.05 + dz;
  head(F, hy, hz, 0.92, st.face);
  pictureHat(F, hy + 0.24, hz - 0.01, st.hatColor, st.trim, st.hat);
  return F.build();
}

/** A child of about eight, modelled small: a boy in a sailor suit, or a girl in a white frock and sash. */
export function child(b: Build, girl: boolean, hatColor: string) {
  const F = new Figure(b.level), band = '#27335a';
  for (const s of [-1, 1]) {
    const swing: Swing = [0.46 * s, 1.95, 0.8, 1.08];
    F.tube([[s * 0.13, 1.4, 0, 0.115], [s * 0.135, 1.08, 0.01, 0.092], [s * 0.135, 0.8, -0.015, 0.1], [s * 0.13, 0.3, 0, 0.062], [s * 0.13, 0.14, 0, 0.065]], 10, 9, { color: '#1c1a1c', swing });
    foot(F, s * 0.13, 0, 0, { size: 0.7, swing });
    if (!girl) F.tube([[s * 0.13, 2.02, 0, 0.19, 0.2], [s * 0.145, 1.6, 0, 0.18, 0.19], [s * 0.145, 1.2, 0.01, 0.155, 0.165], [s * 0.145, 1.12, 0.01, 0.115, 0.125]], 11, 8, { dye: Dye.Cloth, swing, k: 0.96 });
  }
  const R = (y: number, rx: number, rz: number, cz = 0): Ring => ({ p: [0, y, cz], rx, rz, e: 2.2 });
  const body = new Loft([R(1.88, girl ? 0.3 : 0.335, 0.265), R(2.05, girl ? 0.29 : 0.34, 0.27, 0.01), R(2.4, 0.325, 0.255, 0.02), R(2.66, 0.345, 0.235, 0), R(2.8, 0.27, 0.175, 0), R(2.9, 0.13, 0.13, 0)], [0, 0, 1], b.level ? undefined : (a, t) => 1 + 0.03 * (1 - t) * Math.cos(a * 12));
  F.loft(body, 20, 11, { dye: Dye.Cloth });
  if (girl) {
    F.tube([[0, 1.0, -0.02, 0.6, 0.56], [0, 1.4, -0.01, 0.48, 0.44], [0, 1.95, 0, 0.3, 0.27]], 30, 6, { dye: Dye.Cloth, mod: (a, t) => 1 + 0.08 * (1 - t) * Math.cos(a * 12) });
    F.tube([[0, 1.9, 0, 0.312, 0.285], [0, 2.06, 0, 0.312, 0.287]], 18, 1, { color: '#6d8bb0', ends: false });
    if (b.level < 2) for (const s of [-1, 1]) F.ball(s * 0.12, 1.98, -0.3, 0.13, 0.09, 0.04, 7, 5, { color: '#6d8bb0' });
  } else if (b.level < 3) {
    // the sailor collar: square behind, a V in front, edged with braid
    for (const [w, o, c] of [[0, 0.02, band], [0.05, 0.028, '#f1ede2'], [0.09, 0.034, band]] as const) {
      if (w && b.level) continue;
      F.surf(F.seg(18, 6), 3, (u, v) => { const a = (1 - 2 * u) * Math.PI, back = smoothstep(-Math.cos(a), -0.2, 0.5), y = lerp(2.88, lerp(2.42 + 0.3 * Math.abs(Math.sin(a)), 2.4, back) + w * 1.4, v); return body.at(a, body.up(y), o + 0.03 * back); }, { color: c, from: new THREE.Vector3(0, 2.6, 0) });
    }
    F.ball(0, 2.42, 0.29, 0.05, 0.09, 0.03, 7, 5, { color: '#1b1b20' });
  }
  F.tube([[0, 2.84, 0, 0.1, 0.105], [0, 3.05, 0.01, 0.098, 0.105]], 9, 1, { dye: Dye.Skin, ends: false, k: 0.92 });
  for (const s of [-1, 1]) arms(F, s, [[0.27, 2.68, 0, 0.09], [0.36, 2.6, 0, girl ? 0.15 : 0.12], [0.41, 2.3, -0.02, girl ? 0.13 : 0.11], [0.425, 2.08, 0, 0.09], [0.42, 1.82, 0.08, 0.07]], { swing: [-0.4 * s, 2.66, -0.5, 2.1], mod: creases(0.5), nv: 9 });
  head(F, 3.32, 0.03, 0.88, { hair: girl ? 'long' : 'short', soft: 1 });
  if (girl) F.ball(0, 3.2, -0.24, 0.24, 0.32, 0.12, 12, 8, { dye: Dye.Hair, rough: 0.06 });
  boater(F, 3.49, 0.0, hatColor, girl ? '#6d8bb0' : band, 0.88);
  return F.build();
}

/** A bather in the hired suit of dark knitted wool. */
export function bather(b: Build & { pose: 'stand' | 'swim' | 'sit' | 'slide' }, sex: 'man' | 'woman', face: Face) {
  const F = new Figure(b.level), sit = b.pose === 'sit', slide = b.pose === 'slide', swim = b.pose === 'swim', w = sex === 'woman';
  const low = sit || slide, dy = low ? -1.12 : 0, dz = low ? -0.1 : 0;
  for (const s of [-1, 1]) {
    const x = s * 0.21, swing: Swing = low ? [0, 0, 0, 0] : swim ? [0.3 * -s, 2.85, 0.35, 1.6] : [0.42 * s, 2.85, 0.75, 1.6];
    // thigh in wool to the knee, then a bare calf (or a stocking) and foot
    const legs: [number, number, number, number, number?][] = sit
      ? [[x * 0.95, 1.84, -0.25, 0.265], [x * 1.1, 1.85, 0.3, 0.255], [x * 1.25, 1.84, 0.9, 0.215], [x * 1.3, 1.78, 1.22, 0.195]]
      : slide ? [[x * 0.95, 1.84, -0.25, 0.265], [x * 1.05, 1.85, 0.4, 0.25], [x * 1.1, 1.86, 1.0, 0.21], [x * 1.1, 1.85, 1.3, 0.19]]
        : [[x * 0.95, 3.0, 0, 0.26, 0.29], [x * 1.04, 2.5, 0.01, 0.25, 0.27], [x * 1.05, 1.95, 0.02, 0.205, 0.22], [x * 1.05, 1.66, 0.03, 0.19, 0.2]];
    F.tube(legs, 12, 9, { ref: low ? [1, 0, 0] : [0, 0, 1], dye: Dye.Cloth, swing, k: 0.95, mod: b.level ? undefined : creases(0.8, 0.02) });
    const calf: [number, number, number, number, number?][] = sit
      ? [[x * 1.27, 1.8, 1.12, 0.155], [x * 1.3, 1.68, 1.36, 0.16], [x * 1.3, 1.2, 1.42, 0.15], [x * 1.28, 0.7, 1.38, 0.11], [x * 1.26, 0.3, 1.38, 0.075]]
      : slide ? [[x * 1.08, 1.86, 1.2, 0.15], [x * 1.08, 1.82, 1.6, 0.155], [x, 1.76, 2.1, 0.13], [x, 1.74, 2.55, 0.08]]
        : [[x * 1.05, 1.75, 0.03, 0.15, 0.16], [x * 1.05, 1.55, 0.02, 0.145, 0.155], [x * 1.05, 1.15, -0.05, 0.145, 0.165], [x * 1.03, 0.7, -0.03, 0.105, 0.115], [x * 1.02, 0.32, 0, 0.075, 0.085], [x * 1.02, 0.14, 0, 0.08, 0.095]];
    F.tube(calf, 11, 11, { ref: low ? [1, 0, 0] : [0, 0, 1], dye: w ? Dye.Fixed : Dye.Skin, color: w ? '#1b1a1e' : '#ffffff', swing });
    if (slide) F.ball(x, 1.86, 2.62, 0.09, 0.22, 0.09, 8, 6, { dye: w ? Dye.Fixed : Dye.Skin, color: w ? '#1b1a1e' : '#ffffff' });
    else foot(F, sit ? x * 1.26 : x * 1.02, 0, sit ? 1.38 : 0, { bare: !w, color: w ? '#17161a' : undefined, size: 0.95, swing });
  }
  const R = (y: number, rx: number, rz: number, cz = 0, e = 2.2): Ring => ({ p: [0, y + dy, cz + dz], rx, rz, e });
  const m = !w;
  const body = new Loft([R(2.55, 0.42, 0.32), R(2.85, m ? 0.445 : 0.47, 0.345), R(3.2, m ? 0.415 : 0.38, 0.31), R(3.45, m ? 0.42 : 0.35, 0.3, 0.01), R(3.85, m ? 0.51 : 0.43, m ? 0.35 : 0.36, 0.03), R(4.15, m ? 0.555 : 0.46, m ? 0.355 : 0.36, 0.03), R(4.4, m ? 0.54 : 0.45, 0.29, 0), R(4.58, m ? 0.4 : 0.33, 0.215, -0.01), R(4.7, 0.21, 0.175, 0)], [0, 0, 1],
    b.level ? undefined : (a, t) => 1 + 0.014 * Math.sin(a * 4 + t * 21) + 0.02 * gauss(t - 0.36, 0.1) * Math.sin(t * 80 + a));
  F.loft(body, 24, 16, { dye: Dye.Cloth });
  const braid = '#e4dfd0';
  if (w) {
    const flare = (a: number, t: number) => 1 + 0.08 * (1 - t) * Math.cos(a * 11);
    if (low) F.tube([[0, 1.9, -0.3, 0.28, 0.44], [0, 1.92, 0.15, 0.32, 0.55], [0, 1.9, 0.7, 0.28, 0.6], [0, 1.83, 1.12, 0.26, 0.62]], 24, 8, { ref: [1, 0, 0.001], dye: Dye.Cloth, mod: (a, t) => 1 + 0.05 * t * Math.cos(a * 10) });
    else {
      F.tube([[0, 1.7, 0, 0.78, 0.66], [0, 2.2, 0, 0.64, 0.54], [0, 2.8, 0, 0.5, 0.41], [0, 3.32, 0.01, 0.36, 0.31]], 34, 9, { dye: Dye.Cloth, mod: flare });
      if (b.level < 2) F.tube([[0, 1.78, 0, 0.768, 0.65], [0, 1.86, 0, 0.744, 0.63]], 34, 1, { color: braid, mod: (a) => flare(a, 0.04) * 1.004, ends: false });
    }
    F.tube([[0, 3.26 + dy, 0.01 + dz, 0.394, 0.334], [0, 3.38 + dy, 0.01 + dz, 0.386, 0.33]], 20, 1, { color: braid, ends: false });
    if (b.level < 3) for (const [k, o, c] of [[0, 0.02, Dye.Cloth], [0.05, 0.028, Dye.Fixed], [0.085, 0.034, Dye.Cloth]] as const) {
      if (k && b.level) continue;
      F.surf(F.seg(20, 6), 3, (u, v) => { const a = (1 - 2 * u) * Math.PI, back = smoothstep(-Math.cos(a), -0.2, 0.5), y = lerp(4.68, lerp(4.02 + 0.42 * Math.abs(Math.sin(a)), 3.95, back) + k * 1.6, v) + dy; return body.at(a, body.up(y), o + 0.03 * back); }, { color: c === Dye.Fixed ? braid : '#ffffff', dye: c, k: b.level ? 1.25 : 1, from: new THREE.Vector3(0, 4.4 + dy, dz) });
    }
  } else if (b.level < 2) {
    F.tube([[0, 4.63 + dy, dz, 0.3, 0.2], [0, 4.7 + dy, dz, 0.215, 0.182]], 18, 1, { dye: Dye.Cloth, k: 0.75, ends: false });
  }
  F.tube([[0, 4.58 + dy, -0.01 + dz, 0.17, 0.17], [0, 4.75 + dy, 0 + dz - (swim ? 0.05 : 0), 0.145, 0.155], [0, 5.02 + dy, (swim ? -0.16 : 0.01) + dz, 0.14, 0.155]], 11, 4, { dye: Dye.Skin, ends: false, k: 0.94 });
  const sx = m ? 0.52 : 0.44, shy = 4.38 + dy;
  for (const s of [-1, 1]) {
    // a short sleeve, then the arm
    const path: [number, number, number, number, number?][] = swim
      ? [[sx * 0.82, shy + 0.05, dz, 0.13], [sx + 0.06, shy, dz, 0.16], [sx + 0.36, shy - 0.32, dz, 0.13], [sx + 0.55, shy - 0.58, dz, 0.11], [sx + 0.68, shy - 0.92, dz + 0.04, 0.1], [sx + 0.78, shy - 1.28, dz + 0.1, 0.07]]
      : low ? [[sx * 0.82, shy + 0.05, dz, 0.13], [sx + 0.08, shy - 0.02, dz, 0.16], [sx + 0.17, shy - 0.4, dz - 0.08, 0.13], [sx + 0.2, shy - 0.72, dz - 0.1, 0.11], [sx + 0.1, slide ? shy - 0.95 : shy - 1.0, dz + 0.2, 0.1], [sx - 0.12, slide ? shy - 1.1 : shy - 1.2, dz + 0.62, 0.068]]
        : [[sx * 0.82, shy + 0.05, dz, 0.13], [sx + 0.08, shy - 0.02, dz, 0.16], [sx + 0.16, shy - 0.4, dz - 0.03, 0.135], [sx + 0.18, shy - 0.75, dz - 0.03, 0.11], [sx + 0.18, shy - 1.08, dz + 0.04, 0.105], [sx + 0.16, shy - 1.44, dz + 0.14, 0.068]];
    const swing: Swing = low ? [0, 0, 0, 0] : swim ? [1.35 * s, shy, 0, 0] : [-0.34 * s, shy, -0.4, shy - 0.75];
    F.tube(path.slice(0, 3).map(([x, y, z, r], i) => [s * x, y, z, r + (w ? [0.02, 0.07, 0.05][i] : [0.015, 0.02, 0.03][i])]), 11, 6, { ref: [1, 0, 0.02], dye: Dye.Cloth, swing, mod: w && !b.level ? (a, t) => 1 + 0.06 * Math.cos(a * 8) * t : undefined });
    if (b.level === 0) { const e = path[2]; F.tube([[s * (e[0] - 0.005), e[1] + 0.05, e[2], e[3] + 0.05], [s * e[0], e[1] + 0.01, e[2], e[3] + 0.055]], 11, 1, { ref: [1, 0, 0.02], color: braid, swing, ends: false }); }
    arms(F, s, path.slice(1), { dye: Dye.Skin, swing, nv: 10, curl: swim ? 0.01 : 0.06 });
  }
  const hy = (swim ? 5.16 : 5.24) + dy, hz = (swim ? -0.28 : 0.05) + dz;
  head(F, hy, hz, w ? 0.92 : 0.98, face, swim ? 1.05 : 0);
  if (w) {
    // an oiled-silk cap with a gathered frill
    const cz = swim ? hz - 0.12 : hz - 0.05, cy = swim ? hy + 0.1 : hy + 0.12;
    F.ball(0, cy + 0.06, cz, 0.315, 0.29, 0.345, 18, 10, { dye: Dye.Second, rough: 0.03 });
    F.turned([[0.29, 0.01], [0.35, -0.03], [0.365, 0.02], [0.3, 0.06], [0.28, 0.03]], 26, 0, cy, cz, { dye: Dye.Second, k: 0.85, sz: 1.1, tilt: swim ? 0.9 : -0.28, mod: (a) => 1 + 0.03 * Math.cos(a * 18) });
  }
  return F.build();
}

/** Seat height of the seated figures, in feet above their soles. */
export const SEAT = 1.58;

/** A figure standing on its own, outside the crowd: its dyes worked into the vertex colours. */
export function dress(g: THREE.BufferGeometry, o: { cloth?: string; second?: string; skin?: string; hair?: string }) {
  const dyes = [new THREE.Color('#ffffff'), new THREE.Color(o.cloth ?? '#24262b'), new THREE.Color(o.skin ?? '#d9a184'), new THREE.Color(o.hair ?? '#2f2018'), new THREE.Color(o.second ?? '#1d1b22')];
  const c = g.attributes.color, t = g.attributes.tint;
  for (let i = 0; i < c.count; i++) { const d = dyes[t.getX(i)]; c.setXYZ(i, c.getX(i) * d.r, c.getY(i) * d.g, c.getZ(i) * d.b); }
  g.deleteAttribute('tint'); g.deleteAttribute('aSwing');
  return g;
}
