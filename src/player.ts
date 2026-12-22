import * as THREE from 'three';
import type { World } from './world';

const EYE = 5.5; // feet
const RADIUS = 1.4;
const STEP = 3.2; // highest step the player can walk up
const WALK = 10; // ft/s, a brisk stroll scaled up so the hall doesn't take all day
const RUN = 32;

export class Player {
  pos = new THREE.Vector3(195.3, 92.5, 132);
  yaw = 0; // 0 looks north (-z)
  pitch = 0;
  keys = new Set<string>();
  /** Touch joystick input, -1..1. */
  touchMove = new THREE.Vector2();
  enabled = false;
  /** Point the player is walking to after a double-tap, or null. */
  target: THREE.Vector2 | null = null;
  private stuck = 0;
  /** Called when the player is moved to a new place (a jump, a viewpoint): ends a ride. */
  onJump: (() => void) | null = null;

  constructor(private world: World, private camera: THREE.PerspectiveCamera) {}

  walkTo(x: number, z: number) {
    this.target = new THREE.Vector2(x, z);
    this.stuck = 0;
  }

  teleport(x: number, y: number, z: number, yaw: number) {
    this.onJump?.();
    this.target = null;
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.pitch = 0;
  }

  /**
   * Jump to (x, z), keeping the heading. The Baths are stacked in levels, so take
   * the floor within `level` if one is given, else the one nearest to where the
   * visitor stands now. If that spot is inside a wall, use the nearest free one
   * within about 120 ft. Returns false if there is none.
   */
  jumpTo(x: number, z: number, level?: { min: number; max: number }): boolean {
    const want = level ? (level.min + level.max) / 2 : this.pos.y;
    for (let r = 0; r <= 120; r += 4) {
      const n = r === 0 ? 1 : Math.ceil((2 * Math.PI * r) / 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
        const floors = this.world.floorsAt(cx, cz).filter((f) => !level || (f >= level.min - 1 && f <= level.max));
        if (!floors.length) continue;
        const f = floors.reduce((p, q) => (Math.abs(q - want) < Math.abs(p - want) ? q : p));
        if (this.blocked(cx, f, cz)) continue;
        this.onJump?.();
        this.target = null;
        this.pos.set(cx, f, cz);
        return true;
      }
    }
    return false;
  }

  look(dx: number, dy: number) {
    this.yaw -= dx * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0022, -1.45, 1.45);
  }

  private blocked(x: number, y: number, z: number) {
    for (const c of this.world.colliders) {
      if (y + EYE + 0.5 <= c.minY || y >= c.maxY - 0.01) continue;
      if (x + RADIUS > c.minX && x - RADIUS < c.maxX && z + RADIUS > c.minZ && z - RADIUS < c.maxZ) return true;
    }
    return false;
  }

  /** The floor the player would stand on at (x, z), or null if there is none they can reach. */
  private floorFor(x: number, z: number, y: number): number | null {
    let best: number | null = null;
    for (const f of this.world.floorsAt(x, z)) {
      if (f <= y + STEP && (best === null || f > best)) best = f;
    }
    // Don't walk off edges (galleries, stair sides, the tanks): no drops over a step.
    if (best === null || best < y - STEP) return null;
    return best;
  }

  private tryMove(nx: number, nz: number) {
    const f = this.floorFor(nx, nz, this.pos.y);
    if (f === null || this.blocked(nx, f, nz)) return false;
    this.pos.set(nx, f, nz);
    return true;
  }

  /** Move in small sub-steps and slide along walls one axis at a time. */
  private moveBy(dx: number, dz: number) {
    const steps = Math.ceil(Math.hypot(dx, dz) / 0.8);
    for (let i = 0; i < steps; i++) {
      const sx = dx / steps, sz = dz / steps;
      if (!this.tryMove(this.pos.x + sx, this.pos.z + sz)) {
        this.tryMove(this.pos.x + sx, this.pos.z) || this.tryMove(this.pos.x, this.pos.z + sz);
      }
    }
  }

  update(dt: number) {
    let fwd = 0, side = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) fwd += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) fwd -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) side += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) side -= 1;
    fwd += -this.touchMove.y;
    side += this.touchMove.x;
    const len = Math.hypot(fwd, side);
    if (len > 1) { fwd /= len; side /= len; }
    let speed = k.has('ShiftLeft') || k.has('ShiftRight') ? RUN : WALK;
    // Manual input cancels a walk-to; otherwise head for the target.
    if (len > 0.01) this.target = null;
    let autoDx = 0, autoDz = 0;
    if (this.target && dt > 0) {
      const tx = this.target.x - this.pos.x, tz = this.target.y - this.pos.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 1.5) {
        this.target = null;
      } else {
        speed = dist > 150 ? RUN : WALK * 1.6;
        const step = Math.min(dist, speed * dt);
        autoDx = (tx / dist) * step;
        autoDz = (tz / dist) * step;
        // Turn smoothly to face where we're going
        const want = Math.atan2(-tx, -tz);
        let dy = want - this.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        this.yaw += dy * Math.min(1, dt * 4);
      }
    }
    if (autoDx || autoDz) {
      const before = this.pos.clone();
      this.moveBy(autoDx, autoDz);
      const moved = before.distanceTo(this.pos);
      this.stuck = moved < Math.hypot(autoDx, autoDz) * 0.2 ? this.stuck + dt : 0;
      if (this.stuck > 0.4) this.target = null; // something is in the way
    } else if (len > 0.01) {
      // yaw 0 = facing -z
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      this.moveBy((fx * fwd + rx * side) * speed * dt, (fz * fwd + rz * side) * speed * dt);
    }
    this.camera.position.set(this.pos.x, this.pos.y + EYE, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
