// Home hero above the fold (2026-12-03): on laptop-sized windows the H1, both buttons and the promise line under them
// are in view without scrolling. node scripts/dev/hero-fold.mjs <base-url>   (exit 1 on any break)
// It proves it looks: at 1366 × 657 it plants the hero as it was before (64 px H1, its old top padding) and must
// find the promise below the fold.
import { spawn } from 'node:child_process';
const [base] = process.argv.slice(2);
const port = 9740 + Math.floor(Math.random() * 30);
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, '--user-data-dir=' + process.env.TEMP + '/cdp-hf-' + port, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true }); await send('Page.enable');
const measure = (plant) => `(() => {
  if (${plant}) { const h = document.querySelector('.hero h1'); h.style.fontSize = '64px'; h.style.minHeight = '5.5em'; document.querySelector('.hero-copy').style.paddingTop = 'var(--space-5)'; }
  const b = (s) => Math.round(document.querySelector(s).getBoundingClientRect().bottom);
  return { actions: b('.hero .actions'), note: b('.hero .note'), h: innerHeight };
})()`;
let fails = 0, planted = false;
for (const [w, h] of [[1024, 700], [1280, 720], [1366, 657], [1440, 760], [1536, 730], [1920, 960]]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: base + '/' }); await sleep(2000);
  const v = (await send('Runtime.evaluate', { expression: measure(false), returnByValue: true })).result.result.value;
  const ok = v.note <= v.h;
  if (!ok) fails++;
  console.log(`${w} × ${h}: buttons end ${v.actions}, promise ends ${v.note}`, ok ? 'ok' : 'BELOW THE FOLD');
  if (w === 1366) {
    const p = (await send('Runtime.evaluate', { expression: measure(true), returnByValue: true })).result.result.value;
    planted = p.note > p.h;
    console.log(`   planted (old hero): promise ends ${p.note}`, planted ? 'caught' : 'NOT CAUGHT');
  }
}
if (!planted) { console.log('The planted break was not caught: the check is not looking.'); fails++; }
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
