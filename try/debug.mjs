import path from 'node:path'; import { pathToFileURL } from 'node:url';
const need = file => import(pathToFileURL(path.join(process.cwd(), file)).href);
const { activityDesk } = await need('test/activity-desk.js'), { chromium } = await need('node_modules/playwright/index.mjs');
const app = await activityDesk(), browser = await chromium.launch(); app.work(); app.now(); for (let i = 0; i < 40; i++) app.event('app', 0, 'agent-text', { text: `Line ${i} of the work.` });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 900 }, serviceWorkers: 'block' })).newPage();
page.on('pageerror', e => console.log('ERR', e.message)); page.on('console', m => m.type() === 'error' && console.log('CON', m.text().slice(0, 300)));
await page.addInitScript(() => { for (const [k, v] of [['rex-tour-done', '1'], ['rex-lang', 'en'], ['rex-desk-theme', 'dark'], ['rex-desk-skin', 'midnight']]) localStorage.setItem(k, v); });
await page.goto(`${app.address}/#/chat/run-app`); await page.locator('.composer .float-box').waitFor();
const look = () => page.evaluate(() => {
  const feed = document.querySelector('.feed'), box = document.querySelector('.composer .float-box'), rules = [];
  const walk = list => { for (const r of list) { if (r.cssRules?.length) walk(r.cssRules); if (r.selectorText && /backdrop-filter/.test(r.cssText)) { try { if (box.matches(r.selectorText)) rules.push(r.cssText.slice(0, 400)); } catch {} } } };
  for (const s of document.styleSheets) try { walk(s.cssRules); } catch {}
  return { feeds: document.querySelectorAll('.feed').length, attrs: [...feed.attributes].map(a => `${a.name}=${a.value}`).join(' '), left: feed.scrollHeight - feed.scrollTop - feed.clientHeight, foot: box.closest('.float-foot')?.previousElementSibling?.className, filter: getComputedStyle(box).backdropFilter, rules, up: [...(function* () { for (let n = box; n; n = n.parentElement) yield n.className || n.tagName; })()].join(' < ') };
});
for (let i = 0; i < 4; i++) { await page.waitForTimeout(1500); console.log(JSON.stringify(await look(), null, 1)); }
await page.screenshot({ path: 'out/debug.png' }); await browser.close(); await app.close(); process.exit(0);
