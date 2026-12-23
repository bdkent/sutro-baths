import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { Quality } from './quality';
import type { Sun } from './sun';
import { fbm } from './textures';

// Sky, sun, fog, image-based light and shadows for three times of day:
//
//   day   - a clear summer afternoon, about 3 pm: sun high in the south-west, through the roof
//   dusk  - sunset over the Pacific with the lamps just switched on
//   night - a dark sky over a hall lit by its arc lamps
//
// Units are feet, +x east, +z south. Sun directions point from the ground to the sun.

export type TimeOfDay = 'day' | 'dusk' | 'night';

interface Preset {
  sunElev: number; // degrees
  sunAz: number; // degrees clockwise from north
  sunColor: string;
  sunIntensity: number;
  turbidity: number;
  rayleigh: number;
  mie: number;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  env: number;
  fog: string;
  fogDensity: number;
  exposure: number;
  horizon: string;
  zenith: string;
  waterAmbient: number;
  clouds: string;
  cloudOpacity: number;
}

const PRESETS: Record<TimeOfDay, Preset> = {
  day: {
    sunElev: 46, sunAz: 232, sunColor: '#fff3e2', sunIntensity: 6.0,
    turbidity: 3.2, rayleigh: 1.1, mie: 0.004,
    // Under all that glass the shade is bright: light bounced off water, planks and pale paint.
    hemiSky: '#eceae6', hemiGround: '#dccaa6', hemi: 0.8, env: 0.12,
    // Salt haze off the sea softens the horizon and the far end of the hall.
    fog: '#d3dde6', fogDensity: 0.0003, exposure: 0.8,
    horizon: '#cfdce6', zenith: '#4f86c4', waterAmbient: 1, clouds: '#ffffff', cloudOpacity: 0.95,
  },
  dusk: {
    sunElev: 1.2, sunAz: 298, sunColor: '#ff9a52', sunIntensity: 3.2,
    turbidity: 7, rayleigh: 2.6, mie: 0.006,
    hemiSky: '#8f8fb8', hemiGround: '#6e5440', hemi: 0.25, env: 0.45,
    fog: '#8e7674', fogDensity: 0.00026, exposure: 1.1,
    horizon: '#e9a679', zenith: '#3c4f80', waterAmbient: 0.55, clouds: '#f0a07a', cloudOpacity: 0.5,
  },
  night: {
    // A waxing moon in the south-east: a faint, cool key light that gives the
    // roofs and rocks their shape beside the glowing glass.
    sunElev: 34, sunAz: 150, sunColor: '#8ea4d6', sunIntensity: 0.8,
    turbidity: 2, rayleigh: 0.5, mie: 0.003,
    hemiSky: '#3c4c80', hemiGround: '#2a2218', hemi: 0.12, env: 0.1,
    fog: '#0c0d16', fogDensity: 0.00032, exposure: 1.2,
    horizon: '#1c2036', zenith: '#050a1a', waterAmbient: 0.06, clouds: '#000000', cloudOpacity: 0,
  },
};

function dirFrom(elevDeg: number, azDeg: number) {
  const e = THREE.MathUtils.degToRad(elevDeg), a = THREE.MathUtils.degToRad(azDeg);
  // North is -z, east is +x.
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
}

function nightDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#040917') },
      uHorizon: { value: new THREE.Color('#161c30') },
      uGlow: { value: new THREE.Color('#2e2420') },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize( position );
        vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uZenith, uHorizon, uGlow;
      varying vec3 vDir;
      void main() {
        float h = max( vDir.y, 0.0 );
        vec3 c = mix( uHorizon, uZenith, pow( h, 0.45 ) );
        // The lit hall's own glow lifting the haze near the horizon.
        c += uGlow * exp( -h * 9.0 );
        gl_FragColor = vec4( c, 1.0 );
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 16), mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

function starField() {
  const pts: number[] = [];
  const cols: number[] = [];
  let s = 12345;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const u = r() * Math.PI * 2, v = Math.asin(0.05 + r() * 0.95);
    const R = 5500;
    pts.push(Math.cos(u) * Math.cos(v) * R, Math.sin(v) * R, Math.sin(u) * Math.cos(v) * R);
    // Haze off the sea and the glow of the hall wash out all but the brighter stars.
    const b = 0.12 + Math.pow(r(), 4) * 0.9;
    cols.push(b, b, b * 1.1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.5, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
  p.frustumCulled = false;
  return p;
}

/**
 * Broken cloud on one big plane high overhead. The texture holds broad shapes and
 * billows; the shader eats the edges of the one with the other and lights the
 * result by marching toward the sun through it, so sunward edges are bright and
 * thick middles softly grey.
 */
function cloudLayer(size: number) {
  const base = fbm(size, 3, 5, 4242), wisp = fbm(size, 5, 6, 4343, 11), bill = fbm(size, 11, 5, 4444);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = base[i] * 255; data[i * 4 + 1] = (1 - Math.abs(bill[i] * 2 - 1)) * 255; data[i * 4 + 2] = wisp[i] * 255; data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTex: { value: tex },
      uOffset: { value: new THREE.Vector2() },
      uColor: { value: new THREE.Color('#ffffff') },
      uShade: { value: new THREE.Color('#b7c2cf') },
      uOpacity: { value: 0.85 },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uHorizon: { value: new THREE.Color('#cfdce6') },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vW;
      void main() {
        vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex; uniform vec2 uOffset; uniform vec3 uColor, uShade, uSun, uHorizon; uniform float uOpacity;
      varying vec2 vUv; varying vec3 vW;
      float broad( vec2 uv ) { return smoothstep( 0.5, 0.78, texture2D( uTex, uv ).r * 0.8 + texture2D( uTex, uv * 3.1 + 0.2 ).r * 0.2 ); }
      float density( vec2 uv ) {
        vec2 w = ( texture2D( uTex, uv * 2.3 ).rb - 0.5 ) * 0.03;
        float d = broad( uv + w ), a = texture2D( uTex, uv * 3.7 + w * 3.0 ).g, b = texture2D( uTex, uv * 11.0 + 0.4 ).g;
        return max( 0.0, d - ( 1.0 - d * 0.7 ) * ( ( 1.0 - a ) * 0.52 + ( 1.0 - b ) * 0.3 ) );
      }
      void main() {
        vec2 uv = vUv * 2.2 + uOffset;
        vec3 view = normalize( vW - cameraPosition );
        float d = density( uv ), far = length( vW.xz - cameraPosition.xz );
        // high streaks of ice cloud above
        float hi = smoothstep( 0.5, 0.85, texture2D( uTex, vUv * vec2( 1.1, 4.4 ) + uOffset * 0.4 ).b ) * smoothstep( 0.42, 0.62, texture2D( uTex, vUv * 1.7 + 0.6 ).r ) * 0.34;
        if ( d + hi < 0.003 ) discard;
        vec2 toSun = normalize( uSun.xz + 1e-4 ) * 0.0055;
        float occ = 0.0;
        for ( int i = 1; i <= 5; i++ ) occ += broad( uv + toSun * float( i ) * ( 0.6 + 0.3 * float( i ) ) );
        // shade gathers slowly through the thickness; thin parts let the light on through
        float lit = mix( exp( -occ * 0.33 ), 1.0, 0.25 ), thick = 1.0 - exp( -d * 3.2 );
        float toward = max( dot( view, uSun ), 0.0 );
        vec3 col = mix( uShade, uColor, clamp( lit * 1.15 + ( 1.0 - thick ) * 0.5, 0.0, 1.0 ) );
        col += uColor * pow( toward, 7.0 ) * ( 1.0 - thick ) * 0.35;
        float a = max( 1.0 - exp( -d * 7.0 ), 0.0 );
        col = mix( uColor, col, a / max( a + hi, 1e-3 ) ); a = a + hi * ( 1.0 - a );
        // Distant clouds sink into the horizon haze.
        col = mix( col, uHorizon, smoothstep( 2500.0, 7000.0, far ) * 0.7 );
        // The camera's far plane is 8000 ft away: be gone well before it.
        gl_FragColor = vec4( col, a * ( 1.0 - smoothstep( 4000.0, 7200.0, far ) ) * uOpacity );
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), mat);
  m.rotation.x = Math.PI / 2;
  m.position.y = 2600;
  m.frustumCulled = false;
  m.renderOrder = -5;
  return m;
}

/**
 * The ocean is clipped at the camera's far plane, which from the bluff leaves
 * a sliver of below-horizon sky. A fog-colored band around the viewer, fading
 * out at eye level, closes the gap so the sea runs to the horizon.
 */
function horizonSkirt() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.BackSide,
    uniforms: { uColor: { value: new THREE.Color() }, uEye: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4( position, 1.0 );
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uEye;
      varying vec3 vW;
      void main() {
        float a = 1.0 - smoothstep( uEye - 60.0, uEye + 120.0, vW.y );
        gl_FragColor = vec4( uColor, a );
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(7200, 7200, 6000, 48, 1, true), mat);
  m.frustumCulled = false;
  m.renderOrder = 5;
  return m;
}

export interface Atmosphere {
  time: TimeOfDay;
  sunDir: THREE.Vector3;
  preset: Preset;
  set(time: TimeOfDay): void;
  /** Keep the shadow box centered on the viewer. */
  update(dt: number, viewer: THREE.Vector3): void;
}

export function createAtmosphere(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, sun: Sun, q: Quality,
): Atmosphere {
  const sky = new Sky();
  sky.scale.setScalar(7000);
  const su = sky.material.uniforms;
  su.mieDirectionalG.value = 0.8;
  scene.add(sky);

  const dome = nightDome();
  const stars = starField();
  const clouds = cloudLayer(q.tier === 'low' ? 256 : 512);
  const skirt = horizonSkirt();
  // Sky layers are far beyond the reach of depth precision; keep them out of the AO pass.
  for (const o of [sky, dome, stars, clouds, skirt]) o.userData.noAO = true;
  scene.add(dome, stars, clouds, skirt);

  const hemi = new THREE.HemisphereLight('#dfe9f5', '#b8a888', 0.4);
  scene.add(hemi);

  // Shadows: two boxes that follow the viewer (look/sun.ts).
  sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
  sun.shadow.normalBias = 2; // texels
  sun.shadow.near = q.shadowNear;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  let envRT: THREE.WebGLRenderTarget | null = null;

  const sunDir = new THREE.Vector3();
  const atm: Atmosphere = {
    time: 'day',
    sunDir,
    preset: PRESETS.day,
    set(time) {
      const p = PRESETS[time];
      atm.time = time;
      atm.preset = p;
      sunDir.copy(dirFrom(p.sunElev, p.sunAz));
      su.turbidity.value = p.turbidity;
      su.rayleigh.value = p.rayleigh;
      su.mieCoefficient.value = p.mie;
      su.sunPosition.value.copy(sunDir);
      sky.visible = time !== 'night';
      dome.visible = time === 'night';
      stars.visible = time === 'night';
      clouds.visible = time !== 'night';
      const cu = (clouds.material as THREE.ShaderMaterial).uniforms;
      cu.uColor.value.set(p.clouds);
      cu.uShade.value.set(time === 'dusk' ? '#5d4a62' : '#aeb8c6');
      cu.uOpacity.value = p.cloudOpacity;
      cu.uSun.value.copy(sunDir);
      cu.uHorizon.value.set(p.horizon);

      sun.color.set(p.sunColor);
      sun.intensity = p.sunIntensity;
      sun.visible = p.sunIntensity > 0;
      hemi.color.set(p.hemiSky);
      hemi.groundColor.set(p.hemiGround);
      hemi.intensity = p.hemi;
      scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);
      scene.background = new THREE.Color(time === 'night' ? '#040917' : p.fog);
      renderer.toneMappingExposure = p.exposure;

      // Image-based light from the current sky.
      envScene.clear();
      if (time === 'night') {
        const d = nightDome();
        (d.material as THREE.ShaderMaterial).uniforms.uGlow.value.set('#3a3026');
        envScene.add(d);
      } else {
        const s2 = new Sky();
        s2.scale.setScalar(1000);
        Object.assign(s2.material.uniforms.turbidity, { value: p.turbidity });
        Object.assign(s2.material.uniforms.rayleigh, { value: p.rayleigh });
        Object.assign(s2.material.uniforms.mieCoefficient, { value: p.mie });
        s2.material.uniforms.mieDirectionalG.value = 0.8;
        s2.material.uniforms.sunPosition.value.copy(sunDir);
        envScene.add(s2);
        // Warm ground bounce for the lower hemisphere.
        const ground = new THREE.Mesh(
          new THREE.CircleGeometry(900, 24),
          new THREE.MeshBasicMaterial({ color: time === 'dusk' ? '#4a3a2c' : '#bfae8c', side: THREE.DoubleSide }),
        );
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -5;
        envScene.add(ground);
      }
      envRT?.dispose();
      envRT = pmrem.fromScene(envScene, 0, 1, 2000);
      scene.environment = envRT.texture;
      scene.environmentIntensity = p.env;
    },
    update(dt, viewer) {
      (clouds.material as THREE.ShaderMaterial).uniforms.uOffset.value.x += dt * 0.0012;
      clouds.position.x = viewer.x;
      clouds.position.z = viewer.z;
      dome.position.copy(viewer);
      skirt.position.set(viewer.x, viewer.y - 3000 + 10, viewer.z);
      const su2 = (skirt.material as THREE.ShaderMaterial).uniforms;
      su2.uEye.value = viewer.y;
      if (scene.fog) su2.uColor.value.copy(scene.fog.color);
      stars.position.copy(viewer);
      if (!sun.visible) return;
      // Widen the far shadow box when looking out from the bluff.
      sun.shadow.far = Math.min(1100, q.shadowRadius + Math.max(0, viewer.y - 20) * 3);
      sun.position.copy(sunDir);
      sun.updateMatrixWorld();
    },
  };
  return atm;
}
