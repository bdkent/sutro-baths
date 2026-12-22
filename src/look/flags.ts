import * as THREE from 'three';
import { usFlagTexture } from './textures';

// Flags on the gables, the entrance, the Cliff House and Fisherman's Rock: the
// 45-star flag (from 4 July 1896), streaming inland on the sea breeze.

const POLE = 16;
const FW = 9, FH = 5;

export interface Flags {
  group: THREE.Group;
  update(dt: number): void;
}

/** `feet`: the foot of each flagpole. */
export function buildFlags(feet: [number, number, number][], castShadows: boolean): Flags {
  const group = new THREE.Group();
  group.name = 'flags';
  const free = feet.map(([x, y, z]) => new THREE.Vector3(x, y, z));

  const poleMat = new THREE.MeshStandardMaterial({ color: '#f1ece0', roughness: 0.6 });
  const ballMat = new THREE.MeshStandardMaterial({ color: '#d29a32', metalness: 0.9, roughness: 0.36 });
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, POLE, 6).translate(0, POLE / 2, 0), poleMat, free.length);
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 8, 6), ballMat, free.length);

  const flagGeo = new THREE.PlaneGeometry(FW, FH, 12, 4).translate(FW / 2, 0, 0);
  const uniforms = { uTime: { value: 0 } };
  const flagMat = new THREE.MeshStandardMaterial({ map: usFlagTexture(), side: THREE.DoubleSide, roughness: 0.85 });
  flagMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3( position );
        {
          float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.11;
          float u = position.x / ${FW.toFixed(1)};
          float w = sin( position.x * 0.9 - uTime * 7.0 + ph ) + 0.5 * sin( position.x * 1.7 - uTime * 11.0 + ph * 2.0 );
          transformed.z += w * 0.55 * u;
          transformed.y -= u * u * 0.6;
          transformed.x -= abs( w ) * 0.12 * u;
        }`);
  };
  flagMat.customProgramCacheKey = () => 'flag';
  const flags = new THREE.InstancedMesh(flagGeo, flagMat, free.length);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  free.forEach((p, i) => {
    poles.setMatrixAt(i, m4.makeTranslation(p.x, p.y - 0.5, p.z));
    balls.setMatrixAt(i, m4.makeTranslation(p.x, p.y + POLE, p.z));
    // Breeze off the ocean: flags stream east (+x), give or take.
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(i * 2.3) * 0.25);
    flags.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y + POLE - FH / 2 - 0.4, p.z), q, one));
  });
  for (const m of [poles, balls, flags]) {
    m.castShadow = castShadows;
    m.receiveShadow = true;
    m.userData.noPick = true;
    m.frustumCulled = false;
    group.add(m);
  }
  console.info(`[sutro] ${free.length} flags`);
  return {
    group,
    update(dt) {
      uniforms.uTime.value += dt;
    },
  };
}
