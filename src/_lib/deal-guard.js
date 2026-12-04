// Build check (2026-12-04, rule 4a of the CuSS project rules): every deal is that client's own. Nothing on our own pages
// invites negotiation or makes a concession sound like something we usually give (an extra free month, a discount):
// what a client gets beyond the usual terms belongs to their own negotiation and is written only in their plan.
// Scans what a visitor reads on every page (text, alt text, hidden names, title and description) and fails the build
// naming the page and the phrase.
// It also proves it looked: it must reach Home and the Websites page, catch a planted phrase, and every allow-list
// entry must still match a page.
const PATTERN = /\b(negotiat\w*|discount\w*|money off|haggl\w*|price[- ]match\w*|best price|free months?|extra months?|second months?|special (?:offer|price|deal)s?|we (?:usually|often|normally|always) (?:give|offer|throw in|add))\b/gi;
const MUST_SCAN = ['/', '/services/websites/'];
// Known exceptions, each with its reason. An entry is { prefix, why }.
const ALLOW = [
  { prefix: '/work/demo-', why: 'a business we build for (fictional here) follows its own practice, where discounts or haggling may be normal: rule 4a, Emil 2026-12-04' },
];

// What a visitor reads: text between tags, plus alt text, hidden names, the title and the description
export function readable(html) {
  const attrs = [...html.matchAll(/\b(?:alt|aria-label|title)="([^"]*)"|<meta name="description" content="([^"]*)"/g)].map((m) => m[1] || m[2] || '');
  const text = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
  return (text + ' ' + attrs.join(' ')).replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ');
}

export function findBreaks(pages) {
  const breaks = [], hits = new Set(), seen = new Set();
  for (const { url, html } of pages) {
    const allowed = ALLOW.find((a) => url.startsWith(a.prefix));
    if (allowed) { hits.add(allowed); continue; }
    seen.add(url);
    const t = readable(html);
    for (const m of t.matchAll(PATTERN)) breaks.push(`${url}: "…${t.slice(Math.max(0, m.index - 50), m.index + m[0].length + 30).trim()}…"`);
  }
  return { breaks, hits, seen };
}

export function checkDealGuard(results) {
  const pages = results.filter((r) => r.outputPath && r.outputPath.endsWith('.html')).map((r) => ({ url: r.url || '/', html: r.content }));
  const planted = findBreaks([{ url: '/planted/', html: '<p>Ask about a second free month when you negotiate.</p>' }]);
  if (planted.breaks.length !== 2) throw new Error('Deal check: the planted phrase was not caught; the pattern is broken.');
  const { breaks, hits, seen } = findBreaks(pages);
  const missed = MUST_SCAN.filter((u) => !seen.has(u));
  if (missed.length) throw new Error(`Deal check: did not reach ${missed.join(', ')}; the scan is broken.`);
  const stale = ALLOW.filter((a) => !hits.has(a)).map((a) => `${a.prefix} (${a.why})`);
  if (stale.length) throw new Error('Deal check: allow-list entries that no longer match any page:\n' + stale.join('\n'));
  if (breaks.length) throw new Error('Wording that invites negotiation or makes a concession sound routine (rule 4a: every deal is that client\'s own):\n' + breaks.join('\n'));
}
