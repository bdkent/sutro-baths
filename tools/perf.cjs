// Performance check: loads the built site (dist/) in headless Chromium and
// reports, for each viewpoint at day and night, the draw calls and triangles
// per frame split by pass (shadow map, great-tank reflection, main scene, AO, post),
// plus load time and the number of shader programs. Draw calls and triangles
// do not depend on the machine, so they are what the budget in
// tools/perf-budget.json checks. Frame times here come from a software GPU
// (SwiftShader) and are only useful for before/after comparisons on the same box.
//
//   npm run build && node tools/perf.cjs            # report, exit 1 if over budget
//   node tools/perf.cjs --json out.json             # also write the numbers
//   node tools/perf.cjs --query quality=low         # extra URL params
//   node tools/perf.cjs --when night                # only day or only night, to run the two side by side
//   node tools/perf.cjs --counts                    # small frames, one per view: counts only, much sooner
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const root = path.resolve(__dirname, '..', opt('--dir') || 'dist');
const extra = opt('--query') ? '&' + opt('--query') : '';
const budget = JSON.parse(fs.readFileSync(path.join(__dirname, 'perf-budget.json'), 'utf8'));
const counts = args.includes('--counts'), W = counts ? 384 : 1280, H = counts ? 216 : 720, REPS = counts ? 1 : 3;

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
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', (m) => logs.push(m.text()));
  page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/index.html?static&labels=off${extra}`);
  await page.waitForFunction(() => window.sutro && window.__look, null, { timeout: 180000 });
  const loadMs = Date.now() - t0;
  await page.evaluate(() => window.sutro.settle && window.sutro.settle());
  const settleMs = Date.now() - t0 - loadMs;

  const res = await page.evaluate(async ({ REPS, WHEN }) => {
    const { renderer } = window.__look;
    const d = window.sutro;
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const info = renderer.info;
    info.autoReset = false;
    // Attribute draw calls to passes.
    let pass = 'other';
    const tally = {};
    const add = (name, c, t) => { const e = (tally[name] ||= { calls: 0, tris: 0 }); e.calls += c; e.tris += t; };
    const sm = renderer.shadowMap;
    const smRender = sm.render.bind(sm);
    sm.render = (...a) => {
      const c = info.render.calls, t = info.render.triangles;
      smRender(...a);
      add('shadow', info.render.calls - c, info.render.triangles - t);
    };
    const rRender = renderer.render.bind(renderer);
    let depth = 0;
    renderer.render = (scene, cam) => {
      const big = scene.isScene && scene.children.length > 3;
      const name = !big ? 'post' : depth > 0 ? 'reflection' : scene.overrideMaterial ? 'ao-normals' : 'scene';
      const c = info.render.calls, t = info.render.triangles;
      const sc = tally.shadow ? tally.shadow.calls : 0, st = tally.shadow ? tally.shadow.tris : 0;
      const rc = tally.reflection ? tally.reflection.calls : 0, rtt = tally.reflection ? tally.reflection.tris : 0;
      depth++;
      try { rRender(scene, cam); } finally { depth--; }
      const dsc = (tally.shadow ? tally.shadow.calls : 0) - sc, dst = (tally.shadow ? tally.shadow.tris : 0) - st;
      const drc = (tally.reflection ? tally.reflection.calls : 0) - rc, drt = (tally.reflection ? tally.reflection.tris : 0) - rtt;
      add(name, info.render.calls - c - dsc - drc, info.render.triangles - t - dst - drt);
    };
    const views = [
      ['entrance', 195.3, 92.5, 132, 0, 0],
      ['museum', 195.3, 74, -8, 0, 0],
      ['promenade', 158, 13.5, -152, 0.45, -0.05],
      ['top-seats', 220, 48, -240, 1.3, -0.25],
      ['south-seats', 92, 32, -44, 0.05, -0.12],
      ['bluff', 70, 92, 92, 0.25, -0.18],
      ['stair-foot', 186, 22, -115, 1.5, -0.2],
      ['ocean-beach', -120, 10, 1343, -0.04, -0.07],
    ];
    const out = [];
    for (const when of WHEN) {
      for (const [name, x, y, z, yaw, pitch] of views) {
        d.view(x, y, z, yaw, pitch, when); sync(); // warm up (shader compiles)
        for (const k in tally) delete tally[k];
        info.reset();
        const times = [];
        for (let i = 0; i < REPS; i++) {
          const a = performance.now();
          d.view(x, y, z, yaw, pitch, when); sync();
          times.push(performance.now() - a);
        }
        const per = {};
        for (const k in tally) per[k] = { calls: Math.round(tally[k].calls / REPS), tris: Math.round(tally[k].tris / REPS) };
        out.push({ view: name, when, calls: Math.round(info.render.calls / REPS), tris: Math.round(info.render.triangles / REPS), ms: Math.round(times.sort((a, b) => a - b)[REPS >> 1]), per });
      }
    }
    return { out, programs: renderer.info.programs.length, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures };
  }, { REPS, WHEN: opt('--when') ? [opt('--when')] : ['day', 'night'] });
  await browser.close();
  server.close();

  const fail = [];
  console.log(`load ${loadMs} ms + ${settleMs} ms deferred work (software GPU), ${res.programs} shader programs, ${res.geometries} geometries, ${res.textures} textures`);
  for (const l of logs) if (l.startsWith('[sutro]') || l.startsWith('PAGEERROR')) console.log('  ' + l);
  console.log('view        time   calls   tris(k)  ms   by pass (calls/ktris)');
  for (const r of res.out) {
    const per = Object.entries(r.per).map(([k, v]) => `${k} ${v.calls}/${Math.round(v.tris / 1000)}`).join('  ');
    console.log(`${r.view.padEnd(11)} ${r.when.padEnd(6)} ${String(r.calls).padStart(5)} ${String(Math.round(r.tris / 1000)).padStart(8)} ${String(r.ms).padStart(5)}   ${per}`);
    if (r.calls > budget.maxCallsPerFrame) fail.push(`${r.view} ${r.when}: ${r.calls} draw calls > ${budget.maxCallsPerFrame}`);
    if (r.tris > budget.maxTrianglesPerFrame) fail.push(`${r.view} ${r.when}: ${r.tris} triangles > ${budget.maxTrianglesPerFrame}`);
  }
  if (res.programs > budget.maxShaderPrograms) fail.push(`${res.programs} shader programs > ${budget.maxShaderPrograms}`);
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ loadMs, settleMs, ...res }, null, 1));
  if (fail.length) { console.log('\nOVER BUDGET (tools/perf-budget.json):\n  ' + fail.join('\n  ')); process.exit(1); }
  console.log('\nwithin budget');
})().catch((e) => { console.error(e); process.exit(2); });
