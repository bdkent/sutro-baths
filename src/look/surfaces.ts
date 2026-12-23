import * as THREE from 'three';
import { C } from '../kit';
import { INSIDE_GLSL, insideUniforms } from './inside';
import type { Quality } from './quality';
import { detailMaps, pavingMaps, planksMaps, type SurfaceMaps } from './textures';

// Scene-wide surface treatment, applied after the world is built so building
// modules keep using plain `mat(color)` calls. Every material gets a finish:
//
// - Paint on ironwork and joinery: smooth, faintly brushed, with a low sheen.
// - Plaster: trowelled, a little uneven, streaked by the weather outdoors.
// - Boards and clapboards: the joints are drawn in the shader and fade out with
//   distance instead of shimmering.
// - Timber: grain that runs along each piece (kit.ts lays the pieces' UVs in feet).
// - Roofing, brick, stone, gilding, and the modelled figures of the museum.
// - Floors tagged with `surface`: planks and paving from textures.
//
// Textures are projected in world space, so nothing needs UVs of its own, and
// bumps come from stored slopes, not from screen-space differences, which looked
// blocky. At night every surface picks up warm light from nearby lamps, read
// from a top-down light map built from the actual lamp positions.

export type SurfaceKind = 'paving' | 'planks';
export type Finish = 'paint' | 'plaster' | 'boards' | 'clapboard' | 'wood' | 'roof' | 'shingle' | 'brick' | 'stone' | 'gilt' | 'sculpt' | 'pool' | 'plain' | 'ground';

/** Uniforms shared by every upgraded material. */
export const lookUniforms = {
  uGlow: { value: 0 },
  uGlowColor: { value: new THREE.Color(1.0, 0.62, 0.3) },
  uGlowMap: { value: null as THREE.Texture | null },
  /** x0, z0, width, depth of the area the glow map covers. */
  uGlowBox: { value: new THREE.Vector4(-120, -620, 780, 780) },
  uDetail: { value: null as THREE.Texture | null },
  uDetailGrad: { value: null as THREE.Texture | null },
  /** The net of light that ripples throw on the lining of the tanks. */
  uWeb: { value: null as THREE.Texture | null },
  uPoolTime: { value: 0 },
  /** Bumps on the desktop tier only. */
  uBumpOn: { value: 1 },
};

/** Tile size in feet of the floor textures. */
const SCALE: Record<SurfaceKind, number> = { paving: 24, planks: 12 };

/** Finishes that follow from the palette; others are told by `finish` or by colour. */
const BY_COLOR = new Map<string, Finish>([
  [C.iron, 'paint'], [C.truss, 'paint'], [C.green, 'paint'], [C.trim, 'paint'], [C.rail, 'paint'],
  [C.cream, 'plaster'], [C.boards, 'boards'], [C.clapboard, 'clapboard'],
  [C.concrete, 'stone'], [C.tank, 'stone'], [C.brick, 'brick'], [C.slate, 'shingle'], [C.redroof, 'roof'],
].map(([c, f]) => [new THREE.Color(c).getHexString(), f as Finish]));

function finishOf(m: THREE.MeshStandardMaterial): Finish {
  if (m.userData.finish) return m.userData.finish as Finish;
  if (m.userData.sculpt) return 'sculpt';
  const h = { h: 0, s: 0, l: 0 };
  m.color.getHSL(h);
  if (m.metalness >= 0.3 && h.h > 0.08 && h.h < 0.17 && h.s > 0.35) return 'gilt';
  if (m.map) return 'plain';
  const known = BY_COLOR.get(m.color.getHexString());
  if (known) return known;
  // Stained or weathered timber: warm, darkish, not very saturated.
  if (m.metalness < 0.2 && h.h > 0.03 && h.h < 0.12 && h.s > 0.15 && h.s < 0.65 && h.l > 0.03 && h.l < 0.42) return 'wood';
  return 'paint';
}

const VERT_PARS = /* glsl */`
varying vec3 vLookW;
varying vec3 vLookN;
varying vec3 vLookF;
`;
const VERT_MAIN = /* glsl */`
{
  vec4 lw = vec4( transformed, 1.0 );
  vec3 ln = objectNormal;
  #ifdef USE_INSTANCING
    lw = instanceMatrix * lw; ln = mat3( instanceMatrix ) * ln;
  #endif
  lw = modelMatrix * lw;
  vLookW = lw.xyz;
  vLookN = normalize( mat3( modelMatrix ) * ln );
  // pieces cut by kit.ts carry their own length and width in feet, marked by a large v
  vLookF = vec3( uv.x, uv.y - 64.0, step( 32.0, uv.y ) );
}
`;

const FRAG_PARS = /* glsl */`
varying vec3 vLookW;
varying vec3 vLookN;
varying vec3 vLookF;
uniform float uGlow;
uniform vec3 uGlowColor;
uniform sampler2D uGlowMap;
uniform vec4 uGlowBox;
uniform sampler2D uDetail;
uniform sampler2D uDetailGrad;
uniform float uBumpOn;
#ifdef LOOK_POOL
uniform sampler2D uWeb;
uniform float uPoolTime;
uniform float uWaterY;
#endif
#ifdef LOOK_GROUND
uniform sampler2D uGround;
uniform sampler2D uGroundGrad;
uniform float uGroundScale;
#endif
${INSIDE_GLSL}
float lookHash( float n ) { return fract( sin( n * 91.345 + 4.17 ) * 4758.5453 ); }
// How far into a joint: 1 in it, 0 off it, d feet from its middle; w its half-width, px a pixel in feet.
float lookJoint( float d, float w, float px ) { return ( 1.0 - smoothstep( w, w + max( px, 0.006 ), d ) ) * clamp( 3.0 * w / max( px, 1e-4 ), 0.0, 1.0 ); }
float lookRough = 1.0;
// Slopes in the plane of the surface, along the world directions lookU and lookV.
vec2 lookSlope = vec2( 0.0 );
vec3 lookU, lookV;
`;

const FRAG_ALBEDO = /* glsl */`
{
  vec3 n = normalize( vLookN ), a = abs( n );
  vec2 puv;
  #if defined( LOOK_ROOF ) || defined( LOOK_SHINGLE )
    float run = max( sqrt( 1.0 - n.y * n.y ), 0.05 );
    lookU = normalize( vec3( n.z, 0.0, -n.x ) + vec3( 1e-5, 0.0, 0.0 ) ); lookV = cross( n, lookU );
    puv = vec2( dot( vLookW, lookU ), a.y > 0.995 ? vLookW.z : vLookW.y / run );
  #else
    if ( a.y > a.x && a.y > a.z ) { puv = vLookW.xz; lookU = vec3( 1.0, 0.0, 0.0 ); lookV = vec3( 0.0, 0.0, 1.0 ); }
    else if ( a.x > a.z ) { puv = vLookW.zy; lookU = vec3( 0.0, 0.0, 1.0 ); lookV = vec3( 0.0, 1.0, 0.0 ); }
    else { puv = vLookW.xy; lookU = vec3( 1.0, 0.0, 0.0 ); lookV = vec3( 0.0, 1.0, 0.0 ); }
  #endif
  vec2 pw = fwidth( puv );
  vec4 det = texture2D( uDetail, puv / 11.0 );
  vec4 far = texture2D( uDetail, puv / 83.0 + 0.31 );
  float mott = det.r * 2.0 - 1.0, wide = far.r * 2.0 - 1.0;
  #if defined( LOOK_GROUND )
    // edges and risers: boards run level along them
    vec2 gp = a.y > 0.5 ? vLookW.xz : puv.yx;
    vec4 g = texture2D( uGround, gp / uGroundScale );
    vec4 gs = texture2D( uGroundGrad, gp / uGroundScale );
    diffuseColor.rgb *= g.rgb * ( 1.0 + 0.14 * mott + 0.3 * wide );
    // worn smooth where feet pass, rougher in the joints
    lookRough = mix( 1.15, 0.86, smoothstep( 0.35, 0.8, g.a ) ) + 0.2 * ( far.g - 0.5 );
    lookSlope = ( ( a.y > 0.5 ? gs.rg : gs.gr ) - 0.498 ) * 1.5;
  #elif defined( LOOK_WOOD )
    // Grain runs along the piece where its length is known, otherwise up the wall.
    vec2 wv = mix( vec2( puv.x, puv.y ), vec2( vLookF.y, vLookF.x ), vLookF.z );
    vec2 wt = vec2( wv.x / 1.15, wv.y / 9.0 );
    float fig = texture2D( uDetail, wt ).a, coarse = texture2D( uDetail, wt * vec2( 0.31, 0.37 ) + 0.4 ).a;
    diffuseColor.rgb *= ( 0.62 + fig * 0.46 + coarse * 0.3 ) * ( 1.0 + 0.22 * wide );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.09, 0.98, 0.86 ), fig );
    lookRough = 0.8 + 0.3 * ( 1.0 - fig );
    if ( vLookF.z < 0.5 ) lookSlope.x = ( texture2D( uDetailGrad, wt ).b - 0.498 ) * 0.5;
  #elif defined( LOOK_BOARDS )
    // Matched boards, five inches to the face, laid level.
    float u = puv.y / 0.42, bd = floor( u ), px = pw.y;
    float d = min( fract( u ), 1.0 - fract( u ) ) * 0.42, j = lookJoint( d, 0.014, px );
    float near = 1.0 - smoothstep( 0.1, 0.35, px );
    diffuseColor.rgb *= 1.0 + near * 0.12 * ( lookHash( bd ) - 0.5 ) + 0.07 * mott + 0.1 * wide;
    diffuseColor.rgb *= 0.95 + 0.1 * texture2D( uDetail, vec2( puv.y / 1.3 + lookHash( bd ), puv.x / 12.0 ) ).a;
    diffuseColor.rgb *= 1.0 - 0.5 * j;
    lookSlope.y = ( fract( u ) < 0.5 ? 1.0 : -1.0 ) * 0.5 * lookJoint( d, 0.024, px ) * near;
  #elif defined( LOOK_CLAPBOARD )
    // Overlapping boards: each leans out toward its lower edge and shades the one below.
    float u = puv.y / 0.5, f = fract( u ), px = pw.y, near = 1.0 - smoothstep( 0.12, 0.4, px );
    diffuseColor.rgb *= 1.0 + 0.09 * near * ( lookHash( floor( u ) ) - 0.5 ) + 0.06 * mott + 0.12 * wide;
    diffuseColor.rgb *= 1.0 - 0.5 * lookJoint( ( 1.0 - f ) * 0.5, 0.03, px ) - 0.12 * near * smoothstep( 0.75, 1.0, f );
    lookSlope.y = -0.09 * near;
  #elif defined( LOOK_ROOF ) || defined( LOOK_SHINGLE )
    #ifdef LOOK_ROOF
      const float COURSE = 0.75, WIDE = 0.9;
    #else
      const float COURSE = 0.5, WIDE = 0.5;
    #endif
    float u = puv.y / COURSE, row = floor( u ), f = fract( u );
    float c = puv.x / WIDE + lookHash( row ) * 7.0, id = floor( c ), g = min( fract( c ), 1.0 - fract( c ) ) * WIDE;
    float px = max( pw.x, pw.y ), near = 1.0 - smoothstep( 0.12, 0.45, px );
    float tone = lookHash( row * 13.1 + id * 7.7 );
    diffuseColor.rgb *= 1.0 + near * 0.34 * ( tone - 0.5 ) + 0.16 * mott + 0.22 * wide;
    diffuseColor.rgb *= 1.0 - 0.45 * lookJoint( g, 0.012, px ) - 0.5 * lookJoint( f * COURSE, 0.03, px );
    diffuseColor.rgb *= mix( 1.0, 0.82 + 0.25 * f, near );
    lookSlope.y = 0.12 * near;
    lookRough = 0.9 + 0.25 * tone;
  #elif defined( LOOK_BRICK )
    float u = puv.y / 0.23, row = floor( u ), c = puv.x / 0.7 + mod( row, 2.0 ) * 0.5, id = floor( c ), px = max( pw.x, pw.y );
    float d = min( min( fract( u ), 1.0 - fract( u ) ) * 0.23, min( fract( c ), 1.0 - fract( c ) ) * 0.7 );
    float near = 1.0 - smoothstep( 0.07, 0.22, px ), j = lookJoint( d, 0.018, px ), tone = lookHash( row * 17.3 + id * 5.1 );
    diffuseColor.rgb *= 1.0 + near * 0.4 * ( tone - 0.5 ) + 0.2 * mott + 0.2 * wide;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.37, 0.31 ), j * 0.75 );
    lookSlope = ( texture2D( uDetailGrad, puv / 3.0 ).rg - 0.498 ) * 0.5;
  #elif defined( LOOK_STONE )
    // Concrete and dressed stone: pitted, stained, faint lifts of the formwork.
    vec4 fine = texture2D( uDetail, puv / 3.7 );
    diffuseColor.rgb *= ( 1.0 + 0.2 * mott + 0.24 * wide + 0.12 * ( fine.r * 2.0 - 1.0 ) ) * ( 0.72 + 0.28 * fine.b );
    if ( a.y < 0.6 ) { float d = abs( fract( puv.y / 2.6 ) - 0.5 ); diffuseColor.rgb *= 1.0 - 0.16 * lookJoint( ( 0.5 - d ) * 2.6, 0.02, pw.y ); }
    lookRough = 0.86 + 0.3 * det.g;
    lookSlope = ( texture2D( uDetailGrad, puv / 4.3 ).rg - 0.498 ) * 0.62;
  #elif defined( LOOK_POOL )
    // Cement lining: lifts of the formwork, a tide-mark at the water, and under it the moving net of light.
    vec4 fine = texture2D( uDetail, puv / 3.7 );
    float under = uWaterY - vLookW.y;
    diffuseColor.rgb *= ( 1.0 + 0.1 * mott + 0.16 * wide ) * ( 0.8 + 0.2 * fine.b );
    if ( a.y < 0.6 ) {
      float d = abs( fract( puv.y / 2.2 ) - 0.5 ); diffuseColor.rgb *= 1.0 - 0.14 * lookJoint( ( 0.5 - d ) * 2.2, 0.02, pw.y );
      float mark = under + 0.5 * ( far.g - 0.5 ) + 0.3 * ( texture2D( uDetail, vec2( puv.x / 6.0, 0.3 ) ).r - 0.5 );
      diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.62, 0.7, 0.56 ), smoothstep( -0.75, -0.25, mark ) * ( 0.75 + 0.5 * det.g ) );
      diffuseColor.rgb *= 1.0 + 0.16 * smoothstep( -1.15, -0.95, mark ) * ( 1.0 - smoothstep( -0.85, -0.7, mark ) );
    }
    vec2 cp = vLookW.xz + vLookW.y * vec2( 0.7, 0.45 );
    float c1 = texture2D( uWeb, cp / 21.0 + uPoolTime * vec2( 0.021, 0.013 ) ).r, c2 = texture2D( uWeb, mat2( 0.6, 0.8, -0.8, 0.6 ) * cp / 17.0 - uPoolTime * vec2( 0.017, 0.022 ) ).r;
    float net = smoothstep( 0.34, 0.8, min( c1, c2 ) ), sharp = 1.0 - smoothstep( 0.3, 1.6, max( pw.x, pw.y ) );
    diffuseColor.rgb *= mix( 1.0, 0.8 + 1.5 * mix( 0.2, net, sharp ) * exp( -max( under, 0.0 ) * 0.07 ), smoothstep( 0.0, 0.7, under ) );
    lookSlope = ( texture2D( uDetailGrad, puv / 4.3 ).rg - 0.498 ) * 0.35;
  #elif defined( LOOK_PLASTER )
    diffuseColor.rgb *= 1.0 + 0.055 * mott + 0.075 * wide * vec3( 1.0, 1.05, 1.3 );
    lookRough = 0.9 + 0.2 * det.g;
    lookSlope = ( texture2D( uDetailGrad, puv / 7.0 ).rg - 0.498 ) * 0.16;
  #elif defined( LOOK_GILT )
    // leaf laid in small squares over a slightly uneven ground
    diffuseColor.rgb *= 0.86 + 0.28 * det.g;
    lookRough = 0.7 + 0.7 * det.g;
    lookSlope = ( texture2D( uDetailGrad, puv / 2.0 ).rg - 0.498 ) * 0.22;
  #elif defined( LOOK_SCULPT )
    diffuseColor.rgb *= 1.0 + 0.12 * mott;
    lookSlope = ( texture2D( uDetailGrad, puv / 2.6 ).rg - 0.498 ) * 0.14;
  #elif defined( LOOK_PAINT )
    // Oil paint, put on with a brush: near enough smooth, with a sheen that wanders.
    diffuseColor.rgb *= 1.0 + 0.045 * mott + 0.07 * wide;
    lookRough = 0.78 + 0.44 * det.g;
    lookSlope = vec2( texture2D( uDetailGrad, puv / 1.7 ).a - 0.498, 0.0 ) * 0.09;
  #endif
  #if !defined( LOOK_GROUND ) && !defined( LOOK_SCULPT ) && !defined( LOOK_PLAIN ) && !defined( LOOK_POOL )
    if ( a.y < 0.6 ) {
      // Damp and weed on the tank linings, darkest below the water.
      diffuseColor.rgb *= mix( vec3( 0.6, 0.66, 0.62 ), vec3( 1.0 ), smoothstep( -4.0, 4.0, vLookW.y ) );
      // Outdoors, rain washes soot and salt down the walls from every ledge.
      float outside = max( step( vLookW.x, -0.2 ), max( step( 254.6, vLookW.x ), step( 0.3, vLookW.z ) ) );
      float streak = texture2D( uDetail, vec2( puv.x / 4.6, vLookW.y / 90.0 ) ).r, patchy = far.g;
      diffuseColor.rgb *= 1.0 - outside * 0.2 * smoothstep( 0.5, 0.68, streak ) * smoothstep( 0.42, 0.6, patchy );
    }
  #endif
}
`;

const FRAG_BUMP = /* glsl */`
if ( uBumpOn > 0.0 ) normal = normalize( normal - mat3( viewMatrix ) * ( lookU * lookSlope.x + lookV * lookSlope.y ) );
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

function patch(m: THREE.MeshStandardMaterial, finish: Finish, ground?: { maps: SurfaceMaps; scale: number }) {
  m.userData.look = true;
  m.customProgramCacheKey = () => `look:${finish}`;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lookUniforms, insideUniforms);
    shader.defines = { ...(shader.defines ?? {}), [`LOOK_${finish.toUpperCase()}`]: '' };
    if (finish === 'pool') shader.uniforms.uWaterY = { value: m.userData.water ?? 0 };
    if (ground) {
      shader.uniforms.uGround = { value: ground.maps.map };
      shader.uniforms.uGroundGrad = { value: ground.maps.grad };
      shader.uniforms.uGroundScale = { value: ground.scale };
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

/** How shiny each finish is, where the model leaves the default. */
const SHEEN: Partial<Record<Finish, number>> = { paint: 0.62, plaster: 0.88, boards: 0.72, clapboard: 0.72, wood: 0.68, roof: 0.92, shingle: 0.95, brick: 0.95, stone: 0.93, pool: 0.8, sculpt: 0.78 };

/** Upgrade every MeshStandardMaterial under `root`. Returns the lamp-globe materials. */
export function upgradeSurfaces(root: THREE.Object3D, q: Quality) {
  const detail = detailMaps(q.textureSize >= 1024 ? 512 : 256, q.anisotropy);
  lookUniforms.uDetail.value = detail.map;
  lookUniforms.uDetailGrad.value = detail.grad;
  lookUniforms.uBumpOn.value = q.tier !== 'low' ? 1 : 0;
  const grounds: Record<SurfaceKind, () => SurfaceMaps> = {
    paving: () => pavingMaps(q.textureSize / 2, q.anisotropy),
    planks: () => planksMaps(q.textureSize, q.anisotropy),
  };
  const texCache = new Map<SurfaceKind, SurfaceMaps>();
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
      if (kind && grounds[kind]) {
        if (!texCache.has(kind)) texCache.set(kind, grounds[kind]());
        m.color.set('#ffffff');
        m.roughness = kind === 'planks' ? 0.72 : 0.9;
        patch(m, 'ground', { maps: texCache.get(kind)!, scale: SCALE[kind] });
        continue;
      }
      if (m.color.getHexString() === 'f3f0e6' && m.roughness <= 0.25) {
        // Opal glass: smooth, no grain.
        globes.push(m);
        patch(m, 'plain');
        continue;
      }
      const f = finishOf(m);
      if (f === 'gilt') {
        // Gold leaf over plaster: bright, warm, fairly glossy metal.
        m.color.set('#d29a32');
        m.metalness = 0.9;
        m.roughness = 0.36;
      } else if (m.roughness === 0.85 && SHEEN[f]) m.roughness = SHEEN[f]!;
      patch(m, f);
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
