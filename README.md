# ☕ Cafe Rush

**A one-button cozy arcade game in one HTML file — no dependencies, no build, no network.**

[![Play now](https://img.shields.io/badge/play-live%20demo-e8b04b?style=flat-square)](https://engincanklmci.github.io/cafe-rush/)
![Dependencies](https://img.shields.io/badge/dependencies-0-7fb069?style=flat-square)
![License MIT](https://img.shields.io/badge/license-MIT-4a6b8a?style=flat-square)
![Language EN·TR](https://img.shields.io/badge/language-EN%20%C2%B7%20TR-f27d9f?style=flat-square)
![quality workflow](https://github.com/engincanklmci/cafe-rush/actions/workflows/quality.yml/badge.svg)

Customers queue at the counter. Tap the matching item before their patience ring
runs out. Correct serves build a combo; a wrong tap only breaks the streak. A walk-out writes a line on
the house tab, and every third line peels a stamp off the wall. Coins buy upgrades that change the run.

![Cafe Rush gameplay](docs/play.png)

> **Türkçe:** Tek dosyalık, bağımlılıksız bir arcade oyunu. Müşteriler siparişleriyle tezgâhın önüne gelir,
> sabırları bitmeden doğru ürüne dokunursun. Vardiya arasında coinlerle geliştirmeye yatırım yaparsın.
> Oyunun tamamı (sesler dahil) tek `index.html` içinde, çevrimdışı çalışır. Arayüzde **EN / TR** düğmesi var.

---

## ▶ Quick start

There is no `npm install`, no bundler and no framework. The file is the product. Play it in
a browser at <https://engincanklmci.github.io/cafe-rush/>, or run it off your own disk:

```bash
curl -O https://raw.githubusercontent.com/engincanklmci/cafe-rush/main/index.html
open index.html
```

Clone the repo instead if you want the screenshots and the MIT licence next to it:

```bash
git clone https://github.com/engincanklmci/cafe-rush.git
cd cafe-rush
python3 -m http.server 8000
```

Then open <http://127.0.0.1:8000>. Double-clicking `index.html` works just as well — the game
never makes a network request.

## 🎮 How it plays

- **5 slots, 5 items.** Espresso, tea, croissant and cake from shift one; matcha joins on shift three.
- **The first minute is an invitation, not a test.** Spawn gaps run 30% looser for the first 32 seconds and
  rush customers stay rare. A flawless bot run spends **33s** on shift one, then **24–31s** on each shift
  after — pressure climbs through queue density and timing, never through punishment.
- **Shifts are counted in customers, not seconds.** A shift ends after `8 + shift` serves, so a fast,
  clean player races through it and a careful one gets more room — the queue decides the pace.
- **Patience is a ring.** Each order bubble carries a countdown that turns green → amber → red.
- **Three customer types.** Normal, **golden** (3× tip) and **rush** (1.8× pay, much less patience).
- **The house tab, not a life meter.** A walk-out writes a line on the tab; every **third** line peels one
  of **three stamps** off the wall, and three peeled stamps end the night — nine walk-outs to die instead of
  three. The stamp about to peel visibly dims as the tab fills. Wrong taps never touch the tab.
- **Clean play pays you back.** Crossing a streak rung wipes the tab's stray lines; hitting **18 or 28 in a
  row** returns a peeled stamp (up to twice per run). The comeback is the point.
- **Combo multiplier.** Consecutive correct serves raise it; a wrong tap resets it to x1.
- **Ranks to climb.** Your best score names you — New Hire through Legend — and the gap to the next rank is
  printed on the board, so there is always one specific number to beat.
- **Five flawless-streak milestones.** At **5 / 10 / 18 / 28 / 40** in a row the run is named — *Steady Hand*,
  *In the Zone*, *Rush Hour*, *No Spill*, *Gold Barista* — and each rung is louder and warmer than the last:
  a new voice in the cue, a wider screen flash, a longer hold on the counter glow. The chip in the HUD carries
  the name so a bystander can see how deep the streak is.
- **Two ways to run.** The classic shift climb with a shop between shifts, or **Marathon** — no breaks, no
  shop, shifts stacking forever, its own separate score board.
- **Six upgrades, drawn three at a time.** Comfy Queue, Charm School, Regulars, Auto-Barista, Extra Shift,
  Deep Breath. Levels change the cost curve, so no two runs shop the same way.
- **Slow-mo as an escape valve.** Buy *Deep Breath*, press <kbd>Space</kbd>, get three seconds of calm.

### Controls

| Input | Action |
| --- | --- |
| <kbd>1</kbd>–<kbd>5</kbd> / tap | Serve that item |
| <kbd>Esc</kbd> / ⬅ | Step back out of a panel; pauses the shift |
| <kbd>P</kbd> / ⏸ | Pause |
| <kbd>M</kbd> / 🔊 | Mute the synthesised soundtrack |
| <kbd>Space</kbd> | Slow-mo (needs the *Deep Breath* upgrade) |
| <kbd>L</kbd> / EN | Switch English ⇄ Türkçe |
| <kbd>?</kbd> | How-to-play card |

## 🖼 Screens

| Menu (EN) | Menu (TR) | Between shifts |
| --- | --- | --- |
| ![Menu](docs/menu-en.png) | ![Menü](docs/menu-tr.png) | ![Shop](docs/shop.png) |

| Hall of fame | Shift report |
| --- | --- |
| ![Scores](docs/board.png) | ![Game over](docs/gameover.png) |

### Ranks and the hall of fame

Every finished run is written to `localStorage` with its score, the shift you reached, your best combo,
how long you actually played and the date. The board has three tabs — **Runs** (top ten per mode),
**Records** (six tiles: best score, longest streak, best shift, lifetime served, longest run, total runs)
and **Ranks** (a ladder showing exactly what you already hold and the one rank still out of reach).
Classic and Marathon keep separate boards, switchable with the chips up top. Your best score decides
your rank:

| Score from | Rank | Türkçe |
| --- | --- | --- |
| 0 | New Hire | Çırak |
| 500 | Barista | Barista |
| 1 200 | Head Barista | Baş Barista |
| 2 200 | Shift Lead | Vardiya Amiri |
| 3 500 | Co-Owner | Ortak |
| 5 200 | Legend | Efsane |

Every rung is reachable: the scripted QA bot — one that only ever serves the most impatient customer —
scores **9,164** in five flawless minutes (shift 11), so Legend is a genuine ceiling rather than a poster.
Spawn timing is randomised, so treat that figure as ±5% run to run rather than a fixed constant.

The board is honest about its scope: it is **this device**, and the screen says so under the table. There is
no server, so there is no global ranking — no fake "#1 in the world" anywhere in the interface. A fresh
install shows an empty board; nothing is pre-seeded.

## 🧠 What is actually going on inside

A single file, but not a single blob. It is organised into nine labelled sections you can read top to
bottom: `language`, `audio`, `helpers`, `customers`, `flow`, `drawing`, `overlays`, `input`, `boot`.

**Rendering.** One `<canvas>`, two design spaces. Sideways the room is the original **960×540**; held upright
it is rebuilt as **900×1280**, with the counter moved down and the drink chips grown to thumb size. A single
`matchMedia('(orientation: portrait)')` query drives both the canvas geometry and the CSS, so the two can never
disagree. `setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0)` maps logical units onto whatever the element
actually is, so the art is authored once per room and scaled to any display.

**The room is painted once.** Wall, shelving, menu board, hanging plants and counter planks go into an
offscreen canvas at boot; every frame blits that layer and only redraws what moves — lamp glow, steam,
dust, customers, trays, particles. A hundred static shapes cost one `drawImage`.

**Cast, not sprites.** Each customer carries a numeric seed; a small hash of it decides skin, hair, shirt,
glasses, hat and height. The queue looks different every run and stays stable while a customer is on screen,
without a single image file.

**Layout.** The HTML overlay lives inside a CSS **container** (`container-type: size`), so every font size,
padding and card margin is expressed in `cqh` / `cqw`. The text scales with the *game area*, not the browser
window, which is why the same file looks right on a 27" monitor and a phone in landscape. In portrait the HUD
leaves the play field entirely and becomes a row above the room, and `fit()` measures the real chrome height
so the room claims every remaining pixel. Canvas type has a second guard: a device-pixel-aware floor (`FS`)
lifts every drawn label until it renders at least ~9.6 CSS pixels, so a 259-px-wide room still prints a
readable order chip instead of confetti. Touch targets never fall below **44 px** on coarse pointers
(`pointer:coarse`, buttons, tabs and mode chips alike), the HUD and hint respect `env(safe-area-inset-*)`, and
the wall sign ducks to 40% during a shift so the order bubbles own the upper field.

**Audio.** Nothing is loaded. Every sound is synthesised at runtime with `AudioContext`: a filtered noise
buffer for the steam wand, partial stacks for the cups, and an eight-note bass sequencer over a detuned pad
for the groove. Everything shares one bus that runs through a `DynamicsCompressor` into the master gain, and a
stereo **impulse response generated at boot** feeds a `ConvolverNode` so the room has a size. Cues are dropped
rather than queued until a real gesture unlocks the context — a suspended clock would park them all on one
frozen sample and release them as a single burst. Muting ramps the bus to zero *and* stops the scheduler from
writing any new voice.

**Game feel.** Everything answers the last customer in line. Serve one and the torso squash-stretches off its
feet, the order bubble pops, the tray eases to the counter on a cubic curve and the HUD number bumps; a fifth
serve in a row rings a bell. Mistakes cost a beat of hit-stop and a tight shake, an impatient walk-out jitters
the customer before they leave. When a stamp actually peels the screen leans harder, the cue drops an octave,
the particle burst widens and a rose ring crosses the counter — the punishment reads differently from a
missing combo, because it is. Confetti scales with the combo, floating numbers pop on spawn, and the cup
partials detune ±0.6% every hit so the same drink never sounds identical twice. All of it collapses to a calm
version when *Motion: reduced* is on (also set automatically from `prefers-reduced-motion`).

**State and persistence.** One `S` object holds the run; `localStorage` holds the top ten runs *per mode*,
all-time records, lifetime served, language, mute and motion preference. Nothing leaves the device — no
analytics, no telemetry, no requests after the file loads. A fresh install starts with an empty board; the
game never seeds a fake personal best.

## ⚙ Settings & saved data

There is no account and no server. Everything you toggle lives in one `localStorage` key,
`cafe-rush-v1`:

| Field | Written by | Note |
| --- | --- | --- |
| `lang` | the **EN / TR** button | swaps the whole interface, not just labels |
| `muted` | <kbd>M</kbd> or the **Sound** button | zero new voices are scheduled while muted |
| `reduced` | the **Motion** button | `null` means "follow `prefers-reduced-motion`" |
| `scores` | every finished classic run | top ten per run: score, shift reached, best combo, play time, date |
| `scoresM` | every finished marathon run | same table, kept separate — marathon never touches the classic board |
| `best` | classic runs only | the rank-defining personal best; marathon scores can't inflate it |
| `bestStreak`, `longest`, `mostServed`, `longestRun`, `runs` | every finished run | the Records tab tiles: longest combo, best shift, most served in one run, longest session, total runs |
| `totalServed` | every correct serve | lifetime customers across all runs |

Clearing the site's storage resets the game completely — nothing is mirrored anywhere else.

## ♿ Accessibility notes

- Keyboard-only playable; every pointer action has a key equivalent.
- The interface is fully bilingual — including the HUD counters, the milestone names and the button row, not
  just the cards.
- `prefers-reduced-motion` is honoured on first load and can be toggled in the menu at any time.
- Colour is never the only signal: patience uses ring geometry *and* colour, customer types use shape *and*
  colour.
- Text stays selectable and zoomable — the overlay is real HTML, not pixels drawn into the canvas.

## 🗂 Repo layout

```
cafe-rush/
├── index.html        the entire game (markup + CSS + JS, 1,933 lines / ~111 KB)
├── docs/             screenshots used by this README
├── tools/            headless-Chrome QA: 5 viewports, audio graph, localisation, scripted bots, docs shots
├── .github/          quality workflow + FUNDING.yml
└── LICENSE           MIT
```

`tools/shots-cafe.cjs` boots the file in headless Chrome at 390×844, 844×390, 360×640, 1024×768 and 1440×900
with touch emulation on, then asserts the things a screenshot cannot: no horizontal overflow, nothing scrolled
off the page, a 44 px floor on every tap target, a milestone that only fires through the real
`serve() → tray → completeServe()` path, a running `AudioContext` clock, and a HUD that actually changes language.

It then freezes `requestAnimationFrame` and drives `update(1/60)` with **scripted bots** — the claims above are
measured, not vibes: forty wrong taps cost zero stamps; a run that has already lost six customers survives on
one stamp and *heals back to three* via the streak refunds; an idle run dies only after nine walk-outs; a
five-minute flawless bot run reaches shift 11 with 9,164 points, which is what proves every rank threshold is
actually reachable; marathon never opens the shop and writes only its own board; and after
`localStorage.clear()` + reload the menu honestly shows no scores button and the board says "No runs yet."

```bash
node tools/shots-cafe.cjs        # five viewports + audio + localisation
DOCS=1 node tools/shots-cafe.cjs # regenerate every screenshot in this README
```

## 🛣 Roadmap

- [ ] Daily seed mode so runs are comparable between friends
- [ ] A seventh upgrade that changes the counter layout
- [ ] Gamepad support for TV-sized play
- [ ] Localisation for a third language (the dictionary is already flat, so it is a copy-paste job)

Found a rough edge? [Open an issue](https://github.com/engincanklmci/cafe-rush/issues) — or send a pull
request. If you fork it and ship something better, tell me; I would genuinely like to play it.

## Related work

- [**KEYRING**](https://github.com/engincanklmci/keyring) — a piano you play by tapping a ring: six generated pieces, synthesised audio, one offline file
- [**LAMPLIGHT**](https://github.com/engincanklmci/lamplight) — the one-button ring game this grew out of
- [**cozy-arcade-sfx**](https://github.com/engincanklmci/cozy-arcade-sfx) — 24 CC0 UI sounds generated by a numpy script
- [**gitfit**](https://github.com/engincanklmci/gitfit) — a zero-dependency CLI that audits a GitHub profile
- [**readmefit**](https://github.com/engincanklmci/readmefit) — scores a README out of 100 and ranks the fixes
- [**shiplog**](https://github.com/engincanklmci/shiplog) — turns a git log into a CHANGELOG you would ship
- [**engincanklmci.github.io**](https://engincanklmci.github.io) — the bilingual portfolio this game is featured on

---

<details>
<summary><b>Türkçe — tam tanıtım</b></summary>

**Cafe Rush** tek tuşlu bir vardiya yönetme oyunu. Müşteriler sırayla tezgâhın önüne gelir ve bir ürün
ister. Sabırları tükenmeden doğru ürüne dokunursan puan ve coin kazanırsın; yanlış dokunuş sadece komboyu
sıfırlar. Kaçan müşteri hesap defterine bir satır yazar, her üçüncü satır duvardaki üç damgadan birini söker;
üç sökülen damga gecenin sonudur. Vardiya sonunda açılan dükkânda coinlerini geliştirmelere harcarsın — sabır, bahşiş,
otomatik barista, ekstra damga, yavaş çekim gibi. Maraton modunda ise mola ve dükkan yoktur; vardiyalar
üst üste yığılır ve skoru ayrı bir tabelada toplanır.

Oyunun tamamı tek bir `index.html` dosyasında: kütüphane yok, derleme adımı yok, internet isteği yok.
Sesler `AudioContext` ile çalışma anında üretilir, grafikler tek bir `<canvas>` üzerine çizilir. Arayüz
ingilizce ve türkçe; sağ üstteki **EN** düğmesiyle (veya <kbd>L</kbd>) anında değişir. Skorun, rekorların ve
tercihlerin yalnızca cihazında `localStorage` içinde tutulur — hiçbir veri dışarı gitmez.

Klavyeyle de tamamen oynanabilir: <kbd>1</kbd>–<kbd>5</kbd> servis, <kbd>Esc</kbd> geri, <kbd>P</kbd> duraklat, <kbd>M</kbd>
sessiz, <kbd>Space</kbd> yavaş çekim. Hareket hassasiyetin varsa menüdeki **Hareket: az** düğmesi ekran
sarsıntılarını ve partikülleri kapatır.

</details>

## License

MIT — use it, fork it, ship it. Attribution is appreciated but not required.
