// A tick box or radio inside a bordered button sits at its left in a square slot of its own: the same space left, above,
// below and to its right. Its label is centred in the space that's left, from the slot's end to the button's right edge
// (2026-12-04, Emil).
//   node scripts/dev/tick-inset.mjs <base-url> [path ...]   (exit 1 when anything fails; MSYS_NO_PATHCONV=1 in Git Bash)
// Finds every label or button with a border or fill that holds a checkbox or radio, and measures its visible marker
// (the input itself when it shows, otherwise the square drawn for it) against the inside of the button's border, at 360, 390,
// 800 and 1280 px. Fails when the left, top and bottom insets differ by more than 1 px, when the label comes closer to
// the box than that inset, or when the label is off centre in the space after the slot by more than 1.5 px.
// TI_CSS="<css>" adds a style to every page first: to try a fix before it's built.
// It proves it looked: it must measure at least one chip on Contact, and it plants a chip with its box centred (the
// site as it was, 5d3a59d), which must fail.
import { spawn } from 'node:child_process';
const [base, ...given] = process.argv.slice(2);
if (!base) { console.log('usage: node scripts/dev/tick-inset.mjs <base-url> [path ...]'); process.exit(2); }
const paths = given.length ? given : ['/contact/', '/', '/about/', '/work/', '/services/websites/'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9870 + Math.floor(Math.random() * 30);
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1280,900', '--hide-scrollbars', `--user-data-dir=${process.env.TEMP}/cdp-ti-${port}`, 'about:blank'], { stdio: 'ignore' });
let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.result.value;
await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true }); await send('Page.enable');

const PROBE = (plant) => `(() => {
  if (${JSON.stringify(process.env.TI_CSS || '')} && !document.getElementById('ti-css')) { const st = document.createElement('style'); st.id = 'ti-css'; st.textContent = ${JSON.stringify(process.env.TI_CSS || '')}; document.head.appendChild(st); }
  if (${plant}) {
    const c = document.querySelector('.chip'); if (!c) return { planted: 'no chip to copy' };
    const p = c.cloneNode(true); p.classList.add('ti-planted'); p.style.cssText += ';display:flex!important;justify-content:center!important;width:300px';
    p.querySelector('input').removeAttribute('name'); c.parentNode.appendChild(p);
  }
  const out = []; let n = 0;
  document.querySelectorAll('input[type=checkbox], input[type=radio]').forEach((inp) => {
    const btn = inp.closest('label, button'); if (!btn) return;
    const cs = getComputedStyle(btn), ob = btn.getBoundingClientRect(), bw = (k) => parseFloat(cs["border" + k + "Width"]) || 0;
    const br = { left: ob.left + bw("Left"), right: ob.right - bw("Right"), top: ob.top + bw("Top"), bottom: ob.bottom - bw("Bottom"), width: ob.width };   // inside the border: the edge as drawn
    const bordered = parseFloat(cs.borderLeftWidth) > 0 || !/rgba\\(0, 0, 0, 0\\)|transparent/.test(cs.backgroundColor);
    if (!bordered || !br.width) return;
    let mark = inp, r = inp.getBoundingClientRect();
    if (getComputedStyle(inp).opacity === '0' || r.width < 6) {
      mark = [...btn.querySelectorAll('*')].find((e) => e !== inp && !e.closest('svg') && (() => { const q = e.getBoundingClientRect(); return q.width >= 10 && q.width <= 40 && Math.abs(q.width - q.height) < 2; })());
      if (!mark) { out.push('no visible tick box in "' + btn.textContent.trim().slice(0, 30) + '"'); return; }
      r = mark.getBoundingClientRect();
    }
    n++;
    const l = r.left - br.left, t = r.top - br.top, b = br.bottom - r.bottom, name = '"' + btn.textContent.trim().slice(0, 30) + '": ';
    const rg = document.createRange(), tw = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT); let tl = Infinity, tr = -Infinity, tn;
    while ((tn = tw.nextNode())) { if (!tn.nodeValue.trim() || (mark !== inp && mark.contains(tn))) continue; rg.selectNodeContents(tn); const q = rg.getBoundingClientRect(); if (q.width) { tl = Math.min(tl, q.left); tr = Math.max(tr, q.right); } }
    if (tl < Infinity) {
      const slotEnd = r.right + l, before = tl - slotEnd, after = br.right - tr;
      if (tl - r.right < l - 1) out.push((btn.classList.contains('ti-planted') ? '[planted] ' : '') + name + 'label ' + (tl - r.right).toFixed(1) + ' px from the box, slot needs ' + l.toFixed(1));
      else if (Math.abs(before - after) > 1.5) out.push((btn.classList.contains('ti-planted') ? '[planted] ' : '') + name + 'label off centre after the slot: ' + before.toFixed(1) + ' before, ' + after.toFixed(1) + ' after');
    }
    if (Math.max(l, t, b) - Math.min(l, t, b) > 1) out.push((btn.classList.contains('ti-planted') ? '[planted] ' : '') + '"' + btn.textContent.trim().slice(0, 30) + '": left ' + l.toFixed(1) + ', top ' + t.toFixed(1) + ', bottom ' + b.toFixed(1));
  });
  return { n, out };
})()`;
let fails = 0, plantCaught = false, chipsOnContact = 0;
for (const width of [360, 390, 800, 1280]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 761 });
  for (const [k, p] of paths.entries()) {
    await send('Page.navigate', { url: base.replace(/\/$/, '') + p }); await sleep(1500);
    const r = await ev(PROBE(false));
    if (p === '/contact/') chipsOnContact += r.n;
    fails += r.out.length;
    const seen = new Set(r.out.map((o) => o.replace(/^"[^"]*": /, '')));   // one line per distinct geometry
    console.log(width, p, r.n, 'measured', r.out.length ? '\n   ' + r.out.slice(0, 3).join('\n   ') + (r.out.length > 3 ? `\n   ... ${r.out.length} in all (${seen.size} distinct)` : '') : 'ok');
    if (k === 0) { const pl = await ev(PROBE(true)); if (pl.out && pl.out.some((o) => o.startsWith('[planted]'))) plantCaught = true; }
  }
}
if (!chipsOnContact) { console.log('No chip measured on Contact: the check is not looking.'); fails++; }
if (!plantCaught) { console.log('The planted centred chip was never caught: the check is not looking.'); fails++; }
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
