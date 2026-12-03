// No grid leaves a hole (2026-12-03): when a grid of cards drops to fewer columns, its last row is full or its lone
// last item spans the row. A two-and-one row with an empty cell beside the one reads as a card gone missing.
//   node scripts/dev/grid-holes.mjs <base-url> [path ...]   (exit 1 when anything fails; MSYS_NO_PATHCONV=1 in Git Bash)
// Checks every `.grid` on each page at 375, 800, 1060 and 1280 px. Default paths: Home, Work, About, Contact and the
// six service pages. It proves it looked: it must find a three-card grid on Home and on a service page. Its planted
// break is the site as it was (164210a: three cards at 761-1060 px left a hole), which must fail at 800 px.
import { spawn } from 'node:child_process';
const [base, ...given] = process.argv.slice(2);
if (!base) { console.log('usage: node scripts/dev/grid-holes.mjs <base-url> [path ...]'); process.exit(2); }
const paths = given.length ? given : ['/', '/work/', '/about/', '/contact/', '/services/websites/', '/services/automation/',
  '/services/custom-software/', '/services/dashboards/', '/services/cloud-it-consulting/', '/services/ai-data/'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9900 + Math.floor(Math.random() * 60);
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1280,900', '--hide-scrollbars', `--user-data-dir=${process.env.TEMP}/cdp-gh-${port}`, 'about:blank'], { stdio: 'ignore' });
let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true }); await send('Page.enable');

function probe() {
  const out = [], seen = [];
  document.querySelectorAll('.grid').forEach((g) => {
    const items = [...g.children].filter((c) => c.getBoundingClientRect().width > 0);
    const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length;
    if (items.length < 2) return;
    seen.push(`${g.className}:${items.length}`);
    const gr = g.getBoundingClientRect(), last = items[items.length - 1].getBoundingClientRect();
    const rowTop = Math.round(last.top);
    const row = items.filter((c) => Math.abs(c.getBoundingClientRect().top - rowTop) < 2);
    const filled = Math.max(...row.map((c) => c.getBoundingClientRect().right)) - gr.left;
    const colW = gr.width / cols;
    if (cols > 1 && gr.width - filled > colW / 2) out.push(`"${g.className}" (${items.length} items, ${cols} columns): the last row leaves ${Math.round(gr.width - filled)} px empty`);
  });
  return { out, seen };
}
let fails = 0, homeSeen = false, serviceSeen = false;
for (const width of [375, 800, 1060, 1280]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 761 });
  for (const p of paths) {
    await send('Page.navigate', { url: base.replace(/\/$/, '') + p }); await sleep(1200);
    const { out, seen } = (await send('Runtime.evaluate', { expression: '(' + probe.toString() + ')()', returnByValue: true })).result.result.value;
    if (p === '/' && seen.some((s) => s.endsWith(':3'))) homeSeen = true;
    if (p.startsWith('/services/') && seen.some((s) => s.includes('who') && s.endsWith(':3'))) serviceSeen = true;
    fails += out.length;
    if (out.length) console.log(width, p, '\n   ' + out.join('\n   '));
  }
  console.log(width, 'checked', paths.length, 'pages');
}
if (!homeSeen) { console.log('No three-card grid found on Home: the check is not looking.'); fails++; }
if (!serviceSeen) { console.log('No "Who it\'s for" grid found on a service page: the check is not looking.'); fails++; }
ws.close(); chrome.kill(); process.exit(fails ? 1 : 0);
