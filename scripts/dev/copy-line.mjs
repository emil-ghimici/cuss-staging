// Copy buttons stay with what they copy (2026-12-02), at phone, tablet and desktop widths:
//  - a short value (an address, a code): the button shares the value's line;
//  - a block (the composed message): the button sits directly under it, among the actions on that same block
//    (only elements inside the block's action row may come between).
//   node scripts/dev/copy-line.mjs <base-url> <path>...        (exit 1 when anything fails; MSYS_NO_PATHCONV=1 in Git Bash)
// It proves it looked: each run plants one break of each kind on the first page and must catch both, and it must
// find at least one copy button on a page that has the contact block.
// Allowed on purpose: the bakery website demo's "Copy" (its 32-character address can't share a line with a 48 px
// button at 360 px; "Email us | Copy" is a labelled pair right under the address).
import { spawn } from 'node:child_process';
const [base, ...paths] = process.argv.slice(2);
const port = 9700 + Math.floor(Math.random() * 30);
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, '--user-data-dir=' + process.env.TEMP + '/cdp-cl-' + port, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable');

function probe(plant) {
  const ALLOW = ['.ws-mail'];
  if (plant) {
    const s = document.querySelector('.addr-copy strong'); if (s) { s.style.display = 'block'; s.style.width = '100%'; }
    const m = document.querySelector('[data-copy="message"]'); const row = document.querySelector('.copy-row'); if (m && row) row.after(m);
  }
  const out = []; let seen = 0;
  document.querySelectorAll('[data-copy]').forEach((b) => {
    const r = b.getBoundingClientRect(); if (!r.width) return;
    if (ALLOW.some((a) => b.closest(a))) return;
    seen++;
    if (b.getAttribute('data-copy') === 'message') {
      const block = b.closest('.contact-grid')?.querySelector('.crt');
      const row = block && block.nextElementSibling;
      if (!row || !row.contains(b)) out.push('"Copy the message" is not in the action row directly under the preview');
      return;
    }
    const v = b.parentElement.querySelector('strong, .addr');
    if (!v) { out.push(`"${b.getAttribute('aria-label') || b.textContent.trim()}" has no value beside it`); return; }
    const vr = v.getBoundingClientRect(); const mid = vr.top + vr.height / 2;
    if (mid < r.top || mid > r.bottom) out.push(`"${b.getAttribute('aria-label') || b.textContent.trim()}" not on the line of "${v.textContent.trim()}"`);
  });
  return { seen, out };
}
let fails = 0, plantedOk = true, sawAny = false;
for (const width of [360, 375, 768, 1024, 1280, 1440, 1920]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
  for (const [k, p] of paths.entries()) {
    await send('Page.navigate', { url: base + p }); await sleep(1300);
    const { seen, out } = (await send('Runtime.evaluate', { expression: '(' + probe.toString() + ')(false)', returnByValue: true })).result.result.value;
    if (seen) sawAny = true;
    fails += out.length;
    console.log(width, p, `buttons ${seen}`, out.length ? '\n   ' + out.join('\n   ') : 'ok');
    if (k === 0) {
      const pl = (await send('Runtime.evaluate', { expression: '(' + probe.toString() + ')(true)', returnByValue: true })).result.result.value;
      if (pl.out.length < 2) { plantedOk = false; console.log('   PLANTED BREAKS NOT CAUGHT:', pl.out); }
    }
  }
}
if (!plantedOk) { console.log('The check missed a planted break: it is not looking.'); fails++; }
if (!sawAny) { console.log('No copy button found on any page: the check is not looking.'); fails++; }
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
