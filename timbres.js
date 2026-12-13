// timbres.js — themed instrument packs + per-instrument voicing rules for the GenerAite music generator.
// Load BEFORE the main inline script (index.html merges GA_TX into TX and GA_GM into GM_PROG).
//
// Three layers, kept apart so the core can move to Godot (GDScript/C#) unchanged in shape:
//   1. GA_INSTRUMENTS  — pure data: name, theme, envelope summary, GM program, voicing rules.   (portable)
//   2. enforceVoicing  — pure function: notes + rules -> legal notes + a log of what changed.    (portable)
//   3. GA_BUILDERS     — Tone.js adapters that make the actual sound.                            (web-only)
//
// A voicing rule is a constraint the instrument's sound imposes on the notes it may play, the same way
// distortion forbids 3rds (power chords only). The generator writes freely, then every voice is passed
// through its instrument's rules, so any pattern (hook, arps, block, sustained...) stays playable.
(function () {
  'use strict';

  // ---------- 1. Instrument registry (pure data) ----------
  // tx: the fields the page already reads (osc, a/d/s/r for level estimates + the piano-roll preview, trimDb).
  // rules (all optional):
  //   range [lo,hi]       MIDI window. Whole voice shifts by octaves toward it, stragglers fold in.
  //   mono 'top'|'bottom' one note at a time; chords collapse to that note, overlaps are cut.
  //   maxPoly n           most notes sounding together in one strike.
  //   minGap st           no two notes in a strike closer than this (kills 2nd clusters).
  //   avoid [pc...]       intervals (mod 12, against every other note in the strike) that are dropped.
  //   only  [pc...]       intervals above the strike's bass that are allowed (power chord = [0,7]).
  //   lowLimit midi       below this, notes must sit at least lowGap semitones apart (low-interval limit).
  //   maxDur s            cap note length (mallets and plucks can't sustain).
  //   roll s              notes longer than this are re-struck as a soft 8th-note roll (mallet tremolo).
  //   legato true         stretch each note to the next onset when the gap is under a beat (mono subs).
  //   mergeRepeats true   same pitch repeated back-to-back becomes one held note.
  const GA_INSTRUMENTS = {
    // ===== Robot pack =====
    'Robo Bell': {
      theme: 'robot', gm: 14, roles: ['melody', 'harmony'],
      blurb: 'Inharmonic FM bell (ratio 1.41): clangy, metallic, cold.',
      tx: { osc: 'sine', a: .002, d: 1.2, s: 0, r: 1, trimDb: 6 },
      why: 'Inharmonic partials beat against each other: 2nds and 7ths turn into a clang-cloud, low notes into mud.',
      rules: { range: [60, 96], maxPoly: 3, minGap: 3, avoid: [1, 2, 10, 11], maxDur: 1.6 }
    },
    'Vocoder Pad': {
      theme: 'robot', gm: 54, roles: ['harmony', 'melody'],
      blurb: 'Detuned saws through moving vowel formants ("aah" to "ooh"): a robot choir.',
      tx: { osc: 'sawtooth', a: .35, d: .4, s: .85, r: 1.4, trimDb: 7 },
      why: 'Formant filters make every note "sing" the same vowel: semitone rubs smear, low close chords growl.',
      rules: { range: [48, 84], maxPoly: 4, minGap: 2, lowLimit: 55, lowGap: 7 }
    },
    'Bitcrush Bass': {
      theme: 'robot', gm: 39, roles: ['bass'],
      blurb: 'Pulse wave, snappy filter, amplitude quantised to 3 bits: crunchy 8-bit sub.',
      tx: { osc: 'square', a: .003, d: .2, s: .6, r: .08, trimDb: -8 },
      why: 'Bit-crushing turns any interval into intermodulation grit, so it plays one note at a time, low.',
      rules: { mono: 'bottom', range: [28, 52] }
    },
    'Servo Lead': {
      theme: 'robot', gm: 81, roles: ['melody'],
      blurb: 'Square lead with a short servo glide between notes and light crush. No vibrato: machines don\'t wobble.',
      tx: { osc: 'square', a: .005, d: .15, s: .7, r: .12, trimDb: -7 },
      why: 'Glide (portamento) only works on a single line; chords would slide into each other.',
      rules: { mono: 'top', range: [60, 88] }
    },
    // ===== Aquarium pack =====
    'Soft Marimba': {
      theme: 'aquarium', gm: 12, roles: ['melody', 'harmony'],
      blurb: 'Soft-mallet FM marimba: round, woody, short.',
      tx: { osc: 'sine', a: .003, d: .7, s: 0, r: .4, trimDb: 7 },
      why: 'A mallet bar dies in under a second (long notes become rolls) and low bars boom, so low notes spread wide.',
      rules: { range: [45, 96], maxPoly: 4, lowLimit: 52, lowGap: 7, maxDur: .9, roll: .9 }
    },
    'Glass Pad': {
      theme: 'aquarium', gm: 92, roles: ['harmony', 'melody'],
      blurb: 'Bell-partial pad with chorus and a slow sweeping filter: light through water.',
      tx: { osc: 'sine', a: .8, d: .5, s: .8, r: 2.5, trimDb: 1 },
      why: 'Glassy upper partials beat audibly on semitones and major 7ths; low glass is murky.',
      rules: { range: [55, 91], maxPoly: 4, minGap: 3, avoid: [1, 11], lowLimit: 60, lowGap: 7 }
    },
    'Bubble Pluck': {
      theme: 'aquarium', gm: 115, roles: ['harmony', 'melody'],
      blurb: 'Sine blip that swoops up into pitch and keeps rising: a bubble.',
      tx: { osc: 'sine', a: .002, d: .18, s: 0, r: .1, trimDb: 2 },
      why: 'Each note is a pitch sweep: stacked sweeps sound like a detuned mess, so two at most, far apart, short and high.',
      rules: { range: [67, 100], maxPoly: 2, minGap: 5, maxDur: .25 }
    },
    'Deep Current': {
      theme: 'aquarium', gm: 33, roles: ['bass'],
      blurb: 'Round triangle sub with a slow tidal filter sweep.',
      tx: { osc: 'triangle', a: .06, d: .6, s: .8, r: .5, trimDb: -5 },
      why: 'Slow-swelling sub: re-attacking every 8th just pumps, so it holds notes and plays legato, one at a time.',
      rules: { mono: 'bottom', range: [28, 50], mergeRepeats: true, legato: true }
    }
  };
  // Rules for built-in timbres. Off by default (set window.GA_STRICT_VOICING = true) so existing songs
  // keep their exact notes; the harmony pattern "power" already does this for distorted guitar.
  const GA_LEGACY_RULES = {
    'Distorted Guitar': { only: [0, 7], maxPoly: 3 }
  };

  // ---------- 2. Voicing enforcer (pure; no DOM, no Tone) ----------
  const STRIKE = 0.03; // notes starting within 30 ms count as one strike (chord)
  function m2nLocal(m) { const N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; return N[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }

  function groupStrikes(notes) {
    const s = [...notes].sort((a, b) => a.time - b.time), out = [];
    for (const n of s) { const g = out[out.length - 1]; if (g && n.time - g[0].time < STRIKE) g.push(n); else out.push([n]); }
    return out;
  }
  function fitsWith(m, kept, R) {
    for (const k of kept) {
      const d = Math.abs(m - k), pc = d % 12;
      if (d === 0) return false;                              // doubled pitch
      if (R.minGap && d < R.minGap) return false;
      if (R.avoid && R.avoid.includes(pc)) return false;
      const lo = Math.min(m, k);
      if (R.lowLimit && lo < R.lowLimit && d < (R.lowGap || 7)) return false;
    }
    return true;
  }
  // notes: [{midi, time, duration, vel, ...}] (drum hits / no-midi notes pass through untouched)
  // ctx: {spb} seconds per beat. Returns {notes, log}.
  function enforceVoicing(notes, R, ctx) {
    const log = { shiftedOct: 0, folded: 0, dropped: 0, collapsed: 0, trimmed: 0, rolled: 0, merged: 0 };
    if (!R || !notes || !notes.length) return { notes: notes || [], log };
    const spb = (ctx && ctx.spb) || 0.5;
    const pass = notes.filter(n => n.midi === undefined);
    let ns = notes.filter(n => n.midi !== undefined).map(n => Object.assign({}, n));
    const setMidi = (n, m) => { n.midi = m; n.note = m2nLocal(m); };

    // range: shift the whole voice (keeps the contour), then fold whatever still sticks out
    if (R.range && ns.length) {
      const [lo, hi] = R.range, mids = ns.map(n => n.midi).sort((a, b) => a - b), med = mids[mids.length >> 1];
      const ctr = (lo + hi) / 2; let k = 0;
      while (med + k * 12 < lo || (med + k * 12 > hi)) k += med + k * 12 < lo ? 1 : -1;
      // nudge toward the centre if a full octave move keeps the median inside and lands closer
      if (Math.abs(med + (k + 1) * 12 - ctr) < Math.abs(med + k * 12 - ctr) && med + (k + 1) * 12 <= hi) k++;
      else if (Math.abs(med + (k - 1) * 12 - ctr) < Math.abs(med + k * 12 - ctr) && med + (k - 1) * 12 >= lo) k--;
      if (k) { ns.forEach(n => setMidi(n, n.midi + k * 12)); log.shiftedOct = k; }
      ns.forEach(n => { let m = n.midi; while (m < lo) m += 12; while (m > hi) m -= 12; if (m < lo) m = lo; if (m !== n.midi) { setMidi(n, m); log.folded++; } });
    }

    // per strike: mono collapse, or chord pruning
    let out = [];
    for (const g of groupStrikes(ns)) {
      g.sort((a, b) => a.midi - b.midi);
      if (R.mono) { const keep = R.mono === 'bottom' ? g[0] : g[g.length - 1]; out.push(keep); log.collapsed += g.length - 1; continue; }
      let cand = g;
      if (R.only) { const b = g[0].midi; cand = g.filter(n => R.only.includes((n.midi - b) % 12)); if (!cand.length) cand = [g[0]]; }
      // keep the bass first, then the top (the line you hear), then fill inner notes that fit
      const kept = [], km = [];
      const tryKeep = n => { if ((!R.maxPoly || kept.length < R.maxPoly) && fitsWith(n.midi, km, R)) { kept.push(n); km.push(n.midi); } };
      tryKeep(cand[0]); if (cand.length > 1) tryKeep(cand[cand.length - 1]);
      for (let i = 1; i < cand.length - 1; i++) tryKeep(cand[i]);
      log.dropped += g.length - kept.length;
      out.push(...kept.sort((a, b) => a.midi - b.midi));
    }
    out.sort((a, b) => a.time - b.time || a.midi - b.midi);

    if (R.mergeRepeats) {
      const m2 = [];
      for (const n of out) { const p = m2[m2.length - 1]; if (p && p.midi === n.midi && n.time - (p.time + p.duration) < spb * .6) { p.duration = n.time + n.duration - p.time; log.merged++; } else m2.push(n); }
      out = m2;
    }
    if (R.mono) { // one at a time: cut each note at the next onset
      for (let i = 0; i < out.length - 1; i++) { const end = out[i + 1].time - 0.005; if (out[i].time + out[i].duration > end) { out[i].duration = Math.max(.03, end - out[i].time); log.trimmed++; } }
    }
    if (R.legato) {
      for (let i = 0; i < out.length - 1; i++) { const gap = out[i + 1].time - (out[i].time + out[i].duration); if (gap > 0 && gap < spb) out[i].duration = out[i + 1].time - out[i].time - 0.005; }
    }
    if (R.roll) { // mallet tremolo: re-strike long notes on the 8ths, softer, so a "sustained" chord still sounds held
      const add = [], step = spb / 2, onsets = [...new Set(out.map(n => n.time))].sort((a, b) => a - b);
      for (const n of out) if (n.duration > R.roll) {
        const nx = onsets.find(t => t > n.time + STRIKE), total = Math.min(n.duration, nx == null ? Infinity : nx - n.time - STRIKE); // stop at the next chord n.duration = Math.min(step * .95, R.maxDur || step); log.rolled++;
        for (let t = step, i = 1; t < total - step * .25; t += step, i++) add.push(Object.assign({}, n, { time: n.time + t, duration: Math.min(step * .95, R.maxDur || step), vel: (n.vel == null ? .6 : n.vel) * (i % 2 ? .62 : .75), roll: true }));
      }
      out = out.concat(add).sort((a, b) => a.time - b.time);
    }
    if (R.maxDur) out.forEach(n => { if (n.duration > R.maxDur) { n.duration = R.maxDur; log.trimmed++; } });
    return { notes: out.concat(pass).sort((a, b) => a.time - b.time), log };
  }

  function rulesFor(timbre) {
    const i = GA_INSTRUMENTS[timbre];
    if (i) return i.rules;
    return (typeof window !== 'undefined' && window.GA_STRICT_VOICING) ? GA_LEGACY_RULES[timbre] || null : null;
  }
  // Page hook: called on every generated voice (genTrk / regenVoice). Keeps the log on the voice for inspection.
  function applyVoicing(notes, v, spb) {
    const R = v && rulesFor(v.timbre);
    if (!R || (typeof window !== 'undefined' && window.GA_VOICING_OFF)) return notes;
    const r = enforceVoicing(notes, R, { spb });
    v._voicing = r.log;
    return r.notes;
  }

  // ---------- 3. Tone.js adapters (web-only) ----------
  // Each returns the PolySynth-shaped object the page expects: volume, triggerAttackRelease, releaseAll, set, dispose.
  // No AudioWorklet anywhere (Tone's BitCrusher is one): everything must also render inside Tone.Offline.
  function wrap(vol, nodes, play, stop) {
    return { volume: vol.volume, triggerAttackRelease: play, releaseAll: stop || (() => {}), set: () => {}, dispose() { nodes.forEach(n => { try { n.dispose(); } catch (_) {} }); } };
  }
  function crusher(levels) { // amplitude quantiser: the "bit" half of a bitcrusher, worklet-free
    return new Tone.WaveShaper(x => Math.round(x * levels) / levels, 4096);
  }
  function poly(ps, vol, nodes, minDur) {
    ps.maxPolyphony = 32;
    return wrap(vol, nodes, (n, d, t, v) => ps.triggerAttackRelease(n, Math.max(d, minDur || 0), t, v), now => ps.releaseAll(now));
  }
  function mono(ms, vol, nodes) {
    return wrap(vol, nodes, (n, d, t, v) => ms.triggerAttackRelease(n, d, t, v), now => { try { ms.triggerRelease(now); } catch (_) {} });
  }
  const GA_BUILDERS = {
    'Robo Bell'(v, dest) {
      const vol = new Tone.Volume(0).connect(dest);
      const ps = new Tone.PolySynth(Tone.FMSynth, { harmonicity: 1.414, modulationIndex: 9, oscillator: { type: 'sine' }, modulation: { type: 'sine' },
        envelope: { attack: .002, decay: 1.4, sustain: 0, release: 1 }, modulationEnvelope: { attack: .002, decay: .5, sustain: .05, release: .6 } });
      const hp = new Tone.Filter(180, 'highpass'); ps.chain(hp, vol);
      return poly(ps, vol, [ps, hp, vol], .4);
    },
    'Vocoder Pad'(v, dest) {
      const vol = new Tone.Volume(0).connect(dest);
      const ps = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'fatsawtooth', count: 3, spread: 22 }, envelope: { attack: .35, decay: .4, sustain: .85, release: 1.4 } });
      const sum = new Tone.Gain(1).connect(vol), nodes = [ps, sum, vol];
      // three formant bands; the first two drift between "aah" (700/1220) and "ooh" (300/870) on a slow LFO
      [[700, 300, 6, 1], [1220, 870, 7, .7], [2600, 2600, 8, .35]].forEach(([fa, fo, q, g], i) => {
        const bp = new Tone.Filter({ type: 'bandpass', frequency: fa, Q: q }), gn = new Tone.Gain(g * 2.2);
        ps.connect(bp); bp.chain(gn, sum); nodes.push(bp, gn);
        if (fa !== fo) { const l = new Tone.LFO({ frequency: .11 + i * .03, min: fo, max: fa }).start(0); l.connect(bp.frequency); nodes.push(l); }
      });
      const dry = new Tone.Gain(.12); ps.chain(dry, sum); nodes.push(dry);
      return poly(ps, vol, nodes);
    },
    'Bitcrush Bass'(v, dest) {
      const vol = new Tone.Volume(0).connect(dest);
      const ms = new Tone.MonoSynth({ oscillator: { type: 'pulse', width: .3 }, filter: { type: 'lowpass', Q: 2, rolloff: -24 },
        envelope: { attack: .003, decay: .2, sustain: .6, release: .08 }, filterEnvelope: { attack: .002, decay: .18, sustain: .3, release: .1, baseFrequency: 140, octaves: 3.2 } });
      const cr = crusher(4), lp = new Tone.Filter(5000, 'lowpass'); ms.chain(cr, lp, vol);
      return mono(ms, vol, [ms, cr, lp, vol]);
    },
    'Servo Lead'(v, dest) {
      const vol = new Tone.Volume(0).connect(dest);
      const ms = new Tone.MonoSynth({ portamento: .035, oscillator: { type: 'square' }, filter: { type: 'lowpass', Q: 1, rolloff: -12 },
        envelope: { attack: .005, decay: .15, sustain: .7, release: .12 }, filterEnvelope: { attack: .005, decay: .25, sustain: .5, release: .2, baseFrequency: 900, octaves: 2.2 } });
      const cr = crusher(10), lp = new Tone.Filter(6500, 'lowpass'); ms.chain(cr, lp, vol);
      return mono(ms, vol, [ms, cr, lp, vol]);
    },
    'Soft Marimba'(v, dest) {
      const vol = new Tone.Volume(0).connect(dest);
      const ps = new Tone.PolySynth(Tone.FMSynth, { harmonicity: 4, modulationIndex: 2.2, oscillator: { type: 'sine' }, modulation: { type: 'sine' },
        envelope: { attack: .003, decay: .75, sustain: 0, release: .4 }, modulationEnvelope: { attack: .002, decay: .07, sustain: 0, release: .05 } });
      const lp = new Tone.Filter(3500, 'lowpass'); ps.chain(lp, vol);
      return poly(ps, vol, [ps, lp, vol], .3);
    },
    'Glass Pad'(v, dest) {
      const vol = new Tone.Volume(0).connect(dest);
      // partials 1, 3, 5, 8: hollow-bright, like a rubbed glass rim
      const ps = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'custom', partials: [1, 0, .32, 0, .18, 0, 0, .1] }, envelope: { attack: .8, decay: .5, sustain: .8, release: 2.5 } });
      const ch = new Tone.Chorus({ frequency: 0.6, delayTime: 4, depth: .7, wet: .6 }).start();
      const af = new Tone.AutoFilter({ frequency: .07, baseFrequency: 700, octaves: 2.6, wet: 1 }).start(0);
      af.filter.type = 'lowpass';
      ps.chain(ch, af, vol);
      return poly(ps, vol, [ps, ch, af, vol]);
    },
    'Bubble Pluck'(v, dest) {
      const vol = new Tone.Volume(0).connect(dest);
      const hp = new Tone.Filter(250, 'highpass').connect(vol), nodes = [hp, vol];
      const pool = Array.from({ length: 8 }, () => { const s = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: .008, decay: .16, sustain: 0, release: .08 } }).connect(hp); nodes.push(s); return s; });
      let k = 0;
      return wrap(vol, nodes, (note, dur, time, vel) => {
        const s = pool[k++ % pool.length], f = Tone.Frequency(note).toFrequency();
        s.triggerAttackRelease(note, Math.min(dur, .2), time, vel);
        // the bubble: swoop up from a 5th below, then keep rising a little as it pops
        s.frequency.setValueAtTime(f * .62, time);
        s.frequency.exponentialRampToValueAtTime(f, time + .035);
        s.frequency.exponentialRampToValueAtTime(f * 1.07, time + .035 + .2);
      }, now => pool.forEach(s => { try { s.triggerRelease(now); } catch (_) {} }));
    },
    'Deep Current'(v, dest) {
      const vol = new Tone.Volume(0).connect(dest);
      const ms = new Tone.MonoSynth({ portamento: .02, oscillator: { type: 'triangle' }, filter: { type: 'lowpass', Q: 3, rolloff: -24 },
        envelope: { attack: .06, decay: .6, sustain: .8, release: .5 }, filterEnvelope: { attack: .08, decay: .8, sustain: .4, release: .5, baseFrequency: 110, octaves: 2 } });
      const af = new Tone.AutoFilter({ frequency: .13, baseFrequency: 140, octaves: 2.2, wet: .7 }).start(0);
      af.filter.type = 'lowpass'; af.filter.Q.value = 2;
      ms.chain(af, vol);
      return mono(ms, vol, [ms, af, vol]);
    }
  };
  function buildCustomInstrument(v, tx, dest) {
    const b = GA_BUILDERS[v.timbre];
    return b ? b(v, dest) : null;
  }

  // ---------- exports ----------
  const GA_TX = {}, GA_GM = {};
  Object.entries(GA_INSTRUMENTS).forEach(([k, i]) => { GA_TX[k] = Object.assign({ custom: true, theme: i.theme }, i.tx); GA_GM[k] = i.gm; });
  const api = { GA_INSTRUMENTS, GA_LEGACY_RULES, GA_TX, GA_GM, enforceVoicing, rulesFor, applyVoicing, buildCustomInstrument, GA_BUILDERS };
  if (typeof window !== 'undefined') Object.assign(window, api);
  if (typeof module !== 'undefined') module.exports = api;
})();
