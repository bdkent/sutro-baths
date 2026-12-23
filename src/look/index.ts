import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { glassGlow, nightTinted, paneSky } from '../kit';
import { addInsideLight, insideUniforms } from './inside';
import type { World } from '../world';
import { createAtmosphere, type TimeOfDay } from './atmosphere';
import { batchStatic } from './batch';
import { createAdaptive } from './adaptive';
import { flushIdle, idleTick, later } from './idle';
import { separateCoplanar } from './zfight';
import { lodReady, makeLod } from './lod';
import { buildCrowd } from './crowd';
import { buildFlags } from './flags';
import { detectQuality, type Quality } from './quality';
import { createGradePass, GRADES } from './post';
import { dressGround } from './ground';
import { buildGlowMap, lookUniforms, upgradeSurfaces } from './surfaces';
import { installSunFilter } from './sun';
import { buildWater } from './water';

export type { TimeOfDay } from './atmosphere';

// The scene-wide look: materials, sky and sun, water, night lighting, and the
// life of the place (bathers, spectators, flags). main.ts creates it once and calls
// update() and render() every frame.

/** Carbon-filament lamps burned at roughly 2,100 K: a deep, warm yellow. */
const BULB = new THREE.Color(1.0, 0.7, 0.4);

export interface Look {
  quality: Quality;
  time: TimeOfDay;
  setTime(t: TimeOfDay): void;
  update(dt: number, viewer: THREE.Vector3): void;
  render(): void;
  setSize(w: number, h: number): void;
  /** Finish deferred work (LOD copies); test renders await this. */
  settle(): Promise<void>;
}

export function createLook(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, world: World): Look {
  const q = detectQuality();
  renderer.setPixelRatio(q.pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  installSunFilter(q.tier === 'low');
  // Draw the sun's shadow map once per frame, not again for the AO pass.
  renderer.shadowMap.autoUpdate = false;
  // Khronos PBR Neutral keeps sunlit white paint white and the sky's hue true,
  // where ACES greys and yellows the highlights.
  renderer.toneMapping = THREE.NeutralToneMapping;

  // --- Surfaces and night light ----------------------------------------------------
  const { globes } = upgradeSurfaces(world.root, q);
  world.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.userData?.terrain) { m.userData.terrain = false; dressGround(m, q); } });
  // Palms and ferns are left out of the surface pass, but stand in the same light.
  world.root.traverse((o) => { const m = (o as THREE.InstancedMesh).isInstancedMesh ? ((o as THREE.InstancedMesh).material as THREE.MeshStandardMaterial) : null; if (m?.userData.foliage) { addInsideLight(m); m.userData.foliage = false; } });
  let bulbs: THREE.Points | null = null;
  world.root.traverse((o) => {
    if ((o as THREE.Points).isPoints && !bulbs) bulbs = o as THREE.Points;
  });
  const bulbPoints = bulbs as THREE.Points | null;
  if (bulbPoints) {
    const pos = (bulbPoints.userData.glow as number[] | undefined) ?? bulbPoints.geometry.attributes.position.array;
    lookUniforms.uGlowMap.value = buildGlowMap(pos, q.tier === 'low' ? 256 : 512);
    const bm = bulbPoints.material as THREE.PointsMaterial;
    bm.color.copy(BULB).multiplyScalar(4);
    bm.size = 1.1;
    const minSize = { value: 1.6 * q.pixelRatio };
    bm.onBeforeCompile = (shader) => {
      shader.uniforms.uMinSize = minSize;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uMinSize;\nvarying float vFade;')
        .replace('#include <clipping_planes_vertex>', `
          // Keep distant bulbs at least a pixel or two wide, and dim them to match.
          vFade = clamp( gl_PointSize / uMinSize, 0.25, 1.0 );
          gl_PointSize = max( gl_PointSize, uMinSize );
          #include <clipping_planes_vertex>`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;')
        .replace('#include <premultiplied_alpha_fragment>', 'diffuseColor.a *= vFade;\n#include <premultiplied_alpha_fragment>');
    };
    bm.customProgramCacheKey = () => 'bulbs';
    bm.needsUpdate = true;
  }

  const pointLights: THREE.PointLight[] = [];
  world.root.traverse((o) => { if ((o as THREE.PointLight).isPointLight) pointLights.push(o as THREE.PointLight); });

  // --- Sky, sun, water ----------------------------------------------------------------
  const atm = createAtmosphere(renderer, scene, world.sun, q);
  const water = buildWater(world.water, world.still, world.ocean, q);

  // --- Life -------------------------------------------------------------------------
  const crowd = buildCrowd(world, q);
  const flags = buildFlags(world.poles, q.tier === 'high');
  scene.add(crowd.group, flags.group);
  // Last, once nothing else needs to find individual meshes: cut draw calls.
  const batched = new URLSearchParams(location.search).has('nobatch') ? [] : batchStatic(world.root);
  // Coplanar surfaces of different materials: give the detail one a depth offset (idle time).
  if (new URLSearchParams(location.search).get('zsep') !== 'off') later(() => separateCoplanar(world.root));
  // Coarse copies of the detailed cells, made in idle time after the first frame.
  const lods = lodReady().then(() => new Promise<void>((done) => {
    later(function* () {
      let saved = 0;
      for (const m of batched) { saved += makeLod(m, q.detailDistance); yield; }
      console.info(`[sutro] LOD: up to ${Math.round(saved / 1000)}k fewer triangles far off`);
      done();
    });
  }));

  // --- Post-processing ----------------------------------------------------------------
  const gl = renderer.getContext();
  const canMsaaFloat = renderer.capabilities.isWebGL2 && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: canMsaaFloat ? q.msaa : 0 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  // Ambient occlusion: contact shadows under cornices, in arcades, where people
  // stand on the pavement. Desktop tier only; it renders the scene's normals once more.
  let ao: GTAOPass | null = null;
  if (q.ao) {
    ao = new GTAOPass(scene, camera, 1, 1);
    // ceilings and roofs are single sheets seen from both sides; without this their undersides are missing from the pass
    (ao as unknown as { normalMaterial: THREE.Material }).normalMaterial.side = THREE.DoubleSide;
    ao.updateGtaoMaterial({ radius: 7, distanceExponent: 1.6, thickness: 6, scale: 1.15, samples: q.aoSamples, distanceFallOff: 1 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    const aoSetSize = ao.setSize.bind(ao);
    // Keep the AO buffers near two megapixels on high-DPI screens.
    ao.setSize = (w: number, h: number) => {
      const k = Math.min(1, Math.sqrt(q.aoPixels / Math.max(1, w * h)));
      aoSetSize(Math.round(w * k), Math.round(h * k));
    };
    // GTAOPass hides points and lines from its normal pass; hide the sky layers too.
    const pass = ao as unknown as { _overrideVisibility(): void; _visibilityCache: THREE.Object3D[] };
    const hide = pass._overrideVisibility.bind(ao);
    pass._overrideVisibility = () => {
      hide();
      scene.traverse((o) => {
        if (o.userData.noAO && o.visible) { o.visible = false; pass._visibilityCache.push(o); }
      });
    };
    composer.addPass(ao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.9, 0.5, 1.0);
  const bloomSetSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w: number, h: number) => bloomSetSize(Math.round(w * q.bloomScale), Math.round(h * q.bloomScale));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = createGradePass();
  composer.addPass(grade.pass);

  // Test hook for the render scripts (see ?static in main.ts).
  if (new URLSearchParams(location.search).has('static')) (window as unknown as Record<string, unknown>).__look = { renderer, THREE, lookUniforms, scene, camera };
  const look: Look = {
    quality: q,
    time: 'day',
    setTime(t) {
      look.time = t;
      world.setNight(t !== 'day');
      atm.set(t);
      const p = atm.preset;
      // World tints every surface warm at night; the bulb light map now does most of that.
      for (const m of nightTinted) if (m.emissiveIntensity > 0) m.emissiveIntensity = t === 'night' ? 0.035 : 0;
      for (const g of globes) {
        g.emissive.set(t === 'day' ? '#000000' : '#ffd29a');
        // Frosted globes: bright, but not so bright that bloom swells them into balls of light.
        g.emissiveIntensity = t === 'night' ? 1.4 : t === 'dusk' ? 0.9 : 0;
      }
      lookUniforms.uGlow.value = t === 'night' ? 0.2 : t === 'dusk' ? 0.14 : 0;
      insideUniforms.uInside.value.set(t === 'night' ? '#ffd9a6' : t === 'dusk' ? '#ffd3a4' : '#f4efe4').multiplyScalar(t === 'night' ? 0.34 : t === 'dusk' ? 0.26 : 0.2);
      for (const l of pointLights) l.intensity = (t === 'night' ? 60 : 30) * ((l.userData.k as number | undefined) ?? 1);
      paneSky.uPaneHorizon.value.set(p.horizon).multiplyScalar(p.waterAmbient);
      paneSky.uPaneZenith.value.set(p.zenith).multiplyScalar(p.waterAmbient);
      glassGlow.value = t === 'night' ? 0.85 : t === 'dusk' ? 0.55 : 0;
      // Pale paint gives the light back less orange than the filaments themselves.
      lookUniforms.uGlowColor.value.set(1.0, 0.8, 0.58);
      if (bulbPoints) (bulbPoints.material as THREE.PointsMaterial).color.copy(BULB).multiplyScalar(t === 'dusk' ? 2.5 : 3);
      grade.set(GRADES[t], q.tier === 'low' ? 0.6 : 1);
      if (ao) ao.blendIntensity = t === 'day' ? 1 : t === 'dusk' ? 0.85 : 0.6;
      bloom.enabled = t !== 'day';
      bloom.strength = t === 'night' ? 0.55 : 0.4;
      bloom.radius = t === 'night' ? 0.3 : 0.25;
      bloom.threshold = t === 'night' ? 1.1 : 1.3;
      water.setLight({
        sunDir: atm.sunDir,
        sunColor: new THREE.Color(p.sunColor).multiplyScalar(p.sunIntensity / 6),
        horizon: new THREE.Color(p.horizon),
        zenith: new THREE.Color(p.zenith),
        ambient: p.waterAmbient,
        night: t === 'night' ? 1 : t === 'dusk' ? 0.45 : 0,
      });
    },
    update(dt, viewer) {
      if (dt > 0) { adaptive.tick(); idleTick(); }
      atm.update(dt, viewer);
      water.update(dt);
      crowd.update(dt, viewer);
      flags.update(dt);
      grade.update(dt);
    },
    render() {
      renderer.shadowMap.needsUpdate = true;
      composer.render();
    },
    async settle() {
      await lodReady();
      await new Promise((r) => setTimeout(r, 0)); // let the LOD job get queued
      flushIdle();
      await lods;
    },
    setSize(w, h) {
      renderer.setSize(w, h);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
      water.setSize(w, h, renderer.getPixelRatio());
      grade.setSize(w, h);
    },
  };
  const params = new URLSearchParams(location.search);
  const adaptive = createAdaptive({
    basePixelRatio: q.pixelRatio,
    enabled: !params.has('static') && params.get('res') !== 'fixed',
    apply(pr) {
      renderer.setPixelRatio(pr);
      look.setSize(innerWidth, innerHeight);
    },
    // Someone who picked high or ultra keeps every effect, at 1x at worst.
    floor: q.auto ? undefined : 1,
    shed() {
      if (!q.auto) return false;
      if (ao && ao.enabled) { ao.enabled = false; console.info('[sutro] slow frames: ambient occlusion off'); return true; }
      return false;
    },
  });
  look.setSize(innerWidth, innerHeight);
  console.info(`[sutro] quality ${q.level}${q.auto ? ' (auto)' : ''}`);
  return look;
}
