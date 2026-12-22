import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { HALL } from '../siteplan';
import { SHORE, shoreTexture } from '../models/terrain';
import type { Quality } from './quality';
import { waterNormals } from './textures';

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
  vec3 n = vec3( a.xy + b.xy, a.z * b.z );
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
  float alpha = clamp( mix( 0.5, 0.97, smoothstep( 0.1, 0.75, graze ) ), 0.0, 1.0 );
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
  // beyond the ends and sides of the roof: walls
  float inX = step( 0.0, h.x ) * step( h.x, 236.0 ), inZ = step( h.z, 0.0 ) * step( -${HALL.d.toFixed(1)}, h.z );
  return mix( vec3( 0.5, 0.45, 0.36 ) * mix( uAmbient, 0.25, uNight ), c, inX * inZ * smoothstep( 0.03, 0.16, d.y ) );
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = waterNormal( vW.xz );
  vec3 v = normalize( cameraPosition - vW );
  float cosT = clamp( dot( n, v ), 0.0, 1.0 );
  vec3 r = reflect( -v, n );
  r.y = abs( r.y );
  vec3 refl = roofColor( vW, r );
  ${POOL_BODY}
  gl_FragColor = vec4( col, alpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const OCEAN_FRAG = /* glsl */`
uniform sampler2D uShoreMap;
uniform vec4 uShoreBox;
uniform vec3 uFoamColor;
${COMMON}
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main() {
  // no sea inside the Baths
  if ( vW.x > -0.5 && vW.x < 254.0 && vW.z > -${HALL.d.toFixed(1)} && vW.z < 0.3 ) discard;
  #include <logdepthbuf_fragment>
  vec2 suv = ( vW.xz - uShoreBox.xy ) / uShoreBox.zw;
  float inMap = step( 0.0, suv.x ) * step( suv.x, 1.0 ) * step( 0.0, suv.y ) * step( suv.y, 1.0 );
  float depth = mix( 15.0, -texture2D( uShoreMap, clamp( suv, 0.0, 1.0 ) ).r, inMap );
  float dist = length( cameraPosition - vW );
  // Two copies of the ripple field, one rotated and rescaled, blended by a slow
  // large-scale mask so the repeat never lines up into a visible grid.
  vec2 rp = mat2( 0.8, -0.6, 0.6, 0.8 ) * vW.xz * 1.37 + 91.0;
  float mask = smoothstep( 0.3, 0.7, texture2D( uNormal, vW.xz / 900.0 ).x );
  vec3 n = normalize( mix( waterNormal( vW.xz ), waterNormal( rp ), mask ) );
  // Pacific swell rolling in from the west, bent a little by a slow noise
  float bend = texture2D( uNormal, vW.xz / 1300.0 ).x * 9.0;
  float ph = vW.x * 0.055 + vW.z * 0.012 + bend - uTime * 0.62;
  float swell = cos( ph ) * 0.16 + cos( ph * 0.53 + 1.7 ) * 0.1;
  n = normalize( n + vec3( swell, 0.0, swell * 0.25 ) );
  n = normalize( mix( n, vec3( 0.0, 1.0, 0.0 ), smoothstep( 150.0, 2600.0, dist ) * 0.9 ) );
  vec3 v = normalize( cameraPosition - vW );
  float cosT = clamp( dot( n, v ), 0.0, 1.0 );
  float F = 0.02 + 0.98 * pow( 1.0 - cosT, 5.0 );
  vec3 r = reflect( -v, n );
  r.y = abs( r.y );
  vec3 refl = skyColor( r );
  vec3 spec = uSunColor * pow( max( dot( r, uSunDir ), 0.0 ), 260.0 ) * 4.0;
  vec3 body = mix( uWaterColor * vec3( 1.5, 1.75, 1.6 ), uWaterColor, smoothstep( 0.5, 13.0, depth ) ) * uAmbient;
  // the backs of the swell let green light through
  body += uWaterColor * vec3( 0.3, 0.9, 0.7 ) * max( 0.0, sin( ph ) ) * 0.35 * uAmbient;
  vec3 col = mix( body, refl, F ) + spec;
  // Breakers: lines that run in as the bottom shoals, torn up by noise; a wash at the edge.
  float tear = texture2D( uNormal, vW.xz / 29.0 + vec2( uTime * 0.01, 0.0 ) ).x;
  float tear2 = texture2D( uNormal, vW.xz / 8.5 - vec2( uTime * 0.02, 0.0 ) ).y;
  float line = sin( depth * 0.85 + uTime * 0.75 + bend * 0.7 );
  float breaker = smoothstep( 0.45, 0.98, line + ( tear - 0.5 ) * 1.5 ) * ( 1.0 - smoothstep( 5.0, 13.5, depth ) );
  float lace = smoothstep( 0.54, 0.74, tear * 0.55 + tear2 * 0.55 ) * ( 1.0 - smoothstep( 2.0, 11.0, depth ) ) * 0.6;
  float wash = 1.0 - smoothstep( 0.0, 1.6 + sin( uTime * 0.6 + bend * 3.0 ) * 0.9 + tear * 1.4, depth );
  float caps = smoothstep( 0.79, 0.86, tear * 0.6 + tear2 * 0.4 ) * smoothstep( 0.6, 1.0, sin( ph ) ) * 0.4 * ( 1.0 - smoothstep( 500.0, 1800.0, dist ) );
  col = mix( col, uFoamColor * uAmbient, clamp( breaker * ( 0.5 + tear2 * 0.6 ) + lace + wash * 0.9 + caps, 0.0, 1.0 ) * ( 0.8 + 0.2 * tear2 ) );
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
  lm.uniforms.uChop.value = 0.17;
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
  sm.uniforms.uChop.value = 0.13;
  for (const m of stillMeshes) { m.material = sm; m.renderOrder = 1; m.userData.dynamic = true; }

  // --- Ocean -------------------------------------------------------------------
  const om = new THREE.ShaderMaterial({
    name: 'Pacific',
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      textureMatrix: { value: new THREE.Matrix4() },
      uShoreMap: { value: shoreTexture() },
      uShoreBox: { value: new THREE.Vector4(SHORE.x, SHORE.z, SHORE.w, SHORE.d) },
      uFoamColor: { value: new THREE.Color('#eef2ee') },
      ...waterUniforms(normals),
    },
    vertexShader: VERT,
    fragmentShader: OCEAN_FRAG,
    fog: true,
  });
  om.uniforms.uWaterColor.value.set('#1d4a55');
  om.uniforms.uNormalScale.value = 53;
  om.uniforms.uChop.value = 0.42;
  oceanMesh.material = om;
  oceanMesh.receiveShadow = false;
  oceanMesh.userData.noMirror = true;

  const mats = [lm, sm, om];
  return {
    tank,
    ocean: oceanMesh,
    update(dt) {
      for (const m of mats) m.uniforms.uTime.value += dt;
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
