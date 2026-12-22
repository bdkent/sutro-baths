// In-world viewer for the real images in catalog.ts: a gallery (toolbar "Photos"
// or P), a "photos of this spot" chip as you walk past a building, camera markers
// where each photograph was taken, and a compare mode that stands you there and
// fades the photograph over the 3D view.
import * as THREE from 'three';
import { BLOCKS, HALL } from '../siteplan';
import type { Player } from '../player';
import { SOURCES, type SourceImage } from './catalog';
import './sources.css';

const URLS = import.meta.glob('./img/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const urlFor = (s: SourceImage) => URLS[`./img/${s.id}.jpg`];

type Box = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; name: string };

/** Names for `near` besides the BLOCKS ids. */
const LANDMARKS: Record<string, Box> = {
  // the whole hall, for photographs that show all of it
  hall: { x0: 10, x1: 215, z0: -HALL.d + 10, z1: -10, y0: 4, y1: 60, name: 'the great hall' },
  // the outside, seen from the bluff, the beach and the seawall
  outside: { x0: -60, x1: 150, z0: 20, z1: 130, y0: 0, y1: 110, name: 'the Baths from outside' },
};

function boxFor(id: string): Box | null {
  if (LANDMARKS[id]) return LANDMARKS[id];
  const b = BLOCKS.find((k) => k.id === id);
  return b ? { x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2, y0: b.y0, y1: b.y1, name: b.name } : null;
}

/** Distance from the visitor's feet to a place; levels count four times over, being hidden from one another. */
function distToBox(x: number, y: number, z: number, b: Box) {
  const dx = Math.max(b.x0 - x, 0, x - b.x1);
  const dy = Math.max(b.y0 - y, 0, y - b.y1) * 4;
  const dz = Math.max(b.z0 - z, 0, z - b.z1);
  return Math.hypot(dx, dy, dz);
}

const KIND_LABEL: Record<SourceImage['kind'], string> = {
  photograph: 'Photograph', stereograph: 'Stereograph (left image)', print: 'Printed halftone',
  postcard: 'Postcard', map: 'Map', drawing: 'Drawing',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export interface PhotoViewerOptions {
  player: Player;
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  canvas: HTMLCanvasElement;
  isTouch: boolean;
  say(text: string): void;
  /** Draw one frame (used by the ?static test hook, which has no render loop). */
  redraw?(): void;
  /** Called when compare mode starts or ends, e.g. to hide the building labels. */
  onCompare?(on: boolean): void;
}

export function createPhotoViewer(o: PhotoViewerOptions) {
  const { player, camera } = o;
  const baseFov = camera.fov;
  const sources = SOURCES.filter((s) => urlFor(s));

  // --- DOM ------------------------------------------------------------------------
  const btn = el('button', undefined, 'Photos');
  btn.id = 'photos-btn';
  btn.title = 'Real photographs of the Sutro Baths (P)';
  document.getElementById('toolbar')?.insertBefore(btn, document.getElementById('viewpoints'));

  const chip = el('button', 'hidden');
  chip.id = 'photo-chip';
  document.body.appendChild(chip);

  const gallery = el('div', 'hidden');
  gallery.id = 'gallery';
  gallery.innerHTML = `
    <div class="g-panel" role="dialog" aria-label="Real photographs of the Sutro Baths">
      <header>
        <div><h2>The real Sutro Baths</h2>
        <p>Photographs and prints the model was checked against. Pick one to see it large, with its source.</p></div>
        <button class="g-close" aria-label="Close">&times;</button>
      </header>
      <div class="g-body"></div>
      <footer>Every image here is public domain or carries no known restrictions on publication; each one lists its archive and rights. Titles in [brackets] were supplied by the archive or by us.</footer>
    </div>`;
  document.body.appendChild(gallery);
  const gBody = gallery.querySelector('.g-body') as HTMLDivElement;

  const box = el('div', 'hidden');
  box.id = 'lightbox';
  box.innerHTML = `
    <div class="lb-panel" role="dialog">
      <div class="lb-img"><img alt=""></div>
      <div class="lb-meta">
        <div class="lb-nav"><button class="lb-prev" aria-label="Previous">&lsaquo;</button><span class="lb-count"></span><button class="lb-next" aria-label="Next">&rsaquo;</button><button class="lb-close" aria-label="Close">&times;</button></div>
        <h3 class="lb-title"></h3>
        <p class="lb-line"></p>
        <p class="lb-note"></p>
        <button class="lb-compare">Stand where it was taken</button>
        <dl class="lb-credit"></dl>
      </div>
    </div>`;
  document.body.appendChild(box);
  const lbImg = box.querySelector('.lb-img img') as HTMLImageElement;
  const lbImgWrap = box.querySelector('.lb-img') as HTMLDivElement;

  const cmp = el('div', 'hidden');
  cmp.id = 'compare';
  cmp.innerHTML = `
    <img alt="">
    <div class="cmp-bar">
      <span class="cmp-title"></span>
      <label><span>3D</span><input type="range" min="0" max="100" value="55" aria-label="Photo opacity"><span>Photo</span></label>
      <button class="cmp-info">Details</button>
      <button class="cmp-done">Done</button>
    </div>
    <div class="cmp-hint"></div>`;
  document.body.appendChild(cmp);
  const cmpImg = cmp.querySelector('img') as HTMLImageElement;
  const cmpRange = cmp.querySelector('input') as HTMLInputElement;

  // --- State ------------------------------------------------------------------------
  let list: SourceImage[] = sources;
  let index = 0;
  let comparing: SourceImage | null = null;
  let wasEnabled = false;
  let dialogOpen = false;

  function pausePlayer() {
    if (!dialogOpen && !comparing) wasEnabled = player.enabled;
    player.enabled = false;
    player.keys.clear();
    player.touchMove.set(0, 0);
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function resumePlayer() {
    player.enabled = wasEnabled;
  }

  // --- Nearby -------------------------------------------------------------------------
  function nearby({ x, y, z }: { x: number; y: number; z: number }) {
    const out: { s: SourceImage; d: number; name: string }[] = [];
    for (const s of sources) {
      let best = Infinity, name = '';
      for (const id of s.near) {
        const b = boxFor(id);
        if (!b) continue;
        const d = distToBox(x, y, z, b);
        if (d < best) { best = d; name = b.name; }
      }
      if (s.from) {
        // Standing where it was taken counts too, but only close by.
        const d = Math.hypot(x - s.from.x, (y - s.from.y) * 2, z - s.from.z);
        if (d < 20 && d < best) { best = d; name = name || 'this spot'; }
      }
      if (best < 40) out.push({ s, d: best, name });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  let chipKey = '';
  function updateChip() {
    if (dialogOpen || comparing) { chip.classList.add('hidden'); chipKey = ''; return; }
    const near = nearby(player.pos);
    const key = near.map((n) => n.s.id).join(',');
    if (key === chipKey) return;
    chipKey = key;
    if (!near.length) { chip.classList.add('hidden'); return; }
    const n = near.length;
    chip.innerHTML = '';
    chip.append(
      el('span', 'chip-icon', '\u{1F4F7}'),
      el('span', undefined, `${n} real photo${n > 1 ? 's' : ''} of ${near[0].name}`),
    );
    if (!o.isTouch) chip.append(el('kbd', undefined, 'P'));
    chip.classList.remove('hidden');
  }

  // --- Gallery -------------------------------------------------------------------------
  function thumb(s: SourceImage, group: SourceImage[]) {
    const b = el('button', 'g-item');
    const img = el('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = urlFor(s);
    img.alt = s.title;
    const cap = el('span', 'g-cap');
    cap.append(el('b', undefined, s.title), el('small', undefined, `${s.date} · ${s.creator}`));
    b.append(img, cap);
    b.addEventListener('click', () => openImage(group, group.indexOf(s)));
    return b;
  }

  function section(title: string, items: SourceImage[]) {
    if (!items.length) return;
    gBody.append(el('h4', undefined, title));
    const grid = el('div', 'g-grid');
    for (const s of items) grid.append(thumb(s, items));
    gBody.append(grid);
  }

  function openGallery() {
    pausePlayer();
    dialogOpen = true;
    gBody.innerHTML = '';
    const near = nearby(player.pos);
    if (near.length) section(`Near you: ${near[0].name}`, near.map((n) => n.s));
    section('In the great hall', sources.filter((s) => s.topic === 'hall'));
    section('The museum and the stairs', sources.filter((s) => s.topic === 'museum'));
    section('From outside', sources.filter((s) => s.topic === 'outside'));
    section('Plans and documents', sources.filter((s) => s.topic === 'documents'));
    if (!sources.length) gBody.append(el('p', undefined, 'No images have been added yet.'));
    gallery.classList.remove('hidden');
    box.classList.add('hidden');
    chip.classList.add('hidden');
    (gallery.querySelector('.g-close') as HTMLButtonElement).focus({ preventScroll: true });
  }

  function closeAll() {
    gallery.classList.add('hidden');
    box.classList.add('hidden');
    dialogOpen = false;
    chipKey = '';
    resumePlayer();
  }

  // --- Lightbox ----------------------------------------------------------------------
  function openImage(group: SourceImage[], i: number) {
    pausePlayer();
    dialogOpen = true;
    list = group;
    index = (i + group.length) % group.length;
    const s = list[index];
    lbImg.src = urlFor(s);
    lbImg.alt = s.title;
    lbImgWrap.classList.remove('zoomed');
    (box.querySelector('.lb-title') as HTMLElement).textContent = s.title;
    (box.querySelector('.lb-line') as HTMLElement).textContent = `${KIND_LABEL[s.kind]}, ${s.date}. ${s.creator}.`;
    (box.querySelector('.lb-note') as HTMLElement).textContent = s.note;
    (box.querySelector('.lb-count') as HTMLElement).textContent = `${index + 1} / ${list.length}`;
    const cb = box.querySelector('.lb-compare') as HTMLButtonElement;
    cb.classList.toggle('hidden', !s.from);
    const dl = box.querySelector('.lb-credit') as HTMLElement;
    dl.innerHTML = '';
    const row = (k: string, v: string | Node) => {
      const dd = el('dd');
      dd.append(v);
      dl.append(el('dt', undefined, k), dd);
    };
    row('Collection', s.collection);
    row('Reference', s.ref);
    const a = el('a', undefined, 'View the archive record');
    a.href = s.url;
    a.target = '_blank';
    a.rel = 'noopener';
    row('Source', a);
    row('Rights', s.rightsConfirmed === false ? `${s.rights}` : s.rights);
    if (s.rightsConfirmed === false) dl.lastElementChild?.classList.add('unconfirmed');
    box.classList.remove('hidden');
    gallery.classList.add('hidden');
  }

  lbImgWrap.addEventListener('click', () => lbImgWrap.classList.toggle('zoomed'));
  (box.querySelector('.lb-prev') as HTMLElement).addEventListener('click', () => openImage(list, index - 1));
  (box.querySelector('.lb-next') as HTMLElement).addEventListener('click', () => openImage(list, index + 1));
  (box.querySelector('.lb-close') as HTMLElement).addEventListener('click', () => openGallery());
  (box.querySelector('.lb-compare') as HTMLElement).addEventListener('click', () => startCompare(list[index]));
  (gallery.querySelector('.g-close') as HTMLElement).addEventListener('click', closeAll);
  gallery.addEventListener('click', (e) => { if (e.target === gallery) closeAll(); });
  box.addEventListener('click', (e) => { if (e.target === box) openGallery(); });
  btn.addEventListener('click', () => (dialogOpen ? closeAll() : openGallery()));
  chip.addEventListener('click', openGallery);

  // --- Compare: stand where it was taken, photo over the view -------------------------------
  function fitFov() {
    if (!comparing?.from) return;
    const vf = THREE.MathUtils.degToRad(comparing.from.fov ?? 50);
    const pa = cmpImg.naturalWidth && cmpImg.naturalHeight ? cmpImg.naturalWidth / cmpImg.naturalHeight : 1.25;
    const sa = innerWidth / innerHeight;
    // With object-fit: contain the photo fills the screen height when the screen is wider than it,
    // otherwise its width; match the camera's field of view to whichever side it fills.
    let camVf = vf;
    if (sa < pa) {
      const hf = 2 * Math.atan(Math.tan(vf / 2) * pa);
      camVf = 2 * Math.atan(Math.tan(hf / 2) / sa);
    }
    camera.fov = THREE.MathUtils.radToDeg(camVf);
    camera.updateProjectionMatrix();
  }

  function startCompare(s: SourceImage) {
    if (!s.from) return;
    gallery.classList.add('hidden');
    box.classList.add('hidden');
    if (!comparing && !dialogOpen) wasEnabled = player.enabled;
    dialogOpen = false;
    comparing = s;
    const f = s.from;
    player.teleport(f.x, f.y, f.z, f.yaw);
    player.pitch = f.pitch ?? 0;
    player.enabled = false;
    cmpImg.src = urlFor(s);
    cmpImg.style.opacity = String(Number(cmpRange.value) / 100);
    (cmp.querySelector('.cmp-title') as HTMLElement).textContent = `${s.title}, ${s.date}`;
    (cmp.querySelector('.cmp-hint') as HTMLElement).textContent =
      (o.isTouch ? 'Drag to line up the view. ' : 'Drag with the mouse to line up the view. ') +
      'The camera spot is our best estimate from the photograph.';
    cmp.classList.remove('hidden');
    chip.classList.add('hidden');
    markers.visible = false;
    o.onCompare?.(true);
    if (cmpImg.complete) fitFov(); else cmpImg.onload = () => { fitFov(); o.redraw?.(); };
    o.redraw?.();
  }

  function endCompare(reopen = false) {
    if (!comparing) return;
    const s = comparing;
    comparing = null;
    cmp.classList.add('hidden');
    markers.visible = markersOn;
    o.onCompare?.(false);
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    chipKey = '';
    if (reopen) openImage(list.includes(s) ? list : [s], list.includes(s) ? list.indexOf(s) : 0);
    else resumePlayer();
    o.redraw?.();
  }

  cmpRange.addEventListener('input', () => { cmpImg.style.opacity = String(Number(cmpRange.value) / 100); });
  (cmp.querySelector('.cmp-done') as HTMLElement).addEventListener('click', () => endCompare());
  (cmp.querySelector('.cmp-info') as HTMLElement).addEventListener('click', () => endCompare(true));
  addEventListener('resize', fitFov);

  // While comparing, the player can still look around (drag) but not walk away.
  addEventListener('keydown', (e) => {
    const open = dialogOpen || comparing;
    if (e.code === 'KeyP' && !(e.target instanceof HTMLInputElement && e.target.type !== 'range')) {
      e.stopPropagation();
      if (comparing) endCompare();
      if (dialogOpen) closeAll(); else openGallery();
      return;
    }
    if (!open) return;
    e.stopPropagation();
    if (e.code === 'Escape') {
      if (comparing) endCompare();
      else if (!box.classList.contains('hidden')) openGallery();
      else closeAll();
    } else if (!box.classList.contains('hidden') && e.code === 'ArrowLeft') openImage(list, index - 1);
    else if (!box.classList.contains('hidden') && e.code === 'ArrowRight') openImage(list, index + 1);
  }, true);

  // --- Camera markers where photographs were taken ----------------------------------------
  const markers = new THREE.Group();
  markers.name = 'photo-markers';
  markers.userData.dynamic = true;
  const tex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = 'rgba(28,24,18,0.85)';
    g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c9a23a'; g.lineWidth = 6; g.stroke();
    g.fillStyle = '#f3d998';
    g.fillRect(28, 46, 72, 46);
    g.fillRect(48, 36, 26, 14);
    g.fillStyle = 'rgba(28,24,18,1)';
    g.beginPath(); g.arc(64, 69, 16, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f3d998';
    g.beginPath(); g.arc(64, 69, 9, 0, Math.PI * 2); g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const mat = new THREE.SpriteMaterial({ map: tex, depthWrite: false, toneMapped: false, transparent: true, sizeAttenuation: true });
  let markersOn = true;
  const seen = new Set<string>();
  for (const s of sources) {
    if (!s.from) continue;
    const k = `${Math.round(s.from.x / 12)},${Math.round(s.from.y / 12)},${Math.round(s.from.z / 12)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const m = new THREE.Sprite(mat);
    m.position.set(s.from.x, s.from.y + 9, s.from.z);
    m.scale.setScalar(4.5);
    m.userData.noPick = true;
    m.renderOrder = 10;
    markers.add(m);
  }
  o.scene.add(markers);

  return {
    open: openGallery,
    close: closeAll,
    openImage: (id: string) => {
      const i = sources.findIndex((s) => s.id === id);
      if (i >= 0) openImage(sources, i);
    },
    compare: (id: string) => {
      const s = sources.find((k) => k.id === id);
      if (s) startCompare(s);
    },
    endCompare: () => endCompare(),
    setOpacity(v: number) {
      cmpRange.value = String(v);
      cmpImg.style.opacity = String(v / 100);
    },
    setMarkersVisible(on: boolean) {
      markersOn = on;
      markers.visible = on && !comparing;
    },
    get isOpen() { return dialogOpen || !!comparing; },
    update() {
      updateChip();
      // Don't let a marker fill the screen when you walk right up to it.
      for (const m of markers.children) m.visible = m.position.distanceTo(camera.position) > 18;
    },
    sources,
  };
}

export type PhotoViewer = ReturnType<typeof createPhotoViewer>;
