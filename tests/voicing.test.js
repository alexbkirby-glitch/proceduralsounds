// node tests/voicing.test.js — fuzzes enforceVoicing for every instrument: random chords/lines in, rules must hold out.
const { GA_INSTRUMENTS, GA_LEGACY_RULES, enforceVoicing } = require('../timbres.js');
let seed = 12345; const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
const STRIKE = 0.03; let fails = 0, checks = 0;
const fail = (k, msg) => { fails++; if (fails < 20) console.log('FAIL', k, msg); };
function randomVoice(spb) {
  const notes = []; let t = 0;
  for (let i = 0; i < 60; i++) {
    const k = 1 + Math.floor(rnd() * 6), base = 20 + Math.floor(rnd() * 90), dur = spb * (0.25 + rnd() * 4);
    for (let j = 0; j < k; j++) { const m = base + Math.floor(rnd() * 20); notes.push({ midi: m, note: 'x', time: t + j * 0.003, duration: dur, vel: 0.6 }); }
    t += spb * (0.25 + Math.floor(rnd() * 4) * 0.5);
  }
  notes.push({ drumPart: 1, time: 0, duration: .1 }); // must pass through
  return notes;
}
const all = Object.assign({}, ...Object.entries(GA_INSTRUMENTS).map(([k, i]) => ({ [k]: i.rules })), GA_LEGACY_RULES);
for (const [name, R] of Object.entries(all)) for (let trial = 0; trial < 300; trial++) {
  const spb = 0.4 + rnd() * 0.5, { notes } = enforceVoicing(randomVoice(spb), R, { spb });
  if (!notes.some(n => n.drumPart === 1)) fail(name, 'drum note lost');
  const ps = notes.filter(n => n.midi !== undefined).sort((a, b) => a.time - b.time);
  if (!ps.length) fail(name, 'everything dropped');
  for (const n of ps) {
    checks++;
    if (R.range && (n.midi < R.range[0] || n.midi > R.range[1])) fail(name, 'out of range ' + n.midi);
    if (R.maxDur && n.duration > R.maxDur + 1e-9) fail(name, 'too long ' + n.duration);
    if (!(n.duration > 0)) fail(name, 'bad duration ' + n.duration);
  }
  if (R.mono) for (let i = 0; i < ps.length - 1; i++) if (ps[i].time + ps[i].duration > ps[i + 1].time + 1e-9) fail(name, 'mono overlap at ' + ps[i].time);
  // strikes (ignore roll re-strikes, which are single notes of an already-legal chord)
  const strikes = []; for (const n of ps) { const g = strikes[strikes.length - 1]; if (g && n.time - g[0].time < STRIKE) g.push(n); else strikes.push([n]); }
  for (const g of strikes) {
    const ms = g.map(n => n.midi).sort((a, b) => a - b);
    if (R.maxPoly && ms.length > R.maxPoly) fail(name, 'poly ' + ms);
    if (R.mono && ms.length > 1) fail(name, 'mono chord ' + ms);
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      const d = ms[j] - ms[i];
      if (d === 0) fail(name, 'doubled ' + ms);
      if (R.minGap && d < R.minGap) fail(name, 'gap ' + ms);
      if (R.avoid && R.avoid.includes(d % 12)) fail(name, 'avoid ' + ms);
      if (R.lowLimit && ms[i] < R.lowLimit && d < (R.lowGap || 7)) fail(name, 'low mud ' + ms);
    }
    if (R.only) for (const m of ms) if (!R.only.includes((m - ms[0]) % 12)) fail(name, 'only ' + ms);
  }
}
console.log(fails ? `${fails} failures` : `ok: ${Object.keys(all).length} instruments x 300 random voices, ${checks} notes checked`);
process.exit(fails ? 1 : 0);
