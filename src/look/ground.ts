import * as THREE from 'three';
import type { Quality } from './quality';
import { lookUniforms } from './surfaces';
import { groundMaps } from './textures';
import { SWASH } from './water';

// The open ground: turf, packed earth, beach sand and rock, weighed at every
// vertex by terrain.ts and mixed here by the height of each texture, so grass
// thins into earth and sand gathers between stones instead of cross-fading.
// Rock is laid on from the sides, with its beds level.

const PARS = /* glsl */`
#define GROUND
varying vec3 vGW; varying vec3 vGN; varying vec4 vCover; varying float vRoad;
uniform sampler2DArray uSoil; uniform sampler2DArray uSoilGrad;
uniform float uGlow, uBumpOn; uniform vec3 uGlowColor; uniform sampler2D uGlowMap; uniform vec4 uGlowBox;
uniform sampler2D uWeb; uniform float uPoolTime;
vec3 gSlope = vec3( 0.0 );
float gRough = 1.0;
float gHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float gNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( gHash( i ), gHash( i + vec2( 1, 0 ) ), f.x ), mix( gHash( i + vec2( 0, 1 ) ), gHash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
${SWASH}
struct Soil { vec4 c; vec2 s; };
// One layer at two scales, the coarse one turned, so the tile does not show from a distance.
Soil soil( float layer, vec2 uv, vec2 dx, vec2 dy, float mixer, float coarse ) {
  mat2 R = mat2( 0.8, 0.6, -0.6, 0.8 ) * coarse;
  vec2 uv2 = R * uv + 0.37;
  float k = smoothstep( 0.35, 0.65, mixer ) * 0.7;
  vec4 a = textureGrad( uSoil, vec3( uv, layer ), dx, dy ), b = textureGrad( uSoil, vec3( uv2, layer ), R * dx, R * dy );
  vec2 sa = textureGrad( uSoilGrad, vec3( uv, layer ), dx, dy ).rg - 0.498, sb = ( textureGrad( uSoilGrad, vec3( uv2, layer ), R * dx, R * dy ).rg - 0.498 ) * mat2( 0.8, 0.6, -0.6, 0.8 );
  return Soil( mix( a, b, k ), mix( sa, sb, k ) );
}
`;

const ALBEDO = /* glsl */`
{
  vec3 n = normalize( vGN ), dpx = dFdx( vGW ), dpy = dFdy( vGW );
  float wideN = gNoise( vGW.xz * 0.021 + 3.0 ), midN = gNoise( vGW.xz * 0.11 ), smallN = gNoise( vGW.xz * 0.63 + 9.0 );
  float steep = smoothstep( 0.2, 0.42, 1.0 - n.y + ( midN - 0.5 ) * 0.12 );
  vec4 w = vCover;
  w.w = max( w.w, steep ); w.xyz *= 1.0 - steep;
  // bare patches in the turf
  float bare = smoothstep( 0.66, 0.95, midN * 0.6 + smallN * 0.4 + ( wideN - 0.5 ) * 0.3 ) * w.x;
  w.x -= bare * 0.6; w.y += bare * 0.6;
  float road = abs( vRoad );
  Soil S[4];
  S[0] = Soil( vec4( 0.0 ), vec2( 0.0 ) ); S[1] = S[0]; S[2] = S[0]; S[3] = S[0];
  if ( w.x > 0.01 ) S[0] = soil( 0.0, vGW.xz / 5.2, dpx.xz / 5.2, dpy.xz / 5.2, midN, 0.72 );
  if ( w.y > 0.01 ) S[1] = soil( 1.0, vGW.xz / 9.0, dpx.xz / 9.0, dpy.xz / 9.0, midN, 0.63 );
  if ( w.z > 0.01 ) S[2] = soil( 2.0, vGW.xz / 19.0, dpx.xz / 19.0, dpy.xz / 19.0, smallN, 0.86 );
  vec3 sideS = vec3( 0.0 );
  if ( w.w > 0.01 ) {
    vec3 t = pow( abs( n ), vec3( 3.0 ) ); t /= t.x + t.y + t.z;
    // the beds dip a little to the north
    float y = vGW.y + vGW.z * 0.07 + gNoise( vGW.xz * 0.03 ) * 9.0; float dyx = dpx.y + dpx.z * 0.07, dyy = dpy.y + dpy.z * 0.07;
    Soil a = soil( 3.0, vec2( vGW.z, y ) / 46.0, vec2( dpx.z, dyx ) / 46.0, vec2( dpy.z, dyy ) / 46.0, wideN, 2.3 );
    Soil b = soil( 3.0, vec2( vGW.x, y ) / 46.0, vec2( dpx.x, dyx ) / 46.0, vec2( dpy.x, dyy ) / 46.0, wideN, 2.3 );
    Soil c = soil( 3.0, vGW.xz / 26.0, dpx.xz / 26.0, dpy.xz / 26.0, wideN, 0.4 );
    S[3].c = a.c * t.x + b.c * t.z + c.c * t.y;
    sideS = vec3( b.s.x * t.z + c.s.x * t.y, a.s.y * t.x + b.s.y * t.z, a.s.x * t.x + c.s.y * t.y );
  }
  // the tallest wins, over a short overlap
  vec4 h = vec4( S[0].c.a * 0.75 + 0.1, S[1].c.a * 0.55, S[2].c.a * 0.5, S[3].c.a ) * 0.55 + w * 1.4;
  h *= step( 0.01, w );
  float top = max( max( h.x, h.y ), max( h.z, h.w ) ) - 0.22;
  h = max( h - top, 0.0 ); h /= h.x + h.y + h.z + h.w;
  vec3 c = S[0].c.rgb * h.x + S[1].c.rgb * h.y + S[2].c.rgb * h.z + S[3].c.rgb * h.w;
  gSlope = vec3( S[0].s.x * h.x * 1.1 + S[1].s.x * h.y * 1.3 + S[2].s.x * h.z, 0.0, S[0].s.y * h.x * 1.1 + S[1].s.y * h.y * 1.3 + S[2].s.y * h.z ) + sideS * h.w * 2.1;
  c *= 0.84 + 0.2 * midN + 0.16 * wideN;
  // summer turf: straw on the crowns, greener in the hollows
  c = mix( c, c * mix( vec3( 1.36, 1.14, 0.96 ), vec3( 0.98, 0.98, 0.86 ), smoothstep( 0.3, 0.75, wideN * 0.7 + midN * 0.3 ) ), h.x );
  if ( road < 30.0 ) {
    // wheel tracks: two pairs each way, packed pale, with a darker damp edge and droppings of loose stone between
    float wander = ( gNoise( vGW.xz * 0.045 ) - 0.5 ) * 2.4, r = road + wander, on = ( 1.0 - smoothstep( 21.0, 25.0, road ) ) * h.y;
    float rut = 0.0;
    vec4 o = abs( vec4( r - 12.5, r - 17.2, r - 14.3, r - 18.8 ) );
    rut = max( max( 1.0 - smoothstep( 0.18, 0.62, o.x ), 1.0 - smoothstep( 0.18, 0.62, o.y ) ), 0.6 * max( 1.0 - smoothstep( 0.15, 0.6, o.z ), 1.0 - smoothstep( 0.15, 0.6, o.w ) ) ) * ( 0.55 + 0.45 * midN );
    c *= mix( 1.0, 0.74, rut * on ); gSlope *= 1.0 - 0.75 * rut * on;
    c = mix( c, c * vec3( 1.07, 1.05, 1.02 ), on );
  }
  // spray keeps the foot of the rocks dark, and the sand by the water packed and shining
  float wet = 1.0 - smoothstep( 1.0, 4.6 + 3.0 * midN + 7.0 * h.w, vGW.y );
  c *= mix( 1.0, 0.5, wet * ( 1.0 - h.z ) );
  gRough = mix( 1.0, 0.6, wet * ( 1.0 - h.z ) );
  if ( h.z > 0.02 ) {
    // trodden all over above the tide
    c *= mix( 1.0, 0.8 + 0.42 * gNoise( vGW.xz * 0.37 + 5.0 ) * ( 0.6 + 0.8 * smallN ), h.z * 0.75 );
    float damp = 1.0 - smoothstep( 1.5, 2.5, vGW.y + ( midN - 0.5 ) * 0.9 + ( smallN - 0.5 ) * 0.25 );
    c *= mix( vec3( 1.0 ), vec3( 0.5, 0.49, 0.5 ), damp * h.z );
    gSlope *= 1.0 - 0.88 * damp * h.z;
    // weed and litter left along the top of the last tide
    vec4 bits = texture2D( uWeb, vGW.xz / 3.7 );
    float line = 1.0 - smoothstep( 0.05, 0.42, abs( vGW.y - 2.75 - ( midN - 0.5 ) * 0.9 ) );
    c = mix( c, vec3( 0.055, 0.042, 0.022 ), h.z * 0.8 * smoothstep( 0.8, 0.95, bits.r * 0.7 + bits.g * 0.35 ) * line * smoothstep( 0.4, 0.75, smallN * 0.6 + gNoise( vGW.xz * 0.27 ) * 0.5 ) );
    // the last of the waves: a sheet of water edged and laced with foam
    vec4 w0 = texture2D( uWeb, vGW.xz / 610.0 ), w1 = texture2D( uWeb, vGW.xz / 13.0 ), w2 = texture2D( uWeb, vGW.xz / 4.6 );
    float below = swash( vGW.xz, uPoolTime, w0.b ) + ( w1.b - 0.5 ) * 0.2 - vGW.y, sheet = smoothstep( 0.0, 0.05, below ) * h.z;
    float amount = max( exp( -abs( below - 0.05 ) * 16.0 ), 0.62 * exp( -below * 0.55 ) );
    float lace = washLace( uWeb, vGW.xz ), foam = sheet * smoothstep( 1.02 - amount, 1.3 - amount * 0.92, lace );
    gRough = mix( gRough, mix( 0.3, 0.07, sheet ), damp * h.z );
    c = mix( c, c * 0.8, sheet );
    c = mix( c, vec3( 0.8, 0.83, 0.81 ) * ( 0.65 + 0.45 * w2.g ), foam * mix( 0.5, 0.95, amount ) );
    gRough = mix( gRough, 0.8, foam );
  }
  // cavities hold shade
  float cav = S[0].c.a * h.x + S[1].c.a * h.y + S[2].c.a * h.z + S[3].c.a * h.w;
  c *= 0.78 + 0.34 * cav;
  diffuseColor.rgb = c * vColor.rgb;
}`;

const BUMP = /* glsl */`
if ( uBumpOn > 0.0 ) {
  vec3 gn = normalize( vGN ), g = gSlope * 1.5;
  normal = normalize( normal - mat3( viewMatrix ) * ( g - gn * dot( g, gn ) ) );
}`;

const GLOW = /* glsl */`
if ( uGlow > 0.0 ) {
  float lit = texture2D( uGlowMap, ( vGW.xz - uGlowBox.xy ) / uGlowBox.zw ).g;
  totalEmissiveRadiance += uGlowColor * uGlow * lit * 3.0 * smoothstep( 0.5, 0.9, normalize( vGN ).y ) * diffuseColor.rgb;
}`;

/** Dress the terrain and the sea rocks. */
export function dressGround(m: THREE.MeshStandardMaterial, q: Quality) {
  const maps = groundMaps(q.textureSize >= 1024 ? 1024 : 512, q.anisotropy);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, lookUniforms, { uSoil: { value: maps.map }, uSoilGrad: { value: maps.grad } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCover; attribute float aRoad;\nvarying vec3 vGW; varying vec3 vGN; varying vec4 vCover; varying float vRoad;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vGN = normalize( mat3( modelMatrix ) * objectNormal ); vCover = aCover; vRoad = aRoad;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', ALBEDO)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= gRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMP}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GLOW}`);
  };
  m.customProgramCacheKey = () => 'ground';
  m.needsUpdate = true;
}
