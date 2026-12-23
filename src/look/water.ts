import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { HALL } from '../siteplan';
import { SHORE, shoreTexture } from '../models/terrain';
import type { Quality } from './quality';
import { lookUniforms } from './surfaces';
import { foamTexture, waterNormals } from './textures';

// The great tank: a planar mirror (columns, trusses and the lit roof doubled in
// the water), roughened by two scrolling normal maps, and clear enough to see
// the lining and the swimmers' legs when you look down into it.
// The smaller pools: the same water without a mirror of their own; they reflect
// a sketch of the roof worked out in the shader.
// The sea: reflects an analytic sky, with swell and surf that follow the depth
// of the water, read from a small map of the shore.

const COMMON = /* glsl */`
uniform sampler2D uNormal;
uniform float uTime;
uniform float uNormalScale;
uniform float uChop;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uWaterColor;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform float uAmbient;
varying vec3 vW;

vec3 waterNormal( vec2 p ) {
  vec2 uv0 = p / uNormalScale + vec2( uTime * 0.012, uTime * 0.007 );
  vec2 uv1 = p / ( uNormalScale * 2.7 ) - vec2( uTime * 0.005, -uTime * 0.009 );
  vec3 a = texture2D( uNormal, uv0 ).xyz * 2.0 - 1.0;
  vec3 b = texture2D( uNormal, uv1 ).xyz * 2.0 - 1.0;
  // a finer crinkle on top, let go before it can shimmer
  float px = max( length( dFdx( p ) ), length( dFdy( p ) ) );
  vec2 c = ( texture2D( uNormal, mat2( 0.8, 0.6, -0.6, 0.8 ) * p / ( uNormalScale * 0.31 ) + vec2( -uTime * 0.03, uTime * 0.024 ) ).xy * 2.0 - 1.0 ) * ( 1.0 - smoothstep( 0.05, 0.35, px ) );
  vec3 n = vec3( a.xy + b.xy + c * 0.55, a.z * b.z );
  return normalize( vec3( n.x * uChop, 1.0, n.y * uChop ) );
}
vec3 skyColor( vec3 dir ) {
  float t = pow( clamp( dir.y, 0.0, 1.0 ), 0.5 );
  return mix( uSkyHorizon, uSkyZenith, t );
}
`;

const VERT = /* glsl */`
uniform mat4 textureMatrix;
varying vec4 vUv;
varying vec3 vW;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = textureMatrix * vec4( position, 1.0 );
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

const POOL_BODY = /* glsl */`
  // Clear, greenish sea water: you see down into it from above, not across it.
  float graze = 1.0 - cosT;
  vec3 body = uWaterColor * uAmbient * ( 0.6 + 0.4 * graze );
  float F = 0.02 + 0.98 * pow( 1.0 - cosT, 5.0 );
  float mirror = clamp( F * 1.3 + 0.07, 0.0, 0.95 );
  vec3 col = mix( body, refl, mirror );
  float alpha = clamp( mix( 0.36, 0.97, smoothstep( 0.08, 0.8, graze ) ), 0.0, 1.0 );
`;

const POOL_FRAG = /* glsl */`
uniform sampler2D tDiffuse;
uniform float uDistort;
varying vec4 vUv;
${COMMON}
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = waterNormal( vW.xz );
  vec3 v = normalize( cameraPosition - vW );
  float cosT = clamp( dot( n, v ), 0.0, 1.0 );
  // Ripples tilt the reflected ray mostly toward and away from the viewer, so
  // reflections smear into vertical streaks, as in any photo of a pond.
  vec3 nv = ( viewMatrix * vec4( n, 0.0 ) ).xyz;
  vec2 uv = vUv.xy / vUv.w + vec2( nv.x * 0.35, nv.z * ( 1.0 + 2.0 * ( 1.0 - cosT ) ) ) * uDistort;
  vec3 refl = texture2D( tDiffuse, uv ).rgb;
  ${POOL_BODY}
  gl_FragColor = vec4( col, alpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const STILL_FRAG = /* glsl */`
uniform float uNight;
varying vec4 vUv;
${COMMON}
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
// What a ray leaving the water would meet: the glazed vaults between their ribs.
vec3 roofColor( vec3 p, vec3 d ) {
  float t = ( 58.0 - p.y ) / max( d.y, 0.03 );
  vec3 h = p + d * t;
  float blur = 0.06 + t * 0.0009;
  float bay = fract( -h.z / ${(HALL.d / HALL.bays).toFixed(3)} );
  float strip = fract( bay * 3.0 );
  float open = smoothstep( 0.1 - blur, 0.1 + blur, strip ) * ( 1.0 - smoothstep( 0.92 - blur, 0.92 + blur, strip ) );
  float nave = fract( h.x / 78.0 );
  open *= smoothstep( 0.02, 0.1, nave ) * ( 1.0 - smoothstep( 0.9, 0.98, nave ) ) * ( 1.0 - 0.7 * smoothstep( 0.06, 0.03, abs( nave - 0.5 ) ) );
  vec3 timber = mix( vec3( 0.34, 0.25, 0.15 ), vec3( 0.16, 0.1, 0.05 ), uNight ) * mix( uAmbient, 0.5, uNight * 0.4 );
  vec3 c = mix( timber, skyColor( d ) * 0.85, open );
  // or, if the ray is flatter than that, the walls: glazed toward the sea, seats and people on the land side, plaster at the ends
  float lit = mix( uAmbient, 0.3, uNight );
  float tx = ( d.x > 0.0 ? 160.0 - p.x : p.x ) / max( abs( d.x ), 1e-3 ), tz = ( d.z > 0.0 ? -p.z : p.z + ${HALL.d.toFixed(1)} ) / max( abs( d.z ), 1e-3 ), tw = max( min( tx, tz ), 0.0 );
  vec3 q = p + d * tw;
  float soft = 0.04 + tw * 0.0016, m = fract( q.z / 6.28 );
  vec3 plaster = vec3( 0.6, 0.55, 0.45 ) * lit;
  vec3 sea = mix( plaster, skyColor( vec3( d.x, 0.12, d.z ) ) * 0.9, smoothstep( 13.0, 16.0, q.y ) * ( 1.0 - smoothstep( 46.0, 50.0, q.y ) ) * smoothstep( 0.08 - soft, 0.08 + soft, m ) * ( 1.0 - smoothstep( 0.92 - soft, 0.92 + soft, m ) ) );
  vec3 land = mix( mix( plaster, vec3( 0.2, 0.1, 0.08 ) * lit, smoothstep( 12.5, 14.0, q.y ) ), vec3( 0.24, 0.18, 0.13 ) * lit, smoothstep( 18.0, 24.0, q.y ) );
  vec3 wall = tx < tz ? ( d.x > 0.0 ? land : sea ) : plaster;
  return mix( c, wall, smoothstep( 0.0, 1.0, ( t - tw ) / ( 6.0 + 0.1 * tw ) + 0.5 ) );
}
// The plunge lies in a room of its own under the stairs, open only toward the hall.
vec3 roomColor( vec3 p, vec3 d ) {
  float lit = mix( uAmbient, 0.32, uNight ), t = ( 13.4 - p.y ) / max( d.y, 0.02 );
  float tx = ( d.x > 0.0 ? 203.0 - p.x : p.x - 158.0 ) / max( abs( d.x ), 1e-3 ), tz = ( d.z > 0.0 ? -97.0 - p.z : p.z + 133.0 ) / max( abs( d.z ), 1e-3 ), tw = min( tx, tz );
  vec3 h = p + d * t, q = p + d * tw;
  vec3 ceil = vec3( 0.14, 0.095, 0.055 ) * lit * ( 0.6 + 0.6 * smoothstep( 0.2, 0.45, abs( fract( h.x / 3.0 ) - 0.5 ) ) );
  vec3 wall = mix( vec3( 0.13, 0.2, 0.16 ), vec3( 0.42, 0.38, 0.31 ), smoothstep( 8.6, 9.6, q.y ) ) * lit;
  if ( tx < tz && d.x < 0.0 ) wall = vec3( 0.62, 0.62, 0.58 ) * lit;
  return mix( ceil, wall, smoothstep( -1.5, 1.5, t - tw ) );
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = waterNormal( vW.xz );
  vec3 v = normalize( cameraPosition - vW );
  float cosT = clamp( dot( n, v ), 0.0, 1.0 );
  vec3 r = reflect( -v, n );
  r.y = abs( r.y );
  vec3 refl = vW.x > 158.0 ? roomColor( vW, r ) : roofColor( vW, r );
  ${POOL_BODY}
  gl_FragColor = vec4( col, alpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** How high (ft) the last of a wave runs up the sand: the sea and the beach (look/ground.ts) keep the same time. */
export const SWASH = /* glsl */`
float swash( vec2 p, float time, float patch_ ) { return 0.62 + 0.46 * sin( time * 0.5 + patch_ * 17.0 + p.y * 0.006 ) + 0.1 * sin( p.y * 0.11 + patch_ * 40.0 ); }
/** The lace of foam left on the thinnest water. */
float washLace( sampler2D web, vec2 p ) { return texture2D( web, p / 13.0 ).r * 0.62 + texture2D( web, p / 4.6 ).r * 0.38; }
`;

const OCEAN_FRAG = /* glsl */`
uniform sampler2D uShoreMap;
uniform sampler2D uFoam;
uniform vec4 uShoreBox;
uniform vec3 uFoamColor;
${COMMON}
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
${SWASH}
float depthAt( vec2 p ) {
  vec2 suv = ( p - uShoreBox.xy ) / uShoreBox.zw;
  float inMap = step( 0.0, suv.x ) * step( suv.x, 1.0 ) * step( 0.0, suv.y ) * step( suv.y, 1.0 );
  return mix( 15.0, -texture2D( uShoreMap, clamp( suv, 0.0, 1.0 ) ).r, inMap );
}
// One train of waves: slope added to s, height to h. Crests are sharper than troughs.
void train( vec2 p, vec2 dir, float len, float steep, float speed, float px, inout vec2 s, inout float h ) {
  float k = 6.2832 / len, ph = dot( p, dir ) * k - uTime * speed, keep = 1.0 - smoothstep( 0.2, 0.5, px / len );
  float c = sin( ph ), peak = exp( c * 1.2 - 1.2 );
  s += dir * cos( ph ) * peak * steep * 1.7 * keep; h += peak * steep * keep;
}
void main() {
  // no sea inside the Baths
  if ( vW.x > -0.5 && vW.x < 254.0 && vW.z > -${HALL.d.toFixed(1)} && vW.z < 0.3 ) discard;
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz;
  float depth = depthAt( p ), dist = length( cameraPosition - vW ), px = max( length( dFdx( p ) ), length( dFdy( p ) ) );
  vec4 broad = texture2D( uFoam, p / 610.0 );
  // the swell bends round the headland, and its crests are never quite straight
  vec2 q = p + ( vec2( broad.b, texture2D( uFoam, p.yx / 730.0 + 0.3 ).b ) - 0.5 ) * 130.0;
  float gust = smoothstep( 0.3, 0.7, texture2D( uFoam, p / 1900.0 + uTime * 0.0007 ).b );
  vec2 s = vec2( 0.0 ); float h = 0.0;
  train( q, vec2( 0.98, 0.17 ), 118.0, 0.105, 0.62, px, s, h );
  train( q, vec2( 0.91, -0.41 ), 63.0, 0.075, 0.86, px, s, h );
  train( q, vec2( 0.83, 0.56 ), 31.0, 0.07, 1.25, px, s, h );
  float swellH = h;
  train( q * 1.03, vec2( 0.97, -0.24 ), 17.0, 0.06 + 0.04 * gust, 1.75, px, s, h );
  train( q * 0.97 + broad.rg * 4.0, vec2( 0.6, 0.8 ), 9.5, 0.05 + 0.05 * gust, 2.4, px, s, h );
  // wind ripples over it all: three sizes, turned so no tile lines up
  float fine = 1.0 - smoothstep( 0.6, 3.5, px );
  vec2 r1 = texture2D( uNormal, p / 23.0 + vec2( uTime * 0.021, uTime * 0.006 ) ).xy - 0.5;
  vec2 r2 = texture2D( uNormal, mat2( 0.8, -0.6, 0.6, 0.8 ) * p / 61.0 - vec2( -uTime * 0.012, uTime * 0.008 ) ).xy - 0.5;
  vec2 r3 = texture2D( uNormal, mat2( 0.3, 0.954, -0.954, 0.3 ) * p / 7.3 + vec2( uTime * 0.05, 0.0 ) ).xy - 0.5;
  s += ( r1 * 0.34 + r2 * 0.36 + r3 * 0.2 * fine ) * ( 0.7 + 0.6 * gust );
  // Breakers. Lines of equal depth march shoreward; f runs from 0 at a breaking crest to 1 at the next.
  vec2 e = vec2( 9.0, 0.0 );
  vec2 toDeep = vec2( depthAt( p + e.xy ) - depthAt( p - e.xy ), depthAt( p + e.yx ) - depthAt( p - e.yx ) );
  float shoal = length( toDeep ) / 18.0; toDeep /= max( length( toDeep ), 1e-3 );
  float ph = depth * 0.12 + uTime * 0.105 + ( broad.b - 0.5 ) * 0.9 + ( texture2D( uFoam, p / 170.0 ).b - 0.5 ) * 0.34, f = fract( ph ), id = floor( ph );
  float set = texture2D( uFoam, vec2( dot( p, vec2( -toDeep.y, toDeep.x ) ) / 520.0 + id * 0.37, id * 0.21 ) ).b;
  float surf = smoothstep( 0.27, 0.5, set ) * ( 1.0 - smoothstep( 6.0, 12.5, depth ) ) * smoothstep( 0.1, 1.2, depth ) * smoothstep( 0.004, 0.02, shoal );
  // the standing face just ahead of the crest shades it
  float face = smoothstep( 0.9, 1.0, f ) * surf;
  s += toDeep * face * 0.75;
  float dim = smoothstep( 260.0, 3600.0, dist );
  s *= 1.0 - 0.75 * dim;
  vec3 n = normalize( vec3( -s.x, 1.0, -s.y ) );
  vec3 v = normalize( cameraPosition - vW );
  // facets turned away are hidden by the wave in front: never look at the back of one
  float cosT = max( dot( n, v ), 0.03 + 0.05 * dim );
  float F = 0.02 + 0.98 * pow( 1.0 - cosT, 5.0 );
  F *= mix( 1.0, 0.62, smoothstep( 80.0, 900.0, dist ) ) * mix( 0.4, 1.0, smoothstep( 0.0, 1.8, depth ) );
  vec3 r = reflect( -v, n );
  r.y = abs( r.y ) + 0.04;
  vec3 refl = skyColor( normalize( r ) );
  // the sun's path: tight sparkles near, a broad sheen far off
  float gloss = mix( 420.0, 70.0, smoothstep( 40.0, 1500.0, dist ) );
  vec3 spec = uSunColor * pow( max( dot( normalize( r ), uSunDir ), 0.0 ), gloss ) * gloss * 0.013;
  vec3 deep = uWaterColor * mix( vec3( 0.86, 0.94, 1.12 ), vec3( 1.12, 1.1, 0.98 ), broad.b );
  vec3 body = mix( uWaterColor * vec3( 2.9, 2.15, 1.6 ), deep, smoothstep( 0.4, 11.0, depth ) ) * uAmbient;
  // over the last few feet the sand shows through
  body = mix( body, vec3( 0.3, 0.215, 0.125 ) * uAmbient, 0.92 * exp( -max( depth, 0.0 ) * 0.8 ) );
  // sunlight through the thin tops of the waves, and through the face of a breaker
  body += vec3( 0.06, 0.24, 0.2 ) * ( smoothstep( 0.05, 0.2, swellH ) * 0.35 + face * 1.4 ) * uAmbient * ( 0.4 + 0.6 * max( dot( v.xz, -uSunDir.xz ), 0.0 ) + 0.3 );
  vec3 col = mix( body, refl, F ) + spec;
  // Foam: whole on the crest, torn to lace behind it, gone before the next.
  vec2 drift = vec2( uTime * 0.012, -uTime * 0.008 );
  vec4 web = texture2D( uFoam, p / 37.0 + drift ), web2 = texture2D( uFoam, mat2( 0.6, 0.8, -0.8, 0.6 ) * p / 13.0 - drift );
  float lace = web.r * 0.6 + web2.r * 0.4, bubbles = 0.74 + 0.36 * web2.g;
  // close by, the strands themselves are lace
  float close_ = 1.0 - smoothstep( 0.03, 0.16, px );
  if ( close_ > 0.0 ) { vec4 web3 = texture2D( uFoam, mat2( 0.28, -0.96, 0.96, 0.28 ) * p / 4.6 + drift * 2.0 ); lace = mix( lace, lace * 0.66 + web3.r * 0.36, close_ ); bubbles = mix( bubbles, 0.6 + 0.5 * web3.g, close_ * 0.7 ); }
  lace = mix( washLace( uFoam, p ), lace, smoothstep( 0.1, 1.5, depth ) );
  float far2 = smoothstep( 1.0, 6.0, px ); lace = mix( lace, 0.55, far2 * 0.7 );
  float amount = surf * ( smoothstep( 0.94, 0.975, f ) + ( 1.0 - smoothstep( 0.0, 0.1, f ) ) + 0.9 * exp( -f * 3.3 ) );
  // old foam idling inside the surf line, and round the feet of the rocks
  amount = max( amount, 0.42 * ( 1.0 - smoothstep( 2.0, 9.0, depth ) ) * smoothstep( 0.36, 0.62, broad.b + web.b * 0.4 - 0.2 ) );
  // the wash running up the sand
  float below = depth + swash( p, uTime, broad.b );
  amount = max( amount, max( 0.62 * exp( -below * 0.55 ), 0.85 * smoothstep( 0.16, 0.4, shoal ) * ( 1.0 - smoothstep( 0.6, 1.9, depth ) ) ) );
  // a few whitecaps out where it is blowing
  amount = max( amount, 0.55 * smoothstep( 0.27, 0.36, h ) * gust * smoothstep( 0.5, 0.6, web.b ) );
  float foam = smoothstep( 1.02 - amount, 1.3 - amount * 0.92, lace );
  col = mix( col, uFoamColor * uAmbient * bubbles, foam * mix( 0.5, 0.96, smoothstep( 0.3, 0.9, amount ) ) );
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

function waterUniforms(normals: THREE.Texture) {
  return {
    uNormal: { value: normals },
    uTime: { value: 0 },
    uNormalScale: { value: 22 },
    uChop: { value: 0.35 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 1, 1) },
    uWaterColor: { value: new THREE.Color('#2e5a52') },
    uSkyHorizon: { value: new THREE.Color('#c9d8e6') },
    uSkyZenith: { value: new THREE.Color('#5d8fc6') },
    uAmbient: { value: 1 },
  };
}

export interface WaterSurfaces {
  tank: Reflector;
  ocean: THREE.Mesh;
  update(dt: number): void;
  /** Window size in CSS pixels and the renderer's current pixel ratio. */
  setSize(w: number, h: number, pixelRatio: number): void;
  /** Sun direction and colors from the atmosphere. */
  setLight(o: { sunDir: THREE.Vector3; sunColor: THREE.Color; horizon: THREE.Color; zenith: THREE.Color; ambient: number; night: number }): void;
}

/**
 * Can any of this sphere be seen reflected in the great tank? Its mirror image
 * lies as far below the water as it stands above; follow the sight line from
 * the eye to that image and see where it crosses the surface. Ripples bend the
 * reflection a little, so allow a few feet of slack.
 */
function seenInMirror(s: THREE.Sphere, eye: THREE.Vector3, h: number, w: number, tank: THREE.Box3) {
  if (s.center.y + s.radius < w) return false; // under the water
  // The image reaches from d0 to d1 below the surface. A point of it at depth d,
  // seen from height h, shows where the sight line crosses the water: h/(h+d)
  // of the way out to it.
  const d0 = Math.max(0, s.center.y - w - s.radius), d1 = s.center.y - w + s.radius;
  const t0 = h / (h + d0), t1 = h / (h + d1);
  const ax = eye.x + (s.center.x - eye.x) * t0, az = eye.z + (s.center.z - eye.z) * t0;
  const bx = eye.x + (s.center.x - eye.x) * t1, bz = eye.z + (s.center.z - eye.z) * t1;
  const pad = s.radius * t0 + 6;
  return Math.max(ax, bx) > tank.min.x - pad && Math.min(ax, bx) < tank.max.x + pad
    && Math.max(az, bz) > tank.min.z - pad && Math.min(az, bz) < tank.max.z + pad;
}

export function buildWater(tankMesh: THREE.Mesh, stillMeshes: THREE.Mesh[], oceanMesh: THREE.Mesh, q: Quality): WaterSurfaces {
  const normals = waterNormals(q.tier === 'low' ? 256 : 512);
  // The ripples blur the mirror anyway, so it never needs more than about one
  // texel per CSS pixel, even on high-DPI screens.
  const res = (pixelRatio: number) => Math.min(pixelRatio, q.reflectionMaxRatio) * q.reflectionScale;
  const pr = res(q.pixelRatio);

  // --- The great tank ------------------------------------------------------------------
  const tankGeo = tankMesh.geometry.clone();
  const tank = new Reflector(tankGeo, {
    textureWidth: Math.round(innerWidth * pr),
    textureHeight: Math.round(innerHeight * pr),
    clipBias: 0.002,
    multisample: q.reflectionMsaa,
    shader: {
      name: 'GreatTank',
      uniforms: {
        ...THREE.UniformsLib.fog,
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uDistort: { value: 0.012 },
        ...waterUniforms(normals),
      },
      vertexShader: VERT,
      fragmentShader: POOL_FRAG,
    },
  });
  const lm = tank.material as THREE.ShaderMaterial;
  lm.fog = true;
  lm.transparent = true;
  lm.depthWrite = false;
  lm.uniforms.uWaterColor.value.set('#3f7468');
  lm.uniforms.uNormalScale.value = 17;
  lm.uniforms.uChop.value = 0.13;
  lm.uniforms.uDistort.value = 0.03;
  tank.renderOrder = 1;
  tank.position.copy(tankMesh.position);
  tank.rotation.copy(tankMesh.rotation);
  tank.userData.noPick = false;
  tankMesh.parent!.add(tank);
  tankMesh.parent!.remove(tankMesh);
  // The mirror is drawn from inside the tank's own draw call. Skip it in
  // passes that only want the scene's depth or normals (ambient occlusion),
  // refresh it every other frame on phones, and draw into it only what can
  // actually be seen in the water from where the viewer stands.
  let frameN = 0;
  const draw = tank.onBeforeRender;
  const hidden: THREE.Object3D[] = [];
  const mirror = new THREE.Box3();
  const sphere = new THREE.Sphere();
  const eye = new THREE.Vector3();
  tank.onBeforeRender = function (renderer, scene, camera, ...rest) {
    if (scene.overrideMaterial) return;
    if (q.reflectionEvery > 1 && frameN++ % q.reflectionEvery !== 0) return;
    tank.geometry.computeBoundingBox();
    mirror.copy(tank.geometry.boundingBox!).applyMatrix4(tank.matrixWorld);
    const w = mirror.max.y;
    eye.setFromMatrixPosition(camera.matrixWorld);
    const h = eye.y - w;
    if (h > 0.1) {
      scene.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || m === tank || !m.frustumCulled || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
        const g = m.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        sphere.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld);
        if (sphere.radius > 2500) return; // sky, sea
        // the hall has walls: nothing outside them shows in the tank
        const c = sphere.center, k = sphere.radius;
        if (c.x + k < -5 || c.x - k > 260 || c.z + k < -HALL.d - 5 || c.z - k > 5 || m.userData.noMirror) { m.visible = false; hidden.push(m); return; }
        if (!seenInMirror(sphere, eye, h, w, mirror)) { m.visible = false; hidden.push(m); }
      });
    }
    draw.call(this, renderer, scene, camera, ...rest);
    for (const m of hidden) m.visible = true;
    hidden.length = 0;
  };

  // --- Smaller pools ---------------------------------------------------------------
  const sm = new THREE.ShaderMaterial({
    name: 'StillPools',
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), textureMatrix: { value: new THREE.Matrix4() }, uNight: { value: 0 }, ...waterUniforms(normals) },
    vertexShader: VERT,
    fragmentShader: STILL_FRAG,
    fog: true,
    transparent: true,
    depthWrite: false,
  });
  sm.uniforms.uWaterColor.value.set('#4d8577');
  sm.uniforms.uNormalScale.value = 14;
  sm.uniforms.uChop.value = 0.085;
  for (const m of stillMeshes) { m.material = sm; m.renderOrder = 1; m.userData.dynamic = true; }

  // --- Ocean -------------------------------------------------------------------
  const foam = foamTexture(q.tier === 'low' ? 256 : 512);
  lookUniforms.uWeb.value = foam;
  const om = new THREE.ShaderMaterial({
    name: 'Pacific',
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      textureMatrix: { value: new THREE.Matrix4() },
      uShoreMap: { value: shoreTexture() },
      uShoreBox: { value: new THREE.Vector4(SHORE.x, SHORE.z, SHORE.w, SHORE.d) },
      uFoam: { value: foam },
      uFoamColor: { value: new THREE.Color('#eef2ee') },
      ...waterUniforms(normals),
    },
    vertexShader: VERT,
    fragmentShader: OCEAN_FRAG,
    fog: true,
  });
  om.uniforms.uWaterColor.value.set('#234a56');
  oceanMesh.material = om;
  oceanMesh.receiveShadow = false;
  oceanMesh.userData.noMirror = true;

  const mats = [lm, sm, om];
  return {
    tank,
    ocean: oceanMesh,
    update(dt) {
      for (const m of mats) m.uniforms.uTime.value += dt;
      lookUniforms.uPoolTime.value += dt;
    },
    setSize(w, h, pixelRatio) {
      const k = res(pixelRatio);
      tank.getRenderTarget().setSize(Math.round(w * k), Math.round(h * k));
      frameN = 0; // redraw the reflection on the next frame
    },
    setLight({ sunDir, sunColor, horizon, zenith, ambient, night }) {
      sm.uniforms.uNight.value = night;
      for (const m of mats) {
        m.uniforms.uSunDir.value.copy(sunDir);
        m.uniforms.uSunColor.value.copy(sunColor);
        m.uniforms.uSkyHorizon.value.copy(horizon);
        m.uniforms.uSkyZenith.value.copy(zenith);
        // the pools stay lit by the lamps when the sea goes dark
        m.uniforms.uAmbient.value = m === om ? ambient : Math.max(ambient, night * 0.5);
      }
    },
  };
}
