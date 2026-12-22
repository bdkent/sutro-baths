import { groundAt } from './models/terrain';
import type { Spot } from './rides';
import { LEVEL, PLUNGE, STAIR } from './siteplan';

// The Go To menu's places besides the viewpoints and the slides, in the order a
// visitor of 1896 met them: from the road, through the museum, down the stairs,
// round the spectators' levels, then down among the bathers, and outdoors.

export interface Place extends Spot { name: string; pitch?: number }

const N = 0, W = Math.PI / 2, S = Math.PI, E = -Math.PI / 2;

/** On the dry side: museum, stairs, promenade, seats, restaurant. */
export const SPECTATORS: Place[] = [
  { name: 'The mummies', x: 177.4, y: LEVEL.museum, z: -19, yaw: W - 0.35, pitch: -0.02 },
  { name: 'Ben Butler the sea lion', x: 176, y: LEVEL.museum, z: -133, yaw: N, pitch: -0.05 },
  { name: 'Birds and beasts', x: 203, y: LEVEL.museum, z: -44, yaw: E, pitch: 0 },
  { name: 'Foot of the Grand Staircase', x: 190.5, y: LEVEL.stand, z: STAIR.z, yaw: E, pitch: 0.2 },
  { name: 'The suit counter', x: 226, y: LEVEL.suits, z: -172, yaw: N, pitch: 0 },
  { name: 'North end of the promenade', x: 158, y: LEVEL.promenade, z: -336, yaw: S + 0.35, pitch: -0.03 },
  { name: 'The cross aisle of the seats', x: 192, y: LEVEL.stand + 10, z: -240, yaw: W, pitch: -0.12 },
  { name: 'The restaurant balcony', x: 24, y: 24.5, z: -44, yaw: N, pitch: -0.12 },
];

/** Among the bathers, at the level of the tanks. */
export const BATHERS: Place[] = [
  { name: 'The fresh-water plunge', x: 163, y: LEVEL.platform, z: PLUNGE.z, yaw: E, pitch: -0.05 },
  { name: 'South-west corner of the Great Tank', x: 1.9, y: LEVEL.platform, z: -74, yaw: -0.5, pitch: 0.02 },
  { name: 'Between the warm tanks', x: 122, y: LEVEL.platform, z: -227.2, yaw: N, pitch: 0.02 },
  { name: 'In the water, under the rings', x: 46, y: -4.4, z: -196, yaw: N, pitch: 0.12 },
];

/** Outdoors; the ground gives the height. */
export const OUTDOORS: Place[] = ([
  { name: 'The beach below the Baths', x: -62, z: 2, yaw: N + 0.25, pitch: 0.1 },
  { name: 'The boiler house and the settling pond', x: -22, z: -398, yaw: S + 0.95, pitch: 0.12 },
  { name: 'The road to the Cliff House', x: -18, z: 196, yaw: S - 0.54, pitch: 0.16 },
  { name: 'Sutro Heights parapet', x: 128, z: 262, yaw: N + 0.1, pitch: -0.24 },
] as Omit<Place, 'y'>[]).map((p): Place => ({ ...p, y: groundAt(p.x, p.z) }));
OUTDOORS.splice(1, 0, { name: 'The seawall', x: -48, y: 9.5, z: -322, yaw: S - 0.5, pitch: 0.14 });
