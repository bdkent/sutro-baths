import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { SunLightShadow } from 'three/examples/jsm/lights/SunLightShadow.js';

// The sun's shadows, at two scales: a sharp map of what is close in front of the
// viewer (glazing bars, railings, hats) and a broad one for the rest of the site.
//
// Three.js ships a two-level sun light. This keeps its renderer support but
// places the two boxes itself, and swaps the shader's five jittered samples,
// which showed as a woven pattern on pale walls, for a smooth 5 x 5 filter.

const LEVELS = 2;

const _rot = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _c = new THREE.Vector3(), _f = new THREE.Vector3(), _o = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

interface Inner {
  _cameras: THREE.OrthographicCamera[];
  _matrices: THREE.Matrix4[];
  _frustums: THREE.Frustum[];
  _viewports: THREE.Vector4[];
  /** Per level: size of a texel in feet, depth of the box in feet. */
  _cascadeData: THREE.Vector4[];
  _updateMatrix(cam: THREE.Camera, m: THREE.Matrix4, f: THREE.Frustum, vp: THREE.Vector4): void;
}

class SiteShadow extends SunLightShadow {
  /** Half-widths of the near and far boxes in feet. */
  near = 110;
  far = 340;

  updateMatrices(light: THREE.Light, view?: THREE.Camera) {
    if (!view) return;
    const self = this as unknown as Inner;
    const size = this.mapSize.x, inset = 4 / size, texels = size * (1 - 2 * inset);
    const dir = _f.setFromMatrixPosition(light.matrixWorld).normalize().clone();
    _rot.lookAt(dir, _o.set(0, 0, 0), _up);
    _inv.copy(_rot).invert();
    const eye = new THREE.Vector3().setFromMatrixPosition(view.matrixWorld);
    const ahead = new THREE.Vector3(0, 0, -1).transformDirection(view.matrixWorld);
    for (let i = 0; i < LEVELS; i++) {
      const r = i ? this.far : this.near;
      _c.copy(eye);
      if (i) _c.y = Math.min(_c.y, 40);
      else _c.addScaledVector(ahead, r * 0.72);
      _c.applyMatrix4(_inv);
      // move in whole texels, so edges don't crawl as the viewer walks
      const texel = (2 * r) / texels;
      _c.x = Math.round(_c.x / texel) * texel;
      _c.y = Math.round(_c.y / texel) * texel;
      const above = i ? 1800 : 900, depth = i ? 3900 : 1500;
      _c.z += above;
      _c.applyMatrix4(_rot);
      const cam = self._cameras[i];
      cam.position.copy(_c);
      cam.quaternion.setFromRotationMatrix(_rot);
      cam.left = cam.bottom = -r; cam.right = cam.top = r;
      cam.near = 1; cam.far = depth;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      self._viewports[i].set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset);
      self._cascadeData[i].set(texel, depth, 0, 0);
      self._updateMatrix(cam, self._matrices[i], self._frustums[i], self._viewports[i]);
    }
  }
}

export type Sun = SunLight & { shadow: SiteShadow };

export function createSun() {
  const sun = new SunLight('#fff4e0', 2.6) as Sun;
  sun.shadow = new SiteShadow();
  sun.castShadow = true;
  return sun;
}

const FILTER = /* glsl */`
		// 5 x 5 tent filter from nine bilinear comparisons (Castano, "Shadow Mapping
		// Summary"): smooth penumbras and no noise.
		float sunTap( sampler2DShadow m, vec2 base, vec2 o, vec2 texel, float z ) { return texture( m, vec3( base + o * texel, z ) ); }
		float sunFilter( sampler2DShadow m, vec3 c, vec2 size ) {
			vec2 texel = 1.0 / size, uv = c.xy * size, base = floor( uv + 0.5 );
			vec2 st = uv + 0.5 - base;
			base = ( base - 0.5 ) * texel;
			#ifdef SUN_FEW_TAPS
				vec2 w0 = 3.0 - 2.0 * st, w1 = 1.0 + 2.0 * st, o0 = ( 2.0 - st ) / w0 - 1.0, o1 = st / w1 + 1.0;
				return ( w0.x * w0.y * sunTap( m, base, o0, texel, c.z ) + w1.x * w0.y * sunTap( m, base, vec2( o1.x, o0.y ), texel, c.z )
					+ w0.x * w1.y * sunTap( m, base, vec2( o0.x, o1.y ), texel, c.z ) + w1.x * w1.y * sunTap( m, base, o1, texel, c.z ) ) / 16.0;
			#else
				vec2 w0 = 4.0 - 3.0 * st, w1 = vec2( 7.0 ), w2 = 1.0 + 3.0 * st;
				vec2 o0 = ( 3.0 - 2.0 * st ) / w0 - 2.0, o1 = ( 3.0 + st ) / w1, o2 = st / w2 + 2.0;
				float s = w0.x * w0.y * sunTap( m, base, o0, texel, c.z ) + w1.x * w0.y * sunTap( m, base, vec2( o1.x, o0.y ), texel, c.z ) + w2.x * w0.y * sunTap( m, base, vec2( o2.x, o0.y ), texel, c.z );
				s += w0.x * w1.y * sunTap( m, base, vec2( o0.x, o1.y ), texel, c.z ) + w1.x * w1.y * sunTap( m, base, o1, texel, c.z ) + w2.x * w1.y * sunTap( m, base, vec2( o2.x, o1.y ), texel, c.z );
				s += w0.x * w2.y * sunTap( m, base, vec2( o0.x, o2.y ), texel, c.z ) + w1.x * w2.y * sunTap( m, base, vec2( o1.x, o2.y ), texel, c.z ) + w2.x * w2.y * sunTap( m, base, o2, texel, c.z );
				return s / 144.0;
			#endif
		}
		// One level: its shadow in x, and in y how far the point is toward the edge of the box (over 1: outside).
		vec2 sunLevel( sampler2DShadow m, int k, vec2 mapSize, float bias ) {
			vec4 d = sunShadowCascade[ k ];
			vec3 p = vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * d.x * bias;
			vec3 c = ( sunShadowMatrix[ k ] * vec4( p, 1.0 ) ).xyz;
			vec2 local = abs( vec2( c.x * 2.0 - float( k ), c.y ) - 0.5 ) * 2.0;
			float edge = max( local.x, local.y );
			if ( edge >= 1.0 || c.z >= 1.0 ) return vec2( 1.0, 2.0 );
			c.z -= ( 0.03 + d.x * 0.6 ) / d.y;
			return vec2( sunFilter( m, c, mapSize * vec2( 2.0, 1.0 ) ), edge );
		}
		float getSunShadow( sampler2DShadow shadowMap, SunLightShadow s, int shadowIndex ) {
			vec2 a = sunLevel( shadowMap, 0, s.shadowMapSize, s.shadowNormalBias );
			if ( a.y < 0.88 ) return a.x;
			vec2 b = sunLevel( shadowMap, 1, s.shadowMapSize, s.shadowNormalBias );
			b.x = mix( b.x, 1.0, smoothstep( 0.9, 1.0, b.y ) );
			return mix( a.x, b.x, smoothstep( 0.88, 0.98, a.y ) );
		}
`;

/** Put the filter into three.js's shadow code. Call before any material compiles. */
export function installSunFilter(fewTaps: boolean) {
  const key = 'shadowmap_pars_fragment' as const;
  const src = THREE.ShaderChunk[key];
  const start = src.indexOf('float getSunShadow(');
  const end = src.indexOf('#endif', src.indexOf('return shadow;', start));
  if (start < 0 || end < 0) return;
  THREE.ShaderChunk[key] = `${fewTaps ? '#define SUN_FEW_TAPS\n' : ''}${src.slice(0, start)}${FILTER}\n\t${src.slice(end)}`;
}
