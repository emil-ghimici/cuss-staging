// Build check (2026-12-02): hover effects show only on devices that hover. On a touch screen a tapped item keeps its
// hover look until the next tap elsewhere, so a closed toggle (the settings gear) looks still open and an unticked chip
// looks ticked. Every :hover rule sits inside an @media block whose condition includes (hover:hover); the build fails
// naming the file and line of any that doesn't.
// It also proves it looked: it must reach components.css, catch a planted break, and every allow-list entry must match.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'src/assets/css';
const MUST_SCAN = 'src/assets/css/components.css';
// Known exceptions, each with its reason (none so far; an entry is { file, line, why }).
const ALLOW = [];

// Walks the CSS once, keeping the stack of open blocks, and reports each :hover selector whose enclosing @media
// blocks don't include (hover:hover). Comments are blanked first (keeping line numbers).
export function findBreaks(files, read = (f) => fs.readFileSync(f, 'utf8')) {
  const breaks = [];
  const hits = new Set();
  for (const f of files) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
    const stack = [];
    let start = 0;
    for (let i = 0; i < css.length; i++) {
      const ch = css[i];
      if (ch !== '{' && ch !== '}') continue;
      if (ch === '}') { stack.pop(); start = i + 1; continue; }
      const prelude = css.slice(start, i).trim();
      if (/:hover\b/.test(prelude) && !prelude.startsWith('@')) {
        const line = css.slice(0, i).split('\n').length;
        const guarded = stack.some((p) => p.startsWith('@media') && /\(\s*hover\s*:\s*hover\s*\)/.test(p));
        const allowed = ALLOW.find((a) => a.file === f && a.line === line);
        if (allowed) hits.add(allowed);
        else if (!guarded) breaks.push(`${f}:${line}: ${prelude.slice(0, 100)}`);
      }
      stack.push(prelude);
      start = i + 1;
    }
  }
  return { breaks, hits };
}

export function checkHoverGuard() {
  const files = fs.readdirSync(ROOT).filter((n) => n.endsWith('.css')).map((n) => path.posix.join(ROOT, n));
  if (!files.includes(MUST_SCAN)) throw new Error(`Hover check: did not reach ${MUST_SCAN}; the scan is broken.`);
  const planted = findBreaks(['planted.css'], () => '@media (hover:hover){.ok:hover{color:red}}\n.x:hover{color:red}\n@media (min-width:600px){.y:hover{color:red}}');
  if (planted.breaks.length !== 2) throw new Error('Hover check: the planted breaks were not caught; the pattern is broken.');
  const { breaks, hits } = findBreaks(files);
  const stale = ALLOW.filter((a) => !hits.has(a)).map((a) => `${a.file}:${a.line} (${a.why})`);
  if (stale.length) throw new Error('Hover check: allow-list entries that no longer match anything:\n' + stale.join('\n'));
  if (breaks.length) throw new Error('Put hover effects inside @media (hover:hover), so a tap on a touch screen leaves no hover look behind:\n' + breaks.join('\n'));
}
