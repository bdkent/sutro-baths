// The Sutro Baths as data: every dimension the model is built from, with where
// it comes from and how far to trust it.
//
// Units are feet. x runs east from the inner face of the west (sea) wall, z runs
// south from the south wall, so the building fills x 0..253.75, z -351.75..0 and a
// blueprint reading "E 80, S 115" is simply x = 80, z = -115. y is height above
// high water, the datum the architects used.
//
// Most plan positions were read off the pre-1937 floor plan and sections in the
// San Francisco Public Library's Sutro Baths blueprints (BP-49), as photographed
// for the Cliff House Project. Written dimensions are exact; positions scaled off
// the drawings are good to about 2 ft. See docs/research.md.

export type Confidence = 'measured' | 'described' | 'guess';

/** The season the model shows. */
export const YEAR = 1896;

/** The main hall. */
export const HALL = {
  w: 253.75, // 253'-9" between the outer walls
  /** 351'-9". The published 499 1/2 ft must take in the entrance and the boiler house too. */
  d: 14 * 25.125,
  bays: 14, // 25'-1 1/2" centres, counted on the main floor plan and in four photographs
  /** Column lines, east from the west wall: 77'-10 1/2", 156'-0 1/2", 234'-6". */
  cols: [77.875, 156.04, 234.5],
};
export const BAY = HALL.d / HALL.bays;
/** z of the n-th column line, counted north from the south wall. */
export const bayZ = (n: number) => -n * BAY;

/** Floor levels above high water, all written on the sections unless noted. */
export const LEVEL = {
  platform: 5, // "Elev 5'0"": bathers' walks round the tanks
  promenade: 13.5, // "Elev 13'6"": the spectators' promenade
  stand: 22, // "Elev 22'0"": foot of the seats, dressing-room floor
  suits: 48, // "Suit Counter Level Elev 48'1"", also the head of the Grand Staircase
  museum: 74, // scaled from the long section, about 74
  street: 92.5, // Point Lobos Avenue at the entrance, scaled from the long section
};

/** Roofs: springing and crown of each barrel vault. Crowns scaled from the elevations. */
export const ROOF = {
  low: { spring: 48, crown: 66 }, // the two western halls
  high: { spring: 72, crown: 90 }, // the eastern hall, over the seats and the museum
  /** The three southern bays of the western halls stand higher, over the south seats. */
  raised: { spring: 64, crown: 82, bays: 3 },
  annex: 66, // parapet of the strip along the east side
};

/** Tanks. Depths are below the tank's own water. */
export interface Tank {
  id: string;
  name: string;
  /** Outline (x, z), counter-clockwise from the south-west. */
  outline: [number, number][];
  water: number;
  /** Depth (ft) at the shallow and deep ends, and where they are along z. */
  shallow: number;
  deep: number;
  note: string;
}

/** Water in the great tank: 4'-8" below the platform top (tank section, sheet 018). */
export const SEA_WATER = 0.35;
/** The five heated tanks: the photographs show their water, like the great tank's, well below the walks. */
export const WARM_WATER = 0.8;
/** Top of the low walls between the tanks; the walks cross over them on iron posts. */
export const RIM = 1.35;
/** The deck that covered the west half of tanks 2 and 3 by May Day 1896, with the band and a stage on it. */
export const DECK = { x0: 74, x1: 108, z0: -HALL.d + 122, z1: -HALL.d + 188 };

const small = (id: string, name: string, n0: number, n1: number, temp: string, extra = ''): Tank => ({
  id, name,
  outline: [[80, -HALL.d + n1], [149, -HALL.d + n1], [149, -HALL.d + n0], [80, -HALL.d + n0]],
  water: WARM_WATER, shallow: 2.2, deep: 6,
  note: `One of five heated salt-water tanks, each kept at a different temperature (${temp} here is our guess at the order; the five ran up to about 90 °F). 2 to 6 ft deep.${extra}`,
});

export const TANKS: Tank[] = [
  {
    id: 'great-tank', name: 'The Great Tank',
    outline: [[3.5, -76], [122, -76], [150, -104], [150, -108.5], [157.5, -108.5], [157.5, -120.5], [150, -120.5], [150, -HALL.d + 188], [74, -HALL.d + 188], [74, -HALL.d + 14.5], [3.5, -HALL.d + 14.5]],
    water: SEA_WATER, shallow: 3.5, deep: 9,
    note: 'The L-shaped tank of unheated sea water, the largest of the seven pools, 3 1/2 to 9 ft deep. The tide filled it: waves broke into a catch basin on the shore and ran in by gravity in about an hour.',
  },
  small('tank-2', 'Tank 2', 157, 183, 'the warmest', ' A deck covered its west half by May Day 1896.'),
  small('tank-3', 'Tank 3', 127, 153, 'warm', ' A deck covered its west half by May Day 1896.'),
  small('tank-4', 'Tank 4', 97, 122, 'tepid'),
  small('tank-5', 'Tank 5', 66, 92, 'cool'),
  small('tank-6', 'Tank 6', 17, 63, 'the coolest'),
];
export const GREAT = TANKS[0];

/** The oval fresh-water plunge under the stair hall: 35'-7" x 23'-6". */
export const PLUNGE = { x: 181, z: -115, rx: 17.8, rz: 11.75, water: 4, depth: 4.5 };

/** The Grand Staircase, on an east-west axis 115 ft north of the south wall. */
export const STAIR = {
  z: -115,
  shaft: 36, // clear width between the inner fronts
  width: 11.4, // of the steps, between planted terraces
  /** Flights from the head (x, y) down west to the foot landing. */
  flights: [
    { x0: 265, x1: 253, y0: 48, y1: 41.5 },
    { x0: 247, x1: 234, y0: 41.5, y1: 35 },
    { x0: 228, x1: 215, y0: 35, y1: 28.5 },
    { x0: 210, x1: 196, y0: 28.5, y1: 22 },
  ],
  foot: { x0: 187, x1: 196 },
  /** The blocks of rooms either side of the shaft. */
  block: { x0: 196, x1: 253.75, d: 13 },
};

/**
 * The glass-roofed pavilion at the head of the stairs, projecting east of the main
 * building. Heights measured off W. C. Billington's 1896 view from the hill and
 * the 1896 view from the north: one hipped glass roof with rounded sides over the
 * whole block, and a pair of domed cupolas on its flat ridge.
 */
export const PAVILION = { x0: 253.75, x1: 292, half: 45, eaves: 83, ridge: 108, cupolas: 14 };

/** The museum gallery over the eastern hall: 175'-2" from the south wall. */
export const MUSEUM = { x0: 156.04, x1: 234.5, z0: -175.2, z1: 0 };

/**
 * The museum was a long gabled loft standing on the haunches of the eastern vault:
 * walls on these two lines with a band of windows under the eaves, a low-pitched
 * roof, and two gabled bays looking west over the tanks' roofs. Heights measured
 * off the two 1896 photographs of the outside. Two covered bridges run east to
 * the stair towers, 36 to 44 ft either side of the staircase's axis.
 */
export const GALLERY = {
  x0: 165.3, x1: 225.4, eaves: 90, ridge: 101,
  bays: [-160, -126] as const, // centres of the two western bays
  bridges: [[-79, -71], [-159, -151]] as [number, number][],
};

/**
 * Entrance from Point Lobos Avenue, on the centre line of the eastern hall. `w` is
 * the public way inside, from the plan; `cross` is the cross-gabled building round
 * the vestibule and `block` the tall square one round the stair hall, both
 * measured off the 1896 photographs.
 */
export const ENTRANCE = { x: 195.3, w: 38, vestibule: 41, hall: 43, portico: 14, cross: { x0: 160, x1: 246 }, block: { half: 26.5, top: 121 } };

/**
 * The seats and the promenade follow one line: along the south side facing
 * north, round the south-east corner (inner radius 36 ft), then up the east side
 * facing west. Offsets are measured away from the water.
 */
export const STAND = {
  south: { x0: 45, x1: 136, z: -60, depth: 38.5, prom0: -12, prom1: -1 },
  corner: { x: 136, z: -96, r: 36, a1: (70 * Math.PI) / 180 },
  east: { x: 172, z0: -146, z1: -HALL.d + 5.5, depth: 45, prom0: -18, prom1: -5 },
  rows: [5, 8] as const, // rows below and above the cross aisle
};

/** The restaurant balconies in the south-west corner. */
export const RESTAURANT = { x1: 45, z0: -50, levels: [13.5, 24.5, 35.5], round: 14 };

/** The arched recess in the house front at the north end, where the orchestrion stood. Measured off three photographs. */
export const NICHE = { x: 137.4, w: 15.5, sill: 17.8, top: 31.2 };

/** The boiler and laundry house against the north wall. */
export const POWERHOUSE = {
  x0: 97, x1: 138, z0: -HALL.d - 35, z1: -HALL.d, base: 8, eaves: 32, top: 50,
  wing: { x1: 174, z0: -HALL.d - 20 },
  tower: { x: 157, z: -HALL.d - 10, half: 6.5, eaves: 68, apex: 81 },
  stack: { x: 115, z: -HALL.d - 23, top: 96 },
};
/** The settling pond filled the corner between the hall, the boiler house and a curved sea wall. */
export const SETTLING = { x: 44, z: -HALL.d - 14, rx: 53, rz: 50, water: 6.5 };

/**
 * The depot of Sutro's electric line. Its front starts at the entrance's corner
 * (x, z) and follows Point Lobos Avenue, which bears off to the north by `turn`: two
 * postcards taken from one spot on Sutro Heights, in 1900 without the depot and in
 * 1907 with it, fix the line. Lengths run along the front; `step` is the step in it.
 */
export const DEPOT = { x: 221.8, z: 82.6, turn: 0.46, len: 236, depth: 38, step: 130, h: 24 };
/** From along the depot's front (u) and out toward the road (v) to x, z. */
export const depotAt = (u: number, v: number): [number, number] => {
  const c = Math.cos(DEPOT.turn), s = Math.sin(DEPOT.turn);
  return [DEPOT.x + u * c + v * s, DEPOT.z - u * s + v * c];
};

/**
 * The second Cliff House (1896-1907), out on its rock south of the Baths. x, z is
 * the middle of its tower and w, d the long and short sides of its base. The 1907
 * postcard from the north gives the bearing and the turn off the Baths' axis; Carl
 * Garte's plan of 1890, which has a scale, gives the distance. `base` is the road.
 */
export const CLIFF_HOUSE = { x: -23, z: 232, w: 160, d: 76, base: 72, turn: 0.21 };

/** Named places, for the map, the info box and the photographs. */
export interface Block {
  id: string;
  name: string;
  x: number; z: number; w: number; d: number;
  /** Floor level(s) it is met on; the info box only shows it near this height. */
  y0: number; y1: number;
  color: string;
  confidence: Confidence;
  note: string;
}

const box = (id: string, name: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, confidence: Confidence, note: string): Block =>
  ({ id, name, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y0, y1, color, confidence, note });

export const BLOCKS: Block[] = [
  box('great-tank', 'The Great Tank', 3.5, 150, -HALL.d + 188, -72, -10, 16, '#4f8c8f', 'measured', GREAT.note),
  ...TANKS.slice(1).map((t): Block => {
    const xs = t.outline.map((p) => p[0]), zs = t.outline.map((p) => p[1]);
    return box(t.id, t.name, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), -4, 10, '#6fa5a0', 'measured', t.note);
  }),
  box('slides', 'The Toboggan Slides', 70, 102, -326, -262, -4, 30, '#c98a4a', 'described',
    'Seven wooden slides shot bathers into the tanks, with some thirty swinging rings, trapezes and spring-boards about them. Six are placed from the photographs of 1894, 1896 and 1897: a line of them beside the heated tanks, one from the north gallery, and two off the promenade. Stand at a ladder and press R to go down.'),
  box('plunge', 'The Fresh-Water Plunge', PLUNGE.x - PLUNGE.rx - 4, PLUNGE.x + PLUNGE.rx + 4, PLUNGE.z - PLUNGE.rz - 5, PLUNGE.z + PLUNGE.rz + 5, 0, 12, '#7fb0b8', 'measured',
    'The seventh pool: an oval tank of cold fresh water under the Grand Staircase, 35 ft 7 in by 23 ft 6 in on the plan.'),
  box('stairs', 'The Grand Staircase', 187, 286, -133, -97, 14, 60, '#8fae7a', 'measured',
    'Four broad flights down from the glass-domed pavilion to the promenade, 26 ft in all, between terraces planted with palms and ferns. Seven visitors in ten came to look rather than to swim, and this was their way in.'),
  box('promenade', 'The Promenade', 154, 172, -HALL.d + 5, -146, 11, 20, '#cdb98f', 'measured',
    'Spectators strolled 13 1/2 ft above high water, over the bathers\' dressing rooms, with the tanks on one side and the seats on the other.'),
  box('seats', 'The Amphitheatre Seats', 172, 217, -HALL.d + 5, -146, 20.5, 50, '#b79d76', 'measured',
    'Thirteen tiers of benches along the east side and round the south end, the lower five and the upper eight divided by a cross aisle. The published figure is 3,700 seats here and as many again on the promenade.'),
  box('south-seats', 'The South Seats', 45, 172, -60, 0, 20.5, 50, '#b79d76', 'measured',
    'The tiers carry on round the south end, facing up the whole length of the Great Tank.'),
  box('restaurant', 'The Restaurant', 0, 45, -50, 0, 12, 48, '#c7a27a', 'described',
    'Three levels of dining balconies in the south-west corner, over the sea. The restaurants could seat 1,000 at a time.'),
  box('suits', 'The Suit Counter Level', 217, 253.75, -HALL.d + 5, -146, 46, 56, '#a99b80', 'measured',
    'Bathers hired a black wool suit and a towel here and went down to one of 517 private dressing rooms. A laundry could turn round 20,000 suits and 40,000 towels a day.'),
  box('museum', 'The Museum', 156, 234.5, -175.2, 0, 71, 100, '#b0885a', 'measured',
    'Adolph Sutro\'s collections filled the gallery over the seats: Egyptian mummies, stuffed birds and beasts, coins, shells, paintings, and show cases bought from the 1894 Midwinter Fair.'),
  box('entrance', 'The Entrance', 174, 217, 0, 100, 71, 105, '#d9cfae', 'measured',
    'A small Greek temple on Point Lobos Avenue. Visitors paid here and walked down, first to the museum, then to the Grand Staircase: the whole of the Baths lay below the road.'),
  box('orchestrion', 'The Orchestrion and Bandstand Wall', 101, 155, -HALL.d, -HALL.d + 12, 12, 46, '#9c8a68', 'described',
    'The north wall of the hall is the front of the boiler and laundry house, dressed up as a shingled house with an arched niche. A great mechanical orchestrion stood in the niche and played over the water.'),
  box('powerhouse', 'The Boiler and Laundry House', POWERHOUSE.x0, POWERHOUSE.wing.x1, POWERHOUSE.z0, POWERHOUSE.z1, -2, 60, '#a86b52', 'described',
    'Boilers here warmed the five heated tanks; the laundry above washed the suits. Size and shape are measured off an 1896 photograph. A brick chimney and a white annex joined it later; both are in the postcard of 1907 but not in the first photographs.'),
  box('settling', 'The Settling Pond', SETTLING.x - SETTLING.rx, POWERHOUSE.x0, SETTLING.z - SETTLING.rz, POWERHOUSE.z1, -2, 30, '#7c9a94', 'described',
    'Sea water from the catch basin stood here, against the north wall of the hall, to drop its sand before it ran on into the tanks.'),
  box('depot', 'The Streetcar Depot', 256, 434, -54, 82, 88, 122, '#d8c48f', 'described',
    'The station of Sutro\'s own electric line, which opened in 1896 and brought visitors from the city for a nickel. The long front with its painted frieze follows a 1907 postcard; it was not yet up when the first photographs of the Baths were taken.'),
  box('cliff-house', 'The Cliff House', CLIFF_HOUSE.x - 87, CLIFF_HOUSE.x + 84, CLIFF_HOUSE.z - 54, CLIFF_HOUSE.z + 54, 40, 200, '#e2d6bb', 'described',
    'Sutro\'s second Cliff House, the "Gingerbread Palace", opened in February 1896, a few weeks before the Baths. It came through the 1906 earthquake and burned in 1907.'),
];

export const block = (id: string) => BLOCKS.find((b) => b.id === id)!;

/** Places to jump to with the number keys. yaw 0 looks north (-z), PI/2 west, PI south, -PI/2 east. */
export const VIEWPOINTS: { name: string; x: number; y: number; z: number; yaw: number; pitch?: number }[] = [
  { name: 'Point Lobos Avenue entrance', x: 195.3, y: LEVEL.street, z: 132, yaw: 0 },
  { name: 'The museum gallery', x: 195.3, y: LEVEL.museum, z: -8, yaw: 0 },
  { name: 'Head of the Grand Staircase', x: 268, y: LEVEL.suits, z: -115, yaw: Math.PI / 2, pitch: -0.3 },
  { name: 'The promenade, looking down the tanks', x: 158, y: LEVEL.promenade, z: -152, yaw: 0.45, pitch: -0.05 },
  { name: 'Top of the seats', x: 220, y: LEVEL.suits, z: -240, yaw: 1.3, pitch: -0.25 },
  { name: 'South seats, up the Great Tank', x: 92, y: LEVEL.stand + 10, z: -44, yaw: 0.05, pitch: -0.12 },
  { name: 'At the water, by the slides', x: 77, y: LEVEL.platform, z: -262, yaw: -0.5, pitch: 0.1 },
  { name: 'Before the orchestrion', x: 126, y: LEVEL.platform, z: -257.2, yaw: 0, pitch: 0.16 },
  { name: 'The bluff, over the Baths and the sea', x: 70, y: 92, z: 92, yaw: 0.25, pitch: -0.18 },
];
