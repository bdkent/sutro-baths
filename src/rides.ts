import * as THREE from 'three';

// Rides the visitor can board.
//
// Each slide (src/models/tanks.ts) registers itself here when the world is
// built. The model keeps driving its own bathers; a ride only adds the
// visitor's place on it, a way to bring it to the start of a trip, and a way to
// tell when the trip is over. src/rideview.ts does the rest: boarding, the camera
// in the seat, getting off.

/** A spot in world space, with the heading to face (0 looks north, -z). */
export interface Spot { x: number; y: number; z: number; yaw: number }

export interface Ride {
  id: string;
  name: string;
  /** One line about the ride, shown while riding. */
  note: string;
  /** Where the visitor can board: within r ft across and 6 ft up or down of each spot. */
  board: { x: number; y: number; z: number; r: number }[];
  /** Where to stand to board, for the Go To menu. */
  stand: Spot;
  /** Where the visitor steps off. */
  exit: Spot;
  /** Brings the vehicle to the start of a trip (done behind a short fade). */
  begin(): void;
  /**
   * The rider's eye this frame: an object riding with the vehicle whose world
   * matrix places the eye, looking down its -z. Null once the trip is over.
   */
  seat(): THREE.Object3D | null;
  /** The visitor left before the end. */
  end?(): void;
}

export const RIDES: Ride[] = [];

export function registerRide(r: Ride) {
  const i = RIDES.findIndex((o) => o.id === r.id);
  if (i >= 0) RIDES[i] = r;
  else RIDES.push(r);
}

/** An empty object to mark the rider's eye on a vehicle: at (x, y, z) in the vehicle's frame, looking along heading ry. */
export function eye(parent: THREE.Object3D, x: number, y: number, z: number, ry = 0) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  o.rotation.y = ry;
  o.userData.dynamic = true;
  parent.add(o);
  return o;
}
