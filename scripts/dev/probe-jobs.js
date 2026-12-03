// Hero jobs (README section 2, changed 2026-12-03): everything starts broken and looks it.
// node scripts/dev/watch-crew.mjs http://localhost:8091/#crew-fast 90 1280 "" probe-jobs.js   (also at 500)
// Rule breaks: one of the five broken looks not seen within 10 s of the scene starting (the tube dipping, a spark
// showing, the lamp going dark, a drop falling, the sign crooked); a thing breaking again while two are already
// broken (the limit is for re-breaks).
// It proves it looks: run it on the live site (the code before 2026-12-03, where only the tube and the sign start
// broken and the tube's flicker is a fixed loop): it must count breaks there.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const sc = document.querySelector('.scene'), lamp = sc.querySelector('[data-lamp]'), tube = sc.querySelector('[data-tube]'),
    sign = sc.querySelector('[data-sign]'), spark = sc.querySelector('[data-spark]'), crew = sc.querySelector('.crew'), drop = sc.querySelector('.drop');
  const op = (el) => +getComputedStyle(el).opacity;
  const t0 = performance.now(), log = []; let last = '', breaks = 0;
  const T = () => ((performance.now() - t0) / 1000).toFixed(1) + 's';
  const broken = () => [
    !tube.classList.contains('fixed') && 'tube', spark.classList.contains('on') && 'junction',
    !/^rotate\(0/.test(sign.getAttribute('transform')) && 'sign',
    (lamp.classList.contains('faulty') || lamp.classList.contains('dark') || lamp.classList.contains('failing')) && 'lamp',
    sc.classList.contains('leak') && 'pipe'].filter(Boolean);
  const seen = {}, looks = {
    tube: () => op(tube) < 0.5,                                  // a dip (or the old loop's dip)
    junction: () => op(spark) > 0.5,
    lamp: () => lamp.classList.contains('dark'),
    pipe: () => op(drop) > 0.5,
    sign: () => !/^rotate\(0/.test(sign.getAttribute('transform')),
  };
  let prev = broken();
  for (let i = 0; i < SECS * 20; i++) {
    const now = performance.now() - t0;
    if (now < 10000) for (const k in looks) if (!seen[k] && looks[k]()) { seen[k] = true; log.push(T() + ' looks broken: ' + k); }
    const b = broken();
    const k = b.join(',');
    if (k !== last) {
      const added = b.filter((x) => !prev.includes(x)), gone = prev.filter((x) => !b.includes(x));
      log.push(T() + ' broken: [' + k + '] crew x=' + Math.round(crew.getBoundingClientRect().left - sc.getBoundingClientRect().left));
      if (added.length && prev.length >= 2 && last !== '') { breaks++; log.push('  <- BREAK: ' + added.join(',') + ' broke again with ' + prev.length + ' already broken'); }
      last = k; prev = b;
    }
    if (i === 200) for (const k2 in looks) if (!seen[k2]) { breaks++; log.push('<- BREAK: ' + k2 + ' did not look broken within 10 s'); }
    await sleep(50);
  }
  log.push('rule breaks: ' + breaks);
  return log.join('\n');
})()
