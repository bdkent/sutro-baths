// The real images behind the model: period photographs, stereographs and prints
// found during the research, each with its source and rights, so visitors can
// compare the reconstruction with the real thing.
//
// To add an image:
//   1. Use only images that are public domain or carry "no known restrictions"
//      (US works published before 1931 are public domain in the United States).
//   2. Shrink it into src/sources/img/<id>.jpg with tools/prepare_source_image.py.
//   3. Add an entry below. `near` ties it to BLOCKS ids in src/siteplan.ts (or to
//      'hall' and 'outside'); `from` is where the camera stood, as best we can
//      tell, for "Stand where it was taken". Leave `from` out if unknown.
//      Check a spot against its photo with tools/photo-spots.cjs.
// The viewer (src/sources/viewer.ts) picks entries up automatically.

export type SourceKind = 'photograph' | 'stereograph' | 'print' | 'postcard' | 'map' | 'drawing';

export interface SourceImage {
  /** File name in src/sources/img/ without .jpg; also the stable id. */
  id: string;
  /** Title as the archive catalogues it. Square brackets mean the archive supplied the title. */
  title: string;
  date: string;
  creator: string;
  kind: SourceKind;
  /** Holding institution and collection. */
  collection: string;
  /** Archive identifier (reproduction number, accession number, item id). */
  ref: string;
  /** Catalogue page for the item. */
  url: string;
  rights: string;
  /** False when the rights statement still needs checking against the archive record. */
  rightsConfirmed?: boolean;
  /** What to look at, and how the model uses it. */
  note: string;
  /** What the picture shows: BLOCKS ids or 'hall' | 'outside'. */
  near: string[];
  /** Approximate camera position (feet, model coordinates) and heading; y is the floor height. */
  from?: { x: number; y: number; z: number; yaw: number; pitch?: number; fov?: number };
  /** Which part of the gallery it is shown in. */
  topic: 'hall' | 'museum' | 'outside' | 'documents';
}

const COMMONS = 'https://commons.wikimedia.org/wiki/File:';
const PD = 'Public domain (published or made before 1931; marked public domain on Wikimedia Commons).';
const NYPL_STEREO = 'New York Public Library, Robert N. Dennis Collection of Stereoscopic Views';
const NYPL_PC = 'New York Public Library, Detroit Publishing Company Postcards';
const CASE = 'Print on display in San Francisco, photographed by Daderot in June 2014';
const CASE_PD = 'Public domain: first published in the United States before 1923, and the photographer has given up all rights to the copy (Wikimedia Commons).';
const HOLMES = 'Eugenia Kellogg Holmes, Adolph Sutro (San Francisco, 1895); Internet Archive Book Images';

// Camera spots: where a picture shows enough of the building to measure, the spot was
// solved from it (see docs/research.md); the views of the beach are by eye.

export const SOURCES: SourceImage[] = [
  // --- In the great hall ------------------------------------------------------------
  {
    id: 'convention-1894', title: '106. Sutro Baths, interior looking north', date: 'June 8, 1894', creator: 'Unknown', kind: 'photograph',
    collection: 'Wikimedia Commons', ref: 'No. 106', url: COMMONS + 'Sutrobaths-1894-lookingnorth.jpg', rights: PD,
    note: 'Adolph Sutro shows the unfinished Baths to ladies of the National Medical Convention, almost two years before they opened. There is no deck over the small tanks yet. The slides, the walks and the shingled house at the far end are already as the model has them.',
    near: ['great-tank', 'tank-2', 'slides'], from: { x: 110.5, y: 22.3, z: -57.6, yaw: -0.061, pitch: -0.117, fov: 36.4 }, topic: 'hall',
  },
  {
    id: 'party-on-the-walk', title: '[A party on the first walk]', date: 'about 1894-1896', creator: 'Unknown', kind: 'photograph',
    collection: CASE, ref: 'DSC03479', url: COMMONS + 'Interior_-_Sutro_Baths_-_DSC03479.JPG', rights: CASE_PD,
    note: 'Some forty visitors in winter coats line the walk between the Great Tank and tank 2. It is the clearest view of the three slides beside the heated tanks and of the big one on the right. The date is ours: the deck that hides this walk by May Day 1896 is not there yet.',
    near: ['tank-2', 'tank-3', 'slides', 'promenade'], from: { x: 108.3, y: 21.6, z: -61.1, yaw: -0.101, pitch: -0.055, fov: 40.1 }, topic: 'hall',
  },
  {
    id: 'may-day-1896', title: '139. Sutro Baths interior, looking northeast', date: 'May 1, 1896', creator: 'Unknown', kind: 'photograph',
    collection: 'Wikimedia Commons, from the Cliff House Project', ref: 'No. 139', url: COMMONS + 'Sutro_Baths_Interior,_looking_northeast,_May_1,_1896.png', rights: PD,
    note: 'May Day in the first season, and every seat taken. The model is set in this summer. Iron columns stand in the Great Tank on stepped footings, the broad steps lead up from the water, and the deck with its double stair covers half of the first two small tanks.',
    near: ['great-tank', 'seats', 'promenade'], from: { x: 49.8, y: 9.5, z: -73.4, yaw: -0.852, pitch: 0.006, fov: 36.8 }, topic: 'hall',
  },
  {
    id: 'may-day-1897', title: '142. Sutro Baths, looking south', date: 'May 1, 1897', creator: 'W. C. Billington', kind: 'photograph',
    collection: 'National Park Service, NPGallery', ref: '25f145e6-7b0b-4558-832b-b19cbb6fb1fc', url: COMMONS + 'Sutro_Baths,_looking_south,_San_Francisco,_CA,_1897_May_01_(25f145e6-7b0b-4558-832b-b19cbb6fb1fc).tif', rights: 'Public domain (National Park Service).',
    note: 'The other way: from the gallery at the north end over the small tanks to the crowded south seats. A line of bathers waits on the deck, and signs along the walks read "No diving from this railing". The deck, the rails and their signs follow this picture.',
    near: ['tank-6', 'tank-5', 'tank-4', 'south-seats', 'orchestrion'], from: { x: 115.6, y: 13.6, z: -345.6, yaw: 3.155, pitch: -0.066, fov: 30.7 }, topic: 'hall',
  },
  {
    id: 'waters-624', title: 'No. 624. Interior, Sutros Baths', date: '1890s', creator: 'Waters', kind: 'photograph',
    collection: 'Wikimedia Commons', ref: 'No. 624', url: COMMONS + 'Sutro_baths-_1890s_-_inside.jpg', rights: PD,
    note: 'From the south seats, over the hats of the people in front. More of the model was measured from this photograph than from any other: with the spacing of the columns known from the plan, it gives the length of the hall, the walks, the steps, the deck and the house front to within a foot or two.',
    near: ['great-tank', 'south-seats', 'promenade'], from: { x: 129.0, y: 29.4, z: -50.3, yaw: -0.068, pitch: -0.187, fov: 40.9 }, topic: 'hall',
  },
  {
    id: 'underwood-1898', title: 'In the Great Sutro Baths, San Francisco, California, U.S.A.', date: '1898', creator: 'Strohmeyer & Wyman; published by Underwood & Underwood', kind: 'stereograph',
    collection: NYPL_STEREO, ref: 'G89F405_044F', url: COMMONS + 'In_the_Great_Sutro_Baths,_San_Francisco,_California,_from_Robert_N._Dennis_collection_of_stereoscopic_views.jpg', rights: PD,
    note: 'Boys on a raft in the long arm of the Great Tank. The high dive stands against the north wall, with the sign that anyone using the dives, trapezes, spring-boards, slides and rings does so at his own risk. This is the left half of a stereo card.',
    near: ['great-tank'], from: { x: 40.8, y: 13.9, z: -73.4, yaw: -0.064, pitch: 0.058, fov: 39.5 }, topic: 'hall',
  },
  {
    id: 'photochrom-hall', title: 'Sutro Baths, San Francisco', date: 'about 1900', creator: 'Detroit Photographic Company', kind: 'print',
    collection: 'Beinecke Rare Book & Manuscript Library, Yale University', ref: '0117', url: COMMONS + 'Detroit_Photographic_Company_showing_Sutro_baths,_San_Francisco,_California_(0117).jpg', rights: PD,
    note: 'A photograph printed in colour from stones tinted by hand, so its greens and browns are a printer\'s guess and not evidence. By now the deck covers the first two small tanks from side to side.',
    near: ['great-tank', 'tank-2', 'tank-3'], from: { x: 18.6, y: 9.9, z: -86.0, yaw: -0.3, pitch: 0.013, fov: 37.0 }, topic: 'hall',
  },
  {
    id: 'tinted-lithograph', title: 'Interior of Sutro Baths', date: 'about 1900', creator: 'Unknown', kind: 'postcard',
    collection: 'Wikimedia Commons', ref: 'Sutro Baths interior, circa 1896', url: COMMONS + 'Sutro_Baths_interior,_circa_1896.jpg', rights: PD,
    note: 'The best-known picture of the Baths, printed over and over on cards and posters. Commons dates it about 1896, but the deck runs the full width here, which points to 1899 or later. The model takes its green ironwork and brick-red rails from it, for want of anything better.',
    near: ['great-tank', 'tank-2', 'slides', 'promenade'], from: { x: 105.5, y: 24.2, z: -60.2, yaw: 0.003, pitch: -0.105, fov: 37.4 }, topic: 'hall',
  },
  {
    id: 'postcard-153', title: '153. Sutro Baths, San Francisco, Cal.', date: 'about 1900-1910', creator: 'Unknown', kind: 'postcard',
    collection: 'Wikimedia Commons', ref: 'No. 153', url: COMMONS + 'Sutro_Baths,_circa_1900.jpg', rights: PD,
    note: 'Bathers in rented black wool crowd the deck and the footings of the columns. One man is let go from the rings. The rented suits, the raft with its little slide and the lamps on long rods are modeled from views like this one.',
    near: ['great-tank', 'tank-2', 'tank-3'], from: { x: 53.2, y: 11.8, z: -74.2, yaw: -0.251, pitch: -0.057, fov: 32.1 }, topic: 'hall',
  },
  {
    id: 'webster-slide', title: '3077. Sutro Baths, Golden Gate Park, San Francisco', date: 'about 1900', creator: 'Webster & Albee, Rochester, N.Y.', kind: 'stereograph',
    collection: NYPL_STEREO, ref: 'G89F405_051F', url: COMMONS + 'Sutro_Baths,_Golden_Gate_(City%3F),_San_Francisco,_from_Robert_N._Dennis_collection_of_stereoscopic_views.jpg', rights: PD,
    note: 'Taken from the seats, across tank 5 to the sea wall: slide number 6, with a bather on his way down. Behind it a sign offers free swimming lessons and lets school children in free on Saturdays. You can go down this slide: stand at its ladder and press R.',
    near: ['slides', 'tank-5', 'tank-6'], from: { x: 168.4, y: 20.2, z: -285.6, yaw: 1.701, pitch: -0.246, fov: 35.3 }, topic: 'hall',
  },
  {
    id: 'sterro-624', title: '624. Sutro Baths, San Francisco, Cal.', date: 'about 1900-1910', creator: 'Sterro-Photo Co., Dolgeville, N.Y.', kind: 'stereograph',
    collection: NYPL_STEREO, ref: 'G89F405_042F', url: COMMONS + 'Sutro_Baths,_San_Francisco,_Cal,_from_Robert_N._Dennis_collection_of_stereoscopic_views.jpg', rights: PD,
    note: 'The sea side of the hall: a wall of windows over the Pacific, broken by one boarded bay with its signs, and the high dive at the north end.',
    near: ['great-tank'], from: { x: 37, y: 13.5, z: -68, yaw: 0.064, pitch: 0.008, fov: 29.3 }, topic: 'hall',
  },
  {
    id: 'views-stand', title: '[The stand selling views]', date: 'about 1900', creator: 'Unknown', kind: 'photograph',
    collection: CASE, ref: 'DSC03484', url: COMMONS + 'Interior_-_Sutro_Baths_-_DSC03484.JPG', rights: CASE_PD,
    note: 'A man waits for customers at a stand of photographs, on an upper floor among tubs of dracaenas and palms, with a "No smoking" sign on the rail. It looks north along the valley between two of the vaults. We think it is at the south end of the hall, above the seats, but could not place it exactly.',
    near: ['south-seats', 'suits'], topic: 'museum',
  },
  {
    id: 'views-stand-tinted', title: '[The stand selling views, tinted]', date: 'about 1900-1910', creator: 'Unknown', kind: 'postcard',
    collection: CASE, ref: 'DSC03480', url: COMMONS + 'Interior_-_Sutro_Baths_-_DSC03480.JPG', rights: CASE_PD,
    note: 'The same corner as a coloured card. The white pedestal on the right is one of the pieces of sculpture that stood about the upper floors. The pale streak is a reflection in the glass of the display case.',
    near: ['south-seats', 'suits'], topic: 'museum',
  },
  {
    id: 'ceramic-muse', title: 'Ceramic muse, one of five', date: 'early 1890s', creator: 'Made in Italy; photograph by Daderot, June 2014', kind: 'photograph',
    collection: 'On display in the Cliff House, San Francisco, in 2014', ref: 'DSC03495', url: COMMONS + 'Ceramic_Muse_2_of_5,_made_in_Italy,_early_1890s_-_Sutro_Baths_-_San_Francisco,_CA_-_DSC03495.JPG', rights: 'Public domain (artwork of the 1890s; the photographer has given up all rights).',
    note: 'One of the few things from inside the Baths that survive: a glazed dancing figure ordered for the building, now set in later yellow tile. We found no record of where the five hung, so they are not in the model.',
    near: ['stairs', 'museum'], topic: 'museum',
  },

  // --- From outside -------------------------------------------------------------------
  {
    id: 'north-side', title: '[Sutro Baths from the north]', date: '1895', creator: 'Unknown', kind: 'photograph',
    collection: 'Wikimedia Commons', ref: 'Sutrobaths-outside1890s-lookingsouth', url: COMMONS + 'Sutrobaths-outside1890s-lookingsouth.jpg', rights: PD,
    note: 'The Baths just finished, with builders\' lumber still lying along the sea wall. The roofs, the boiler house with its turret, the museum\'s two gables and the entrance block were all measured from here. There is no Cliff House on the point: the first had burned at Christmas 1894 and the second was yet to be built.',
    near: ['powerhouse', 'settling'], from: { x: -7.2, y: 75.5, z: -541, yaw: 3.606, pitch: -0.063, fov: 47.3 }, topic: 'outside',
  },
  {
    id: 'hill-1896', title: 'Sutro Baths looking west', date: 'about 1896', creator: 'W. C. Billington', kind: 'postcard',
    collection: 'Wikimedia Commons', ref: 'Sutro Baths in San Francisco', url: COMMONS + 'Sutro_Baths_in_San_Francisco.jpg', rights: PD,
    note: 'The back of the Baths from the hill, with the glass pavilion over the Grand Staircase, its two cupolas and the half-round pond in the yard. The streetcar depot is not there yet; in the model it stands to the left of the pavilion.',
    near: ['stairs', 'suits'], from: { x: 692.2, y: 127.2, z: -205.9, yaw: 1.711, pitch: -0.101, fov: 27.5 }, topic: 'outside',
  },
  {
    id: 'from-the-heights', title: '304. Sutro Baths, San Francisco', date: '1900', creator: 'Detroit Photographic Company', kind: 'postcard',
    collection: NYPL_PC, ref: 'b12647398, image 62036', url: COMMONS + 'Sutro_Baths,_San_Francisco,_Calif_(NYPL_b12647398-62036).tiff', rights: PD,
    note: 'From the parapet of Sutro Heights: the little Greek temple on Point Lobos Avenue, the tall block of the stair hall, the long roof of the museum and the pavilion. Workmen are grading the road, and the round thing beside the entrance is a rockwork grotto. The railroad depot, which hides half of this in the model, is not built yet. The photograph itself may be a few years older than the card.',
    near: ['entrance', 'museum', 'stairs'], from: { x: 457, y: 157.5, z: 306, yaw: 0.621, pitch: -0.113, fov: 29.0 }, topic: 'outside',
  },
  {
    id: 'electric-cars', title: '8127. Sutro Baths: Electric Cars for Golden Gate Park and City', date: '1907', creator: 'Detroit Publishing Company (series number)', kind: 'postcard',
    collection: 'Ed Bierman, on Wikimedia Commons', ref: 'No. 8127', url: COMMONS + '8127_Sutro_Baths_-_Electric_Cars_for_Golden_Gate_Park_and_City,_1907.jpg', rights: PD,
    note: 'Almost the same spot some years later and a little higher up, with the streetcar depot built along the avenue. Passengers wait at its wide door under the painted frieze. Comparing this card with the one of 1900 showed that the avenue, and the depot with it, turns away from the line of the Baths.',
    near: ['depot', 'entrance'], from: { x: 457, y: 174.4, z: 298, yaw: 0.617, pitch: -0.138, fov: 27.1 }, topic: 'outside',
  },
  {
    id: 'north-postcard-1907', title: '30. Sutro Baths and Cliff House, San Francisco, California', date: '1907', creator: 'Unknown', kind: 'postcard',
    collection: 'Wikimedia Commons', ref: 'No. 30', url: COMMONS + 'Sutro_Baths_and_Cliff_House,_1907.jpg', rights: PD,
    note: 'From the north again, twelve years on: a brick chimney, a white annex beside the boiler house and the second Cliff House on its rock. The model shows 1896, so it has neither the chimney nor the annex.',
    near: ['powerhouse', 'settling', 'cliff-house'], from: { x: -12.4, y: 68.8, z: -550.7, yaw: 3.426, pitch: -0.096, fov: 44.1 }, topic: 'outside',
  },
  {
    id: 'north-after-1909', title: '[Sutro Baths and the third Cliff House]', date: 'after 1909', creator: 'Unknown', kind: 'postcard',
    collection: CASE, ref: 'DSC03482', url: COMMONS + 'Exterior_-_Sutro_Baths_-_DSC03482.JPG', rights: CASE_PD,
    note: 'Almost the same view after the second Cliff House burned in September 1907. The plain concrete one on the point opened in 1909 and is there today.',
    near: ['powerhouse', 'settling'], topic: 'outside',
  },
  {
    id: 'cliff-stereo', title: 'The famous Cliff House and Seal Rocks, from Sutro Heights', date: '1907', creator: 'H. C. White Co.', kind: 'stereograph',
    collection: NYPL_STEREO, ref: 'G89F405_053F', url: COMMONS + 'The_famous_Cliff_House_and_Seal_Rocks,_from_Sutro_Heights,_San_Francisco,_California,_from_Robert_N._Dennis_collection_of_stereoscopic_views.jpg', rights: PD,
    note: 'The second Cliff House in its last year, with every dormer and gable sharp. The model\'s turrets, shaped gables and arcaded tower follow this card and the view from the beach.',
    near: ['cliff-house'], from: { x: 176, y: 175, z: 511, yaw: 0.684, pitch: -0.205, fov: 34.8 }, topic: 'outside',
  },
  {
    id: 'cliff-from-heights', title: '8126. Cliff House from Sutro Heights, San Francisco, Cal.', date: 'about 1900-1907', creator: 'Detroit Publishing Company', kind: 'postcard',
    collection: NYPL_PC, ref: 'b12647398, image 67572', url: COMMONS + 'Cliff_House_from_Sutro_Heights,_San_Francisco,_Calif_(NYPL_b12647398-67572).tiff', rights: PD,
    note: 'Sutro set plaster casts of classical statues along the edge of his garden, which he opened to the public. The model has the parapet but not the statues.',
    near: ['cliff-house'], from: { x: 170, y: 177.6, z: 522.1, yaw: 0.646, pitch: -0.153, fov: 41.8 }, topic: 'outside',
  },
  {
    id: 'cliff-from-beach', title: 'San Francisco\'s Cliff House Restaurant and Seal Rocks', date: 'about 1900', creator: 'C. C. Pierce', kind: 'photograph',
    collection: 'University of Southern California Libraries and California Historical Society', ref: 'CHS-4756', url: COMMONS + "San_Francisco's_Cliff_House_Restaurant_and_Seal_Rocks,_ca.1900_(CHS-4756)_crop.jpg", rights: PD,
    note: 'Square on from the south, so widths and heights can be read straight off it. The model\'s Cliff House is drawn from this photograph.',
    near: ['cliff-house'], from: { x: -44, y: 4, z: 667, yaw: -0.03, pitch: 0.21, fov: 29.4 }, topic: 'outside',
  },
  {
    id: 'cliff-photochrom', title: 'The Cliff House, San Francisco, California', date: '1899', creator: 'Detroit Photographic Co.', kind: 'print',
    collection: 'Library of Congress, Prints & Photographs Division', ref: 'LCCN 2017658710', url: 'https://www.loc.gov/item/2017658710/', rights: 'No known restrictions on publication (Library of Congress). Public domain.',
    note: 'A paddler on Ocean Beach, with Seal Rocks and the hills of Marin behind. The colours were added in printing.',
    near: ['cliff-house'], from: { x: -195, y: 0.8, z: 1262, yaw: 0.006, pitch: 0, fov: 35 }, topic: 'outside',
  },
  {
    id: 'cliff-beach-1902', title: '57. The beach and Cliff House, San Francisco', date: '1902', creator: 'Unknown', kind: 'photograph',
    collection: 'Library of Congress, Prints & Photographs Division', ref: 'LCCN 2002723950', url: 'https://www.loc.gov/item/2002723950/', rights: 'No known restrictions on publication (Library of Congress). Public domain.',
    note: 'A fine Sunday on Ocean Beach. Crowds like this came out by streetcar for a nickel, and the Baths were a few minutes\' walk past the Cliff House.',
    near: ['cliff-house'], from: { x: -120, y: 10, z: 1343, yaw: -0.039, pitch: -0.074, fov: 34.1 }, topic: 'outside',
  },
  {
    id: 'harrison-1891', title: 'The President, Mrs. Harrison & party on the parapet of Sutro Heights', date: 'April 27, 1891', creator: 'A. J. McDonald', kind: 'photograph',
    collection: 'Digital Public Library of America', ref: '3b87c65e490772286905c95987c5de28', url: COMMONS + 'Photograph_of_Harrison_Party_at_Sutro_Heights_-_DPLA_-_3b87c65e490772286905c95987c5de28.jpg', rights: PD,
    note: 'President Benjamin Harrison visits Adolph Sutro\'s garden, five years before the Baths opened below it.',
    near: ['outside'], topic: 'outside',
  },
  {
    id: 'parapet-postcard', title: 'Parapet, Sutro Heights, San Francisco, Cal.', date: 'about 1900-1910', creator: 'Unknown', kind: 'postcard',
    collection: 'Newberry Library, Curt Teich Postcard Archives', ref: 'NBY 431679', url: COMMONS + 'San_Francisco_CA_-_Parapet,_Sutro_Heights_(NBY_431679).jpg', rights: PD,
    note: 'The parapet from below, with the lookout tower behind it and statues on the slope. Two of the views of the Baths in this collection were taken from up here.',
    near: ['outside'], topic: 'outside',
  },
  {
    id: 'heights-gate', title: '[The gate of Sutro Heights]', date: '1895', creator: 'Unknown', kind: 'photograph',
    collection: HOLMES, ref: 'adolphsutro00holm', url: COMMONS + 'Adolph_Sutro_(1895)_(14578389689).jpg', rights: 'No known copyright restrictions. Published 1895; public domain.',
    note: 'Two stone lions kept the gate of the garden above the Baths. From a book about Sutro published while he was mayor of San Francisco.',
    near: ['outside'], topic: 'outside',
  },
  {
    id: 'heights-garden', title: '[In the garden of Sutro Heights]', date: '1895', creator: 'Unknown', kind: 'photograph',
    collection: HOLMES, ref: 'adolphsutro00holm', url: COMMONS + 'Adolph_Sutro_(1895)_(14578391159).jpg', rights: 'No known copyright restrictions. Published 1895; public domain.',
    note: 'Flower beds, urns and dracaenas like the ones that stood in tubs inside the Baths.',
    near: ['outside'], topic: 'outside',
  },

  // --- Plans and documents ---------------------------------------------------------------
  {
    id: 'opening-1897', title: 'Mammoth opening of the swimming season at Sutro Baths', date: 'April 18, 1897', creator: 'Louis Roesch Co., printers', kind: 'print',
    collection: CASE, ref: 'DSC03477', url: COMMONS + 'Poster_-_Sutro_Baths_-_DSC03477.JPG', rights: CASE_PD,
    note: 'Open from 7 in the morning until 11 at night, ten cents for adults and five for children. Charles Cavill, billed as champion swimmer of the world, was to swim round Seal Rocks and perform his "Monte Christo act".',
    near: ['entrance'], topic: 'documents',
  },
  {
    id: 'dog-jack', title: 'Prof. M. H. Gay and his wonderful dog "Jack"', date: 'August 30, 1896', creator: 'Louis Roesch Co., printers', kind: 'print',
    collection: 'California Historical Society, San Francisco ephemera collection', ref: 'CHS2011.502', url: COMMONS + 'Broadside,_Prof._M.H._Gay_and_his_wonderful_dog_%E2%80%9CJack%E2%80%9D_at_the_Sutro_Baths.jpg', rights: 'No known copyright restrictions (California Historical Society). Printed 1896; public domain.',
    note: 'Sunday entertainment in the summer the model shows: Jack was "the highest diving dog in the world".',
    near: ['great-tank', 'entrance'], topic: 'documents',
  },
  {
    id: 'ticket-admit', title: 'Admission ticket', date: 'undated', creator: 'Sutro Baths', kind: 'print',
    collection: CASE, ref: 'DSC03486', url: COMMONS + 'Ticket_(Admit_One)_-_Sutro_Baths_-_DSC03486.JPG', rights: CASE_PD,
    note: 'The small print lets the Baths take a ticket back "without being required to assign any reason". In 1897 John Harris, a Black San Franciscan, paid to come in and was then kept out of the water. He sued under the state\'s new civil-rights law and won.',
    near: ['entrance'], topic: 'documents',
  },
  {
    id: 'ticket-suit', title: 'Tickets for a bathing suit and a dressing room, no. 2241', date: 'undated', creator: 'Sutro Baths', kind: 'print',
    collection: CASE, ref: 'DSC03488', url: COMMONS + 'Ticket_2241_-_Sutro_Baths_-_DSC03488.JPG', rights: CASE_PD,
    note: 'One half went to the suit counter and the other to the attendant at the dressing rooms. The suit counter is on the level above the seats.',
    near: ['suits'], topic: 'documents',
  },
  {
    id: 'heights-plan', title: 'Plan of Sutro Heights, Cliff House & Seal Rocks', date: '1890', creator: 'Carl Garte, Leipzig', kind: 'map',
    collection: 'Provided to Wikimedia Commons by John A. Martini, author of Sutro\'s Glass Palace', ref: '1890 Sutro Heights vicinity map', url: COMMONS + '1890_Sutro_Heights_vicinty_map.jpg', rights: PD,
    note: 'The site before the Baths: a sea wall, a round "aquarium" that the tide filled, and a swimming pond where the great hall went up. It has a scale, so the model\'s distances to the Cliff House and up to the Heights come from it. The house drawn here is the first one.',
    near: ['settling', 'cliff-house', 'outside'], topic: 'documents',
  },
];
