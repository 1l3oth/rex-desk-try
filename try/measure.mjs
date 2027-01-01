// node measure.mjs <out.json> [seconds] [skin] [profile|variants|plain]   run in a built checkout.
import { fork } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
const [out, seconds = '8', skin = 'midnight', mode = 'variants'] = process.argv.slice(2), here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = await import(pathToFileURL(createRequire(path.join(process.cwd(), 'package.json')).resolve('playwright')).href.replace('index.js', 'index.mjs'));
const child = fork(path.join(here, 'desk.mjs'), [], { cwd: process.cwd(), execArgv: ['--import', './test/setup-tmp.js', ...(process.env.ROOM ? ['--import', process.env.ROOM] : [])], env: { ...process.env, NODE_TEST_CONTEXT: 'child-v8' } });
const heard = () => new Promise(done => child.once('message', done)), ask = async (ask, more = {}) => { const got = heard(); child.send({ ask, ...more }); return (await got).answer; };
const { address } = await heard(), rest = ms => new Promise(done => setTimeout(done, ms));
const real = process.env.REAL === '1';
const browser = await chromium.launch({ ...(real ? { channel: 'msedge', headless: false } : { channel: 'chromium' }), args: [...(real ? ['--enable-gpu', '--use-angle=d3d11', '--window-position=0,0', '--window-size=1920,1040'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization']), '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
// Somebody is back at the computer: everything closes by itself.
setInterval(async () => { if (existsSync(`${out}.stop`)) { await browser.close().catch(() => {}); child.kill(); process.exit(4); } }, 1000).unref();
const context = await browser.newContext({ viewport: real ? null : { width: 1600, height: 900 }, serviceWorkers: 'block', colorScheme: 'dark', reducedMotion: 'no-preference' }), page = await context.newPage();
await page.addInitScript(skin => { if (window.top !== window) return; for (const [key, value] of [['rex-tour-done', '1'], ['rex-install-guide-seen', '1'], ['rex-lang', 'en'], ['rex-desk-theme', 'dark'], ['rex-desk-skin', skin], ['rex-desk-size', 'compact'], ['rex-side-page', '']]) localStorage.setItem(key, value); }, skin);
await page.goto(`${address}/#/chat/run-app`); await page.locator('#side #side-page').waitFor({ timeout: 60000 });
const cdp = await browser.newBrowserCDPSession();
const cpu = async () => { const { processInfo } = await cdp.send('SystemInfo.getProcessInfo'), sum = {}; for (const { type, cpuTime } of processInfo) sum[type] = (sum[type] || 0) + cpuTime; return sum; };
const steps = mode === 'variants'; await ask('start', { steps }); await rest(12000);
const look = async (name, { css = '', keep, trace = false, profile = false } = {}) => {
  await page.evaluate(({ css, keep }) => {
    globalThis.__sheet ??= (() => { const sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; return sheet; })();
    globalThis.__sheet.replaceSync(css);
    for (const one of document.getAnimations()) if (one.effect.getTiming().iterations === Infinity) { if (keep && !keep.includes(one.animationName)) one.pause(); else if (one.playState === 'paused' && !one.effect.target.closest('.is-asleep')) one.play(); }
  }, { css, keep: keep || null });
  await rest(700);
  if (trace) await browser.startTracing(page, { categories: globalThis.cats || ['viz', 'cc', 'gpu', 'skia', 'skia.gpu', 'disabled-by-default-skia.gpu', 'disabled-by-default-viz.quads', 'disabled-by-default-viz.surface_id_flow'], path: trace });
  await ask('start', { profile, steps, still: mode === 'why' }); const before = await cpu(), at = performance.now();
  await rest(Number(seconds) * 1000);
  const after = await cpu(), took = (performance.now() - at) / 1000, { engine, profile: seen, counts, state } = await ask('stop');
  if (trace) await browser.stopTracing();
  const frames = await page.evaluate(async () => { let count = 0; const from = performance.now(); while (performance.now() - from < 1000) { await new Promise(requestAnimationFrame); count++; } return Math.round(count / (performance.now() - from) * 1000); });
  const row = { name, frames, graphics: Math.round((after.GPU - before.GPU) / took * 100), page: Math.round((after.renderer - before.renderer) / took * 100), engine, state }; console.log(JSON.stringify(row)); if (process.env.COUNTS) console.log('each second:', JSON.stringify(counts));
  return { ...row, ...(seen ? { seen } : {}) };
};
const all = [];
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
const moving = await page.evaluate(() => document.getAnimations().filter(one => one.effect.getTiming().iterations === Infinity && one.playState === 'running').map(one => { const { target, pseudoElement } = one.effect, box = target.getBoundingClientRect(); return `${one.animationName} ${target.closest('[id]')?.id || ''} .${target.className?.baseVal ?? target.className}${pseudoElement || ''} ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}`; }));
console.log(moving.join('\n'));
const glass = await page.evaluate(() => { const found = []; for (const node of document.querySelectorAll('*')) for (const pseudo of [null, '::before', '::after']) { const style = getComputedStyle(node, pseudo); if (style.backdropFilter !== 'none' && (pseudo ? style.content !== 'none' : true)) { const box = node.getBoundingClientRect(); if (box.width && style.visibility !== 'hidden') found.push(`${node.className?.baseVal ?? node.className}${pseudo || ''} ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)} ${style.backdropFilter}`); } } return found; });
console.log('glass:', glass.join(' | '));
const metrics = await context.newCDPSession(page); await metrics.send('LayerTree.enable'); const layers = await new Promise(done => metrics.on('LayerTree.layerTreeDidChange', ({ layers }) => layers && done(layers)));
console.log('layers:', layers.length, 'drawn:', layers.filter(one => one.drawsContent).length, layers.filter(one => one.drawsContent && one.width * one.height > 100000).map(one => `${Math.round(one.width)}x${Math.round(one.height)}`).join(' '));
await metrics.send('LayerTree.disable');
if (mode === 'profile') { const row = await look('profile', { profile: true }); writeFileSync(out.replace('.json', '.cpuprofile'), JSON.stringify(row.seen)); delete row.seen; all.push(row); }
if (mode === 'layers') {
  const dom = metrics; await dom.send('DOM.enable'); await dom.send('DOM.getDocument', { depth: 0 }); await dom.send('LayerTree.enable');
  const list = await new Promise(done => dom.on('LayerTree.layerTreeDidChange', ({ layers }) => layers && done(layers))), rows = [];
  for (const layer of list) {
    let why = [], who = '';
    try { why = (await dom.send('LayerTree.compositingReasons', { layerId: layer.layerId })).compositingReasonIds || []; } catch { /* gone */ }
    if (layer.backendNodeId) try { const { node } = await dom.send('DOM.describeNode', { backendNodeId: layer.backendNodeId }); const at = Object.fromEntries((node.attributes || []).reduce((all, item, index, from) => index % 2 ? all : [...all, [item, from[index + 1]]], [])); who = `${node.localName || node.nodeName}#${at.id || ''}.${at.class || ''}${node.pseudoType ? `::${node.pseudoType}` : ''}`; } catch { /* gone */ }
    rows.push(`${Math.round(layer.width)}x${Math.round(layer.height)}${layer.drawsContent ? '' : ' (empty)'} ${who} | ${why.join(',')}`);
  }
  await dom.send('LayerTree.disable'); writeFileSync(out.replace('.json', '-layers.txt'), rows.join('\n'));
  await browser.startTracing(page, { categories: ['disabled-by-default-cc.debug', 'disabled-by-default-cc.debug.quads', 'disabled-by-default-viz.quads', 'disabled-by-default-cc.debug.display_items'], path: out.replace('.json', '-frame.json') }); await rest(500); await browser.stopTracing();
}
if (mode === 'parts') {
  // Every element that the browser has to paint on a surface of its own because something in it moves, and what one picture costs without it.
  const found = await page.evaluate(() => {
    const moving = new Set(); for (const one of document.getAnimations()) if (one.playState === 'running' && one.effect.target) moving.add(one.effect.target);
    for (const node of document.querySelectorAll('*')) if (/transform|opacity|filter/.test(getComputedStyle(node).willChange)) moving.add(node);
    const list = new Map();
    const look = (node, pseudo) => {
      const style = getComputedStyle(node, pseudo); if (pseudo && style.content === 'none') return; const box = node.getBoundingClientRect(); if (!box.width || !box.height) return;
      const why = []; if (style.maskImage !== 'none') why.push('mask'); if (style.filter !== 'none') why.push(`filter ${style.filter.slice(0, 50)}`); if (style.backdropFilter !== 'none') why.push('glass');
      if (style.clipPath !== 'none') why.push('clip-path'); if (style.mixBlendMode !== 'normal') why.push('blend'); if (style.overflow !== 'visible' && Number.parseFloat(style.borderRadius)) why.push(`round ${style.borderRadius}`); if (Number(style.opacity) < 1) why.push(`opacity ${style.opacity}`);
      if (!why.length) return;
      const inside = [...moving].filter(one => one === node || node.contains(one)); if (!inside.length) return;
      const name = `${node.parentElement?.className?.toString().split(' ').slice(0, 2).join('.') || ''} > ${node.tagName.toLowerCase()}.${node.className?.baseVal ?? node.className}${pseudo || ''}`; const had = list.get(`${name}|${why}`);
      if (had) had.many++; else { list.set(`${name}|${why}`, { name, why: why.join(', '), many: 1, size: `${Math.round(box.width)}x${Math.round(box.height)}`, inside: inside.slice(0, 4).map(one => one.className?.baseVal ?? one.className).join(' + '), count: inside.length, mark: `p${list.size}` }); }
      const entry = list.get(`${name}|${why}`); node.dataset.part = `${node.dataset.part || ''} ${entry.mark}`;
    };
    for (const node of document.querySelectorAll('*')) for (const pseudo of [null, '::before', '::after']) look(node, pseudo);
    return [...list.values()];
  });
  // Everything held still where it is, and two small corners that change all the time, so each picture is the whole window with the same pieces.
  await ask('rest'); await rest(1500);
  const count = async css => {
    await page.evaluate(css => { globalThis.__sheet ??= (() => { const sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; return sheet; })(); globalThis.__sheet.replaceSync(css); for (const one of document.getAnimations()) if (!one.effect.target?.dataset?.corner && one.playState === 'running') one.pause(); }, css); await rest(250);
    await browser.startTracing(page, { categories: ['viz', 'disabled-by-default-viz.quads'] }); await rest(500); const { traceEvents } = JSON.parse((await browser.stopTracing()).toString());
    const frames = traceEvents.filter(one => one.name === 'DirectRenderer::DrawFrame' && one.ph === 'X').sort((a, b) => a.ts - b.ts).slice(1), passes = traceEvents.filter(one => one.name === 'DirectRenderer::DrawRenderPass' && one.ph === 'X');
    const each = frames.map(frame => passes.filter(one => one.tid === frame.tid && one.ts >= frame.ts && one.ts < frame.ts + frame.dur).map(one => one.args.NumberOfQuads)).sort((a, b) => a.length - b.length);
    const middle = each[each.length >> 1] || []; return `${middle.length} surfaces, ${middle.reduce((all, one) => all + one, 0)} pieces (${middle.join(' ')})`;
  };
  await page.evaluate(() => { for (const place of ['left:0;top:0', 'right:0;bottom:0']) { const corner = document.createElement('div'); corner.dataset.corner = '1'; corner.style.cssText = `position:fixed;${place};width:2px;height:2px;background:red;z-index:99999;will-change:opacity`; document.body.append(corner); corner.animate([{ opacity: .2 }, { opacity: .9 }], { duration: 300, iterations: Infinity }); } });
  const off = '{-webkit-mask:none!important;mask:none!important;filter:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;clip-path:none!important;mix-blend-mode:normal!important;overflow:visible!important;opacity:1!important}';
  console.log('as it is', await count(''));
  for (const one of found) { const sel = `[data-part~="${one.mark}"]`; console.log(await count(`${sel},${sel}::before,${sel}::after${off}`), `| ${one.many}x`, one.size, one.name.slice(0, 110), '|', one.why, '| moves inside:', one.count, one.inside.slice(0, 80)); }
  for (const name of ['mask', 'filter', 'backdrop-filter', 'clip-path', 'mix-blend-mode']) console.log(`no ${name}:`, await count(`*,*::before,*::after{${name}:${name === 'mix-blend-mode' ? 'normal' : 'none'}!important;-webkit-${name}:none!important}`));
  for (const [name, css] of Object.entries({ 'nothing cut off': 'overflow:visible!important', 'square': 'border-radius:0!important', 'no opacity': 'opacity:1!important', 'no will-change': 'will-change:auto!important', 'no transform': 'transform:none!important', 'no animation': 'animation:none!important' })) console.log(`${name}:`, await count(`:not([data-corner]),::before,::after{${css}}`));
  for (const sel of ['.avwrap', '.halo', '.rex-core', '.hand', '.face', '.wi', '.wl', '.wl-lit', '.lit>i', '.nd-line', '.nd-front', '.nd-end', '.ws', '.ws *', '.act>i', '.t-now', '#side', '.rail', '.rail-scroll', '.stage-main', '.feed', '.float-foot', '.float-top', '.island-dock', '.win-bar', '.seat', '.desk-tag', '.lamp', '.ghost']) console.log(`without ${sel}:`, await count(`${sel}{display:none!important}`));
  console.log('as it is', await count(''), '| all off', await count(`[data-part],[data-part]::before,[data-part]::after${off}`));
}
if (mode === 'count') {
  // How many surfaces and pieces one picture is made of, with one thing away at a time.
  const count = async (name, css) => {
    await page.evaluate(css => { globalThis.__sheet ??= (() => { const sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; return sheet; })(); globalThis.__sheet.replaceSync(css); }, css); await rest(500);
    await browser.startTracing(page, { categories: ['viz', 'cc', 'disabled-by-default-viz.quads'] }); await rest(1200); const { traceEvents } = JSON.parse((await browser.stopTracing()).toString());
    const sum = (name, pick = 'dur') => traceEvents.filter(one => one.name === name && one.ph === 'X').reduce((all, one) => ({ n: all.n + 1, ms: all.ms + (one[pick] || 0) / 1000 }), { n: 0, ms: 0 }), frames = sum('DirectRenderer::DrawFrame'), per = name => +(sum(name).n / frames.n).toFixed(1), ms = name => +(sum(name, 'tdur').ms / frames.n).toFixed(2);
    console.log(JSON.stringify({ name, frames: Math.round(frames.n / 1.2), surfaces: per('DirectRenderer::DrawRenderPass'), pieces: per('SkiaRenderer::DoDrawQuad'), finish: ms('SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass'), draw: ms('Display::DrawAndSwap'), page: ms('ProxyImpl::ScheduledActionDraw') }));
  };
  const all = '*,*::before,*::after';
  await count('as it is', '');
  for (const [name, css] of Object.entries({
    'message box not glass': '.float-box{backdrop-filter:none!important}', 'no masks': `${all}{-webkit-mask:none!important;mask:none!important}`, 'no filters': `${all}{filter:none!important}`, 'square corners': `${all}{border-radius:0!important}`,
    'nothing cut off': `${all}{overflow:visible!important;contain:none!important;clip-path:none!important}`, 'no will-change': `${all}{will-change:auto!important}`, 'no isolation': `${all}{isolation:auto!important;mix-blend-mode:normal!important}`,
    'left away': '#rail{display:none!important}', 'right away': '#side{display:none!important}', 'chat away': '.stage-main{display:none!important}', 'island away': '.island-dock{display:none!important}', 'light line away': '.wl{display:none!important}', 'small screen away': '.ws-on{display:none!important}', 'Now away': '.b.t-now{display:none!important}', 'flow line away': '.nd-line{display:none!important}',
    'ground away': 'body::before{display:none!important}', 'feed without its layer': '.feed{will-change:auto!important}', 'hands away': '.hand{display:none!important}', 'rings away': '.avwrap::before,.avwrap::after,.halo{display:none!important}', 'rex core away': '.rex-core{display:none!important}',
    'all of it still': `${all}{animation:none!important}`,
  })) await count(name, css);
}
if (mode === 'why') {
  const cats = { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink', 'cc', 'viz', 'gpu', 'benchmark'], };
  await ask('rest'); await rest(1500);
  globalThis.cats = cats.categories;
  all.push(await look('desk rests, all moves'));
  all.push(await look('desk rests, nothing moves', { keep: [], trace: out.replace('.json', '-still.json') }));
  all.push(await look('desk rests, nothing there', { css: 'body{display:none!important}' }));
}
if (mode === 'plain') for (let turn = 0; turn < 3; turn++) all.push(await look(`round ${turn + 1}`));
if (mode === 'variants') {
  const names = [...new Set(moving.map(line => line.split(' ')[0]))];
  all.push(await look('as it is', { trace: out.replace('.json', '-trace.json') }));
  all.push(await look('no glass', { css: '*,*::before,*::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}' }));
  all.push(await look('no masks', { css: '*,*::before,*::after{-webkit-mask:none!important;mask:none!important}' }));
  all.push(await look('no filters', { css: '*,*::before,*::after{filter:none!important}' }));
  all.push(await look('left still', { css: '.rail *,.rail *::before,.rail *::after{animation-play-state:paused!important}' }));
  all.push(await look('chat still', { css: '.stage-main *,.stage-main *::before,.stage-main *::after{animation-play-state:paused!important}' }));
  all.push(await look('right still', { css: '#side *,#side *::before,#side *::after{animation-play-state:paused!important}' }));
  all.push(await look('no feed layer', { css: '.feed{will-change:auto!important}' }));
  all.push(await look('nothing moves', { keep: [] }));
  for (const name of names) all.push(await look(`only ${name}`, { keep: [name] }));
  all.push(await look('as it is, again', { keep: undefined }));
}
writeFileSync(out, JSON.stringify({ moving, glass, all }, null, 1));
await browser.close(); child.kill(); process.exit(0);
