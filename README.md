# ☕ Cafe Rush

**A 60-second cozy arcade game in one HTML file. Zero dependencies, zero build step, zero network calls.**

[![Play now](https://img.shields.io/badge/play-live%20demo-e8b04b?style=flat-square)](https://engincanklmci.github.io/cafe-rush/)
![Dependencies](https://img.shields.io/badge/dependencies-0-7fb069?style=flat-square)
![License MIT](https://img.shields.io/badge/license-MIT-4a6b8a?style=flat-square)
![Language EN·TR](https://img.shields.io/badge/language-EN%20%C2%B7%20TR-f27d9f?style=flat-square)

Customers slide up to the counter holding an order. Tap the matching item before their patience ring runs
out. Correct orders build a combo, wrong ones burn a life. Between shifts you spend coins on upgrades that
genuinely change how the next run plays.

![Cafe Rush gameplay](docs/play.png)

> **Türkçe:** Tek dosyalık, bağımlılıksız bir arcade oyunu. Müşteriler siparişleriyle tezgâhın önüne gelir,
> sabırları bitmeden doğru ürüne dokunursun. Vardiya arasında coinlerle geliştirmeye yatırım yaparsın.
> Oyunun tamamı (sesler dahil) tek `index.html` içinde, çevrimdışı çalışır. Arayüzde **EN / TR** düğmesi var.

---

## ▶ Play it

| Way | What to do |
| --- | --- |
| **Online** | <https://engincanklmci.github.io/cafe-rush/> |
| **Locally** | Download `index.html`, double-click it. That is the whole install. |
| **Served** | `python3 -m http.server 8000` → <http://127.0.0.1:8000> |

There is no `npm install`, no bundler and no framework. The file is the product.

## 🎮 How it plays

- **5 slots, 5 items.** Espresso, tea, croissant and cake from shift one; matcha joins on shift three.
- **Patience is a ring.** Each order bubble carries a countdown that turns green → amber → red.
- **Three customer types.** Normal, **golden** (3× tip) and **rush** (1.8× pay, much less patience).
- **Combo multiplier.** Consecutive correct serves raise it; a wrong tap resets it to x1.
- **Six upgrades, drawn three at a time.** Comfy Queue, Charm School, Regulars, Auto-Barista, Extra Shift,
  Deep Breath. Levels change the cost curve, so no two runs shop the same way.
- **Slow-mo as an escape valve.** Buy *Deep Breath*, press <kbd>Space</kbd>, get three seconds of calm.

### Controls

| Input | Action |
| --- | --- |
| <kbd>1</kbd>–<kbd>5</kbd> / tap | Serve that item |
| <kbd>P</kbd> / ⏸ | Pause |
| <kbd>M</kbd> / 🔊 | Mute the synthesised soundtrack |
| <kbd>Space</kbd> | Slow-mo (needs the *Deep Breath* upgrade) |
| <kbd>L</kbd> / EN | Switch English ⇄ Türkçe |
| <kbd>?</kbd> | How-to-play card |

## 🖼 Screens

| Menu (EN) | Menu (TR) | Between shifts |
| --- | --- | --- |
| ![Menu](docs/menu-en.png) | ![Menü](docs/menu-tr.png) | ![Shop](docs/shop.png) |

## 🧠 What is actually going on inside

A single file, but not a single blob. It is organised into nine labelled sections you can read top to
bottom: `language`, `audio`, `helpers`, `customers`, `flow`, `drawing`, `overlays`, `input`, `boot`.

**Rendering.** One `<canvas>` with a fixed 960×540 logical scene. `setTransform(cv.width / W, 0, 0,
cv.height / H, 0, 0)` maps logical units onto whatever the element actually is, so the art is authored once
and scaled to any display. The stage keeps a strict 16:9 box and is measured by the browser, not the code.

**The room is painted once.** Wall, shelving, menu board, hanging plants and counter planks go into an
offscreen canvas at boot; every frame blits that layer and only redraws what moves — lamp glow, steam,
dust, customers, trays, particles. A hundred static shapes cost one `drawImage`.

**Cast, not sprites.** Each customer carries a numeric seed; a small hash of it decides skin, hair, shirt,
glasses, hat and height. The queue looks different every run and stays stable while a customer is on screen,
without a single image file.

**Layout.** The HTML overlay lives inside a CSS **container** (`container-type: size`), so every font size,
padding and card margin is expressed in `cqh` / `cqw`. Two container queries shrink the menu and shop cards
on short stages — the text scales with the *game area*, not the browser window, which is why the same file
looks right on a 27" monitor and a phone in landscape.

**Audio.** Nothing is loaded. Every sound is synthesised at runtime with `AudioContext`: oscillator tones
with exponential ramps for serves and coins, a filtered noise buffer for the walk-out thud, and an
eight-note bass sequencer driving the shop groove. Muting stops the scheduler, not just the gain.

**Game feel.** Hit-stop on mistakes, screen shake on a lost life, cubic ease-out trays flying to the
counter, confetti bursts scaled by combo, floating score text, and a slow-mo tint. All of it collapses to a
calm version when *Motion: reduced* is on (also set automatically from `prefers-reduced-motion`).

**State and persistence.** One `S` object holds the run; `localStorage` holds best score, top eight runs,
all-time served, language, mute and motion preference. Nothing leaves the device — no analytics, no
telemetry, no requests after the file loads.

## ♿ Accessibility notes

- Keyboard-only playable; every pointer action has a key equivalent.
- `prefers-reduced-motion` is honoured on first load and can be toggled in the menu at any time.
- Colour is never the only signal: patience uses ring geometry *and* colour, customer types use shape *and*
  colour.
- Text stays selectable and zoomable — the overlay is real HTML, not pixels drawn into the canvas.

## 🗂 Repo layout

```
cafe-rush/
├── index.html        the entire game (markup + CSS + JS, ~1,070 lines)
├── docs/             screenshots used by this README
├── .github/FUNDING.yml
└── LICENSE           MIT
```

## 🛣 Roadmap

- [ ] Daily seed mode so runs are comparable between friends
- [ ] A seventh upgrade that changes the counter layout
- [ ] Gamepad support for TV-sized play
- [ ] Localisation for a third language (the dictionary is already flat, so it is a copy-paste job)

Found a rough edge? [Open an issue](https://github.com/engincanklmci/cafe-rush/issues) — or send a pull
request. If you fork it and ship something better, tell me; I would genuinely like to play it.

## Related work

- [**Spor (Iron Journal)**](https://github.com/engincanklmci/Spor) — React + Capacitor workout tracker that ships as an Android APK
- [**smart-planner**](https://github.com/engincanklmci/smart-planner) — multi-tenant booking platform with a WhatsApp booking bot
- [**aura-daily-flow**](https://github.com/engincanklmci/aura-daily-flow) — local-first personal analytics dashboard
- [**gitfit**](https://github.com/engincanklmci/gitfit) — a zero-dependency CLI that audits a GitHub profile
- [**engincanklmci.github.io**](https://engincanklmci.github.io) — the bilingual portfolio this game is featured on

---

<details>
<summary><b>Türkçe — tam tanıtım</b></summary>

**Cafe Rush** 60 saniyelik bir vardiya yönetme oyunu. Müşteriler sırayla tezgâhın önüne gelir ve bir ürün
ister. Sabırları tükenmeden doğru ürüne dokunursan puan ve coin kazanırsın; yanlış dokunuş komboyu sıfırlar
ve bir can götürür. Vardiya sonunda açılan dükkânda coinlerini geliştirmelere harcarsın — sabır, bahşiş,
otomatik barista, ekstra can, yavaş çekim gibi.

Oyunun tamamı tek bir `index.html` dosyasında: kütüphane yok, derleme adımı yok, internet isteği yok.
Sesler `AudioContext` ile çalışma anında üretilir, grafikler tek bir `<canvas>` üzerine çizilir. Arayüz
ingilizce ve türkçe; sağ üstteki **EN** düğmesiyle (veya <kbd>L</kbd>) anında değişir. Skorun, rekorların ve
tercihlerin yalnızca cihazında `localStorage` içinde tutulur — hiçbir veri dışarı gitmez.

Klavyeyle de tamamen oynanabilir: <kbd>1</kbd>–<kbd>5</kbd> servis, <kbd>P</kbd> duraklat, <kbd>M</kbd>
sessiz, <kbd>Space</kbd> yavaş çekim. Hareket hassasiyetin varsa menüdeki **Hareket: az** düğmesi ekran
sarsıntılarını ve partikülleri kapatır.

</details>

## License

MIT — use it, fork it, ship it. Attribution is appreciated but not required.
