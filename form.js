// form.js — song form for any length (pure; no DOM, no Tone). Load before the main inline script.
//
// The original engine knew four lengths (4/8/16/24 bars). Those keep their exact old behaviour (bit-identical songs).
// Every other length gets a planned form, so long songs keep developing instead of looping one 16-bar idea:
//   - melody: 4-bar phrases from a 16-bar unit plan  A A' B A' | C C' A' A' | B B' A A' | A A' B A' | (repeat units 2-4)
//     C is a new bridge motif; every repeat develops (invert / fragment / new rhythm, done by hook.js).
//     The final phrase is always an answer that lands on the tonic, even when the length isn't a multiple of 4,
//     so the loop seam goes home -> start.
//   - harmony: past 24 bars the chord progression cycles at the 16-bar rate (the feel the presets were tuned at)
//     instead of stretching one chord across 10+ bars.
//   - arrangement (past 24 bars): bridge units open with a drums-out breakdown, the 3rd unit has an instrumental
//     phrase (melody rests), and a crash marks every unit start, so the texture breathes.
(function () {
  'use strict';
  const LEGACY = [4, 8, 16, 24];
  const UNITS = [
    ['A', "A'", 'B', "A'"],
    ['C', "C'", "A'", "A'"],
    ['B', "B'", 'A', "A'"],
    ['A', "A'", 'B', "A'"]
  ];
  const UNIT_NAMES = ['Theme', 'Bridge', 'Development', 'Reprise'];
  const isLegacy = tot => LEGACY.includes(tot);
  const isLong = tot => tot > 24;
  const unitOf = u => u < UNITS.length ? u : 1 + ((u - 1) % (UNITS.length - 1));   // 0,1,2,3,1,2,3,...

  // Melody phrase plan: [{b0, len, motif:'A'|'B'|'C', answer, rest}] covering every bar.
  function phrasePlan(tot) {
    const P = Math.ceil(tot / 4), out = [];
    for (let p = 0; p < P; p++) {
      const u = Math.floor(p / 4), k = UNITS[unitOf(u)][p % 4], b0 = p * 4;
      out.push({ b0, len: Math.min(4, tot - b0), motif: k[0], answer: k.endsWith("'"), rest: false });
    }
    const last = out[out.length - 1]; last.answer = true; if (last.motif === 'C') last.motif = 'A';
    if (isLong(tot)) out.forEach((ph, p) => { const u = Math.floor(p / 4); if (unitOf(u) === 2 && p % 4 === 2 && p < out.length - 2) ph.rest = true; });
    return out;
  }
  // Bars per chord when the song is long; null = use the engine's own section-based rate.
  function chordBars(tot, sections) { return isLong(tot) ? Math.max(1, Math.ceil(16 / Math.min(sections, 6))) : null; }
  // Timeline sections for long songs: one per 16-bar unit, named by its role.
  function sections(tot) {
    if (!isLong(tot)) return null;
    const out = [];
    for (let b = 0, u = 0; b < tot; b += 16, u++) out.push({ label: UNIT_NAMES[unitOf(u)], startBar: b, endBar: Math.min(b + 16, tot), unit: unitOf(u) });
    return out;
  }
  // Arrangement for long songs: which bars each role sits out. Returns Set of bar numbers.
  function restBars(tot, role) {
    const s = new Set(); if (!isLong(tot)) return s;
    const lastUnitStart = Math.floor((tot - 1) / 16) * 16;
    for (let b = 16; b < tot; b += 16) {
      const unit = unitOf(b / 16);
      if (role === 'drums' && unit === 1 && b < lastUnitStart) for (let i = b; i < Math.min(b + 4, tot); i++) s.add(i);   // breakdown
    }
    if (role === 'melody') phrasePlan(tot).forEach(ph => { if (ph.rest) for (let i = ph.b0; i < ph.b0 + ph.len; i++) s.add(i); });
    return s;
  }
  // Apply the arrangement to one generated voice. ctx: {tot, tsN, spb}. Pure: returns a new array.
  function applyForm(notes, v, ctx) {
    const tot = ctx.tot; if (!isLong(tot) || !notes) return notes;
    const role = v.timbre === 'Drum Kit' ? 'drums' : v.role, barLen = ctx.tsN * ctx.spb;
    const rest = restBars(tot, role);
    const barOf = n => n.bar != null ? n.bar : Math.floor((n.time + 1e-6) / barLen);
    let out = rest.size ? notes.filter(n => !rest.has(barOf(n))) : notes.slice();
    if (role === 'drums') for (let b = 16; b < tot; b += 16) {
      if (!out.some(n => n.drumPart === 4 && Math.abs(n.time - b * barLen) < 1e-3)) out.push({ drumPart: 4, time: b * barLen, duration: ctx.spb / 2, vel: .62, bar: b, step: 0 });
      if (rest.has(b) && b + 4 < tot) out.push({ drumPart: 4, time: (b + 4) * barLen, duration: ctx.spb / 2, vel: .62, bar: b + 4, step: 0 });   // re-entry after the breakdown
    }
    return out.sort((a, b) => a.time - b.time);
  }
  // Duration helpers for the UI: seconds <-> whole bars.
  const MIN_BARS = 4, MAX_BARS = 256;
  function barSeconds(tempo, ts) { return parseInt(ts, 10) * 60 / tempo; }
  function barsForSeconds(sec, tempo, ts) { return Math.max(MIN_BARS, Math.min(MAX_BARS, Math.round(sec / barSeconds(tempo, ts)))); }

  const api = { GA_FORM: { LEGACY, isLegacy, isLong, phrasePlan, chordBars, sections, restBars, applyForm, barSeconds, barsForSeconds, MIN_BARS, MAX_BARS } };
  if (typeof window !== 'undefined') Object.assign(window, api);
  if (typeof module !== 'undefined') module.exports = api;
})();
