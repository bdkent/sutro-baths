// Z-fighting check: loads the built site (dist/) in headless Chromium and looks
// for pairs of surfaces that lie in (nearly) the same plane, face the same way,
// overlap, and have different materials. Those flicker against each other in
// the depth buffer, worst at a distance. Reports clusters by place, with the
// two material colors, and exits 1 if any are found above the size threshold.
//
//   npm run build && node tools/zfight.cjs            # report
//   node tools/zfight.cjs --gap 0.05 --min 0.5        # plane gap (ft), min overlap area (sq ft)
//   node tools/zfight.cjs --json out.json
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const root = path.resolve(__dirname, '..', opt('--dir', 'dist'));
const GAP = +opt('--gap', 0.06);
const MIN = +opt('--min', 0.3);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  page.on('console', (m) => { if (m.text().includes('coplanar')) console.log(m.text()); });
  await page.goto(`http://localhost:${port}/?static&labels=off&quality=low&nobatch`, { timeout: 180000 });
  await page.waitForFunction(() => window.sutro, null, { timeout: 180000 });
  await page.evaluate(() => window.sutro.settle()); // depth-offset levels are assigned in idle time
  const found = await page.evaluate(({ GAP, MIN }) => window.sutro.zfight(GAP, MIN), { GAP, MIN });
  await browser.close();
  server.close();

  // Cluster by place (10 ft cells) and material pair.
  const clusters = new Map();
  for (const f of found) {
    const key = `${Math.round(f.x / 10) * 10},${Math.round(f.y / 10) * 10},${Math.round(f.z / 10) * 10} ${[f.a, f.b].sort().join('/')}`;
    const c = clusters.get(key) ?? { ...f, area: 0, n: 0 };
    c.area += f.area; c.n++;
    clusters.set(key, c);
  }
  const list = [...clusters.values()].sort((p, q) => q.area - p.area);
  for (const c of list.slice(0, 80)) {
    console.log(`${c.area.toFixed(1).padStart(7)} sq ft  at ${c.x.toFixed(0)},${c.y.toFixed(0)},${c.z.toFixed(0)}  gap ${c.gap.toFixed(3)}  ${c.a} vs ${c.b}  (${c.na} / ${c.nb})`);
  }
  console.log(`${list.length} overlapping coplanar patches (${found.length} triangle pairs), total ${list.reduce((s, c) => s + c.area, 0).toFixed(0)} sq ft`);
  const out = opt('--json');
  if (out) fs.writeFileSync(out, JSON.stringify(list, null, 1));
  process.exit(list.length ? 1 : 0);
})();
