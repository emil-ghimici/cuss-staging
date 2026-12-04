// The email the "What do you need?" chips compose. assets/js/site.js builds it in the browser; the build uses it for
// the first frame, so the preview and the link work before (or without) scripts. The body is written once, as
// `function mailBody` in site.js: this file reads that very function (as count.js reads the count helper), so the two
// can never word the email differently. A build check (checkMailBody) feeds it three endings.
import fs from 'node:fs';
import * as acorn from 'acorn';

const SOURCE = 'src/assets/js/site.js';
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

function load() {
  const code = fs.readFileSync(SOURCE, 'utf8');
  let fn = null;
  (function visit(n) {
    if (fn || !n || typeof n.type !== 'string') return;
    if (n.type === 'FunctionDeclaration' && n.id && n.id.name === 'mailBody') { fn = code.slice(n.start, n.end); return; }
    for (const k of Object.keys(n)) {
      const v = n[k];
      if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v.type === 'string') visit(v);
    }
  })(acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' }));
  if (!fn) throw new Error(`Compose: no "function mailBody" found in ${SOURCE}.`);
  return new Function(fn + '\nreturn mailBody;')();
}
export const mailBody = load();

export function compose(picked, biz = '', more = '') {
  const unsure = picked.some((c) => c.unsure);
  const wants = picked.filter((c) => !c.unsure);
  const subject = 'Enquiry: ' + (wants.length ? wants.map((c) => c.label).join(', ') : 'not sure yet');
  let ask;
  if (wants.length) ask = `We’d like to talk about ${list(wants.map((c) => c.phrase))}.` + (unsure ? ' We’re not sure yet exactly what we need.' : '');
  else ask = 'We’re not sure yet what we need, and would like some advice.';
  return { subject, body: mailBody(ask, biz, more) };
}

// Build check (2026-12-03): the sign-off is said exactly once, whatever the visitor typed last.
// Three endings: their own thank-you (no second "Thanks!"), a lower-case one, and none (the sign-off stays).
// It proves it looks: the body as it was before 2026-12-03 (sign-off always added) must fail it.
function signOffBreaks(fn) {
  const cases = [['Talk soon. Thanks!', 0], ['see you then, thank you', 0], ['See you soon.', 1], ['', 1]];
  return cases.filter(([more, want]) => {
    const b = fn('Ask.', '', more);
    const own = (b.match(/\bthank(s| you)\b/gi) || []).length - (/thank/i.test(more) ? 1 : 0);
    return own !== want;
  }).map(([m]) => JSON.stringify(m));
}
// Build check (2026-12-04): the greeting is said exactly once. Their own greeting opens the email as typed, in place of
// "Hi CuSS,", and their text goes on without it; with no greeting, "Hi CuSS," stays. Its planted break is the body as
// it was before 2026-12-04 (thank-you handled, greeting always added), which must fail it.
const GREET = /^(hi|hello|hey|hiya|howya|dear|good (morning|afternoon|evening)|greetings)\b/gim;
function greetingBreaks(fn) {
  const cases = [['Hello\nI would like to learn more', 'Hello'], ['Hello, I’d like a quote.', 'Hello,'], ['Hi team!\nA quote, please.', 'Hi team!'],
    ['Good morning. We bake bread.', 'Good morning.'], ['See you soon.', 'Hi CuSS,'], ['', 'Hi CuSS,']];
  return cases.filter(([more, want]) => {
    const b = fn('Ask.', '', more);
    return b.split('\n')[0] !== want || (b.match(GREET) || []).length !== 1;
  }).map(([m]) => JSON.stringify(m));
}
export function checkMailBody() {
  const old = (ask, biz, more) => 'Hi CuSS,\n\n' + ask + '\n' + (biz ? 'Our business: ' + biz + '\n' : '') + (more ? '\n' + more + '\n' : '') + '\nThanks!';
  if (!signOffBreaks(old).length) throw new Error('Compose: the sign-off check missed its planted break (the old body): it is not looking.');
  const bad = signOffBreaks(mailBody);
  if (bad.length) throw new Error('Compose: the sign-off is doubled or missing for: ' + bad.join(', '));
  const before = (ask, biz, more) => old(ask, biz, more).replace(/\nThanks!$/, /\b(thanks|thank you|cheers)\W*$/i.test(more) ? '' : '\nThanks!');
  if (!greetingBreaks(before).length) throw new Error('Compose: the greeting check missed its planted break (the body before 2026-12-04): it is not looking.');
  const twice = greetingBreaks(mailBody);
  if (twice.length) throw new Error('Compose: the greeting is doubled or missing for: ' + twice.join(', '));
}
