import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Final color grade, applied after tone mapping (display-referred sRGB):
// a gentle filmic S-curve, white balance per time of day, a touch of
// desaturation in the shadows, lens vignetting and fine animated film grain.
// The aim is the look of a good modern photograph of a sunlit glass hall, not
// a stylised filter, so every term is small.

export interface GradeSettings {
  /** Strength of the S-curve, 0 = linear. */
  contrast: number;
  saturation: number;
  /** Multiplier on the highlights (white balance), applied around mid-grey. */
  warmth: THREE.Color;
  /** Tint added to the deep shadows. */
  shadowTint: THREE.Color;
  vignette: number;
  grain: number;
  /** Black level lift, to mimic lens flare / veiling glare. */
  lift: number;
}

export const GRADES: Record<'day' | 'dusk' | 'night', GradeSettings> = {
  day: {
    contrast: 0.22, saturation: 1.02, warmth: new THREE.Color(1.03, 1.0, 0.96),
    shadowTint: new THREE.Color(0.006, 0.01, 0.022), vignette: 0.22, grain: 0.022, lift: 0.012,
  },
  dusk: {
    contrast: 0.2, saturation: 1.0, warmth: new THREE.Color(1.04, 0.99, 0.95),
    shadowTint: new THREE.Color(0.012, 0.012, 0.03), vignette: 0.3, grain: 0.028, lift: 0.01,
  },
  night: {
    contrast: 0.16, saturation: 0.96, warmth: new THREE.Color(1.0, 0.98, 0.97),
    shadowTint: new THREE.Color(0.004, 0.008, 0.022), vignette: 0.34, grain: 0.035, lift: 0.006,
  },
};

const GradeShader = {
  name: 'BathsGrade',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 0.2 },
    uSaturation: { value: 1 },
    uWarmth: { value: new THREE.Color(1, 1, 1) },
    uShadowTint: { value: new THREE.Color(0, 0, 0) },
    uVignette: { value: 0.2 },
    uGrain: { value: 0.02 },
    uLift: { value: 0.01 },
    uTime: { value: 0 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uContrast, uSaturation, uVignette, uGrain, uLift, uTime, uAspect;
    uniform vec3 uWarmth, uShadowTint;
    varying vec2 vUv;
    float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
    void main() {
      vec3 c = texture2D( tDiffuse, vUv ).rgb;
      float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
      // White balance weighted toward the highlights.
      c *= mix( vec3( 1.0 ), uWarmth, smoothstep( 0.15, 0.9, l ) );
      // Filmic S-curve around mid-grey (in display space).
      vec3 s = c * c * ( 3.0 - 2.0 * c );
      c = mix( c, s, uContrast );
      // Shadows lose a little colour and pick up the sky's blue.
      float sh = 1.0 - smoothstep( 0.0, 0.35, l );
      l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
      c = mix( vec3( l ), c, uSaturation * ( 1.0 - 0.25 * sh ) );
      c += uShadowTint * sh;
      // Veiling glare lifts the blacks slightly.
      c = c * ( 1.0 - uLift ) + uLift;
      // Natural lens vignetting (cos^4-like falloff).
      vec2 d = ( vUv - 0.5 ) * vec2( uAspect, 1.0 );
      float v = 1.0 - uVignette * smoothstep( 0.2, 1.1, dot( d, d ) * 1.6 );
      c *= v;
      // Film grain, stronger in the midtones, as in real emulsion.
      float g = hash( vUv * vec2( 1931.7, 1327.3 ) + fract( uTime * 7.31 ) * 91.7 ) - 0.5;
      c += g * uGrain * ( 0.4 + 0.6 * ( 1.0 - abs( l * 2.0 - 1.0 ) ) );
      gl_FragColor = vec4( clamp( c, 0.0, 1.0 ), 1.0 );
    }`,
};

export function createGradePass() {
  const pass = new ShaderPass(GradeShader);
  const u = pass.uniforms as typeof GradeShader.uniforms;
  return {
    pass,
    set(g: GradeSettings, grainScale: number) {
      u.uContrast.value = g.contrast;
      u.uSaturation.value = g.saturation;
      u.uWarmth.value.copy(g.warmth);
      u.uShadowTint.value.copy(g.shadowTint);
      u.uVignette.value = g.vignette;
      u.uGrain.value = g.grain * grainScale;
      u.uLift.value = g.lift;
    },
    update(dt: number) { u.uTime.value += dt; },
    setSize(w: number, h: number) { u.uAspect.value = w / Math.max(1, h); },
  };
}
