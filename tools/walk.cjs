// Walkability check: loads the built site (dist/) in headless Chromium and
// floods the world with the visitor's own movement rules (3.2 ft steps, no
// drops, solid walls) starting from Point Lobos Avenue. Reports every
// viewpoint, Go To place, slide, lift stop and note that cannot be reached on
// foot, and exits 1 if there are any besides the ones listed in ALLOWED.
//
// Then it walks the main routes with the visitor's own controls, the staircase
// down to the pools first of all.
//
//   npm run build && node tools/walk.cjs            # report
//   node tools/walk.cjs --map out.json              # also write every spot reached, [x, z, height]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

// Places that are only jumped to: the lookout on Sutro Heights has no path from the road.
const ALLOWED = ['Sutro Heights parapet'];

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const root = path.resolve(__dirname, '..', opt('--dir', 'dist'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.goto(`http://localhost:${server.address().port}/?static&labels=off&quality=low`, { timeout: 180000 });
  await page.waitForFunction(() => window.sutro, null, { timeout: 180000 });
  const r = await page.evaluate(() => {
    const { world, goto, notes, rideList } = window.sutro;
    const EYE = 5.5, RADIUS = 1.4, STEP = 3.2, G = 1, S = 10;
    const bins = new Map();
    for (const c of world.colliders) {
      for (let i = Math.floor((c.minX - 2) / S); i <= Math.floor((c.maxX + 2) / S); i++) for (let j = Math.floor((c.minZ - 2) / S); j <= Math.floor((c.maxZ + 2) / S); j++) {
        const k = `${i},${j}`;
        (bins.get(k) ?? bins.set(k, []).get(k)).push(c);
      }
    }
    const blocked = (x, y, z) => (bins.get(`${Math.floor(x / S)},${Math.floor(z / S)}`) ?? []).some((c) =>
      y + EYE + 0.5 > c.minY && y < c.maxY - 0.01 && x + RADIUS > c.minX && x - RADIUS < c.maxX && z + RADIUS > c.minZ && z - RADIUS < c.maxZ);
    const move = (x, y, z) => {
      let best = null;
      for (const f of world.floorsAt(x, z)) if (f <= y + STEP && (best === null || f > best)) best = f;
      return best === null || best < y - STEP || blocked(x, best, z) ? null : best;
    };
    const key = (i, j, y) => `${i},${j},${Math.round(y / 2)}`;
    /** Everywhere that can be walked to from (x, y, z). */
    const flood = (x0, y0, z0) => {
      const queue = [[Math.round(x0 / G), Math.round(z0 / G), y0]], seen = new Set([key(...[Math.round(x0 / G), Math.round(z0 / G), y0])]);
      for (let q = 0; q < queue.length; q++) {
        const [i, j, y] = queue[q];
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x1 = (i + di) * G, z1 = (j + dj) * G;
          if (x1 < -330 || x1 > 520 || z1 < -660 || z1 > 420) continue;
          const m = move((i + di / 2) * G, y, (j + dj / 2) * G);
          if (m === null) continue;
          const n = move(x1, m, z1);
          if (n === null) continue;
          const k = key(i + di, j + dj, n);
          if (!seen.has(k)) { seen.add(k); queue.push([i + di, j + dj, n]); }
        }
      }
      return queue;
    };
    const queue = flood(195.3, 92.5, 132);
    const reach = (nodes, p, r = 4, dy = 3) => nodes.some(([i, j, y]) => Math.abs(y - p.y) < dy && Math.hypot(i * G - p.x, j * G - p.z) < r);
    const list = [...goto.viewpoints, ...goto.spectators, ...goto.bathers, ...goto.outdoors, ...rideList.map((s) => ({ name: s.name, ...s.stand })), ...rideList.map((s) => ({ name: `${s.name} (end)`, ...s.exit })), ...notes.map((n) => ({ name: `note: ${n.title}`, x: n.x, y: n.y, z: n.z, r: n.r }))];
    const near = (p) => { const f = world.floorsAt(p.x, p.z).filter((v) => Math.abs(v - p.y) < 8).sort((a, b) => Math.abs(a - p.y) - Math.abs(b - p.y))[0]; return f === undefined ? p : { ...p, y: f }; };
    // The way out of every place: can it get back to the road? Steps up are symmetric, so being reached is enough.
    const missed = list.map(near).filter((p) => !reach(queue, p, p.r ?? 4, 4));
    // what is cut off, in connected groups, to show where the breaks are
    const groups = [];
    for (let rest = missed.slice(); rest.length;) {
      const nodes = flood(rest[0].x, rest[0].y, rest[0].z), inside = rest.filter((p, i) => i === 0 || reach(nodes, p, p.r ?? 4, 4));
      const xs = nodes.map((n) => n[0] * G), zs = nodes.map((n) => n[1] * G), ys = nodes.map((n) => n[2]);
      const span = (a) => { let lo = Infinity, hi = -Infinity; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return `${lo.toFixed(0)}..${hi.toFixed(0)}`; };
      groups.push(`${nodes.length} spots, x ${span(xs)}, z ${span(zs)}, y ${span(ys)}: ${inside.map((p) => p.name).join('; ')}`);
      rest = rest.filter((p) => !inside.includes(p));
    }
    const out = missed.map((p) => ({ name: p.name, x: p.x, y: +p.y.toFixed(1), z: p.z, floors: world.floorsAt(p.x, p.z), blocked: blocked(p.x, p.y, p.z) }));
    // The walks people are most likely to try, with the visitor's own controls: hold W, turn to each point in order.
    const { player } = window.sutro, walk = (name, start, points) => {
      player.teleport(...start, 0); player.keys.clear(); player.keys.add('KeyW');
      let stop = null;
      for (const [x, z, y] of points) {
        let t = 0;
        while (Math.hypot(player.pos.x - x, player.pos.z - z) > 0.8 && t < 40) { player.yaw = Math.atan2(player.pos.x - x, player.pos.z - z); player.update(1 / 30); t += 1 / 30; }
        if (t >= 40 || (y !== undefined && Math.abs(player.pos.y - y) > 1)) { stop = `stuck at ${player.pos.toArray().map((v) => v.toFixed(1))} on the way to ${[x, z, y]}`; break; }
      }
      player.keys.clear();
      return { name, stop };
    };
    const head = [272, 48, -115], landing = [191, -115, 22];
    const routes = [
      walk('head of the Grand Staircase to the pools, north side', head, [landing, [189, -129, 22], [173, -129, 15], [173, -136.3, 15], [155.5, -136.3, 5], [149.5, -138, 5]]),
      walk('head of the Grand Staircase to the pools, south side', head, [landing, [189, -101, 22], [173, -101, 15], [173, -94.1, 15], [155.5, -94.1, 5], [150, -94, 5]]),
      walk('pools back up to the head of the stairs', [149.5, 5, -138], [[155.5, -136.3, 5], [173, -136.3, 15], [173, -129, 15], [189, -129, 22], landing, [272, -115, 48]]),
      walk('promenade past the stair well to the other side', [159, 13.5, -160], [[159, -142.5, 15], [173, -142.5, 15], [173, -115, 15], [173, -87.6, 15], [160, -87.6, 15], [160.5, -80, 13.5]]),
      walk('the same the other way, from the south promenade', [160.5, 13.5, -79], [[160, -87.6, 15], [173, -87.6, 15], [173, -142.5, 15], [159, -142.5, 15], [159, -160, 13.5]]),
      walk('head of the stairs into the great tank', head, [landing, [189, -129, 22], [173, -129, 15], [173, -136.3, 15], [155.5, -136.3, 5], [155.5, -128, 5], [158.7, -122, 5], [158.7, -115, 5], [148, -115]]),
    ];
    return { routes, nodes: queue.map(([i, j, y]) => [i * G, j * G, y]), groups, missed: out, checked: list.length };
  });
  await browser.close();
  server.close();
  const levels = {};
  for (const [x, z, y] of r.nodes) if (x > 0 && x < 254 && z < 0 && z > -352) { const k = Math.round(y); levels[k] = (levels[k] || 0) + 1; }
  console.log(`${r.nodes.length} spots reached on foot; ${r.checked} places checked`);
  console.log('floor heights reached inside (sq ft):', Object.entries(levels).filter(([, n]) => n > 100).map(([k, n]) => `${k} ft: ${n}`).join(', '));
  if (opt('--map')) fs.writeFileSync(opt('--map'), JSON.stringify(r.nodes));
  const bad = r.missed.filter((m) => !ALLOWED.includes(m.name));
  for (const m of r.missed) console.log(`${ALLOWED.includes(m.name) ? 'expected' : 'NOT REACHED'}: ${JSON.stringify(m)}`);
  for (const w of r.routes) console.log(`${w.stop ? 'BLOCKED' : 'walked'}: ${w.name}${w.stop ? ` (${w.stop})` : ''}`);
  if (r.groups.length > 1) console.log('cut-off areas:\n  ' + r.groups.join('\n  '));
  process.exit(bad.length || r.routes.some((w) => w.stop) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
