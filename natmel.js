// natmel.js — phrase-aware melody for GenerAite (Claude, 2026-12-02).
// Keeps the generator's chords (trk.bcs), scale and voice settings; replaces only the melody voice, then
// regenerates the harmony so arps/fills wrap around the new tune. Uses the page's own helpers
// (buildScale, chordMidis, m2n, srng, applySwing, fixSamePitchOverlaps, regenVoice).
//
// Why: the stock melody picks each note at random from the chord's tones and rolls every 8th-note slot
// independently, and motifStr photocopies bar 1 onto bars 2-4. Real tunes move mostly by step, breathe
// at phrase ends, land on long notes, and answer themselves. This writes:
//   - 4-bar phrases in question/answer pairs: A (ends open, on a 3rd/5th) -> B (reuses A's first 2 bars, ends home)
//   - 24 bars = A B A' B C B (C = higher "bridge" phrase); 16 bars = A B A' B; 8 = A B
//   - rhythm from musical one-bar cells (3/4 and 4/4 sets; generic split otherwise), bar 3 echoes bar 1's rhythm,
//     bar 4 is a cadence cell with a held note and a breath
//   - pitch by weighted choice: steps >> skips >> leaps, pulled toward an arch contour, chord tones on strong beats,
//     a leap is followed by a step back, the leading tone resolves up, no 3+ same-pitch repeats
//   - velocity follows beat strength and contour, phrase ends taper; +-6 ms humanised timing
// natBest(N) writes N candidates over the same chords and keeps the most singable (score below).

(function () {
  const CELLS = {
    4: { calm: [[[0,2],[2,2],[4,2],[6,2]], [[0,4],[4,2],[6,2]], [[0,2],[2,2],[4,4]], [[0,3],[3,1],[4,4]]],
         busy: [[[0,3],[3,1],[4,2],[6,2]], [[0,2],[2,1],[3,1],[4,2],[6,2]], [[0,1],[1,1],[2,2],[4,1],[5,1],[6,2]], [[0,2],[2,1],[3,1],[4,1],[5,1],[6,2]]],
         sync: [[[0,2],[3,1],[4,2],[6,1],[7,1]], [[1,1],[2,2],[4,3],[7,1]], [[0,3],[3,3],[6,2]], [[0,1],[1,2],[3,1],[4,2],[6,2]],
                [[0,1],[1,2],[3,2],[5,1],[6,2]], [[0,3],[3,2],[5,3]], [[0,2],[2,1],[3,3],[6,2]], [[0,1],[1,1],[2,1],[3,3],[6,2]]],
         cad:  [[[0,2],[2,2],[4,4]], [[0,6]], [[0,4]], [[0,3],[3,1],[4,4]]] },
    3: { calm: [[[0,2],[2,2],[4,2]], [[0,4],[4,2]], [[0,2],[2,4]]],
         busy: [[[0,3],[3,1],[4,2]], [[0,2],[2,1],[3,1],[4,2]], [[0,1],[1,1],[2,2],[4,2]]],
         sync: [[[0,1],[1,2],[3,1],[4,2]], [[0,3],[3,3]], [[1,1],[2,2],[4,2]], [[0,1],[1,3],[4,2]], [[0,2],[2,1],[3,3]]],
         cad:  [[[0,6]], [[0,4]], [[0,2],[2,4]]] }
  };

  function genericCell(steps, rng, dens) {          // split a bar into note lengths 1-4 (8ths)
    const out = []; let t = 0;
    while (t < steps) {
      const r = rng(); let len = r < dens * .5 ? 1 : r < .55 + dens * .2 ? 2 : r < .85 ? 3 : 4;
      len = Math.min(len, steps - t); if (rng() < .1 && t > 0) { t += 1; continue; }
      out.push([t, len]); t += len;
    }
    return out;
  }

  function pickCell(set, rng, v, cad) {
    if (cad) return set.cad[Math.floor(rng() * set.cad.length)];
    const m = v.motion == null ? .5 : v.motion;
    const syncP = v.patternType === 'syncopated' ? .65 : v.patternType === 'legato' ? .15 : .35;
    const pool = rng() < syncP ? set.sync
      : v.patternType === 'legato' ? (rng() < .75 ? set.calm : set.busy)
      : rng() < m ? set.busy : set.calm;
    return pool[Math.floor(rng() * pool.length)];
  }

  // plan of phrase types for the track
  function phrasePlan(nPh) {
    const base = ['A', 'B', 'A2', 'B', 'C', 'B'];
    return Array.from({ length: nPh }, (_, i) => base[i % base.length]);
  }

  window.natMelody = function (seed) {
    const vi = vp.findIndex(x => x.role === 'melody'); if (vi < 0) return null;
    const v = vp[vi], gp = trk.params, rng = srng(seed >>> 0 || 1);
    const tsN = trk.tsN, spb = trk.spb, subs = trk.subs, spS = spb / subs, steps = tsN * subs, mLen = trk.mLen, tot = trk.tot;
    const bOct = v.register === 'Low' ? 3 : v.register === 'High' ? 5 : 4;
    const scale = buildScale(gp.root, gp.mode, bOct);
    const ri = NOTES.indexOf(gp.root), tonicC = (bOct + 1) * 12 + ri;
    const lo = tonicC - 5, hi = tonicC + 14;
    const sc = scale.filter(m => m >= lo && m <= hi);
    const isTonicPc = m => ((m - ri) % 12 + 12) % 12 === 0;
    const set = CELLS[tsN] || null;
    const strong = st => st === 0 || (tsN === 4 && st === 4) || (tsN === 6 && st === 6);
    const leadPc = ((ri + (MODES[gp.mode] || [])[mLen - 1]) % 12 + 12) % 12;
    const nPh = Math.max(1, Math.floor(tot / 4)), plan = phrasePlan(nPh);
    const notes = []; let prev = sc.reduce((b, m) => Math.abs(m - (tonicC + 4)) < Math.abs(b - (tonicC + 4)) ? m : b, sc[0]);
    let lastInt = 0, rep = 0; const memo = {};   // memo.A = {cells, pitches(offsets in scale idx) for bars 1-2}
    const chordAt = bar => chordMidis(sc, trk.bcs[Math.min(bar, tot - 1)].degree, mLen, trk.bcs[Math.min(bar, tot - 1)].sus, false);

    for (let p = 0; p < nPh; p++) {
      const kind = plan[p], bar0 = p * 4;
      const lift = kind === 'C' ? 3 : 0;                         // bridge sits higher
      const cells = [];
      if ((kind === 'B' || kind === 'A2') && memo.A) { cells.push(memo.A.cells[0], kind === 'A2' ? (set ? pickCell(set, rng, v, false) : genericCell(steps, rng, v.motion || .5)) : memo.A.cells[1]); }
      else { cells.push(set ? pickCell(set, rng, v, false) : genericCell(steps, rng, v.motion || .5), set ? pickCell(set, rng, v, false) : genericCell(steps, rng, v.motion || .5)); }
      cells.push(rng() < .7 ? cells[0] : (set ? pickCell(set, rng, v, false) : genericCell(steps, rng, v.motion || .5)));
      cells.push(set ? pickCell(set, rng, v, true) : [[0, Math.min(steps, 4)]]);
      // TARGET NOTE (2026-12-02, Alex: "lines lose direction at the end"): pick the phrase's landing pitch
      // before writing it: home (tonic) for answers, the last chord's 3rd/5th for questions. The contour ends on
      // it, the pull toward it tightens over the second half, and the last two notes step into it.
      const cmEnd = chordAt(Math.min(bar0 + 3, tot - 1));
      const nearestTo = (pool, t) => pool.reduce((bb, m) => Math.abs(m - t) < Math.abs(bb - t) ? m : bb, pool[0]);
      const homePool = sc.filter(isTonicPc), openPool = cmEnd.filter(m => !isTonicPc(m));
      const goal = kind === 'B' ? nearestTo(homePool, tonicC)
                                : nearestTo(openPool.length ? openPool : cmEnd, tonicC + 4 + lift);
      const startT = tonicC + 2 + lift, peak = Math.max(goal + 3, startT + 5 + Math.round(rng() * 3));
      const endT = goal;
      const phraseNotes = []; let ni = 0;
      const total = cells.reduce((a, c) => a + c.length, 0);
      for (let b = 0; b < 4 && bar0 + b < tot; b++) {
        const bar = bar0 + b, cm = chordAt(bar), cell = cells[b], bT = bar * tsN * spb;
        for (let k = 0; k < cell.length; k++, ni++) {
          const [st, len] = cell[k], pos = ni / Math.max(1, total - 1);
          const target = pos < .6 ? startT + (peak - startT) * Math.sin(Math.PI * pos / 1.2) : peak + (endT - peak) * ((pos - .6) / .4);
          const last = b === 3 && k === cell.length - 1;
          let midi, appr = false;
          const reuse = (kind === 'B' || kind === 'A2') && memo.A && b < (kind === 'A2' ? 1 : 2) && memo.A.pitch[b] && memo.A.pitch[b][k] != null;
          if (reuse) {                                         // echo the question's opening, moved onto this chord
            const want = memo.A.pitch[b][k] + (lift ? 2 : 0);
            midi = strong(st) ? cm.reduce((bb, m) => Math.abs(m - want) < Math.abs(bb - want) ? m : bb, cm[0]) : sc.reduce((bb, m) => Math.abs(m - want) < Math.abs(bb - want) ? m : bb, sc[0]);
          } else if (last) {                                   // land exactly on the planned target
            midi = goal;
          } else if (total - 1 - ni <= 2) {                    // step into it: e.g. 3-2-1, or 7-1 from below
            const rem = total - 1 - ni, gi = sc.indexOf(goal);
            const dir = prev > goal ? 1 : prev < goal ? -1 : (rng() < .65 ? 1 : -1);   // approach from the side we're on
            const j = Math.max(0, Math.min(sc.length - 1, gi + dir * rem));
            midi = sc[j]; appr = true;
          } else {
            const cand = sc.filter(m => Math.abs(m - prev) <= 9);
            let tw = 0; const w = cand.map(m => {
              const iv = Math.abs(m - prev), deg = Math.abs(sc.indexOf(m) - sc.indexOf(prev));
              let x = deg === 0 ? .12 : deg === 1 ? 1 : deg === 2 ? .45 : deg === 3 ? .18 : .06;
              x *= Math.exp(-Math.abs(m - target) / (pos > .55 ? 2 : 3.5));   // second half: the target pulls harder
              const chordTone = cm.includes(m);
              x *= strong(st) ? (chordTone ? 3 : .25) : (chordTone ? 1.2 : 1);
              if (Math.abs(lastInt) > 4 && Math.sign(m - prev) === Math.sign(lastInt)) x *= .25;   // leap -> step back
              if (Math.abs(lastInt) > 4 && deg === 1 && Math.sign(m - prev) === -Math.sign(lastInt)) x *= 2;
              if (((prev % 12) + 12) % 12 === leadPc && m - prev > 0 && m - prev <= 2) x *= 3;      // leading tone resolves up
              if (deg === 0 && rep >= 1) x *= .1;
              tw += x; return x;
            });
            let r = rng() * tw; midi = cand[cand.length - 1];
            for (let i = 0; i < cand.length; i++) { r -= w[i]; if (r <= 0) { midi = cand[i]; break; } }
          }
          lastInt = midi - prev; rep = midi === prev ? rep + 1 : 0; prev = midi;
          const t = bT + st * spS, durSteps = last ? Math.max(len, Math.min(steps - st, len + 2)) : len;
          const dur = durSteps * spS * (durSteps >= 2 ? .94 : .82);
          let vel = .6 + (st === 0 ? .12 : strong(st) ? .06 : 0) + (midi - tonicC) / 24 * .14 + (last ? -.06 : 0) + (rng() - .5) * .08;
          vel = Math.max(.35, Math.min(.9, vel));
          phraseNotes.push({ note: m2n(midi), time: t, duration: dur, vel, bar, beat: Math.floor(st / subs), midi, _b: b, _k: k, appr, cad: last && kind === 'B' ? true : last ? 'open' : false });
        }
      }
      if (kind === 'A') memo.A = { cells, pitch: [0, 1].map(b => phraseNotes.filter(n => n._b === b).map(n => n.midi)) };
      phraseNotes.forEach(n => { delete n._b; delete n._k; notes.push(n); });
    }
    decorate(notes, { sc, spS, steps, tsN, spb, chordAt, rng, v, tonicC, isTonicPc });
    let out = fixSamePitchOverlaps(applySwing(notes, v, spb, subs));
    out.forEach(n => { if (n.time > 0.01) n.time += (rng() - .5) * .012; });   // +-6 ms human timing
    return out;
  };

  // Ornaments on the plain line (all on the 8th grid; swing and humanising come after):
  //  - anticipation: a bar's first note arrives an 8th early (on the "and" before the barline), not at phrase starts
  //  - escape tone (echappee): a held chord tone steps away for its last 8th, then the line leaps back the other way
  //  - leading tones: a half-step-below lead-in to strong-beat chord tones; the raised 7th before every home cadence
  function decorate(notes, c) {
    notes.sort((a, b) => a.time - b.time);
    const { sc, spS, steps, spb, tsN, rng, v } = c, barLen = tsN * spb, eps = 1e-3;
    const stepOf = n => Math.round((n.time - n.bar * barLen) / spS);
    const sync = v.patternType === 'syncopated' ? .5 : v.patternType === 'legato' ? .15 : .3;
    const scaleNb = (m, dir) => { const i = sc.indexOf(m); if (i < 0) return m + dir; const j = i + dir; return j >= 0 && j < sc.length ? sc[j] : m + dir; };
    const set = (n, m) => { n.midi = m; n.note = m2n(m); };
    // anticipations
    for (let i = 1; i < notes.length; i++) {
      const n = notes[i], p = notes[i - 1];
      if (stepOf(n) !== 0 || n.bar % 4 === 0 || rng() > sync) continue;
      const newT = n.time - spS; if (p.time > newT - spS + eps) continue;          // previous note must keep >= one 8th
      p.duration = Math.min(p.duration, (newT - p.time) * .92); n.time = newT; n.duration += spS * .9; n.ant = true;
    }
    // escape tones
    for (let i = 0; i < notes.length - 1; i++) {
      const a = notes[i], b = notes[i + 1], lenSteps = Math.round(a.duration / spS / .94);
      if (a.cad || a.appr || b.appr || b.cad || lenSteps < 2 || rng() > .2) continue;
      const iv = b.midi - a.midi; if (iv === 0 || Math.abs(iv) > 4) continue;
      const e = scaleNb(a.midi, -Math.sign(iv)); if (Math.abs(b.midi - e) < 3 || Math.abs(b.midi - e) > 7) continue;
      const eT = a.time + (lenSteps - 1) * spS; if (eT + spS > b.time + eps) continue;
      a.duration = (lenSteps - 1) * spS * .92;
      notes.splice(i + 1, 0, { note: m2n(e), time: eT, duration: spS * .8, vel: Math.max(.35, a.vel - .1), bar: a.bar, beat: Math.floor(stepOf(a) / 2), midi: e, orn: 'esc' });
      i++;
    }
    // leading tones
    for (let i = 1; i < notes.length; i++) {
      const b = notes[i], a = notes[i - 1], st = stepOf(b);
      const strongB = st === 0 || (tsN === 4 && st === 4);
      if (!strongB || a.orn || (a.appr && !(b.cad === true))) continue;
      const home = b.cad && c.isTonicPc(b.midi);
      if (!home && (rng() > .22 || !c.chordAt(b.bar).includes(b.midi))) continue;
      const lt = b.midi - 1, gap = b.time - (a.time + a.duration);
      const aSteps = Math.round(a.duration / spS / .9);
      if (aSteps <= 1 && b.time - a.time <= spS + eps) { if (Math.abs(lt - (notes[i - 2] ? notes[i - 2].midi : lt)) <= 5) { set(a, lt); a.orn = 'lt'; } }
      else if (aSteps >= 2 && gap < spS * .5) {
        const lT = b.time - spS; a.duration = Math.max(spS * .8, (lT - a.time) * .92);
        notes.splice(i, 0, { note: m2n(lt), time: lT, duration: spS * .8, vel: Math.max(.35, b.vel - .12), bar: b.bar, beat: 0, midi: lt, orn: 'lt' }); i++;
      }
    }
    notes.sort((a, b) => a.time - b.time);
  }

  // Per-bar chord progression (scale degrees, 0-based: I=0, IV=3, VII=6). The stock engine changes chord once per
  // section from 8 presets; this sets every bar's chord, then regenerates the bass so it follows (natBest
  // regenerates the harmony after writing the melody). Repeats the list to fill the track.
  window.setProg = function (degs) {
    if (!degs || !degs.length) return;
    trk.bcs = Array.from({ length: trk.tot }, (_, b) => ({ degree: ((degs[b % degs.length] % trk.mLen) + trk.mLen) % trk.mLen, sus: 0 }));
    vp.forEach((x, i) => { if (i < trk.voices.length && x.role === 'bass') regenVoice(i); });
  };

  // singability score (higher = better)
  window.natScore = function (notes) {
    if (!notes || notes.length < 8) return -1e9;
    const ps = notes.map(n => n.midi); let steps = 0, leaps = 0, run = 1, maxRun = 1;
    for (let i = 1; i < ps.length; i++) {
      const d = Math.abs(ps[i] - ps[i - 1]); if (d > 0 && d <= 2) steps++; if (d > 7) leaps++;
      run = d === 0 ? run + 1 : 1; maxRun = Math.max(maxRun, run);
    }
    const stepR = steps / (ps.length - 1), range = Math.max(...ps) - Math.min(...ps), uniq = new Set(ps).size;
    return -Math.abs(stepR - .62) * 10 - leaps * .8 - Math.max(0, range - 16) * .6 - Math.max(0, 9 - range) * .5
      - Math.max(0, maxRun - 2) * 2 + Math.min(uniq, 10) * .3;
  };

  window.natBest = function (n, baseSeed) {
    const vi = vp.findIndex(x => x.role === 'melody'); if (vi < 0) return null;
    let best = null, bs = -1e9, bseed = 0;
    for (let i = 0; i < n; i++) {
      const s = ((baseSeed >>> 0) ^ Math.imul(i + 1, 0x9E3779B1)) >>> 0;
      const m = natMelody(s), sc = natScore(m);
      if (sc > bs) { bs = sc; best = m; bseed = s; }
    }
    trk.voices[vi].notes = best; trk.voices[vi].manualGrid = null;
    const hi = vp.findIndex((x, i) => i < trk.voices.length && x.role === 'harmony');
    if (hi >= 0) regenVoice(hi);          // harmony re-fits around the new tune (arps/fills use the melody's gaps)
    return { score: +bs.toFixed(2), seed: '0x' + bseed.toString(16).toUpperCase() };
  };
})();
