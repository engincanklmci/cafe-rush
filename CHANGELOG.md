# Changelog

All notable changes to this project are documented in this file.
Sections follow Conventional Commit types; versions follow SemVer.

## v1.3.1 — 2026-12-11

### Added

* <kbd>Esc</kbd> is a real back button: it closes the leaderboard, steps out of the how-to card, and toggles the pause — the same step the visible button on that panel takes. Android ships this key from the system bar, so the phone build inherits a working back stack instead of dropping the player out of a live shift
* <kbd>Esc</kbd> deliberately does nothing on the menu and on the shift report, which is the signal the APK wrapper reads to let the OS close the app

### Fixed

* the README has advertised <kbd>?</kbd> as the how-to-play key since the first release; nothing handled it. It opens the card now, and <kbd>Esc</kbd> walks back to wherever it was opened from

### Verified

* `node tools/shots-cafe.cjs` — five viewports × the whole back stack: `{"scores":"menu","qmark":"menu","play":"pause","paused":"play","help":"play","over":"over"}`, `HATALAR: yok`

## v1.3.0 — 2026-12-11

Changes since `v1.2.0`.

### Added

* hall of fame: every run is stored with its score, shift, best combo, play time and date, and the board renders the top ten with a record strip underneath
* a named rank ladder (New Hire · Barista · Head Barista · Shift Lead · Co-Owner · Legend) driven by your best score, shown on the menu, the shift report and the board, with the exact gap to the next rank
* a promotion line on the shift report when a run crosses a rank boundary
* the board states plainly that it lives in this browser and that nothing is uploaded — there is no server, so no invented global ranking

### Fixed

* `sfx.wave`, `sfx.over`, `sfx.coin` and `sfx.buy` scheduled their notes with `setTimeout`, so a throttled timer queue (a backgrounded phone, a busy frame) dropped the arpeggio entirely and the timing drifted against the audio clock. The generators now take a delay and schedule on `AudioContext.currentTime`
* `gameOver()` deferred its card by 700 ms with no cancellation, so the stale timer could repaint over whatever screen the player reached in that window — including the leaderboard. Every card render now cancels it
* the QA harness asserted a total voice count that depended on whether the sequencer ticked inside a fixed sleep; it now counts node creation per cue, which is deterministic

### Verification

`node tools/shots-cafe.cjs` on all five viewports: board renders with 6 columns and 3 stored runs, rank reads HEAD BARISTA, promotion fires, nothing scrolls, `cues {"click":4,"serve":4,"coin":4,"bad":2,"leave":1,"wave":16,"buy":6,"over":4,"tier":6,"steam":1}`, `muted voices created: 0`, `HATALAR: yok` — stable across three consecutive full runs.

[Full changes](https://github.com/engincanklmci/cafe-rush/compare/v1.2.0...v1.3.0)

## v1.2.0 — 2026-12-11

Changes since `v1.1.3`.

### Added

* portrait is a real room now, not a letterbox: held upright the game rebuilds itself in a 900x1280 design space with the counter low and the drink chips thumb-sized (10d9c86)
* five flawless-streak milestones at 5 / 10 / 18 / 28 / 40 — each rung adds a voice to the cue, widens the flash and holds the counter glow longer
* the HUD carries the milestone name in a chip that pops the moment the combo crosses the threshold
* golden regulars are lit by the same lamps as the room (a warm pool plus sparkles) and wear a 3x badge, instead of a selection rectangle
* `tools/shots-cafe.cjs` asserts tap-target size, audio-clock state and the Turkish label swap, and regenerates every screenshot in the README with `DOCS=1`

### Fixed

* a suspended `AudioContext` parked every cue scheduled before the first gesture on one frozen sample, so the soundtrack arrived as a single burst; cues are dropped until a real input unlocks the clock, and the pad starts on that same gesture
* customers spawned 90 units below the counter line, so the second half of every walk-in was painted over the drink chips — the customer layer is clipped at the counter front
* the HUD stayed English during a Turkish run and the milestone names had no Turkish at all
* the score chip was labelled "Rush", which reads as a mistake beside the RUSH HOUR milestone; it is "Score" now
* the wall wordmark no longer competes with the order bubbles — it ducks to 40% while a shift is live

### Verification

`node tools/shots-cafe.cjs` across 390x844, 844x390, 360x640, 1024x768 and 1440x900 with touch emulation: no horizontal overflow, nothing scrolled off the page, 44px floor on every touch target, milestone reached only through the real serve path, audio context running with zero voices created while muted.

[Full changes](https://github.com/engincanklmci/cafe-rush/compare/v1.1.3...v1.2.0)

## v1.1.3 — 2026-12-10

Changes since `v1.1.2`.

### Documentation

* the title screen sells a one-button game, not a 60-second one — shifts are counted in customers, and the first four measured 16.5s / 17.9s / 19.2s / 18.5s (c9b41df)

[Full changes](https://github.com/engincanklmci/cafe-rush/compare/v1.1.2...v1.1.3)

## v1.1.2 — 2026-12-10

Changes since `v1.1.1`.

### Added

* studio identity on the title screen (Upstate Interactive wordmark, solo-developer note, credits line)
* `meta[name=author]` set to the studio

[Full changes](https://github.com/engincanklmci/cafe-rush/compare/v1.1.1...v1.1.2)

## v1.1.1 — 2026-12-10

Changes since `v1.1.0`.

### Documentation

* a wrong tap breaks the combo, it does not cost a life (214a5a6)

[Full changes](https://github.com/engincanklmci/cafe-rush/compare/v1.1.0...v1.1.1)

## v1.1.0 — 2026-12-10

Changes since `v1.0.0`.

### Documentation

* badge the quality workflow that audits this repo (f961918)
* link readmefit and shiplog from related work (6f6ef67)
* pasteable quick start, saved-data section, tighter intro (readmefit 81 to 100) (68815fc)

### CI

* audit this repo with its own tooling (6f6746f)

### Other

* Paint the room, vary the cast, and let the shop breathe (95f24fe)
* Link the bilingual portfolio from related work (5cc2241)

[Full changes](https://github.com/engincanklmci/cafe-rush/compare/v1.0.0...v1.1.0)
