import * as THREE from 'three';
import { INSIDE_GLSL, insideUniforms } from './inside';
import type { Quality } from './quality';
import {
  gravelTexture, pavingTexture, planksTexture, plasterDetail, sandTexture, settsTexture,
} from './textures';

// Scene-wide surface treatment, applied after the world is built so building
// modules keep using plain `mat(color)` calls:
//
// - Painted boards and plaster: a world-space detail map breaks up flat paint
//   with joints, mottling and varying sheen, plus damp near the water. It is projected
//   in world space, so a 300 ft wall and a 3 ft baluster get the same grain
//   without any UVs.
// - Gilding: gold trim becomes metallic leaf that catches the sky.
// - Ground: materials tagged with `userData.surface` get a top-down texture
//   (gravel, concrete paving, sand, granite setts, deck planks).
// - Night: every surface picks up warm light from nearby lamps, read from a
//   top-down light map built from the actual lamp positions.

export type SurfaceKind = 'gravel' | 'track' | 'paving' | 'sand' | 'setts' | 'planks' | 'boardwalk';

/** Uniforms shared by every upgraded material. */
export const lookUniforms = {
  uGlow: { value: 0 },
  uGlowColor: { value: new THREE.Color(1.0, 0.62, 0.3) },
  uGlowMap: { value: null as THREE.Texture | null },
  /** x0, z0, width, depth of the area the glow map covers. */
  uGlowBox: { value: new THREE.Vector4(-120, -620, 780, 780) },
  uDetail: { value: null as THREE.Texture | null },
  /** Per-pixel bump on the desktop tier only. */
  uBumpOn: { value: true },
};

/** Bump height in feet for a full 0..1 swing of the height channel. */
const BUMP: Record<SurfaceKind, number> = { gravel: 0.06, track: 0.05, paving: 0.05, sand: 0.04, setts: 0.12, planks: 0.06, boardwalk: 0.06 };

const SCALE: Record<SurfaceKind, number> = { gravel: 30, track: 26, paving: 24, sand: 20, setts: 8, planks: 12, boardwalk: 16 };
/** Color the texture is multiplied by, so kinds that share a texture still differ. */
const TINT: Partial<Record<SurfaceKind, string>> = { track: '#f2e2c2', boardwalk: '#efe6da' };
/** Texture each kind draws from. */
const SOURCE: Record<SurfaceKind, SurfaceKind> = {
  gravel: 'gravel', track: 'gravel', paving: 'paving', sand: 'sand', setts: 'setts', planks: 'planks', boardwalk: 'planks',
};

function isGold(m: THREE.MeshStandardMaterial) {
  const hsl = { h: 0, s: 0, l: 0 };
  m.color.getHSL(hsl);
  return m.metalness >= 0.3 && hsl.h > 0.08 && hsl.h < 0.17 && hsl.s > 0.35;
}

const VERT_PARS = /* glsl */`
varying vec3 vLookW;
varying vec3 vLookN;
`;
const VERT_MAIN = /* glsl */`
{
  vec4 lw = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    lw = instanceMatrix * lw;
  #endif
  lw = modelMatrix * lw;
  vLookW = lw.xyz;
  vLookN = normalize( mat3( modelMatrix ) * objectNormal );
}
`;

const FRAG_PARS = /* glsl */`
varying vec3 vLookW;
varying vec3 vLookN;
uniform float uGlow;
uniform vec3 uGlowColor;
uniform sampler2D uGlowMap;
uniform vec4 uGlowBox;
uniform sampler2D uDetail;
uniform float uDetailScale;
uniform float uDetailStrength;
uniform float uBump;
#ifdef LOOK_GROUND
uniform sampler2D uGround;
uniform float uGroundScale;
uniform vec2 uGroundRot;
#endif
${INSIDE_GLSL}
vec2 lookPlanarUV( vec3 p, vec3 n ) {
  vec3 a = abs( n );
  if ( a.y > a.x && a.y > a.z ) return p.xz;
  if ( a.x > a.z ) return vec2( p.z, p.y );
  return vec2( p.x, p.y );
}
`;

const FRAG_ALBEDO = /* glsl */`
float lookRough = 1.0;
float lookH = 0.0;
{
  vec3 n = normalize( vLookN );
  vec2 puv = lookPlanarUV( vLookW, n );
  vec4 det = texture2D( uDetail, puv / uDetailScale );
  #ifdef LOOK_GROUND
    vec2 gp = vec2( vLookW.x * uGroundRot.x + vLookW.z * uGroundRot.y, -vLookW.x * uGroundRot.y + vLookW.z * uGroundRot.x );
    vec3 g = texture2D( uGround, gp / uGroundScale ).rgb;
    // A second, larger-scale lookup hides the tiling.
    float big = texture2D( uDetail, vLookW.xz / ( uGroundScale * 7.3 ) ).r * 2.0;
    diffuseColor.rgb *= g * mix( 1.0, big, 0.35 );
    // Joints and pebbles: darker texels sit lower.
    lookH = dot( g, vec3( 0.3, 0.6, 0.1 ) );
    // Worn smooth and a little glossy where feet pass, rougher in the joints.
    lookRough = mix( 1.12, 0.9, smoothstep( 0.25, 0.7, lookH ) );
  #else
    #ifdef LOOK_WOOD
      // Timber: grain runs along the longer axis of the board; stretch the detail map to suit.
      float wg = texture2D( uDetail, vec2( puv.x / 0.6, puv.y / 14.0 ) ).b;
      float wg2 = texture2D( uDetail, vec2( puv.x / 2.3, puv.y / 31.0 ) ).r * 2.0;
      diffuseColor.rgb *= ( 0.78 + wg * 0.42 ) * mix( 1.0, wg2, 0.5 );
      lookRough = 0.9 + wg * 0.25;
      lookH = wg * 0.6;
    #else
      diffuseColor.rgb *= mix( 1.0, det.r * 2.0, uDetailStrength );
      lookRough = mix( 1.0, det.g * 2.0, uDetailStrength );
      lookH = det.b;
      // Building-to-building differences in paint: some fronts fresher and whiter,
      // some older and creamier, varying over a couple of hundred feet.
      float tone = texture2D( uDetail, vLookW.xz / 230.0 + 0.37 ).r * 2.0 - 1.0;
      diffuseColor.rgb *= 1.0 + uDetailStrength * tone * vec3( 0.03, 0.02, -0.035 );
    #endif
    if ( abs( n.y ) < 0.6 ) {
      // Damp and weed on the tank linings, darkest below the water.
      diffuseColor.rgb *= mix( 0.62, 1.0, smoothstep( -4.0, 5.0, vLookW.y ) );
      // Faint rain streaks: salt, steam and soot washed down the paint.
      float streak = texture2D( uDetail, vec2( puv.x / 3.1, vLookW.y / 70.0 ) ).r * 2.0;
      float patchy = texture2D( uDetail, puv / 97.0 ).g * 2.0;
      diffuseColor.rgb *= 1.0 - 0.1 * uDetailStrength * smoothstep( 1.0, 1.25, streak ) * smoothstep( 0.9, 1.15, patchy );
    }
  #endif
}
`;

// Bump from the detail height, faded out with distance so it never shimmers.
const FRAG_BUMP = /* glsl */`
if ( uBump > 0.0 ) {
  vec3 pos = -vViewPosition;
  float fade = 1.0 - smoothstep( 40.0, 220.0, length( pos ) );
  vec3 dpdx = dFdx( pos ), dpdy = dFdy( pos );
  float dhx = dFdx( lookH ) * uBump * fade, dhy = dFdy( lookH ) * uBump * fade;
  vec3 r1 = cross( dpdy, normal ), r2 = cross( normal, dpdx );
  float dt = dot( dpdx, r1 ) * faceDirection;
  vec3 grad = sign( dt ) * ( dhx * r1 + dhy * r2 );
  vec3 bumped = abs( dt ) * normal - grad;
  // On slivers seen edge-on (a trolley rail far down the street) the derivatives vanish or blow up;
  // normalizing that gives NaN, which bloom then spreads over the whole frame.
  float bl = dot( bumped, bumped );
  if ( bl > 1e-20 && bl < 1e20 ) normal = bumped / sqrt( bl );
}
`;

const FRAG_ROUGH = /* glsl */`
roughnessFactor = clamp( roughnessFactor * lookRough, 0.04, 1.0 );
`;

const FRAG_GLOW = /* glsl */`
totalEmissiveRadiance += insideLight( vLookW, normalize( vLookN ) ) * diffuseColor.rgb;
if ( uGlow > 0.0 ) {
  vec2 guv = ( vLookW.xz - uGlowBox.xy ) / uGlowBox.zw;
  vec4 gm = texture2D( uGlowMap, guv );
  vec3 n = normalize( vLookN );
  // Ground and decks take the pooled light of nearby low bulbs; walls take all of it.
  float up = smoothstep( 0.6, 0.9, n.y );
  // Steeper than linear: walls right behind a bulb line glow, the bays between them fall into shade.
  float wall = gm.r * gm.r * ( 1.6 - 0.6 * gm.r );
  // Pavement under lamp posts and arcades collects much more of the light than a wall does.
  float lit = mix( wall, gm.g * 3.0, up );
  totalEmissiveRadiance += uGlowColor * uGlow * lit * diffuseColor.rgb;
}
`;

function patch(m: THREE.MeshStandardMaterial, kind: SurfaceKind | null, groundTex: THREE.Texture | null, detailStrength: number, angle = 0, opts: { wood?: boolean; bump?: number } = {}) {
  m.userData.look = true;
  const key = `look:${kind ?? (opts.wood ? 'wood' : 'paint')}`;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lookUniforms, insideUniforms);
    shader.uniforms.uDetailScale = { value: 12 };
    shader.uniforms.uDetailStrength = { value: detailStrength };
    shader.uniforms.uBump = { value: lookUniforms.uBumpOn.value ? (opts.bump ?? 0) : 0 };
    if (opts.wood) shader.defines = { ...(shader.defines ?? {}), LOOK_WOOD: '' };
    if (kind) {
      shader.defines = { ...(shader.defines ?? {}), LOOK_GROUND: '' };
      shader.uniforms.uGround = { value: groundTex };
      shader.uniforms.uGroundScale = { value: SCALE[kind] };
      shader.uniforms.uGroundRot = { value: new THREE.Vector2(Math.cos(angle), Math.sin(angle)) };
    }
    shader.vertexShader = VERT_PARS + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = FRAG_PARS + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAG_ALBEDO}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_BUMP}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_GLOW}`);
  };
  m.needsUpdate = true;
}

/** Upgrade every MeshStandardMaterial under `root`. Returns the lamp-globe materials. */
export function upgradeSurfaces(root: THREE.Object3D, q: Quality) {
  lookUniforms.uDetail.value = plasterDetail(q.textureSize >= 1024 ? 512 : 256, q.anisotropy);
  lookUniforms.uBumpOn.value = q.tier !== 'low';
  const size = q.textureSize;
  const grounds: Partial<Record<SurfaceKind, () => THREE.Texture>> = {
    gravel: () => gravelTexture(size, q.anisotropy),
    paving: () => pavingTexture(size, q.anisotropy),
    sand: () => sandTexture(size, q.anisotropy),
    setts: () => settsTexture(size / 2, q.anisotropy),
    planks: () => planksTexture(size / 2, q.anisotropy),
  };
  const texCache = new Map<SurfaceKind, THREE.Texture>();
  const globes: THREE.MeshStandardMaterial[] = [];
  const seen = new Set<THREE.Material>();

  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mm of ms) {
      if (seen.has(mm)) continue;
      seen.add(mm);
      const m = mm as THREE.MeshStandardMaterial;
      if (!m.isMeshStandardMaterial || m.userData.look || m.userData.noLook || m.transparent) continue;
      const kind = m.userData.surface as SurfaceKind | undefined;
      if (kind && SOURCE[kind]) {
        const src = SOURCE[kind];
        if (!texCache.has(src)) texCache.set(src, grounds[src]!());
        m.color.set(TINT[kind] ?? '#ffffff');
        m.roughness = src === 'planks' ? 0.85 : 0.95;
        patch(m, kind, texCache.get(src)!, 0, m.userData.surfaceAngle ?? 0, { bump: BUMP[kind] });
        continue;
      }
      if (m.userData.sculpt) {
        // Modelled figures: fine plaster grain only, no panel joints or coarse bump.
        m.roughness = Math.min(m.roughness, 0.78);
        patch(m, null, null, 0.25, 0, { bump: 0.004 });
        continue;
      }
      if (isGold(m)) {
        // Gold leaf over plaster: bright, warm, fairly glossy metal.
        m.color.set('#d29a32');
        m.metalness = 0.9;
        m.roughness = 0.36;
        patch(m, null, null, 0.35, 0, { bump: 0.015 });
        continue;
      }
      const hsl = { h: 0, s: 0, l: 0 };
      m.color.getHSL(hsl);
      if (m.color.getHexString() === 'f3f0e6' && m.roughness <= 0.25) {
        // Opal glass: smooth, no paint grain.
        globes.push(m);
        patch(m, null, null, 0);
        continue;
      }
      // Painted boards and plaster: slightly warm, matte with a faint sheen.
      if (hsl.l > 0.7 && hsl.s < 0.4) m.roughness = Math.min(m.roughness, 0.78);
      // Stained or weathered timber: warm, darkish, not very saturated, untextured.
      const wood = !m.map && hsl.h > 0.03 && hsl.h < 0.12 && hsl.s > 0.15 && hsl.s < 0.65 && hsl.l > 0.08 && hsl.l < 0.42;
      if (wood) {
        patch(m, null, null, 1, 0, { wood: true, bump: 0.03 });
        continue;
      }
      // Painted scenery and signs keep most of their own texture.
      patch(m, null, null, m.map ? 0.25 : hsl.l > 0.55 ? 0.9 : 0.55, 0, { bump: m.map ? 0 : 0.025 });
    }
  });
  return { globes };
}

/**
 * Draw a top-down light map from bulb positions: red = all bulbs (light on
 * walls), green = low bulbs only (light pooled on the ground).
 */
export function buildGlowMap(positions: ArrayLike<number>, size = 512) {
  const box = lookUniforms.uGlowBox.value;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'lighter';
  const sprite = (r: number, gg: number) => {
    const s = document.createElement('canvas');
    s.width = s.height = 32;
    const sg = s.getContext('2d')!;
    const grad = sg.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, `rgba(${r},${gg},0,1)`);
    grad.addColorStop(1, `rgba(${r},${gg},0,0)`);
    sg.fillStyle = grad;
    sg.fillRect(0, 0, 32, 32);
    return s;
  };
  const wallSprite = sprite(255, 0), groundSprite = sprite(0, 255);
  const n = positions.length / 3;
  const stride = Math.max(1, Math.floor(n / 60000));
  const sx = size / box.z, sz = size / box.w;
  const rw = 14 * sx; // ~14 ft radius on walls
  for (let i = 0; i < n; i += stride) {
    const x = (positions[i * 3] - box.x) * sx;
    const y = positions[i * 3 + 1];
    const z = (positions[i * 3 + 2] - box.y) * sz;
    g.globalAlpha = Math.min(1, 0.05 * stride);
    g.drawImage(wallSprite, x - rw, z - rw, rw * 2, rw * 2);
    if (y < 45) {
      // Low bulbs throw a wider, softer pool onto the pavement.
      const rg = (12 + y * 0.6) * sx;
      g.globalAlpha = Math.min(1, (0.12 / (1 + y / 12)) * stride);
      g.drawImage(groundSprite, x - rg, z - rg, rg * 2, rg * 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  // Canvas row 0 is the north edge (z0); without this the map was mirrored north-south.
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
