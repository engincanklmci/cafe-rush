# ☕ Cafe Rush

**A one-button cozy arcade game in one HTML file — no dependencies, no build, no network.**

[![Play now](https://img.shields.io/badge/play-live%20demo-e8b04b?style=flat-square)](https://engincanklmci.github.io/cafe-rush/)
![Dependencies](https://img.shields.io/badge/dependencies-0-7fb069?style=flat-square)
![License MIT](https://img.shields.io/badge/license-MIT-4a6b8a?style=flat-square)
![Language EN·TR](https://img.shields.io/badge/language-EN%20%C2%B7%20TR-f27d9f?style=flat-square)
![quality workflow](https://github.com/engincanklmci/cafe-rush/actions/workflows/quality.yml/badge.svg)

Customers queue at the counter. Tap the matching item before their patience ring
runs out. Correct serves build a combo; a wrong tap breaks it, a walk-out costs a
life. Coins buy upgrades that change the run.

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
- **Shifts are counted in customers, not seconds.** A shift ends after `8 + shift` serves. Measured on a
  flawless auto-play run the first four shifts last **16.5s / 17.9s / 19.2s / 18.5s**, so a shift is roughly
  18 seconds and a minute of play lands you in shift four.
- **Patience is a ring.** Each order bubble carries a countdown that turns green → amber → red.
- **Three customer types.** Normal, **golden** (3× tip) and **rush** (1.8× pay, much less patience).
- **Combo multiplier.** Consecutive correct serves raise it; a wrong tap resets it to x1.
- **Ranks to climb.** Your best score names you — New Hire through Legend — and the gap to the next rank is
  printed on the board, so there is always one specific number to beat.
- **Five flawless-streak milestones.** At **5 / 10 / 18 / 28 / 40** in a row the run is named — *Steady Hand*,
  *In the Zone*, *Rush Hour*, *No Spill*, *Gold Barista* — and each rung is louder and warmer than the last:
  a new voice in the cue, a wider screen flash, a longer hold on the counter glow. The chip in the HUD carries
  the name so a bystander can see how deep the streak is.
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

Every finished shift is written to `localStorage` with its score, the shift you reached, your best combo,
how long you actually played and the date. The top ten are shown on the board, and your best score decides
your rank:

| Score from | Rank | Türkçe |
| --- | --- | --- |
| 0 | New Hire | Çırak |
| 500 | Barista | Barista |
| 1 200 | Head Barista | Baş Barista |
| 2 200 | Shift Lead | Vardiya Amiri |
| 3 500 | Co-Owner | Ortak |
| 5 200 | Legend | Efsane |

The board is honest about its scope: it is **this device**, and the screen says so under the table. There is
no server, so there is no global ranking — no fake "#1 in the world" anywhere in the interface.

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
leaves the play field entirely and becomes a row above the room. Touch targets never fall below **44 px**
(`pointer:coarse` plus a short-landscape override), the HUD and hint respect `env(safe-area-inset-*)`, and the
wall sign ducks to 40% during a shift so the order bubbles own the upper field.

**Audio.** Nothing is loaded. Every sound is synthesised at runtime with `AudioContext`: a filtered noise
buffer for the steam wand, partial stacks for the cups, and an eight-note bass sequencer over a detuned pad
for the groove. Everything shares one bus that runs through a `DynamicsCompressor` into the master gain, and a
stereo **impulse response generated at boot** feeds a `ConvolverNode` so the room has a size. Cues are dropped
rather than queued until a real gesture unlocks the context — a suspended clock would park them all on one
frozen sample and release them as a single burst. Muting ramps the bus to zero *and* stops the scheduler from
writing any new voice.

**Game feel.** Hit-stop on mistakes, screen shake on a lost life, cubic ease-out trays flying to the
counter, confetti bursts scaled by combo, floating score text, and a slow-mo tint. All of it collapses to a
calm version when *Motion: reduced* is on (also set automatically from `prefers-reduced-motion`).

**State and persistence.** One `S` object holds the run; `localStorage` holds best score, top eight runs,
all-time served, language, mute and motion preference. Nothing leaves the device — no analytics, no
telemetry, no requests after the file loads.

## ⚙ Settings & saved data

There is no account and no server. Everything you toggle lives in one `localStorage` key,
`cafe-rush-v1`:

| Field | Written by | Note |
| --- | --- | --- |
| `lang` | the **EN / TR** button | swaps the whole interface, not just labels |
| `muted` | <kbd>M</kbd> or the **Sound** button | zero new voices are scheduled while muted |
| `reduced` | the **Motion** button | `null` means "follow `prefers-reduced-motion`" |
| `best`, `scores` | every finished run | top ten by score, each with shift, best combo, play time and date |
| `longest`, `mostServed`, `longestRun` | every finished run | the record strip under the board |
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
├── index.html        the entire game (markup + CSS + JS, ~1,570 lines)
├── docs/             screenshots used by this README
├── tools/            headless-Chrome QA: 5 viewports, audio graph, localisation, docs shots
├── .github/          quality workflow + FUNDING.yml
└── LICENSE           MIT
```

`tools/shots-cafe.cjs` boots the file in headless Chrome at 390×844, 844×390, 360×640, 1024×768 and 1440×900
with touch emulation on, then asserts the things a screenshot cannot: no horizontal overflow, nothing scrolled
off the page, a 44 px floor on every tap target, a milestone that only fires through the real
`serve() → tray → completeServe()` path, a running `AudioContext` clock, and a HUD that actually changes language.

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
ister. Sabırları tükenmeden doğru ürüne dokunursan puan ve coin kazanırsın; yanlış dokunuş komboyu
sıfırlar, canı ise sabrı tükenen müşteri götürür. Vardiya sonunda açılan dükkânda coinlerini geliştirmelere harcarsın — sabır, bahşiş,
otomatik barista, ekstra can, yavaş çekim gibi.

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
