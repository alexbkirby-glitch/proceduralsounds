// hook.js — motif-first melody for GenerAite (Claude, 2026-12-09; answers end on the tonic (a chord-root cadence was tried and lost 0/2); v2: later phrases develop the motif - invert, fragment, new rhythm).
// Why: natmel picks every note by weighted chance, so lines wander ("odd disconnected pitches"). Real tunes are built
// from a short hook that repeats, gets sequenced onto the next chord, and cadences. This writes:
//   - one 1-bar motif = rhythm cell + scale-step shape; a second motif for the B section
//   - 4-bar phrase: motif / motif sequenced / motif again / cadence (step into a long goal note)
//   - question phrases end on the chord's 3rd or 5th, answers end home on the tonic
//   - form 16 bars: A A' B A'   24: A A' B B' A A'   8: A A'   any other length: form.js phrase plan (adds a C bridge motif)
//   - strictly diatonic (no chromatic ornaments); strong beats snap to the REAL chord's tones
// In the site: melody pattern "hook" (genTrk/regenVoice call hookMelody). Console: hookApply(seedV).
// Uses the page's helpers (buildScale, m2n, srng, applySwing, fixSamePitchOverlaps, regenVoice).
(function () {
  const RHY = {
    4: [[[0,2],[2,2],[4,2],[6,2]], [[0,3],[3,1],[4,2],[6,2]], [[0,2],[2,1],[3,1],[4,4]], [[0,1],[1,1],[2,2],[4,2],[6,2]],
        [[0,2],[2,2],[4,1],[5,1],[6,2]], [[0,3],[3,1],[4,4]], [[0,2],[3,1],[4,2],[6,2]], [[0,1],[1,1],[2,1],[3,1],[4,4]]],
    3: [[[0,2],[2,2],[4,2]], [[0,3],[3,1],[4,2]], [[0,2],[2,1],[3,1],[4,2]], [[0,4],[4,2]]]
  };
  const CAD = { 4: [[[0,2],[2,2],[4,4]], [[0,1],[1,1],[2,6]], [[0,3],[3,1],[4,4]]], 3: [[[0,2],[2,4]], [[0,1],[1,1],[2,4]]] };

  function shape(rng, n) {                       // scale-step deltas: mostly steps, one turn, the odd skip
    const out = []; let dir = rng() < .5 ? 1 : -1; const turnAt = 1 + Math.floor(rng() * Math.max(1, n - 1));
    for (let i = 0; i < n - 1; i++) {
      if (i === turnAt) dir = -dir;
      const r = rng(); out.push(r < .7 ? dir : r < .9 ? 2 * dir : r < .95 ? 0 : 3 * dir);
    }
    return out;
  }

  // ctx: {params,bcs,tsN,spb,subs,mLen,tot} (defaults to the current track); v: the melody voice settings;
  // raw: skip swing/overlap cleanup (genTrk does those itself for every voice).
  window.hookMelody = function (seed, ctx, v, raw) {
    const T = ctx || trk; if (!v) { const vi = vp.findIndex(x => x.role === 'melody'); if (vi < 0) return null; v = vp[vi]; }
    const gp = T.params, rng = srng(seed >>> 0 || 1);
    const tsN = T.tsN, spb = T.spb, subs = T.subs, spS = spb / subs, steps = tsN * subs, mLen = T.mLen, tot = T.tot, barLen = tsN * spb;
    const bOct = v.register === 'Low' ? 3 : v.register === 'High' ? 5 : 4;
    const scale = buildScale(gp.root, gp.mode, bOct);           // index 0 = tonic, index % mLen = scale degree
    const ri = NOTES.indexOf(gp.root), tonicC = (bOct + 1) * 12 + ri;
    const loI = scale.findIndex(m => m >= tonicC - 5), hiI = scale.reduce((a, m, i) => m <= tonicC + 14 ? i : a, 0);
    const tonI = scale.indexOf(tonicC) >= 0 ? scale.indexOf(tonicC) : scale.findIndex(m => m >= tonicC);
    const clampI = i => Math.max(loI, Math.min(hiI, i));
    const deg = bar => T.bcs[Math.min(bar, tot - 1)].degree % mLen;
    const isCT = (i, bar) => { const d = deg(bar), x = ((i % mLen) + mLen) % mLen; return x === d || x === (d + 2) % mLen || x === (d + 4) % mLen; };
    const snapCT = (i, bar, prevI, dir) => { const d = dir || 1; const os = [0, d, -d, 2 * d, -2 * d];
      for (const o of os) { const j = clampI(i + o); if (isCT(j, bar) && j !== prevI) return j; }
      for (const o of os) { const j = clampI(i + o); if (isCT(j, bar)) return j; } return clampI(i); };
    const rset = RHY[tsN] || RHY[4], cset = CAD[tsN] || CAD[4];
    const fitCell = c => c.filter(([st]) => st < steps).map(([st, len]) => [st, Math.min(len, steps - st)]);
    const mkMotif = () => { const r = fitCell(rset[Math.floor(rng() * rset.length)]); return { r, s: shape(rng, r.length) }; };
    const MA = mkMotif(), MB = mkMotif(); const DEV = ['inv', 'frag', 'rhy'];
    const notes = [];
    const strong = st => st === 0 || (tsN === 4 && st === 4);

    function vary(m, kind) {                          // motif development: keeps it the same tune, not a photocopy
      if (kind === 'inv') return { r: m.r, s: m.s.map(x => -x) };
      if (kind === 'frag') { const h = Math.max(1, Math.ceil(m.r.length / 2)), half = m.r.slice(0, h), sp = steps / 2;
        const r = half.filter(([st]) => st < sp).map(([st, len]) => [st, Math.min(len, sp - st)]); const r2 = r.concat(r.map(([st, len]) => [st + sp, len]));
        const s0 = m.s.slice(0, r.length - 1); return { r: r2, s: s0.concat([-(s0.reduce((a, b) => a + b, 0)) || 1], s0) }; }
      if (kind === 'rhy') { const r = fitCell(rset[Math.floor(rng() * rset.length)]); const s = r.slice(1).map((_, k) => m.s[k % Math.max(1, m.s.length)] || 1); return { r, s }; }
      return m;
    }
    function playBar(bar, motif, anchorI) {           // motif on this bar, first note = chord tone near anchor
      let i = snapCT(anchorI, bar); const bT = bar * barLen; const first = i;
      motif.r.forEach(([st, len], k) => {
        if (k > 0) { const prev = i, dl = motif.s[k - 1]; i = i + dl; if (i < loI || i > hiI) i = i - 2 * dl; i = clampI(i); if (strong(st)) i = snapCT(i, bar, dl === 0 ? -1 : prev, Math.sign(dl)); }
        push(bar, bT, st, len, i, false);
      });
      return first;
    }
    function push(bar, bT, st, len, i, cad) {
      const midi = scale[i], vel = Math.max(.35, Math.min(.9, .58 + (st === 0 ? .14 : strong(st) ? .07 : 0) + (rng() - .5) * .06 - (cad ? .04 : 0)));
      notes.push({ note: m2n(midi), time: bT + st * spS, duration: len * spS * (len >= 2 ? .93 : .82), vel, bar, beat: Math.floor(st / subs), midi, cad });
    }
    function cadence(bar, goalI) {
      const c = fitCell(cset[Math.floor(rng() * cset.length)]), bT = bar * barLen, n = c.length;
      const from = rng() < .7 ? 1 : -1;               // usually step DOWN into the goal
      c.forEach(([st, len], k) => { const i = clampI(goalI + from * (n - 1 - k)); push(bar, bT, st, len, k === n - 1 ? goalI : i, k === n - 1); });
    }
    function phrase(b0, motif, center, answer, lift, devel, len) {
      const L = len || 4, cb0 = b0 + L - 1;           // short final phrase (length not a multiple of 4): cadence on its last bar
      const a = L > 1 ? playBar(b0, motif, center + lift) : center + lift;
      const k1 = devel ? DEV[Math.floor(rng() * DEV.length)] : null, k2 = devel ? DEV[Math.floor(rng() * DEV.length)] : null;
      if (b0 + 1 < tot && b0 + 1 < cb0) playBar(b0 + 1, k1 ? vary(motif, k1) : motif, a + (rng() < .6 ? 1 : 2));   // sequence up a step or third
      if (b0 + 2 < tot && b0 + 2 < cb0) playBar(b0 + 2, k2 && rng() < .7 ? vary(motif, k2) : motif, devel && rng() < .5 ? a + (rng() < .5 ? 2 : -2) : a);   // restate or develop
      if (cb0 < tot) {
        const cb = cb0; let goal;
        if (answer) { goal = [tonI, tonI + mLen, tonI - mLen].filter(x => x >= loI && x <= hiI).sort((x, y) => Math.abs(x - center) - Math.abs(y - center))[0]; }
        else { const d = deg(cb); const cands = []; for (let i = loI; i <= hiI; i++) { const x = i % mLen; if (x === (d + 2) % mLen || x === (d + 4) % mLen) cands.push(i); } goal = cands.sort((x, y) => Math.abs(x - center - lift) - Math.abs(y - center - lift))[0] ?? snapCT(center, cb); }
        cadence(cb, goal);
      }
    }
    const center = tonI + 2;                         // start around the 3rd
    const F = window.GA_FORM;
    if (F && !F.isLegacy(tot)) {                     // any other length: planned form (form.js), keeps developing
      const MC = mkMotif(), seen = {}, M = { A: MA, B: MB, C: MC }, LIFT = { A: 0, B: 2, C: 4 };
      F.phrasePlan(tot).forEach(ph => { if (!ph.rest) phrase(ph.b0, M[ph.motif], center, ph.answer, LIFT[ph.motif], !!seen[ph.motif], ph.len); seen[ph.motif] = 1; });
    } else {
    const plan = tot >= 24 ? ['A', "A'", 'B', "B'", 'A', "A'"] : tot >= 16 ? ['A', "A'", 'B', "A'"] : ['A', "A'"];
    const seen = {};   // first appearance of A / B is plain; every later phrase develops the motif
    plan.forEach((k, p) => { const b0 = p * 4; if (b0 >= tot) return; const B = k[0] === 'B'; phrase(b0, B ? MB : MA, center, k.endsWith("'"), B ? 2 : 0, !!seen[k[0]]); seen[k[0]] = 1; });
    }
    notes.sort((a, b) => a.time - b.time);
    notes.forEach(n => { if (n.time > 0.01) n.time += (rng() - .5) * .01; });   // +-5 ms human timing
    return raw ? notes : fixSamePitchOverlaps(applySwing(notes, v, spb, subs));
  };

  // Distorted guitar + thirds = intermodulation mud ("out of key"). Real rock/metal rhythm guitar plays root+5th(+8ve).
  window.powerChords = function () {
    const ri = NOTES.indexOf(trk.params.root), ivs = MODES[trk.params.mode], pc = m => ((m % 12) + 12) % 12, mL = ivs.length;
    trk.voices.forEach(v => { if (v.role !== 'harmony' || v.timbre !== 'Distorted Guitar') return;
      v.notes = v.notes.filter(n => { const d = trk.bcs[Math.min(n.bar, trk.tot - 1)].degree % mL; const r = pc(ri + ivs[d]), f = pc(ri + ivs[(d + 4) % mL]);
        return pc(n.midi) === r || pc(n.midi) === f; }); });
  };
  window.hookApply = function (seed) {
    const vi = vp.findIndex(x => x.role === 'melody'); if (vi < 0) return null;
    trk.voices[vi].notes = hookMelody(seed); trk.voices[vi].manualGrid = null;
    const hi = vp.findIndex((x, i) => i < trk.voices.length && x.role === 'harmony'); if (hi >= 0) regenVoice(hi);
    return { seed: '0x' + (seed >>> 0).toString(16).toUpperCase(), notes: trk.voices[vi].notes.length };
  };
})();
