import * as THREE from 'three';
import { ENTRANCE, HALL, PAVILION } from '../siteplan';

// Light bounced about inside the building. Under two acres of glass the shade is
// never deep: daylight comes back off the water, the planks and the pale paint,
// and at night the arc lamps do the same. One soft fill, limited to the inside of
// the hall and the entrance, stands in for all of that.

export const insideUniforms = { uInside: { value: new THREE.Color(0, 0, 0) } };

const n = (v: number) => v.toFixed(2);
/** GLSL: the fill at world point p on a surface facing n. */
export const INSIDE_GLSL = /* glsl */`
uniform vec3 uInside;
vec3 insideLight( vec3 p, vec3 n ) {
  vec2 a = step( vec2( -0.15, ${n(-HALL.d + 0.05)} ), p.xz ) * step( p.xz, vec2( ${n(PAVILION.x1 - 0.15)}, 0.2 ) );
  vec2 b = step( vec2( ${n(ENTRANCE.x - 21)}, 0.0 ), p.xz ) * step( p.xz, vec2( ${n(ENTRANCE.x + 21)}, 83.85 ) );
  float k = max( a.x * a.y * step( p.x, max( 254.0, step( abs( p.z + 115.0 ), 45.0 ) * 400.0 ) ), b.x * b.y );
  // deepest under the seats and the promenade, brightest up among the lamps
  float up = mix( 0.62, 1.0, smoothstep( 4.0, 24.0, p.y ) );
  return uInside * k * up * ( 0.76 + 0.24 * n.y );
}
`;

/** Give a material that is not part of the surface pass (plants, people) the same fill. */
export function addInsideLight(m: THREE.MeshStandardMaterial) {
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, insideUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vInW; varying vec3 vInN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 iw = vec4( transformed, 1.0 ); vec3 inn = objectNormal;
          #ifdef USE_INSTANCING
            iw = instanceMatrix * iw; inn = mat3( instanceMatrix ) * inn;
          #endif
          vInW = ( modelMatrix * iw ).xyz; vInN = normalize( mat3( modelMatrix ) * inn );
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vInW; varying vec3 vInN;\n${INSIDE_GLSL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += insideLight( vInW, normalize( vInN ) ) * diffuseColor.rgb;');
  };
  m.customProgramCacheKey = () => `${key()}:inside`;
}
