import { BLOCKS, HALL, TANKS } from './siteplan';
import { groundAt, ROAD } from './models/terrain';
import { SLIDES } from './models/tanks';
import type { Player } from './player';

// The plan of the Baths and the cove, drawn twice: the small corner minimap
// (click to jump) and a full-screen map (M, or the Map button) where hovering a
// place tells you about it and clicking takes you there. North is up.

export const MAP = { x0: -330, x1: 420, z0: -500, z1: 420 };

interface Place {
  name: string;
  note: string;
  x: number; z: number; w: number; d: number;
  y0: number; y1: number;
  color: string;
}

const CONF = {
  measured: 'Size and position from the blueprints',
  described: 'Described in period sources, size estimated',
  guess: 'Placement is a guess',
} as const;

const PLACES: Place[] = BLOCKS.map((b) => ({ ...b, note: `${b.note} <small>${CONF[b.confidence]}</small>` }));

/** The cove as a small shaded picture, painted once. */
const terrain = (() => {
  let c: HTMLCanvasElement | null = null;
  return () => {
    if (c) return c;
    const S = 3, W = Math.round((MAP.x1 - MAP.x0) / S), H = Math.round((MAP.z1 - MAP.z0) / S);
    c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!, img = g.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = MAP.x0 + (i + 0.5) * S, z = MAP.z0 + (j + 0.5) * S;
      const y = groundAt(x, z), k = (j * W + i) * 4;
      if (y < 0) {
        const d = Math.min(1, -y / 26);
        img.data[k] = 74 - 40 * d; img.data[k + 1] = 124 - 42 * d; img.data[k + 2] = 134 - 34 * d;
      } else {
        const lit = 1 + Math.max(-0.35, Math.min(0.3, (groundAt(x + 4, z + 4) - groundAt(x - 4, z - 4)) * 0.028));
        const up = Math.min(1, y / 60);
        img.data[k] = (190 - 74 * up) * lit; img.data[k + 1] = (172 - 58 * up) * lit; img.data[k + 2] = (128 - 52 * up) * lit;
      }
      img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  };
})();

function placeAt(x: number, z: number): Place | null {
  // Buildings before the larger areas they sit beside, smallest first
  let best: Place | null = null;
  for (const p of PLACES) {
    if (p.name === 'The Suit Counter Level' && best) continue;
    if (Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2 && (!best || p.w * p.d < best.w * best.d)) best = p;
  }
  return best;
}

function drawPlan(ctx: CanvasRenderingContext2D, W: number, H: number, player: Player, big: boolean, hover: Place | null) {
  const s = Math.min(W / (MAP.x1 - MAP.x0), H / (MAP.z1 - MAP.z0));
  const ox = (W - (MAP.x1 - MAP.x0) * s) / 2, oz = (H - (MAP.z1 - MAP.z0) * s) / 2;
  const px = (x: number) => ox + (x - MAP.x0) * s;
  const pz = (z: number) => oz + (z - MAP.z0) * s;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(25,22,18,0.75)';
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(terrain(), px(MAP.x0), pz(MAP.z0), (MAP.x1 - MAP.x0) * s, (MAP.z1 - MAP.z0) * s);
  // the road and its car tracks
  ctx.save();
  ctx.beginPath();
  ctx.rect(px(MAP.x0), pz(MAP.z0), (MAP.x1 - MAP.x0) * s, (MAP.z1 - MAP.z0) * s);
  ctx.clip();
  ctx.lineJoin = 'round';
  for (const [w, color] of [[34, '#8f8468'], [2, '#5d543f']] as const) {
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, w * s);
    ctx.beginPath();
    ROAD.forEach(([x, z], i) => (i ? ctx.lineTo(px(x), pz(z)) : ctx.moveTo(px(x), pz(z))));
    ctx.stroke();
  }
  ctx.restore();
  // the hall, then what is in and around it
  ctx.fillStyle = '#d9cba6';
  ctx.fillRect(px(0), pz(-HALL.d), HALL.w * s, HALL.d * s);
  for (const p of [...PLACES].sort((a, b) => b.w * b.d - a.w * a.d)) {
    if (TANKS.some((t) => t.name === p.name) || p.name === 'The Toboggan Slides') continue;
    ctx.fillStyle = p.color;
    ctx.fillRect(px(p.x - p.w / 2), pz(p.z - p.d / 2), p.w * s, p.d * s);
  }
  for (const t of TANKS) {
    ctx.fillStyle = t.id === 'great-tank' ? '#3f8487' : '#63a39d';
    ctx.beginPath();
    t.outline.forEach(([x, z], i) => (i ? ctx.lineTo(px(x), pz(z)) : ctx.moveTo(px(x), pz(z))));
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#a8642c'; ctx.lineWidth = Math.max(1, 3 * s);
  for (const l of SLIDES) { ctx.beginPath(); ctx.moveTo(px(l.x), pz(l.z)); ctx.lineTo(px(l.x + l.dx * l.len), pz(l.z + l.dz * l.len)); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(60,44,28,0.8)'; ctx.lineWidth = Math.max(1, 1.5 * s);
  ctx.strokeRect(px(0), pz(-HALL.d), HALL.w * s, HALL.d * s);
  if (hover) {
    ctx.strokeStyle = '#ffd36a';
    ctx.lineWidth = big ? 3 : 1.5;
    ctx.strokeRect(px(hover.x - hover.w / 2), pz(hover.z - hover.d / 2), hover.w * s, hover.d * s);
  }
  if (big) {
    ctx.font = `${Math.max(11, Math.round(s * 9))}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d8cfb8';
    ctx.fillText('POINT LOBOS AVENUE', px(300), pz(122));
    ctx.fillText('PACIFIC OCEAN', px(-200), pz(-250));
    ctx.fillText('SUTRO HEIGHTS', px(250), pz(300));
    ctx.fillText('POINT LOBOS', px(270), pz(-455));
    for (const p of PLACES) {
      if (p.w * s < 34 || p.d * s < 14 || p.name === 'The Toboggan Slides') continue;
      ctx.fillStyle = 'rgba(20,16,12,0.85)';
      const label = p.name.replace(/^The /, '');
      ctx.fillText(label, px(p.x), pz(p.z), Math.max(30, p.w * s - 4));
    }
  }
  // Player arrow
  const r = big ? 11 : 7;
  ctx.save();
  ctx.translate(px(player.pos.x), pz(player.pos.z));
  ctx.rotate(-player.yaw);
  ctx.fillStyle = '#ff4d3d';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = big ? 2 : 0;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.7, r * 0.7); ctx.lineTo(-r * 0.7, r * 0.7);
  ctx.closePath();
  ctx.fill();
  if (big) ctx.stroke();
  ctx.restore();
}

/** Canvas pixel → feet on the plan, matching drawPlan's fit and centering. */
function toWorld(canvas: HTMLCanvasElement, e: PointerEvent | MouseEvent) {
  const r = canvas.getBoundingClientRect();
  const W = canvas.width, H = canvas.height;
  const s = Math.min(W / (MAP.x1 - MAP.x0), H / (MAP.z1 - MAP.z0));
  const ox = (W - (MAP.x1 - MAP.x0) * s) / 2, oz = (H - (MAP.z1 - MAP.z0) * s) / 2;
  const cx = ((e.clientX - r.left) / r.width) * W, cy = ((e.clientY - r.top) / r.height) * H;
  return { x: (cx - ox) / s + MAP.x0, z: (cy - oz) / s + MAP.z0 };
}

export function createMaps(player: Player, say: (t: string) => void, onOpen: () => void) {
  const mini = document.getElementById('minimap') as HTMLCanvasElement;
  const mctx = mini.getContext('2d')!;

  const go = (x: number, z: number, place: Place | null) => {
    if (!player.jumpTo(x, z, place ? { min: place.y0, max: place.y1 } : undefined)) { say('No room to stand there'); return false; }
    if (place) {
      // Face the place you asked for
      player.yaw = Math.atan2(-(place.x - player.pos.x), -(place.z - player.pos.z));
      player.pitch = 0.05;
    }
    say(place ? place.name : 'Jumped on the map');
    return true;
  };

  // Keep clicks on the maps from reaching the 3D view (pointer lock, tap-to-walk)
  const shield = (el: HTMLElement) => {
    for (const ev of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerup', 'touchstart', 'touchend']) {
      el.addEventListener(ev, (e) => e.stopPropagation());
    }
  };

  mini.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const { x, z } = toWorld(mini, e);
    go(x, z, null);
  });
  shield(mini);

  // --- Full-screen map ---
  const wrap = document.createElement('div');
  wrap.id = 'bigmap';
  wrap.className = 'hidden';
  wrap.innerHTML = `
    <canvas></canvas>
    <div class="bm-side">
      <div class="bm-head"><strong>Sutro Baths, summer 1896</strong><button class="bm-close" aria-label="Close map">✕</button></div>
      <div class="bm-info"><p>Hover over a place to learn about it, then click to go there. Click anywhere else to jump to that spot.</p></div>
      <button class="bm-go hidden">Go here</button>
    </div>`;
  document.body.appendChild(wrap);
  shield(wrap);
  const big = wrap.querySelector('canvas')!;
  const bctx = big.getContext('2d')!;
  const infoEl = wrap.querySelector('.bm-info')!;
  const goBtn = wrap.querySelector('.bm-go') as HTMLButtonElement;
  const intro = infoEl.innerHTML;
  let hover: Place | null = null;
  let selected: Place | null = null;

  const sizeBig = () => {
    const r = big.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    big.width = Math.max(1, Math.round(r.width * dpr));
    big.height = Math.max(1, Math.round(r.height * dpr));
  };
  const showPlace = (p: Place | null) => {
    infoEl.innerHTML = p ? `<h3>${p.name}</h3><p>${p.note}</p>` : intro;
    goBtn.classList.toggle('hidden', !p);
  };
  const isOpen = () => !wrap.classList.contains('hidden');
  const drawBig = () => drawPlan(bctx, big.width, big.height, player, true, selected ?? hover);
  const open = () => {
    onOpen();
    wrap.classList.remove('hidden');
    sizeBig();
    selected = hover = null;
    showPlace(null);
    drawBig();
  };
  const close = () => wrap.classList.add('hidden');
  const toggle = () => (isOpen() ? close() : open());

  big.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const { x, z } = toWorld(big, e);
    const p = placeAt(x, z);
    if (p !== hover) { hover = p; showPlace(p); drawBig(); }
  });
  big.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && !selected) { hover = null; showPlace(null); }
  });
  big.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const { x, z } = toWorld(big, e);
    const p = placeAt(x, z);
    // Touch has no hover: the first tap shows the place, a second tap goes.
    if (e.pointerType !== 'mouse' && p && p !== selected) {
      selected = hover = p;
      showPlace(p);
      drawBig();
      return;
    }
    if (go(p ? p.x : x, p ? p.z : z, p)) close();
  });
  goBtn.addEventListener('click', () => {
    const p = selected ?? hover;
    if (p && go(p.x, p.z, p)) close();
  });
  wrap.querySelector('.bm-close')!.addEventListener('click', close);
  addEventListener('resize', () => { if (isOpen()) { sizeBig(); drawBig(); } });
  document.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.code === 'KeyM') toggle();
    if (e.code === 'Escape' && isOpen()) close();
  });

  // Toolbar button
  const btn = document.createElement('button');
  btn.id = 'map-btn';
  btn.textContent = 'Map';
  btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
  document.getElementById('toolbar')?.insertBefore(btn, document.getElementById('viewpoints'));

  return {
    isOpen,
    draw() {
      drawPlan(mctx, mini.width, mini.height, player, false, null);
      if (isOpen()) drawBig();
    },
  };
}
