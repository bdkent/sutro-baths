// Renders the 3D view at every catalog photo's "Stand where it was taken" spot, for checking
// the spots after buildings move. Needs a preview server: npm run build && npx vite preview --port 4173
// usage: node tools/photo-spots.cjs [id,id,...] [outdir]   then: python3 tools/photo_spots_sheet.py outdir outdir/sheet
const { chromium } = require('playwright');
const fs = require('fs');
const only = process.argv[2] ? process.argv[2].split(',') : null;
const out = process.argv[3] || '/tmp/photo-spots';
fs.mkdirSync(out, { recursive: true });
(async () => {
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1000, height: 750 } });
const errs=[]; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:4173/?static&labels=off'); await p.waitForFunction(() => window.sutro, null, { timeout: 180000 });
const list = await p.evaluate(() => window.sutro.photos.sources.filter(s => s.from).map(s => ({ id: s.id, from: s.from, date: s.date, night: /night/i.test(s.title) })));
fs.writeFileSync(out + '/list.json', JSON.stringify(list, null, 1));
for (const s of list) {
  if (only && !only.includes(s.id)) continue;
  const night = s.night === true;
  await p.evaluate(({id, night}) => { const d = window.sutro; d.photos.endCompare(); d.photos.compare(id); d.photos.setOpacity(0);
    const pl = d.player; d.view(pl.pos.x, pl.pos.y, pl.pos.z, pl.yaw, pl.pitch, night ? 'night' : 'day'); }, {id: s.id, night});
  await p.waitForTimeout(300);
  await p.evaluate(() => { const d = window.sutro, pl = d.player; d.view(pl.pos.x, pl.pos.y, pl.pos.z, pl.yaw, pl.pitch); });
  const shot = await p.evaluate(() => document.querySelector('#app canvas').toDataURL('image/jpeg', 0.7));
  fs.writeFileSync(`${out}/${s.id}.jpg`, Buffer.from(shot.split(',')[1], 'base64'));
}
console.log(list.length, errs.slice(0,3));
await b.close(); })();
