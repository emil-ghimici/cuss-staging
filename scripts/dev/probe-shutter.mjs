// The Websites band's shutter (2026-12-03): half-down over the doorway until CREW hauls it up, then out of it.
//   node scripts/dev/probe-shutter.mjs <base-url>      (exit 1 when anything fails; MSYS_NO_PATHCONV=1 in Git Bash)
// Samples from the first moment the page exists, at 390 and 1280 px: before the job, the shutter must cover at least
// half of the doorway; at the end, at most 5 %. Under reduced motion it shows the done look from the start.
// Its planted break is the site as it was: on 164210a the Control room's bare `.shutter` rule lifted the band's
// shutter out of the doorway from the start, so run against that build (or the live site before this fix) must fail.
import { spawn } from 'node:child_process';
const [base] = process.argv.slice(2);
if (!base) { console.log('usage: node scripts/dev/probe-shutter.mjs <base-url>'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SAMPLER = `window.__sh=[];(function t(){const b=document.querySelector('.band-websites');
  const s=b&&b.querySelector('[data-job]')&&b.querySelector('[data-job]').parentElement.querySelector('rect');
  const d=b&&b.querySelector('rect.blk[y="52"]');
  if(s&&d){const a=s.getBoundingClientRect(),c=d.getBoundingClientRect();
    if(c.height)window.__sh.push({t:Math.round(performance.now()),done:b.classList.contains('done'),
      cov:Math.round(100*Math.max(0,Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top))/c.height)});}
  setTimeout(t,100)})();`;
let fails = 0;
for (const [width, reduced] of [[390, false], [1280, false], [1280, true]]) {
  const port = 9800 + Math.floor(Math.random() * 100);
  const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--window-size=${Math.max(500, width)},900`, '--hide-scrollbars', `--user-data-dir=${process.env.TEMP}/cdp-sh-${port}`, 'about:blank'], { stdio: 'ignore' });
  let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 761 });
  if (reduced) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: SAMPLER });
  await send('Page.navigate', { url: base.replace(/\/$/, '') + '/services/websites/' }); await sleep(9000);
  const s = (await send('Runtime.evaluate', { expression: 'window.__sh', returnByValue: true })).result.result.value || [];
  ws.close(); chrome.kill();
  const before = s.filter((x) => !x.done), last = s[s.length - 1];
  const out = [];
  if (!s.length) out.push('no samples: the band or its doorway was not found');
  else if (reduced) { if (s.some((x) => x.cov > 5)) out.push(`reduced motion: the shutter covers the doorway (max ${Math.max(...s.map((x) => x.cov))} %)`); }
  else {
    if (!before.length) out.push('the job was already done at the first sample');
    else if (Math.max(...before.map((x) => x.cov)) < 50) out.push(`before the job the shutter covers only ${Math.max(...before.map((x) => x.cov))} % of the doorway (half-down expected)`);
    if (!last.done) out.push('the job never finished within 9 s');
    if (last.cov > 5) out.push(`after the job the shutter still covers ${last.cov} %`);
  }
  fails += out.length;
  console.log(width, reduced ? 'reduced' : 'motion', `samples ${s.length}`, before.length ? `before: ${Math.max(...before.map((x) => x.cov))} %` : '', last ? `end: ${last.cov} % done=${last.done}` : '', out.length ? '\n   ' + out.join('\n   ') : 'ok');
}
process.exit(fails ? 1 : 0);
