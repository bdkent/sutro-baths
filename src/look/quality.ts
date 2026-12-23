// Graphics quality. Four levels, chosen in the HUD's Graphics menu and
// remembered in this browser (localStorage), or forced with ?quality=...:
//
//   low     phones and small tablets: smaller shadow map, cheaper tank
//           reflection, fewer people, half-resolution bloom, no AO.
//   medium  the default on computers: fast on a laptop.
//   high    sharper shadows, finer AO, a crisper mirror in the tank, more people,
//           full detail kept further out.
//   ultra   for strong desktop GPUs: renders above the screen's resolution
//           (supersampling), the sharpest shadows over a wider area, the most people.
//
// "Auto" (no saved choice) picks low or medium. On auto levels the adaptive
// resolution may also switch AO off when frames run slow; on high and ultra,
// which someone chose on purpose, it only lowers resolution, never below 1x.

export type Level = 'low' | 'medium' | 'high' | 'ultra';
/** Older two-way switch some modules still read: 'low' only for the phone level. */
export type Tier = 'low' | 'high';

export const LEVELS: Level[] = ['low', 'medium', 'high', 'ultra'];
const KEY = 'sutro.quality';

export interface Quality {
  level: Level;
  tier: Tier;
  /** Picked automatically rather than chosen. */
  auto: boolean;
  pixelRatio: number;
  shadowMapSize: number;
  /** Half-width of the sun's broad shadow box around the player, in feet. */
  shadowRadius: number;
  /** The same for the sharp one just ahead of the player. */
  shadowNear: number;
  /** Tank reflection resolution as a fraction of the screen's CSS pixels. */
  reflectionScale: number;
  /** Most reflection texels per CSS pixel, whatever the screen. */
  reflectionMaxRatio: number;
  reflectionMsaa: number;
  /** Render the tank reflection every Nth frame. */
  reflectionEvery: number;
  textureSize: number;
  anisotropy: number;
  crowd: number;
  msaa: number;
  bloomScale: number;
  peopleCastShadows: boolean;
  /** Screen-space ambient occlusion, its sample count and largest buffer (pixels). */
  ao: boolean;
  aoSamples: number;
  aoPixels: number;
  /** Multiplies the distances at which buildings and people switch to coarser copies. */
  detailDistance: number;
}

/** The saved choice, or null for auto. */
export function savedLevel(): Level | null {
  try {
    const v = localStorage.getItem(KEY);
    return LEVELS.includes(v as Level) ? (v as Level) : null;
  } catch {
    return null;
  }
}

/** Save a choice (null for auto); false if this browser won't store it. The page reloads to apply it. */
export function saveLevel(level: Level | null): boolean {
  try {
    if (level) localStorage.setItem(KEY, level);
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

export function detectQuality(): Quality {
  const params = new URLSearchParams(location.search);
  const forced = params.get('quality');
  const touch = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820;
  const cores = navigator.hardwareConcurrency || 4;
  const chosen = LEVELS.includes(forced as Level) ? (forced as Level) : savedLevel();
  const level: Level = chosen ?? ((touch && small) || cores <= 2 ? 'low' : 'medium');
  const dpr = devicePixelRatio || 1;
  const aoParam = params.get('ao') !== 'off';
  const base = { level, tier: (level === 'low' ? 'low' : 'high') as Tier, auto: !chosen };
  switch (level) {
    case 'low':
      return {
        ...base, pixelRatio: Math.min(dpr, 1.5), shadowMapSize: 1024, shadowRadius: 220, shadowNear: 70,
        reflectionScale: 0.35, reflectionMaxRatio: 1.25, reflectionMsaa: 0, reflectionEvery: 2, textureSize: 512, anisotropy: 4,
        crowd: 450, msaa: 2, bloomScale: 0.5, peopleCastShadows: false, ao: false, aoSamples: 8, aoPixels: 1e6, detailDistance: 0.8,
      };
    case 'medium':
      return {
        ...base, pixelRatio: Math.min(dpr, 2), shadowMapSize: 2048, shadowRadius: 340, shadowNear: 105,
        reflectionScale: 0.6, reflectionMaxRatio: 1.25, reflectionMsaa: 2, reflectionEvery: 1, textureSize: 1024, anisotropy: 8,
        crowd: 1400, msaa: 4, bloomScale: 1, peopleCastShadows: true, ao: aoParam, aoSamples: 16, aoPixels: 2.2e6, detailDistance: 1,
      };
    case 'high':
      return {
        ...base, pixelRatio: Math.min(dpr, 2), shadowMapSize: 3072, shadowRadius: 380, shadowNear: 120,
        reflectionScale: 0.8, reflectionMaxRatio: 1.6, reflectionMsaa: 4, reflectionEvery: 1, textureSize: 2048, anisotropy: 16,
        crowd: 1900, msaa: 4, bloomScale: 1, peopleCastShadows: true, ao: aoParam, aoSamples: 16, aoPixels: 4e6, detailDistance: 1.7,
      };
    case 'ultra':
      return {
        // Supersample: 1.5x on an ordinary screen, 2.5x on a high-DPI one.
        ...base, pixelRatio: Math.min(Math.max(dpr * 1.25, 1.5), 2.5), shadowMapSize: 4096, shadowRadius: 480, shadowNear: 140,
        reflectionScale: 1, reflectionMaxRatio: 2, reflectionMsaa: 4, reflectionEvery: 1, textureSize: 2048, anisotropy: 16,
        crowd: 2400, msaa: 4, bloomScale: 1, peopleCastShadows: true, ao: aoParam, aoSamples: 24, aoPixels: 8e6, detailDistance: 2.6,
      };
  }
}
