import * as THREE from 'three';
import { RIDES, type Ride } from './rides';
import type { Player } from './player';

// Boarding and riding (the rides themselves are in src/rides.ts).
//
// Walk up to a ride's boarding place and press R (or the Ride button) to get
// on. The screen dips to black while the vehicle is brought to the start of
// its trip, then the camera sits in the seat and moves with it; the mouse or
// a drag still looks around from the seat. At the end of the trip, or on R
// again, the screen dips once more and the visitor stands at the ride's exit.

const FADE = 0.35; // seconds to black, and back
const EYE = 5.5; // the player's eye height, ft (as in player.ts)

export interface RideView {
  readonly riding: Ride | null;
  /** The ride whose boarding place the player is standing at, if any. */
  near(): Ride | null;
  board(r: Ride): void;
  /** R / the Ride button: get on the ride here, or get off. Returns false if there is nothing to ride here. */
  toggle(): boolean;
  /** After world.update: put the camera in the seat. */
  update(dt: number): void;
}

export function createRideView(player: Player, camera: THREE.PerspectiveCamera, say: (s: string) => void, onChange: () => void): RideView {
  const veil = document.createElement('div');
  veil.id = 'ride-veil';
  document.body.appendChild(veil);

  let riding: Ride | null = null;
  let lastSeat: THREE.Object3D | null = null;
  /** Fade state: 'out' to black, then `then` runs, then back in. */
  let fade: { dir: 1 | -1; k: number; then?: () => void } | null = null;
  const q = new THREE.Quaternion(), look = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const pos = new THREE.Vector3(), scl = new THREE.Vector3();

  // a jump elsewhere (map, Go To, a photo's vantage point) ends the ride where it is
  player.onJump = () => {
    if (!riding) return;
    riding.end?.();
    riding = null;
    lastSeat = null;
    onChange();
  };

  const dip = (then: () => void) => {
    if (fade && fade.dir === 1) return; // already going dark
    fade = { dir: 1, k: fade?.k ?? 0, then };
  };

  function near(): Ride | null {
    if (riding) return null;
    const p = player.pos;
    for (const r of RIDES) {
      for (const b of r.board) {
        if (Math.abs(p.y - b.y) < 6 && Math.hypot(p.x - b.x, p.z - b.z) < b.r) return r;
      }
    }
    return null;
  }

  function board(r: Ride) {
    dip(() => {
      r.begin();
      riding = r;
      lastSeat = null;
      player.target = null;
      player.keys.clear();
      // look straight ahead from the seat
      player.yaw = 0;
      player.pitch = -0.05;
      say(matchMedia('(pointer: coarse)').matches ? 'Tap Get off to leave the slide' : 'Press R to get off');
      onChange();
    });
  }

  function alight() {
    const r = riding;
    if (!r) return;
    dip(() => {
      riding = null;
      lastSeat = null;
      r.end?.();
      player.teleport(r.exit.x, r.exit.y, r.exit.z, r.exit.yaw);
      player.update(0);
      onChange();
    });
  }

  function toggle() {
    if (riding) { alight(); return true; }
    const r = near();
    if (!r) return false;
    board(r);
    return true;
  }

  function update(dt: number) {
    if (fade) {
      fade.k += (fade.dir * Math.min(dt, 0.05)) / FADE;
      if (fade.dir === 1 && fade.k >= 1) {
        fade.k = 1;
        const then = fade.then;
        fade = { dir: -1, k: 1 };
        then?.();
      } else if (fade.dir === -1 && fade.k <= 0) {
        fade = null;
      }
      veil.style.opacity = fade ? String(fade.k) : '0';
      // the static test hook calls with dt 0: finish the dip at once
      if (dt === 0 && fade) { const then = fade.then; fade = null; veil.style.opacity = '0'; then?.(); }
    }
    if (!riding) return;
    const seat = riding.seat();
    if (!seat) {
      if (!fade) alight();
      if (!lastSeat) return;
    } else if (lastSeat && seat !== lastSeat && !fade) {
      // changing seats: dip while the camera jumps
      fade = { dir: -1, k: 1 };
    }
    const s = seat ?? lastSeat!;
    lastSeat = s;
    s.updateWorldMatrix(true, false);
    s.matrixWorld.decompose(pos, q, scl);
    e.set(player.pitch, player.yaw, 0);
    look.setFromEuler(e);
    camera.position.copy(pos);
    camera.quaternion.copy(q).multiply(look);
    // keep the player (minimap, info panel, level of detail) with the seat
    player.pos.set(pos.x, pos.y - EYE, pos.z);
  }

  return {
    get riding() { return riding; },
    near,
    board,
    toggle,
    update,
  };
}
