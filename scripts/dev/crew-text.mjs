// CREW never covers text where he sits (2026-12-03, README section 2: "no text covered, his body included").
//   node scripts/dev/crew-text.mjs <base-url> [path ...]   (exit 1 when anything fails; MSYS_NO_PATHCONV=1 in Git Bash)
// Scrolls each page in steps of 70 % of the window, lets the guide settle after every stop, and fails when his body
// overlaps the characters of any text (a Range over each text node, not the elements' boxes) while he sits on a box.
// Widths 390, 800 and 1280. Default paths: Home and the six service pages.
// It proves it looked: he must have sat on boxes at least 10 times in the run. Its planted break is the site as it
// was (164210a: he sat over "about" in "Questions about websites" at 1280 px), which must fail.
import { spawn } from 'node:child_process';
const [base, ...given] = process.argv.slice(2);
if (!base) { console.log('usage: node scripts/dev/crew-text.mjs <base-url> [path ...]'); process.exit(2); }
const paths = given.length ? given : ['/', '/services/websites/', '/services/automation/', '/services/custom-software/',
  '/services/dashboards/', '/services/cloud-it-consulting/', '/services/ai-data/'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9960 + Math.floor(Math.random() * 30);
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1280,900', '--hide-scrollbars', `--user-data-dir=${process.env.TEMP}/cdp-ct-${port}`, 'about:blank'], { stdio: 'ignore' });
let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.result.value;
await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true }); await send('Page.enable');

const CHECK = `(() => {
  const g = document.querySelector('.g-crew'), st = document.querySelector('[data-guide]')?.crewState?.();
  if (!g || g.hidden || !st || st.mode === 'move' || st.walking || !st.perch || g.classList.contains('rolling')) return null;   // seated, not passing along
  const c = g.getBoundingClientRect(); if (!c.width) return null;
  const inset = 6, body = { l: c.left + inset, r: c.right - inset, t: c.top + inset, b: c.bottom - 2 };   // his tracks included: they hang into the box
  const rg = document.createRange(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), hits = [];
  let n; while ((n = w.nextNode())) {
    if (!n.nodeValue.trim() || g.contains(n.parentElement) || n.parentElement.closest('[data-guide], svg, script, style, [aria-hidden="true"]')) continue;
    rg.selectNodeContents(n);
    for (const r of rg.getClientRects()) if (r.width && r.right > body.l && r.left < body.r && r.bottom > body.t && r.top < body.b) { hits.push(n.nodeValue.trim().slice(0, 40)); break; }
  }
  return { perch: st.perch, hits };
})()`;
let fails = 0, seated = 0;
for (const width of [390, 800, 1280]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 761 });
  for (const p of paths) {
    await send('Page.navigate', { url: base.replace(/\/$/, '') + p }); await sleep(2500);
    const h = await ev('document.documentElement.scrollHeight'); const seen = new Set();
    for (let y = 0; y < h - 900; y += 630) {
      await ev(`window.scrollTo(0, ${y})`); await sleep(4000);
      const r = await ev(CHECK); if (!r) continue;
      seated++;
      if (r.hits.length) { const k = `${r.perch}: ${r.hits.join(' | ')}`; if (!seen.has(k)) { seen.add(k); fails++; console.log(width, p, `scroll ${y}: on ${r.perch}, covers "${r.hits.join('", "')}"`); } }
    }
  }
  console.log(width, 'checked', paths.length, 'pages');
}
console.log('seated checks:', seated);
if (seated < 10) { console.log('He sat on a box fewer than 10 times: the check is not looking.'); fails++; }
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
