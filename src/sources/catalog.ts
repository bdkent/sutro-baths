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

export const SOURCES: SourceImage[] = [];
