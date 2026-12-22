// Every surface a visitor can stand on, on all levels. A place can have several
// floors over each other (tank, platform, promenade, museum); the walker picks
// the highest one within a step.

interface Floor {
  x0: number; x1: number; z0: number; z1: number;
  y: (x: number, z: number) => number | null;
}

const CELL = 24;

export class FloorPlan {
  private bins = new Map<string, Floor[]>();
  private grounds: ((x: number, z: number) => number | null)[] = [];

  private put(f: Floor) {
    for (let i = Math.floor(f.x0 / CELL); i <= Math.floor(f.x1 / CELL); i++) {
      for (let j = Math.floor(f.z0 / CELL); j <= Math.floor(f.z1 / CELL); j++) {
        const k = `${i},${j}`;
        let b = this.bins.get(k);
        if (!b) this.bins.set(k, (b = []));
        b.push(f);
      }
    }
  }

  /** A level floor. */
  rect(x0: number, x1: number, z0: number, z1: number, y: number) {
    this.put({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y: () => y });
  }

  /** A stair or slope: height goes from y0 at `from` to y1 at `to` along the axis. */
  ramp(axis: 'x' | 'z', from: number, to: number, c0: number, c1: number, y0: number, y1: number) {
    const lo = Math.min(from, to), hi = Math.max(from, to), a = Math.min(c0, c1), b = Math.max(c0, c1);
    const h = (v: number) => y0 + ((v - from) / (to - from)) * (y1 - y0);
    if (axis === 'x') this.put({ x0: lo, x1: hi, z0: a, z1: b, y: (x) => h(x) });
    else this.put({ x0: a, x1: b, z0: lo, z1: hi, y: (_x, z) => h(z) });
  }

  /** Anything else: `y` returns the height, or null where there is no floor. */
  fn(x0: number, x1: number, z0: number, z1: number, y: (x: number, z: number) => number | null) {
    this.put({ x0, x1, z0, z1, y });
  }

  /** Open ground, everywhere the function gives a height. */
  always(y: (x: number, z: number) => number | null) { this.grounds.push(y); }

  at(x: number, z: number): number[] {
    const out: number[] = [];
    for (const g of this.grounds) { const y = g(x, z); if (y !== null) out.push(y); }
    const b = this.bins.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
    if (b) for (const f of b) {
      if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
      const y = f.y(x, z);
      if (y !== null) out.push(y);
    }
    return out;
  }
}

/** Is (x, z) inside the polygon? */
export function inside(poly: [number, number][], x: number, z: number) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
