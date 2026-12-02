// Box inside a box (2026-12-02): a bordered box inside another bordered box sits in from its container's edges by at
// least the container's own text inset (its padding), on top, left and right. A frame pulled out to the edges reads
// as squeezed against its container's outline.
//   node scripts/dev/inset.mjs <base-url> <path>...      (exit 1 when anything fails; MSYS_NO_PATHCONV=1 in Git Bash)
// Measured against the container's padding, so a box in a container with no inset (a screen's title bar, a menu row's
// pill) lines up with that container's text and passes. Buttons, fields and chips are controls, not boxes.
// It proves it looked: it plants a flush box in a card on the first page and must catch it, and every allow-list
// entry must still match something.
import { spawn } from 'node:child_process';
const [base, ...paths] = process.argv.slice(2);
const ALLOW = [
  { sel: '.toc a', why: 'the "On this page" marker is a left edge line, not a box' },
];
const port = 9760 + Math.floor(Math.random() * 30);
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, '--user-data-dir=' + process.env.TEMP + '/cdp-in-' + port, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable');

function probe(plant, allow) {
  if (plant) { const c = document.querySelector('.card'); if (c) { const d = document.createElement('div'); d.className = 'planted'; d.style.cssText = 'border:2px solid red;height:40px;margin:calc(var(--pad,16px) * -1)'; c.prepend(d); } }
  const bw = (cs) => ['Top', 'Right', 'Bottom', 'Left'].map((k) => parseFloat(cs['border' + k + 'Width']) || 0);
  const boxed = (e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 20 && bw(cs).some((w) => w >= 1) && cs.display !== 'inline' && !e.matches('button,a.btn,.btn,input,textarea,select,.chip,.ibtn,summary,label,.b'); };
  const all = [...document.querySelectorAll('body *')].filter((e) => !e.closest('svg,.cbar,[hidden],header') && boxed(e));
  const out = [], hit = []; let seen = 0;
  for (const e of all) {
    let a = e.parentElement; while (a && !all.includes(a)) a = a.parentElement;
    if (!a) continue; seen++;
    const ar = a.getBoundingClientRect(), er = e.getBoundingClientRect(), acs = getComputedStyle(a), b = bw(acs);
    const pad = Math.min(parseFloat(acs.paddingLeft), parseFloat(acs.paddingRight)) || 0;
    const gaps = { top: er.top - ar.top - b[0], right: ar.right - b[1] - er.right, left: er.left - ar.left - b[3] };
    const bad = Object.entries(gaps).filter(([k, v]) => v < pad - 1 && !(k === 'top' && er.top - ar.top > 60));
    if (!bad.length) continue;
    const al = allow.find((x) => e.matches(x));
    if (al) { hit.push(al); continue; }
    out.push(`${e.className || e.tagName} in ${a.className || a.tagName}: ${bad.map(([k, v]) => k + ' ' + Math.round(v)).join(', ')} (container text inset ${Math.round(pad)})`);
  }
  return { seen, out: [...new Set(out)], hit };
}
let fails = 0, plantedOk = true; const hits = new Set();
const allowSel = JSON.stringify(ALLOW.map((a) => a.sel));
for (const width of [360, 768, 1280]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
  for (const [k, p] of paths.entries()) {
    await send('Page.navigate', { url: base + p }); await sleep(1300);
    const r = (await send('Runtime.evaluate', { expression: `(${probe})(false, ${allowSel})`, returnByValue: true })).result.result.value;
    r.hit.forEach((h) => hits.add(h)); fails += r.out.length;
    console.log(width, p, `nested ${r.seen}`, r.out.length ? '\n   ' + r.out.join('\n   ') : 'ok');
    if (k === 0) {
      const pl = (await send('Runtime.evaluate', { expression: `(${probe})(true, ${allowSel})`, returnByValue: true })).result.result.value;
      if (!pl.out.some((o) => o.startsWith('planted'))) { plantedOk = false; console.log('   PLANTED BREAK NOT CAUGHT'); }
    }
  }
}
if (!plantedOk) { console.log('The check missed a planted break: it is not looking.'); fails++; }
const stale = ALLOW.filter((a) => !hits.has(a.sel));
if (stale.length) { console.log('Allow-list entries that matched nothing:', stale.map((a) => `${a.sel} (${a.why})`).join('; ')); fails++; }
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
