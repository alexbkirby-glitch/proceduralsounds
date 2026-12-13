---
name: generaite-band-style
description: Turn "make it sound like <band/genre>" into a valid GenerAite music-generator style JSON the app can import. Use when the user names a band, artist, era or genre for a game track.
---

# GenerAite band-style recipes (engine v2: guitars, swing, loops)

The music generator (index.html, Tone.js) can't copy songs, and you must not try. It *can* be steered toward a
band's **style signature**: tempo, mode, harmony, timbres, rhythmic feel, density. Translate a style into the
app's knobs and output one JSON block the user pastes into **Presets -> Band styles -> Import**.

## Workflow
1. **Name the signature** in 3-5 phrases (tempo range, tonality, rhythm feel, texture, signature sounds). Style-level
   knowledge only. No melodies, riffs, lyrics, or chord-for-chord transcriptions of real songs.
2. **Start from the nearest recipe** in `styles.json` (16 built in) and adjust; don't start cold.
3. **Be honest about gaps** (see "Engine limits"). Say what you approximated.
4. **Output**: one fenced ```json block, 3-5 lines of rationale, and an approximations list. No comments inside the JSON.
5. Offer 1-2 variants ("darker", "faster", "no drums") instead of interrogating. Ask only if the band/era is ambiguous.

## Format
```json
{"format":"generaite-music-style","version":1,"name":"...","tag":"...","notes":"one line, say it's a style approximation",
 "seed":"0x3A7F2C1B",
 "global":{"root":"E","mode":"Phrygian","chordProg":"Phrygian Cadence","tempo":120,"ts":"4/4","length":16,"voices":4,"sections":4,
           "suspRate":0.1,"voiceLead":0.7,"chordPlaning":0,"pedalStr":0},
 "voices":[{"role":"melody","timbre":"Electric Guitar","register":"Mid","patternType":"motivic","brightness":0.5,"warmth":0.7,
            "attack":0.3,"motion":0.5,"darkness":0.5,"nonHarm":0.1,"tension":0.4,"motifStr":0.7,"swing":0,"vol":0}]}
```
`seed` optional (omit to keep the app's seed). `voices` fill slots 1-4 in order; `global.voices` = how many play.
Unspecified voice knobs fall back to that role's defaults.

## Valid values (anything else is dropped with a warning)
- **root**: C C# D D# E F F# G G# A A# B
- **mode**: Natural Minor, Major, Dorian, Phrygian, Lydian, Mixolydian, Harmonic Minor, Blues, Pentatonic Minor
- **chordProg**: Aeolian Loop, Classic Minor, Dark Descending, Plagal, Phrygian Cadence, Circle of 5ths, Deceptive, Dorian Vamp
- **ts**: 4/4, 3/4, 6/8, 5/4 | **length** (bars): any whole number 4-256 | **tempo** 40-220 | **sections** 2-6 | **voices** 1-4
- **role**: melody, bass, harmony, drums (drums are always "Drum Kit")
- **timbre**: Dark Strings, Warm Brass, Ethereal Pad, Bell Choir, Plucked, Synth Lead, Hollow Winds, Choir, Xylophone,
  Vibraphone, Timpani, **Acoustic Guitar, Electric Guitar, Distorted Guitar**,
  Robot pack: **Robo Bell, Vocoder Pad, Bitcrush Bass, Servo Lead**; Aquarium pack: **Soft Marimba, Glass Pad, Bubble Pluck, Deep Current**
- **register**: Low, Mid, High
- **patternType** per role: melody legato|motivic|syncopated|hook; bass straight|alberti|walking|static;
  harmony sustained|block|arpeggiated|fillgaps|power; drums standard|half-time|latin
  - melody `hook` = motif-first tune (1-bar hook, sequenced, restated, cadence; form A A' B A'); strictly in key. It beat
    the other melody patterns in blind tests: prefer it for anything that should sound like a tune (folk, pop, house, rock, chip).
    motifStr/motion/nonHarm don't apply to it; swing does.
  - harmony `power` = root + 5th block chords. Use it with Distorted Guitar: distortion on 3rds sounds muddy and out of key.
- **vol**: dB per voice, -24..+6

## What every knob does now (all are live)
**Global**
| Knob | 0 | 1 |
|---|---|---|
| suspRate | plain triads | frequent sus2/sus4 colour |
| voiceLead | wide, many-octave chord stacks | tight ~1-octave voicings (cleaner, less mud; use ~1 for power chords) |
| chordPlaning | follows the progression | some bars shift the chord up/down 1-2 scale steps (parallel, Debussy-ish) |
| pedalStr | bass follows chords | share of 4-bar phrases where the bass holds the tonic under moving chords (drone/pedal point) |

**Per voice**
| Knob | Effect |
|---|---|
| brightness | filter cutoff (muted -> brilliant) |
| warmth | EQ tilt: 0 = thin/airy, 0.7 = neutral, 1 = fat low end/soft top |
| attack | 0 snappy/staccato -> 1 slow swell (longer release too) |
| motion | note density |
| darkness | tendency to step downward (melody) |
| nonHarm | passing/chromatic notes (melody) |
| tension | melody: wider leaps + occasional 7ths; harmony: adds 7ths; bass: last note of a bar leans a step off toward the next root |
| motifStr | melody only: 0 = free; high = the first bar of each 4-bar phrase is replayed as a sequence on the following chords |
| swing | delays off-beat 8ths. 0.35 = light, 0.6 = shuffle, 1 = full triplet. Works on every voice incl. drums; set it on ALL voices or the feel splits |
| kickExtra / hihatDensity | drums only |

## Timbre notes
- **Acoustic Guitar**: FM-pluck, bright transient, fades; good as arpeggiated/walking/motivic, strummed chords via harmony `block`.
- **Electric Guitar**: saw + light drive; works for leads (legato/motivic) and comping.
- **Distorted Guitar**: heavy drive + cab filter. Use harmony `block` + `voiceLead` 0.9-1 for power chords; lead lines at register Mid/High.
- All three are synthesised approximations, not samples. Don't promise "sounds exactly like a Strat".
- Synth Lead/Warm Brass remain the best "buzzy lead" stand-ins; Timpani suits cinematic/western.

## Themed packs + voicing rules (timbres.js)
Each pack instrument carries voicing rules that the engine enforces on whatever pattern you pick (so you can't write an
illegal chord for it): out-of-range notes move by octaves, clashing chord notes are dropped, mono instruments play one note.
| Timbre | Roles | Sound | Rules enforced |
|---|---|---|---|
| Robo Bell | melody, harmony | inharmonic FM bell, clangy | C4-C7, max 3 notes, no 2nds/7ths, notes >= 3 st apart, <= 1.6 s |
| Vocoder Pad | harmony, melody | saws through moving vowel formants | C3-C6, max 4, no semitone rubs, below G3 only 5ths+ apart |
| Bitcrush Bass | bass | 3-bit crushed pulse | mono (lowest note), E1-E3 |
| Servo Lead | melody | square lead with servo glide, no vibrato | mono (top note), C4-E6 |
| Soft Marimba | melody, harmony | soft-mallet FM marimba | A2-C7, max 4, below E3 only 5ths+ apart, <= 0.9 s, long chords become 8th-note rolls |
| Glass Pad | harmony, melody | glassy partials + chorus + slow filter sweep | G3-G6, max 4, no m2/M7, notes >= 3 st apart, below C4 only 5ths+ apart |
| Bubble Pluck | harmony (arpeggiated), melody | sine that swoops up into pitch | G4-E7, max 2, >= 4th apart, <= 0.25 s |
| Deep Current | bass | triangle sub with tidal filter | mono, E1-D3, repeats merge into held notes, legato |
Patterns that suit them: Bubble Pluck `arpeggiated`; Robo Bell `arpeggiated`/`hook`; Glass/Vocoder Pad `sustained`;
Deep Current `static`/`walking` (straight 8ths merge into drones); Bitcrush Bass `straight`/`alberti`.
Ready recipes: Robot Assembly Line, Robot Core Chamber, Aquarium Kelp Garden, Aquarium Reef Current (in styles.json).
Glass Pad is loud: keep it 6+ dB under the melody. Built-in timbres have no enforced rules (set `window.GA_STRICT_VOICING`
to make Distorted Guitar chords root+5th only); `window.GA_VOICING_OFF` disables all rules for A/B listening.

## Engine limits (say these out loud when relevant)
- No vocals, no samples, no real guitar techniques (bends, slides, palm mutes, tapping).
- Kick only on beats 1 and 3 (+ `kickExtra` ghosts); fixed 8-drum-part kit; half-time/latin patterns only.
- 8th-note grid (no 16th rolls); max 4 voices, one chord per bar.
- Length 4-256 bars (UI slider is in seconds, max 10 min, snapped to whole bars). Seconds = bars x beats x 60 / tempo.
  4/8/16/24 bars generate exactly as before. Other lengths use form.js: hook melodies follow 16-bar units
  Theme (A A' B A') / Bridge (C C' A' A') / Development (B B' A A') / Reprise, and always end on the tonic.
  Past 24 bars the chords cycle at the 16-bar rate, bridges open with a 4-bar drums-out breakdown, the development
  has a melody-rest phrase, and a crash marks each unit. For 1-3 min game loops, 32-64 bars is the sweet spot.
- Chord changes follow the chosen `chordProg` per section, not a custom progression.

## Style -> lever cheat sheet
| Feel | Levers |
|---|---|
| Doom / heavy | tempo 55-75, Blues/Natural Minor, Distorted Guitar lead + `block` harmony, voiceLead 1, pedalStr .5, drums half-time, hihatDensity low |
| Thrash / fast metal | tempo 150-190, Phrygian/Harmonic Minor, motion .8+, tension .7+, Distorted Guitar, pedalStr .6 (chugging on tonic), kickExtra .5 |
| Classic metal / NWOBHM | tempo 130-150, Electric Guitar lead (motifStr .9), Distorted block chords, walking bass |
| Blues / shuffle / jazz-ish | Blues or Dorian, swing .6-.9 on EVERY voice, walking bass, Electric Guitar, tempo 90-130 |
| Folk / singer-songwriter | Major/Mixolydian, Acoustic Guitar x2-3, arpeggiated harmony, swing .1-.25, soft half-time drums, tempo 80-110 |
| Dance / house | tempo 118-130, Dorian, drums standard, hihatDensity 1, bass walking/plucked, motivic melody motifStr high, swing 0-.2 |
| Post-rock / slow build | tempo 70-95, length 24, sections 6, Electric Guitar arpeggios, motifStr .9, pedalStr .5, drums half-time |
| Ambient / dread | tempo 45-70, length 24, suspRate .3+, pedalStr .7+, Hollow Winds/Pads, attack .8+, no drums, tension .6 on melody |
| Cold / mechanical | nonHarm 0, suspRate 0, mallet/bell timbres, Circle of 5ths, swing 0, tension 0 |
| Epic / cinematic | Timpani/Warm Brass/Choir, Plagal or Classic Minor, sections 5-6, tempo 80-110 |
| Western / spaghetti | Phrygian, Electric Guitar legato, Timpani bass, pedalStr .7, slow half-time |
| Latin / tropical | drums latin, Mixolydian/Major, Acoustic Guitar/Plucked/Xylophone, swing .15, tempo 95-120 |

## Levels (pops were a gain-staging bug; the engine now limits at -1 dBFS)
Pads and distorted guitars are the loudest things in the mix. Keep harmony `vol` 2-6 dB under melody; bass 0..+1;
melody -2..0. Don't set every voice above 0 dB. Guitars are already level-matched to the synth timbres.

## Exporting for games (tell the user)
Export has a **Seamless loop** checkbox (on by default): the WAV is exactly `length` bars long and the reverb/release tail is
folded onto the start, so it loops with no gap or click. Stems export loops the same way. Untick it for a one-shot with a natural
tail. MIDI has instruments assigned and drums on channel 10. Filenames include `-loop`, mode, tempo and seed.

## Sanity checks before sending
- `voices` count equals the number of entries (drop the drums entry for no-drum styles).
- Every role is one of the four; each patternType belongs to its role's list; drums have no timbre choice.
- Swing is set on all voices, or none.
- Duration 30-120 s; warn if outside.
- `notes` says it's a *style approximation*, not a recreation of any song.
- JSON parses (no trailing commas, no comments).
