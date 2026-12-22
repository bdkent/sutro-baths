import { CLIFF_HOUSE, LEVEL, PLUNGE, RESTAURANT, SETTLING, STAIR } from './siteplan';
import { LIFT } from './models/stairhall';

// Things worth stopping at that are smaller than the places in BLOCKS. Walking
// up to one shows its text in the info box, saying where the account comes from
// and what in the model is our own guess. Sources are listed in docs/research.md.

export interface Note {
  title: string;
  text: string;
  source: string;
  x: number; y: number; z: number;
  /** Shown within this many feet, on the same level. */
  r: number;
}

const NPS = 'National Park Service, history of the Sutro Baths';
const CLIFF = 'National Park Service, Vestiges of the Cliff House';
const ROAD = 'National Park Service, Vestiges of Point Lobos Avenue; Physical History, part 4';
const MUSEUM = LEVEL.museum;

export const NOTES: Note[] = [
  {
    title: 'The Egyptian Mummies', x: 172, y: MUSEUM, z: -33, r: 13, source: NPS,
    text: "Egyptian mummies from Adolph Sutro's collection were among the most popular things in the Baths. This row, and how each case looks, is our guess.",
  },
  {
    title: 'Ben Butler', x: 176, y: MUSEUM, z: -142, r: 11, source: CLIFF,
    text: 'The "King of the Seals", a sea lion of 4,890 lb from the Seal Rocks outside, was named after the Civil War general. He died in 1895 after a fight with a rival, made the newspapers, and was stuffed and shown at the Baths. His place in the gallery is our guess.',
  },
  {
    title: 'Stuffed Birds and Beasts', x: 208, y: MUSEUM, z: -42, r: 14, source: NPS,
    text: 'Natural history filled much of the gallery, some of it in show cases bought when the Midwinter Fair in Golden Gate Park closed in 1894. The animals here stand in for a much larger collection.',
  },
  {
    title: 'Kiosks from the Midwinter Fair', x: 195, y: MUSEUM, z: -72, r: 10, source: NPS,
    text: 'Glazed kiosks from the 1894 fair in Golden Gate Park found a second use here as show cases. These shapes are our own.',
  },
  {
    title: 'The Fresh-Water Plunge', x: PLUNGE.x, y: LEVEL.platform, z: PLUNGE.z, r: 24, source: 'San Francisco Public Library blueprints, main floor plan',
    text: 'The one fresh-water pool of the seven, an oval 35 ft 7 in by 23 ft 6 in under the arches of the Grand Staircase. Most visitors looking down from the stairs never saw it.',
  },
  {
    title: 'The Elevator', x: LIFT.stops[0].x, y: LIFT.stops[0].y, z: LIFT.stops[0].z, r: 7, source: 'San Francisco Public Library blueprints, long section',
    text: 'Visitors could go down to the pools "either by elevator or down the grand staircase". Press <b>E</b> (or tap <b>Lift</b>) to ride it.',
  },
  {
    title: 'The Elevator', x: LIFT.stops[1].x, y: LIFT.stops[1].y, z: LIFT.stops[1].z, r: 7, source: 'San Francisco Public Library blueprints, long section',
    text: 'Visitors could go down to the pools "either by elevator or down the grand staircase". Press <b>E</b> (or tap <b>Lift</b>) to ride it.',
  },
  {
    title: 'Palms and Ferns', x: 232, y: 38, z: STAIR.z, r: 16, source: 'Photographs, 1896 and later',
    text: 'The broad stairway was lined with potted palms and planted terraces, under a glass roof that kept them warm the year round.',
  },
  {
    title: 'Dressing Rooms', x: 157, y: LEVEL.platform, z: -330, r: 12, source: 'San Francisco Public Library blueprints, dressing-room plans',
    text: 'Under the promenade and the seats were 517 private dressing rooms and club rooms for 1,110 more. Bathers came out through these doors, already in the hired black suits. The rooms are not modeled.',
  },
  {
    title: 'Dining over the Sea', x: 22, y: RESTAURANT.levels[0], z: -26, r: 26, source: NPS,
    text: 'Three balconies of tables look over the great tank on one side and the Pacific on the other. How each level was furnished is our guess.',
  },
  {
    title: 'How the Sea Got In', x: SETTLING.x - SETTLING.rx - 9, y: 8, z: SETTLING.z - 12, r: 26, source: NPS,
    text: 'Waves broke into a walled catch basin on the point, and the water ran through a tunnel 153 ft long to a settling pond and on to the tanks. At high tide the sea could fill all the pools in about an hour; at low water a pump took five.',
  },
  {
    title: 'The Cliff House', x: CLIFF_HOUSE.x + 60, y: CLIFF_HOUSE.base, z: CLIFF_HOUSE.z, r: 34, source: CLIFF,
    text: 'Eight storeys, four spires and an observation tower, opened on February 1, 1896, in place of the house that burned on Christmas Day 1894. It burned in its turn on September 7, 1907. Shops and dining rooms filled it; the inside is not modeled.',
  },
  {
    title: 'The Streetcar Depot', x: 300, y: LEVEL.street, z: 96, r: 44, source: ROAD,
    text: "A Southern Pacific company bought the steam line to the beach in 1893 and raised its fare from five cents to ten, so Sutro built an electric line of his own. Its depot stood beside the Baths from 1896 until it burned in 1949.",
  },
];

/** The note to show at this spot, if any: the nearest one in reach on this level. */
export function noteNear(x: number, y: number, z: number): Note | null {
  let best: Note | null = null, bd = 1;
  for (const n of NOTES) {
    if (Math.abs(n.y - y) > 6) continue;
    const d = Math.hypot(n.x - x, n.z - z) / n.r;
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
