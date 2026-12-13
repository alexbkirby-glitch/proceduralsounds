# Changes by Claude (2026-12-02 to 12-04)

The generator's own UI and engine are unchanged. Two additions:

## natmel.js (loaded at the end of index.html)
Use from the browser console after pressing Generate:
- `setProg([0,3,6,0, ...])`: set every bar's chord (scale degrees, 0 = I, 3 = IV, 6 = VII; the list repeats to fill
  the track), then regenerate the bass. The stock engine changes chord once per section from 8 presets.
- `natBest(24, seedV)`: write 24 phrase-planned melodies over the current chords, keep the most singable, regenerate the
  harmony around it. Deterministic for a seed.

What the melody writer does: 4-bar question/answer phrases (A B A' B C B over 24 bars), a target note planned for
each phrase (home for answers, the last chord's 3rd/5th for questions) with a stepwise approach, rhythm from musical
one-bar cells (3/4 and 4/4), mostly stepwise motion with leaps answered by a step back, chord tones on strong beats,
syncopation and anticipations, escape tones, leading tones (raised 7th into home), dynamics that follow the contour,
+-6 ms human timing. Knobs inside: syncP (syncopated cells), sync (anticipations), escape-tone and leading-tone rates.

Ideas if you build it into the UI: a "Phrased melody" pattern type for the melody voice, a "Custom progression" field
(per-bar degrees) next to the progression dropdown, and a field in the style JSON for it (the styles I made carry
"x_progression", which import ignores today).

## claude-tools/ (not part of the site)
How the 85 tracks were rendered without clicking: headless Chrome (Playwright) drives the page's own functions.
- render.py <site_dir> <out_dir> <style.json>...: validateStyle -> applyStyle -> Generate -> (setProg) -> natBest ->
  auto-mix (env BAL=1: measure each voice alone, set volumes to target offsets) -> renderTrackOffline -> foldLoop ->
  WAV + note data + MIDI. Env NAT=1 for the melody writer, STEMS=1 to report per-voice levels.
  Needs `npm install` (tone@14.7.77, jszip) and local copies of Tone.js/jszip.min.js next to index.html, because the
  sandbox can't reach the CDNs; your site keeps the CDN links.
- finish.py: loudness-match loops to -20 dBFS RMS with a loop-safe limiter, check seams, write WAV/MP3/Ogg.
- batch.sh: run render.py over a list of styles (for parallel workers). phrase_ends.py: check phrase landings.
- catalog.py: the band palettes + titles that generated the 56 extra Unsubscribed tracks.

# Changes by Claude (2026-12-09 to 12-12)

## hook.js + two new pattern types (in the UI and in style JSON)
- Melody pattern **Hook** (`patternType:"hook"`): motif-first melody writer. A one-bar motif (rhythm cell + step shape) is
  played, sequenced onto the next chord, restated and cadenced; later phrases develop it (invert, fragment, new rhythm).
  Strictly diatonic, strong beats on the real chord's tones, answer phrases end on the tonic. Deterministic per seed.
  Blind A/B with Alex: beat natmel 5 of 6 pairs (folk, house, space rock, NWOBHM, thrash; lost one early NWOBHM pair
  for repetition, fixed by motif development).
- Harmony pattern **Power Chords** (`patternType:"power"`): block rhythm, root + 5th only. Slightly preferred over triads on
  distorted thrash.
- Console: `hookApply(seedV)` rewrites just the melody (refits harmony).

## Findings worth knowing (natmel.js, not changed here)
- natmel's chordAt passes a scale trimmed to start a 4th below the tonic into chordMidis, so its melody aims at the chord
  a 5th above the real one. Fixed copy lives in the project files (renders/natmel-v2), not in this zip, because the
  "buggy" version wrote the much-liked NWOBHM track.
- natScore ("singability") did not predict Alex's picks in a direct blind test (1/4); neither did 17 other melody metrics.

# Changes by Claude (2026-12-13)

## timbres.js: Robot and Aquarium instrument packs with enforced voicing rules
- 8 new timbres, grouped in the timbre menu: Robot pack (Robo Bell, Vocoder Pad, Bitcrush Bass, Servo Lead) and
  Aquarium pack (Soft Marimba, Glass Pad, Bubble Pluck, Deep Current). All Tone.js, no AudioWorklet, so they render offline.
- Each instrument declares voicing rules as data (range, mono, max notes, min spacing, banned intervals, low-interval
  limit, max length, mallet rolls, legato). `enforceVoicing(notes, rules)` is a pure function applied to every generated
  voice in genTrk/regenVoice, so every pattern stays legal for the sound. Same shape ports to GDScript.
- Built-in timbres are untouched: all 12 old presets generate bit-identical notes (checked headless).
  `window.GA_STRICT_VOICING = true` turns on a power-chord rule for Distorted Guitar; `window.GA_VOICING_OFF = true` disables rules.
- 4 new presets: Robot Assembly Line, Robot Core Chamber, Aquarium Kelp Garden, Aquarium Reef Current.
- `node tests/voicing.test.js`: fuzzes every rule set with 300 random voices each.
- Manual piano-roll edits are not re-checked against the rules (your edit wins).

## Longer songs: duration slider + form.js
- The Length dropdown (4/8/16/24) is now a slider in seconds (up to 10 min) that snaps to whole bars, so exports still
  loop seamlessly. Label shows time and bars. Bars stay fixed when tempo/time signature change (capped at 10 min).
- form.js (pure): phrase plan for any length, chord rate and arrangement for long songs (see SKILL.md). hook.js uses it
  for non-legacy lengths and handles a short final phrase (cadence on its last bar). Style JSON accepts length 4-256.
- 4/8/16/24-bar songs are bit-identical to before (all presets, and hook melodies at each legacy length, checked).
