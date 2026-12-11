/* Multi-viewport QA for Cafe Rush.
   Checks the things a screenshot alone cannot: whether the HUD still sits outside
   the play field when the phone is held upright, whether anything overflows
   horizontally at each size, and whether a flawless serve chain actually fires the
   milestone logic (score, combo, tier chip) rather than only looking right.

     node tools/shots-cafe.cjs
     ONLY=desktop node tools/shots-cafe.cjs
*/
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const OUT = process.env.OUT || path.join(os.tmpdir(), 'cafe-viewports');
const UDD = process.env.UDD || path.join(os.tmpdir(), 'cafe-vp-chrome');
const PORT = 9396;
fs.rmSync(UDD, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${UDD}`, '--no-first-run', '--disable-gpu', '--mute-audio', 'about:blank'],
  { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const VIEWPORTS = [
  ['phone-portrait', 390, 844, 2],
  ['phone-landscape', 844, 390, 2],
  ['phone-small', 360, 640, 2],
  ['tablet-landscape', 1024, 768, 2],
  ['desktop', 1440, 900, 1],
];

(async () => {
  let t = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
      t = await r.json();
      if (t.webSocketDebuggerUrl) break;
    } catch (e) {}
    await sleep(250);
  }
  if (!t) throw new Error('chrome bulunamadi');

  const errors = [];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(res => ws.addEventListener('open', res));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      errors.push('EXC: ' + (d.exception && d.exception.description ? d.exception.description.split('\n')[0] : d.text));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push('ERR: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 140));
    }
  });
  const send = (method, params = {}) => new Promise(res => {
    const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
  });
  /* An injected expression that throws only reports through exceptionDetails, which
     silently looks like "the probe returned nothing". Surface it as a failure. */
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    const inner = r && r.result ? r.result : {};
    if (inner.exceptionDetails) {
      errors.push('EVAL: ' + (inner.exceptionDetails.exception
        ? (inner.exceptionDetails.exception.description || inner.exceptionDetails.exception.value || '').split('\n')[0]
        : inner.exceptionDetails.text));
      return null;
    }
    return inner.result ? inner.result.value : null;
  };
  const waitUntil = async (expr, max) => {
    const t0 = Date.now();
    while (Date.now() - t0 < max) {
      if (await ev(expr)) return true;
      await sleep(70);
    }
    return false;
  };

  await send('Page.enable');
  await send('Runtime.enable');

  const GEOM = `(function(){
    var cv=document.getElementById('game').getBoundingClientRect();
    var hd=document.querySelector('.hud').getBoundingClientRect();
    var btn=[].slice.call(document.querySelectorAll('.tbtn')).map(function(b){var r=b.getBoundingClientRect();return Math.round(Math.min(r.width,r.height));});
    var card=document.getElementById('card').getBoundingClientRect();
    return JSON.stringify({
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      hudOverlapsField: !(hd.bottom<=cv.top+1 || hd.top>=cv.bottom-1 || hd.right<=cv.left+1 || hd.left>=cv.right-1),
      field: [Math.round(cv.width), Math.round(cv.height)],
      smallestTap: btn.length?Math.min.apply(null,btn):0,
      cardBeyond: Math.round(card.bottom - innerHeight),
      /* The portrait column is HUD + room + hint. If that stack is taller than the
         viewport the hint falls off-screen, and only this number shows it. */
      pageScrolls: document.documentElement.scrollHeight - innerHeight,
      overlayScrolls: (function(){ var o=document.getElementById('overlay'); return o.classList.contains('on') ? o.scrollHeight - o.clientHeight : 0; })(),
      docH: document.documentElement.clientHeight
    });
  })()`;

  /* DOCS=1 regenerates the README screenshots at the sizes the page already uses
     (1600x900 cards, 1280x640 social preview) and stops there. */
  if (process.env.DOCS) {
    const DOCDIR = path.resolve(__dirname, '..', 'docs');
    const dshot = async file => {
      await send('Page.captureScreenshot', { format: 'jpeg', quality: 5 });
      await send('Runtime.evaluate', {
        expression: 'Promise.race([new Promise(function(r){requestAnimationFrame(function(){requestAnimationFrame(r);});}),new Promise(function(r){setTimeout(r,1500);})])',
        awaitPromise: true, returnByValue: true
      });
      const s = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(DOCDIR, file), Buffer.from(s.result.data, 'base64'));
      console.log('docs/' + file, await ev(GEOM));
    };
    const click = sel => ev(`(function(){var b=document.querySelector('${sel}'); if(b) b.click(); return !!b;})()`);

    await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'file://' + path.resolve(__dirname, '..', 'index.html') });
    await sleep(1500);
    /* Headless reports prefers-reduced-motion, which would document the stripped build. */
    await ev('S.reduced = false; save.reduced = false; applyLang();');
    await sleep(300);
    await dshot('menu-en.png');

    if (!await click('#bLang')) errors.push('DOCS: language button missing');
    await sleep(300);
    await dshot('menu-tr.png');
    await click('#bLang');
    await sleep(300);

    await click('[data-act="help"]');
    await sleep(300);
    await dshot('help.png');
    await click('[data-act="back-from-help"]');
    await sleep(300);

    await click('[data-act="start"]');
    await sleep(2600);
    await ev(`(function(){
      if (S.mode !== 'play') return;
      S.score = 1240; S.coins = 180; S.combo = 9; S.bestCombo = 12; S.wave = 3; S.lives = 3;
      S.totalServed = 42; S.missed = 3;
      for (var i = 0; i < 4; i++) spawn();
      /* A VIP is a 1-in-10 roll; the docs frame should show the cue, not wait for luck. */
      if (S.customers[1]) S.customers[1].type = 'golden';
      if (S.customers[3]) S.customers[3].type = 'rush';
      ui.score.textContent = S.score; ui.coins.textContent = S.coins;
      ui.wave.textContent = S.wave; ui.combo.textContent = 'x2';
      setLives();
    })()`);
    await sleep(500);
    await ev("S.banner = null; S.customers.forEach(function(x){ x.patience = x.maxPatience; });");
    await sleep(200);
    await dshot('play.png');

    /* One upgrade bought, so the card shows a real progression instead of a flat shelf. */
    await ev("S.mode = 'shop'; S.coins = 46; S.lv.combo = 1; ui.coins.textContent = 46; showShop();");
    await sleep(300);
    await dshot('shop.png');

    /* The start banner says SHIFT 1 while the seeded HUD says 3, which reads as a bug. */
    /* gameOver defers its card by 700 ms and headless freezes background timers, so the
       card is rendered here through the same function the timer calls. */
    await ev("S.mode = 'play'; gameOver(); showOver(); S.banner = null;");
    await waitUntil("!!document.querySelector('[data-act=\"anotherShift\"]')", 2000);
    console.log('  over state', await ev("S.mode + ' | ' + document.getElementById('card').textContent.replace(/\\s+/g,' ').slice(0,46)"));
    await dshot('gameover.png');

    /* The social card is the one frame that has to sell the game, so it gets a real
       milestone serve rather than a posed overlay. */
    await send('Page.navigate', { url: 'file://' + path.resolve(__dirname, '..', 'index.html') });
    await sleep(1500);
    await ev('S.reduced = false; save.reduced = false;');
    await click('[data-act="start"]');
    await sleep(2600);
    await ev(`(function(){
      if (S.mode !== 'play') return;
      S.score = 1240; S.coins = 46; S.combo = 17; S.wave = 3; S.lives = 3;
      S.tier = tierFor(17); setTierLabel();
      for (var i = 0; i < 4; i++) spawn();
      ui.score.textContent = S.score; ui.coins.textContent = S.coins;
      ui.wave.textContent = S.wave; ui.combo.textContent = 'x2';
      setLives(); S.banner = null;
      S.customers.forEach(function(x){ x.patience = x.maxPatience; });
      var c = S.customers.filter(function(x){ return x.state === 'entering' || x.state === 'waiting'; })[0];
      if (c) { serve(c.order.id); var tr = S.trays[S.trays.length - 1]; if (tr) tr.t = tr.dur * 1.4; }
    })()`);
    await waitUntil('S.tierHold > 0 && S.trays.length === 0', 4000);
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 640, deviceScaleFactor: 1, mobile: false });
    await waitUntil('S.tierHold > 0', 2500);
    await dshot('preview.png');

    chrome.kill();
    console.log('DOCS HATALAR: ' + (errors.length ? errors.join(' | ') : 'yok'));
    process.exit(errors.length ? 1 : 0);
  }

  const only = process.env.ONLY ? process.env.ONLY.split(',').map(s => s.trim()).filter(Boolean) : null;
  for (const [name, w, h, dpr] of VIEWPORTS) {
    if (only && !only.includes(name)) continue;
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: dpr > 1 });
    await send('Page.navigate', { url: 'file://' + path.resolve(__dirname, '..', 'index.html') });
    await sleep(1400);

    /* Headless hands back a surface that can lag the DOM by seconds, so wait for two real
       animation frames (the compositor drives those) before grabbing the pixels. */
    const shot = async tag => {
      const b = await ev('typeof S === "undefined" ? -1 : S.score');
      /* A throwaway capture: in headless the returned surface can trail the DOM by a frame,
         and the first request is what forces the compositor to paint the current state. */
      await send('Page.captureScreenshot', { format: 'jpeg', quality: 5 });
      await send('Runtime.evaluate', {
        expression: 'Promise.race([new Promise(function(r){requestAnimationFrame(function(){requestAnimationFrame(r);});}),new Promise(function(r){setTimeout(r,1500);})])',
        awaitPromise: true, returnByValue: true
      });
      const s = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, `${name}-${tag}.png`), Buffer.from(s.result.data, 'base64'));
      if (process.env.TRACE) console.log('  frame', name, tag, b, '->', await ev('S.score + "/" + document.getElementById("hScore").textContent + "/" + (document.getElementById("hTier").hidden ? "nochip" : "chip")'));
    };
    await shot('menu');
    const g1 = await ev(GEOM);
    console.log(name, 'menu', g1);

    await ev(`(function(){ var b=document.querySelector('[data-act="start"]'); if(b) b.click(); })()`);
    await sleep(2600);
    await ev(`(function(){
      if (S.mode !== 'play') return;
      S.score = 1240; S.coins = 18; S.combo = 9; S.wave = 3; S.lives = 2;
      for (var i = 0; i < 3; i++) spawn();
      /* The HUD is written by completeServe, not by the state, so a seeded run has to
         push its own numbers through the same setters or the shot shows an empty bar. */
      ui.score.textContent = S.score; ui.coins.textContent = S.coins;
      ui.wave.textContent = S.wave; ui.combo.textContent = 'x2';
      ui.combo.classList.add('hot');
      setLives();
    })()`);
    await sleep(500);
    /* startRun paints a banner; the wave frame proves that layer, so clear it here and
       keep the queue alive for the plain gameplay shot. */
    await ev("S.banner = null; S.customers.forEach(function(x){ x.patience = x.maxPatience; });");
    await sleep(120);
    await shot('play');
    const g2 = await ev(GEOM);
    const st = await ev(`JSON.stringify({mode:S.mode,ts:Math.round(TS*100)/100,n:S.customers.length})`);
    console.log(name, 'play', g2, st);

    /* Re-arm the shift announcement: it lives 1.8 s, so the play shot above is always
       taken after it has faded. It has to be seen over a full queue to prove it no
       longer covers the order bubbles. */
    await ev(`banner(tf('bannerShift', { n: S.wave }))`);
    await waitUntil('S.banner && S.banner.life > 0.2', 1200);
    await shot('wave');

    /* Land a real serve that crosses the RUSH HOUR threshold, through the same
       serve() -> tray -> completeServe() path a tap uses. A hand-set S.tier would
       prove nothing about the wiring. */
    const before = await ev(`JSON.stringify({
      score: S.score, combo: S.combo, trays: S.trays.length,
      states: S.customers.map(function(x){ return x.state; }).join(','),
      orders: S.customers.map(function(x){ return x.order.id; }).join(','),
      pause: document.getElementById('overlay').classList.contains('on')
    })`);
    await ev(`(function(){
      if (S.mode !== 'play') return;
      S.combo = 17; S.tier = tierFor(17); setTierLabel();
      /* No walkout may steal the combo mid-probe; a life loss would reset the tier
         and read as a broken milestone rather than a timing artefact. */
      S.customers.forEach(function(x){ x.patience = x.maxPatience; });
      var c = S.customers.filter(function(x){ return x.state === 'entering' || x.state === 'waiting'; })[0];
      if (!c) { spawn(); return; }
      var was = S.trays.length;
      serve(c.order.id);
      var tr = S.trays[S.trays.length - 1];
      if (tr && S.trays.length > was) tr.t = tr.dur * 1.4;
    })()`);
    /* Headless rAF runs far slower than wall-clock, so a fixed sleep can capture the
       frame before the tray lands. Wait for the milestone itself to be live. */
    const landed = await waitUntil("!document.getElementById('hTier').hidden && S.tierHold > 0", 4000);
    await sleep(120);
    await shot('tier');
    const after = await ev(`(function(){
      var ch = document.getElementById('hTier');
      var r = ch.getBoundingClientRect();
      return JSON.stringify({
        score: S.score, combo: S.combo, tier: S.tier, wave: S.wave, glow: Math.round(S.tierGlow * 100) / 100,
        states: S.customers.map(function(x){ return x.state; }).join(','), trays: S.trays.length,
        chipShown: !ch.hidden && r.width > 0 && r.height > 0,
        chipRect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        chipCss: getComputedStyle(ch).display + '/' + getComputedStyle(ch).visibility + '/' + getComputedStyle(ch).opacity,
        statsW: Math.round(document.querySelector('.stats').getBoundingClientRect().width),
        chipText: ch.textContent.replace(/\\s+/g, ' ').trim(),
        comboUi: document.getElementById('hCombo').textContent
      });
    })()`);
    console.log(name, 'tier before=' + before + ' after=' + after);
    const res = JSON.parse(before), resA = JSON.parse(after);
    if (!(resA.score > res.score)) console.log('  !! SERVE zinciri skoru artirmadi', before);
    if (resA.combo !== 18) console.log('  !! combo 18 olmali, ' + resA.combo + '');
    if (resA.tier !== 3 || !resA.chipShown) console.log('  !! tier çipi devrede degil');
  }

  console.log('HATALAR:', errors.length ? errors.join('\n  ') : 'yok');
  chrome.kill();
  process.exit(0);
})().catch(e => { console.error('FAIL', e); chrome.kill(); process.exit(1); });
