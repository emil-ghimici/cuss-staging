// Copy buttons stay with what they copy (2026-12-02), at phone, tablet and desktop widths:
//  - a short value (an address, a code): the button shares the value's line;
//  - a block (the composed message): the button sits directly under it, among the actions on that same block
//    (only elements inside the block's action row may come between).
//   node scripts/dev/copy-line.mjs <base-url> <path>...        (exit 1 when anything fails; MSYS_NO_PATHCONV=1 in Git Bash)
// It proves it looked: each run plants one break of each kind on the first page and must catch both, and it must
// find at least one copy button on a page that has the contact block.
//  - values stacked one under another (the footer's email and phone): their copy buttons share one left edge
//    (2026-12-03; its planted break is a 24 px shift of the second button, and the site as it was, 6dd468d, fails).
//  - field by field (2026-12-04): "Copy the subject" sits right before "Copy the message" in that row (above it, or
//    beside it where the row is wide), and clicking them copies the subject alone and the body alone (no "To:" or
//    "Subject:" lines). Its planted break moves the subject button after the message; the site as it was, d9a57aa,
//    fails the copied-text check.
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
    const u = document.querySelector('.addr-copy .unit'), s = u && u.querySelector('strong');
    if (s) { u.style.display = 'flex'; u.style.flexWrap = 'wrap'; s.style.width = '100%'; }
    const m = document.querySelector('[data-copy="message"]'); const row = document.querySelector('.copy-row'); if (m && row) row.after(m);
    const li = document.querySelector('.ftr [data-copy-value]'); if (li) { li.parentElement.style.display = 'block'; li.previousElementSibling.style.display = 'block'; } // block layout: works for flex and grid rows alike
    const ld = document.querySelector('.addr-copy .lead-in'); if (ld) ld.style.flexBasis = '100%';
    const sb = document.querySelectorAll('.ftr .ftr-copy [data-copy-value]')[1]; if (sb) sb.style.marginLeft = '24px';
    const sj = document.querySelector('[data-copy="subject"]'), mg = document.querySelector('[data-copy="message"]'); if (sj && mg) mg.after(sj);
  }
  const out = []; let seen = 0;
  // Field by field: each button copies its own field only (the clipboard is caught, so nothing reaches the system's)
  if (!plant) document.querySelectorAll('.contact-grid').forEach((g) => {
    const got = {}; const cb = navigator.clipboard; const real = cb && cb.writeText;
    if (cb) cb.writeText = (t) => { got.t = t; return Promise.resolve(); };
    for (const what of ['subject', 'message']) {
      const b = g.querySelector(`[data-copy="${what}"]`);
      if (!b) { out.push(`no "Copy the ${what}" button`); continue; }
      got.t = null; b.click();
      if (got.t == null) out.push(`"Copy the ${what}" copied nothing the check could see`);
      else if (/^(To|Subject):/m.test(got.t)) out.push(`"Copy the ${what}" copies the To or Subject line`);
      else if (what === 'subject' && !/^Enquiry: /.test(got.t)) out.push(`"Copy the subject" copies "${got.t.slice(0, 40)}"`);
    }
    if (cb) cb.writeText = real;
  });
  // Values stacked one under another have their copy buttons in one column (2026-12-03): the footer's email and phone
  document.querySelectorAll('.ftr ul').forEach((ul) => {
    const bs = [...ul.querySelectorAll('[data-copy-value]')].filter((b) => b.getBoundingClientRect().width);
    if (bs.length < 2) return;
    const lefts = bs.map((b) => Math.round(b.getBoundingClientRect().left));
    if (Math.max(...lefts) - Math.min(...lefts) > 1) out.push(`stacked copy buttons not in one column (left edges ${lefts.join(', ')} px)`);
  });
  // The lead-in shares the address's line wherever the three fit (2026-12-03); it moves above only when they don't
  document.querySelectorAll('.addr-copy').forEach((p) => {
    const ld = p.querySelector('.lead-in'), un = p.querySelector('.unit'); if (!ld || !un || !un.getBoundingClientRect().width) return;
    const lr = ld.getBoundingClientRect(), ur = un.getBoundingClientRect(), gap = parseFloat(getComputedStyle(p).columnGap) || 0;
    // natural widths from the text itself, so a planted break (a stretched lead-in, a wrapped unit) can't hide the room
    const tw = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); return rg.getBoundingClientRect().width; };
    const btn = un.querySelector('button'), st = un.querySelector('strong');
    const fits = tw(ld.querySelector('[data-lead]') || ld) + gap + tw(st) + (btn ? btn.getBoundingClientRect().width + 8 : 0) <= p.clientWidth;
    const mid = lr.top + lr.height / 2;
    if (fits && (mid < ur.top || mid > ur.bottom)) out.push('"No email app? Write to:" sits above although the line holds all three');
  });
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
    if (b.getAttribute('data-copy') === 'subject') {
      const m = b.closest('.contact-grid')?.querySelector('[data-copy="message"]');
      const mr = m && m.getBoundingClientRect();
      if (!m || b.nextElementSibling !== m || r.top > mr.top + 1) out.push('"Copy the subject" is not right before "Copy the message" in the action row');
      return;
    }
    const v = b.parentElement.querySelector('strong, .addr');
    if (!v) { out.push(`"${b.getAttribute('aria-label') || b.textContent.trim()}" has no value beside it`); return; }
    const vr = v.getBoundingClientRect(); const mid = vr.top + vr.height / 2;
    if (mid < r.top || mid > r.bottom) out.push(`"${b.getAttribute('aria-label') || b.textContent.trim()}" not on the line of "${v.textContent.trim()}"`);
  });
  return { seen, out };
}
let fails = 0, plantedOk = true, sawAny = false, leadCaught = false, ftrCaught = false, stackCaught = false, subjCaught = false;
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
      if (pl.out.some((t) => t.includes("sits above"))) leadCaught = true;
      if (pl.out.some((t) => t.includes("phone number") || t.includes("Copy the email"))) ftrCaught = true;
      if (pl.out.some((t) => t.includes('one column'))) stackCaught = true;
      if (pl.out.some((t) => t.includes('Copy the subject'))) subjCaught = true;
    }
  }
}
if (!plantedOk) { console.log('The check missed a planted break: it is not looking.'); fails++; }
if (!leadCaught) { console.log("The planted lead-in break was never caught at any width: the lead-in check is not looking."); fails++; }
if (!ftrCaught) { console.log("The planted footer break was never caught: the footer is not being checked."); fails++; }
if (!stackCaught) { console.log("The planted column break in the footer was never caught: the column check is not looking."); fails++; }
if (!subjCaught) { console.log('The planted subject-button break was never caught: the field-by-field check is not looking.'); fails++; }
if (!sawAny) { console.log('No copy button found on any page: the check is not looking.'); fails++; }
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
