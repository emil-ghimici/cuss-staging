// CREW does the footer's valve job on every page where it is his (2026-12-04): Home, About, Privacy and the six
// service pages. Contact and Work narrow him to their own job (crewPerches), so the valve isn't one there.
// 404 is left out on purpose (Emil, 2026-12-04): the page fits one screen with his band on it, and the band keeps him.
//   node scripts/dev/crew-valve.mjs <base-url> [path ...]   (exit 1 when anything fails; MSYS_NO_PATHCONV=1 in Git Bash)
// Scrolls each page down as a visitor would (70 % of the window, a pause at each stop), then pauses with the whole
// valve strip on screen in the lower half and waits for it to show its fixed look. While he sits on the strip, his body must cover no text (the page's last
// words above it, the footer below). Widths 390, 800 and 1280.
// It proves it looked: every page must have a valve strip, and its planted break is About as it was (2f76d2d: About's
// perches left the valve out, so he never went there), which must fail.
import { spawn } from 'node:child_process';
const [base, ...given] = process.argv.slice(2);
if (!base) { console.log('usage: node scripts/dev/crew-valve.mjs <base-url> [path ...]'); process.exit(2); }
const paths = given.length ? given : ['/', '/about/', '/privacy.html', '/services/websites/', '/services/automation/',
  '/services/custom-software/', '/services/dashboards/', '/services/cloud-it-consulting/', '/services/ai-data/'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9930 + Math.floor(Math.random() * 30);
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1280,900', '--hide-scrollbars', `--user-data-dir=${process.env.TEMP}/cdp-cv-${port}`, 'about:blank'], { stdio: 'ignore' });
let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.result.value;
await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true }); await send('Page.enable');

const STATE = `(() => {
  const v = document.querySelector('[data-crew-stop="valve"]');
  if (!v) return { none: true };
  const g = document.querySelector('.g-crew'), st = document.querySelector('[data-guide]')?.crewState?.() || {};
  const onValve = !!(g && !g.hidden && st.mode === 'perch' && !st.walking && st.perch && st.perch.includes('junk') && g.getBoundingClientRect().width);
  const hits = [];
  if (onValve) {
    const c = g.getBoundingClientRect(), body = { l: c.left + 6, r: c.right - 6, t: c.top + 6, b: c.bottom - 2 };
    const rg = document.createRange(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) {
      if (!n.nodeValue.trim() || g.contains(n.parentElement) || n.parentElement.closest('[data-guide], svg, script, style, [aria-hidden="true"]')) continue;
      rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) if (r.width && r.right > body.l && r.left < body.r && r.bottom > body.t && r.top < body.b) { hits.push(n.nodeValue.trim().slice(0, 40)); break; }
    }
  }
  return { fixed: v.classList.contains('fixed'), onValve, hits, perches: document.body.getAttribute('data-crew-perches') || '' };
})()`;
let fails = 0, looked = 0;
for (const width of [390, 800, 1280]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 761 });
  for (const p of paths) {
    await send('Page.navigate', { url: base.replace(/\/$/, '') + p }); await sleep(2500);
    // Down the page a screen at a time, up to where the strip comes into view, then a pause with the whole strip on
    // screen in the lower half (at the very bottom of a page the tall footer pushes it up under the header, or above
    // the screen on a phone, so the pause that counts is the one on the way down)
    const STOP = `(() => { const v = document.querySelector('[data-crew-stop="valve"]'); if (!v) return 0;
      const r = v.getBoundingClientRect(); return Math.round(scrollY + r.bottom - innerHeight * 0.85); })()`;
    for (let y = 630; y < await ev(STOP); y += 630) { await ev(`window.scrollTo(0, ${y})`); await sleep(1500); }
    for (let i = 0; i < 3; i++) { await ev(`window.scrollTo(0, ${await ev(STOP)})`); await sleep(300); }   // the page may still grow as it's drawn
    let s, covered = new Set();
    for (let t = 0; t < 30; t++) {                          // up to 15 s in the pause
      await sleep(500); s = await ev(STATE);
      if (s.none) break;
      s.hits.forEach((x) => covered.add(x));
      if (s.fixed && t > 8) break;                          // fixed, and a few seconds seated on it to check his body
    }
    if (s.none) { console.log(width, p, 'no valve strip on the page: the check is not looking'); fails++; continue; }
    looked++;
    const bad = [];
    if (!s.fixed) bad.push(`valve never fixed${s.perches ? ` (perches "${s.perches}")` : ''}`);
    if (covered.size) bad.push(`seated on the strip, covers "${[...covered].join('", "')}"`);
    if (bad.length) fails++;
    console.log(width, p, bad.length ? bad.join('; ') : 'ok');
  }
}
if (looked < 9) { console.log('Fewer than 9 page checks found a valve strip: the check is not looking.'); fails++; }
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
