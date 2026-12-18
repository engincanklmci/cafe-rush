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
  /* A synthetic element.click() carries no user activation, so the browser keeps the audio
     clock locked. Dispatching real mouse events is the only way to test the unlock path. */
  const tap = async sel => {
    const at = await ev(`(function(){var b=document.querySelector('${sel}'); if(!b) return null;
      var k=b.getBoundingClientRect(); return JSON.stringify([Math.round(k.x+k.width/2), Math.round(k.y+k.height/2)]);})()`);
    if (!at) return false;
    const [x, y] = JSON.parse(at);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, buttons: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    return true;
  };

  await send('Page.enable');
  await send('Runtime.enable');

  /* A touch device that hands back a 36px target is a defective build, and only the
     number catches it: the pixels look fine at every zoom. Horizontal overflow is the
     other silent defect — a phone that scrolls sideways lost a layout fight somewhere. */
  const assertTap = (where, tag, json) => {
    const g = JSON.parse(json || '{}');
    if (g.coarse && g.smallestTap < 44) errors.push(`TAP ${where} ${tag}: ${g.smallestTap}px < 44`);
    if (g.coarse && g.primaryH >= 0 && g.primaryH < 44) errors.push(`PRIMARY ${where} ${tag}: ${g.primaryH}px < 44`);
    if (g.overflowX > 0) errors.push(`OVERFLOW-X ${where} ${tag}: ${g.overflowX}px`);
  };

  const GEOM = `(function(){
    var cv=document.getElementById('game').getBoundingClientRect();
    var hd=document.querySelector('.hud').getBoundingClientRect();
    var btn=[].slice.call(document.querySelectorAll('.tbtn,.tab,.mchip')).map(function(b){var r=b.getBoundingClientRect();return Math.round(Math.min(r.width,r.height));});
    var card=document.getElementById('card').getBoundingClientRect();
    return JSON.stringify({
      coarse: matchMedia('(pointer:coarse)').matches,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      hudOverlapsField: !(hd.bottom<=cv.top+1 || hd.top>=cv.bottom-1 || hd.right<=cv.left+1 || hd.left>=cv.right-1),
      field: [Math.round(cv.width), Math.round(cv.height)],
      smallestTap: btn.length?Math.min.apply(null,btn):0,
      /* The card's primary action is the one thing a player must be able to hit on a
         phone, and it lives in HTML rather than on the canvas. */
      primaryH: (function(){ var b=[].slice.call(document.querySelectorAll('.btn')).map(function(x){return x.getBoundingClientRect().height;}).filter(function(h){return h>0;});
        return b.length?Math.min.apply(null,b.map(Math.round)):-1; })(),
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
    /* A one-row leaderboard documents nothing. Seed the runs a player would actually
       have behind them, from the same shape gameOver() writes. */
    await ev(`(function(){
      var D = 86400000, now = Date.now();
      save.best = 1180; save.totalServed = 214;
      save.scores = [
        { s: 1180, w: 4, d: now - D * 2, c: 19, t: 112, v: 31 },
        { s: 940,  w: 3, d: now - D * 4, c: 12, t: 78,  v: 24 },
        { s: 610,  w: 3, d: now - D * 5, c: 8,  t: 61,  v: 17 },
        { s: 380,  w: 2, d: now - D * 9, c: 6,  t: 44,  v: 11 }
      ];
      save.longest = 4; save.mostServed = 31; save.longestRun = 112;
      S.mode = 'play'; S.score = 1240; S.runT = 104; S.bestCombo = 21; S.totalServed = 34; S.wave = 4; S.missed = 3;
      gameOver(); showOver(); S.banner = null;
    })()`);
    await waitUntil("!!document.querySelector('[data-act=\"anotherShift\"]')", 2000);
    console.log('  over state', await ev("S.mode + ' | ' + document.getElementById('card').textContent.replace(/\\s+/g,' ').slice(0,46)"));
    await dshot('gameover.png');

    /* The hall of fame is a selling point, so it gets a frame of its own. */
    await ev("document.querySelector('[data-act=\"scores\"]').click();");
    await waitUntil("S.mode === 'scores'", 2000);
    await dshot('board.png');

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
    const mobile = dpr > 1;
    /* Without real touch emulation the page keeps a fine pointer, so every
       (pointer:coarse) rule is skipped and the 44px tap floor reads as 36px here
       even though the device would honour it. Emulate the finger, then measure. */
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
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
    assertTap(name, 'menu', g1);

    if (!await tap('[data-act="start"]')) errors.push('START: button not found');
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
    assertTap(name, 'play', g2);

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

    /* The hall of fame has to be written by an actual run. A hand-pasted table would
       prove nothing about the gameOver -> store -> showScores path. */
    await ev(`(function(){
      save.best = 0; save.scores = [
        { s: 940, w: 3, d: Date.now() - 86400000, c: 11, t: 63, v: 21 },
        { s: 610, w: 2, d: Date.now() - 172800000, c: 7, t: 41, v: 14 }
      ]; save.longest = 3; save.mostServed = 21; save.longestRun = 63;
      S.mode = 'play'; S.score = 1500; S.runT = 95; S.bestCombo = 21; S.totalServed = 30; S.wave = 4; S.coins = 46;
      gameOver(); showOver(); S.banner = null;
    })()`);
    await waitUntil("!!document.querySelector('[data-act=\"scores\"]')", 2000);
    await shot('over');
    const ov = await ev(`JSON.stringify({
      rank: (document.querySelector('.rank') || {}).textContent || '',
      promoted: !!(document.querySelector('.up') || {}).textContent,
      rows: document.querySelectorAll('#card table tr').length,
      time: document.querySelectorAll('#card table td')[1].textContent
    })`);
    console.log(name, 'over', ov);
    const o = JSON.parse(ov || '{}');
    if (!/HEAD BARISTA/.test(o.rank || '')) errors.push('RANK: ' + ov);
    if (!o.promoted) errors.push('PROMOTE: ' + ov);

    await ev(`document.querySelector('[data-act="scores"]').click()`);
    await waitUntil("S.mode === 'scores'", 1500);
    await shot('board');
    const bd = await ev(`JSON.stringify({
      cols: document.querySelectorAll('.board th').length,
      rows: Math.round(document.querySelectorAll('.board td').length / 6),
      stored: (JSON.parse(localStorage.getItem('cafe-rush-v1')).scores || []).length,
      head: [].slice.call(document.querySelectorAll('.board th')).map(function(x){return x.textContent;}).join('|'),
      first: (function(){ var tr = document.querySelectorAll('.board tr')[1];
        return tr ? [].slice.call(tr.cells).map(function(x){ return x.textContent; }).join('|') : ''; })(),
      note: document.getElementById('card').textContent.indexOf('nothing is uploaded') >= 0,
      /* A sideways phone gives the card 390 pixels. A board that needs scrolling there is
         a board nobody reads, and only this number says so. */
      ovf: (function(){ var el = document.getElementById('overlay'); return el.scrollHeight - el.clientHeight; })(),
      beyond: Math.round(document.getElementById('card').getBoundingClientRect().bottom - innerHeight)
    })`);
    console.log(name, 'board', bd);
    const b = JSON.parse(bd || '{}');
    if (b.cols !== 6 || b.rows !== 3 || b.stored !== 3) errors.push('BOARD: ' + bd);
    if (!b.note) errors.push('BOARD: honesty label missing ' + bd);
    if (b.ovf > 4) errors.push(`BOARD: scrolls ${b.ovf}px at ${name}`);

    /* Back stack, walked with the key Android actually sends. The system bar, the browser
       gesture and a keyboard player all arrive as Escape, so each panel has to answer with
       the same step its own button offers. Escape at the menu and at game over stays silent
       on purpose: that is the signal the APK wrapper reads to let the OS close the app. */
    const esc = () => ev(`(function(){ dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); return S.mode; })()`);
    const W = {};
    W.scores = await esc();
    await waitUntil("S.mode === 'menu'", 1200);
    await ev(`(function(){ dispatchEvent(new KeyboardEvent('keydown',{key:'?',bubbles:true})); })()`);
    await waitUntil("S.mode === 'help'", 1200);
    W.qmark = await esc();
    await ev(`document.querySelector('[data-act=\"start\"]').click()`);
    await waitUntil("S.mode === 'play'", 1500);
    W.play = await esc();
    W.paused = await esc();
    await ev(`document.getElementById('bHelp').click()`);
    await waitUntil("S.mode === 'help'", 1200);
    W.help = await esc();
    await ev(`(function(){ S.mode='play'; S.score=1500; gameOver(); showOver(); })()`);
    await waitUntil("S.mode === 'over'", 1200);
    W.over = await esc();
    console.log(name, 'escape', JSON.stringify(W));
    if (W.scores !== 'menu') errors.push('ESC-BOARD: ' + JSON.stringify(W));
    if (W.qmark !== 'menu') errors.push('QMARK-HELP: ' + JSON.stringify(W));
    if (W.play !== 'pause') errors.push('ESC-PAUSE: ' + JSON.stringify(W));
    if (W.paused !== 'play') errors.push('ESC-RESUME: ' + JSON.stringify(W));
    if (W.help !== 'play') errors.push('ESC-HELP: ' + JSON.stringify(W));
    if (W.over !== 'over') errors.push('ESC-OVER: ' + JSON.stringify(W));

    /* The audio graph is the half of the polish no screenshot can show, so it gets the
       same treatment: fire every cue and prove the clock and the pad actually run. */
    if (name === 'desktop') {
      /* The unlock listener is capture-phase on pointerdown, so a bare click on a button
         never reaches it. Press somewhere neutral first, the way a player does. */
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 4, y: 4, button: 'left', clickCount: 1, buttons: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 4, y: 4, button: 'left', clickCount: 1 });
      await sleep(200);
      /* Per cue, counting real node creation rather than the pan helper. An arpeggio
         scheduled on the audio clock builds its nodes synchronously, so this number
         cannot depend on whether a JS timer happened to fire during the capture. */
      const per = await ev(`(function(){ music(true);
        var co = AC.createOscillator, cb = AC.createBufferSource, n = 0;
        AC.createOscillator = function(){ n++; return co.apply(AC, arguments); };
        AC.createBufferSource = function(){ n++; return cb.apply(AC, arguments); };
        var out = {};
        ['click','serve','coin','bad','leave','wave','buy','over','stamp'].forEach(function(k){
          var b = n; sfx[k](3); out[k] = n - b; });
        var b2 = n; tierSound(3); out.tier = n - b2;
        var b3 = n; steam(0.2, 0.05, 400, 4000); out.steam = n - b3;
        AC.createOscillator = co; AC.createBufferSource = cb;
        return JSON.stringify(out); })()`);
      console.log('cues', per);
      const pc = JSON.parse(per || '{}');
      ['click','serve','coin','bad','leave','wave','buy','over','stamp','tier','steam'].forEach(k => {
        if (!(pc[k] > 0)) errors.push('SILENT CUE ' + k + ' -> ' + per);
      });

      const t0 = await ev('Math.round(AC.currentTime * 1000) / 1000');
      const v1 = await ev('voiceCount');
      /* Headless throttles intervals the way a backgrounded phone does, so wait for a
         sequencer tick instead of assuming one landed inside a fixed sleep. */
      const seqled = await waitUntil(`voiceCount > ${v1}`, 3000);
      const aud = await ev(`JSON.stringify({ state: AC && AC.state, clock: Math.round((AC.currentTime - ${t0}) * 100) / 100,
        pad: !!padNodes, verb: !!verbIn, timer: !!musicTimer, notes: voiceCount - ${v1} })`);
      console.log('audio', aud, 'sequencer:', seqled);
      const r = JSON.parse(aud || '{}');
      if (r.state !== 'running' || !(r.clock > 0.2) || !r.pad || !r.verb || !r.timer) errors.push('AUDIO: ' + aud);
      if (!seqled) errors.push('SEQ: no note scheduled within 3s ' + aud);

      /* The README promises a muted game generates nothing, not merely nothing audible. */
      await ev("S.muted = true; applyMuteGain(); music(true); sfx.serve(4); sfx.coin(); sfx.wave(); tierSound(3);");
      const m0 = await ev('voiceCount');
      await sleep(1200);
      const afterMute = await ev(`voiceCount - ${m0}`);
      if (afterMute !== 0) errors.push('MUTE: ' + afterMute + ' voices created while muted');
      console.log('muted voices created:', afterMute);
      await ev('S.muted = false; applyMuteGain();');

      /* The overlay used to swap to Turkish while the HUD kept its English labels —
         exactly the half-translation that reads as generated. Rename everything, then
         prove no chrome string survived the switch. */
      const HUD = `[ui.kScore.textContent,ui.kTips.textContent,ui.kShift.textContent,ui.help.textContent,ui.mute.textContent,ui.pause.textContent]`;
      const en = await ev('JSON.stringify(' + HUD + ')');
      await ev(`(function(){ lang = 'tr'; applyLang();
        S.combo = 18; S.tier = tierFor(18); S.tierHold = 2; setTierLabel(); })()`);
      const tr = await ev(`JSON.stringify({ hud: ${'${'}0}, tier: document.getElementById('hTier').textContent })`.replace('${0}', HUD));
      console.log('lang en=' + en + ' tr=' + tr);
      const ea = JSON.parse(en || '[]'), ta = JSON.parse(tr || '{}');
      if (!ea.length || ea.join() === (ta.hud || []).join()) errors.push('LANG: HUD unchanged in TR');
      if (ta.tier !== 'YOĞUN SAAT') errors.push('LANG: tier chip not localised -> ' + ta.tier);
      await ev(`(function(){ S.combo = 0; S.tier = 0; S.tierHold = 0; setTierLabel();
        lang = 'en'; applyLang(); })()`);

      /* ---------- design contract, measured by a bot ----------
         Everything below steps update(1/60) by hand with the rAF loop stopped, so
         "reachable in five minutes" is a measurement, not an aspiration. If a perfect
         bot cannot hit the top rank, the rank is fiction. If a careless player cannot
         recover, the difficulty is punishment, not curve. */
      await ev(`(function(){ if (!window.__stepped) { window.requestAnimationFrame = function(){ return 0; }; window.__stepped = 1; } })()`);
      await ev("localStorage.clear(); save = { scores: [], scoresM: [] }; store.write(save);");

      const SERVE_BOT = `
        var c = S.customers.filter(function(x){ return x.state === 'waiting'; })
          .sort(function(a,b){ return a.patience/a.maxPatience - b.patience/b.maxPatience; })[0];
        if (c) serve(c.order.id);
        var tr = S.trays[0]; if (tr) tr.t = tr.dur;`;

      const wrong = JSON.parse(await ev(`(function(){
        startRun();
        for (var i = 0; i < 40; i++) { update(1/60); serve('no-such-item'); }
        return JSON.stringify({ mistakes:S.mistakes, lives:S.lives, strays:S.strays, combo:S.combo, mode:S.mode });
      })()`) || '{}');
      console.log('bot wrong-taps', JSON.stringify(wrong));
      if (wrong.mistakes !== 40 || wrong.lives !== 3 || wrong.mode !== 'play') errors.push('WRONGTAP: ' + JSON.stringify(wrong));

      const refund = JSON.parse(await ev(`(function(){
        startRun(); S.lives = 1; S.strays = 2; setLives();
        var clearedAt = -1;
        for (var i = 0; i < 60 * 180 && S.combo < 28; i++) {
          S.customers.forEach(function(x){ if (x.state === 'waiting') x.patience = x.maxPatience; });
          update(1/60);
          if (S.mode === 'shop') { overlayOff(); S.mode = 'play'; }
          if (clearedAt < 0 && S.strays === 0) clearedAt = S.combo;
          ${SERVE_BOT}
        }
        return JSON.stringify({ combo:S.combo, lives:S.lives, refunds:S.refunds, clearedAt:clearedAt, mode:S.mode });
      })()`) || '{}');
      console.log('bot refund', JSON.stringify(refund));
      if (!(refund.lives === 3 && refund.refunds === 2)) errors.push('REFUND: ' + JSON.stringify(refund));
      if (!(refund.clearedAt >= 4 && refund.clearedAt <= 10)) errors.push('TABCLEAR: ' + JSON.stringify(refund));

      const perfect = JSON.parse(await ev(`(function(){
        startRun();
        var t = 0, marks = [0], last = 1;
        for (var i = 0; i < 60 * 300; i++) {
          update(1/60); t += 1/60;
          if (S.mode === 'shop') { overlayOff(); S.mode = 'play'; }
          if (S.mode !== 'play') break;
          if (S.wave !== last) { marks.push(Math.round(t)); last = S.wave; }
          ${SERVE_BOT}
        }
        return JSON.stringify({ score:S.score, best:S.bestCombo, wave:S.wave, lives:S.lives, marks:marks.slice(0,7), t:Math.round(t), mode:S.mode });
      })()`) || '{}');
      console.log('bot perfect(300s)', JSON.stringify(perfect));
      const rankAts = JSON.parse(await ev('JSON.stringify(RANKS.map(function(r){ return r.at; }))') || '[]');
      const tierAts = JSON.parse(await ev('JSON.stringify(RUSH_TIERS.map(function(r){ return r.at; }))') || '[]');
      if (perfect.mode !== 'play') errors.push('BOT: perfect run ended early ' + JSON.stringify(perfect));
      if (!(perfect.score >= Math.max.apply(null, rankAts))) errors.push('RANK-REACH: top rank ' + Math.max.apply(null, rankAts) + ' > 300s bot ' + perfect.score);
      if (!(perfect.best >= Math.max.apply(null, tierAts))) errors.push('TIER-REACH: top tier ' + Math.max.apply(null, tierAts) + ' > bot streak ' + perfect.best);

      const idle = JSON.parse(await ev(`(function(){
        startRun();
        var t = 0, firstStamp = -1, l0 = S.lives;
        for (var i = 0; i < 60 * 120; i++) {
          update(1/60); t += 1/60;
          if (S.mode !== 'play') break;
          if (firstStamp < 0 && S.lives < l0) firstStamp = Math.round(t);
        }
        return JSON.stringify({ mode:S.mode, lives:S.lives, missed:S.missed, firstStamp:firstStamp, t:Math.round(t) });
      })()`) || '{}');
      console.log('bot idle-death', JSON.stringify(idle));
      if (!(idle.mode === 'over' && idle.missed >= 9)) errors.push('IDLE-DEATH: ' + JSON.stringify(idle));
      if (!(idle.firstStamp >= 15)) errors.push('WARMUP: first stamp peeled at ' + idle.firstStamp + 's < 15s');

      const recover = JSON.parse(await ev(`(function(){
        startRun();
        var t = 0;
        while (S.mode === 'play' && S.missed < 6) { update(1/60); t += 1/60; }
        var livesAtMiss = S.lives, survived = S.mode === 'play';
        while (S.mode === 'play' && S.bestCombo < 28) {
          S.customers.forEach(function(x){ if (x.state === 'waiting') x.patience = x.maxPatience; });
          update(1/60); t += 1/60;
          if (S.mode === 'shop') { overlayOff(); S.mode = 'play'; }
          ${SERVE_BOT}
        }
        var healed = S.lives, refunds = S.refunds;
        while (S.mode === 'play') update(1/60);
        var sv = JSON.parse(localStorage.getItem('cafe-rush-v1') || '{}');
        return JSON.stringify({ survived:survived, livesAtMiss:livesAtMiss, healed:healed, refunds:refunds,
          mode:S.mode, score:S.score, stored:(sv.scores || []).length, bestStreak:sv.bestStreak || 0, runs:sv.runs || 0 });
      })()`) || '{}');
      console.log('bot early-miss recovery', JSON.stringify(recover));
      if (!(recover.survived && recover.livesAtMiss === 1)) errors.push('EARLY-MISS: ' + JSON.stringify(recover));
      if (!(recover.healed === 3 && recover.refunds === 2)) errors.push('RECOVERY: ' + JSON.stringify(recover));
      if (!(recover.mode === 'over' && recover.stored >= 1 && recover.bestStreak >= 28 && recover.runs >= 1)) errors.push('SAVE: ' + JSON.stringify(recover));

      const mara = JSON.parse(await ev(`(function(){
        var sv0 = JSON.parse(localStorage.getItem('cafe-rush-v1') || '{}');
        var b = { s: (sv0.scores || []).length, m: (sv0.scoresM || []).length };
        startRun(true);
        var shop = false;
        while (S.mode === 'play' && S.wave < 3) {
          S.customers.forEach(function(x){ if (x.state === 'waiting') x.patience = x.maxPatience; });
          update(1/60);
          if (S.mode === 'shop') { shop = true; break; }
          ${SERVE_BOT}
        }
        var wave = S.wave, modeMid = S.mode;
        while (S.mode === 'play') update(1/60);
        var sv = JSON.parse(localStorage.getItem('cafe-rush-v1') || '{}');
        return JSON.stringify({ shop:shop, wave:wave, modeMid:modeMid, mode:S.mode,
          sAdd:(sv.scores || []).length - b.s, mAdd:(sv.scoresM || []).length - b.m, best:sv.best || 0 });
      })()`) || '{}');
      console.log('bot marathon', JSON.stringify(mara));
      if (mara.shop) errors.push('MARATHON-SHOP: ' + JSON.stringify(mara));
      if (!(mara.mode === 'over' && mara.sAdd === 0 && mara.mAdd === 1)) errors.push('MARATHON-SAVE: ' + JSON.stringify(mara));

      const tabs = JSON.parse(await ev(`(function(){
        var out = {};
        S.btab = 'runs'; S.bmode = 'classic'; showScores();
        out.tabsN = document.querySelectorAll('.tab').length;
        document.querySelector('[data-tab="records"]').click();
        out.tiles = document.querySelectorAll('.rec').length;
        document.querySelector('[data-tab="ranks"]').click();
        out.ladder = document.querySelectorAll('.ladder tr').length - 1;
        out.got = document.querySelectorAll('.ladder tr.got').length;
        document.querySelector('[data-tab="runs"]').click();
        document.querySelector('[data-mode="marathon"]').click();
        out.mRows = document.querySelectorAll('.board tbody tr, .board tr:not(:first-child)').length;
        out.ovf = document.getElementById('overlay').scrollHeight - document.getElementById('overlay').clientHeight;
        out.ox = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        S.btab = 'runs'; S.bmode = 'classic';
        return JSON.stringify(out);
      })()`) || '{}');
      console.log('board tabs', JSON.stringify(tabs));
      if (!(tabs.tabsN === 3 && tabs.tiles === 6 && tabs.ladder === 6 && tabs.got >= 1)) errors.push('TABS: ' + JSON.stringify(tabs));
      if (!(tabs.mRows >= 1 && tabs.ovf <= 4 && tabs.ox <= 0)) errors.push('TABS-BOX: ' + JSON.stringify(tabs));

      const fresh = JSON.parse(await ev(`(function(){
        localStorage.clear();
        location.reload();
        return '{}';
      })()`) || '{}');
      await sleep(1400);
      const empty = JSON.parse(await ev(`(function(){
        var out = {};
        showMenu();
        out.scoresBtn = !!document.querySelector('[data-act="scores"]');
        showScores();
        var card = document.getElementById('card');
        out.noRuns = card.textContent.indexOf('No runs yet.') >= 0;
        document.querySelector('[data-tab="records"]').click();
        out.recFirst = (document.querySelector('.rec b') || {}).textContent;
        document.querySelector('[data-tab="ranks"]').click();
        out.got = document.querySelectorAll('.ladder tr.got').length;
        out.stored = (JSON.parse(localStorage.getItem('cafe-rush-v1') || '{}').scores || []).length;
        S.btab = 'runs'; showMenu();
        return JSON.stringify(out);
      })()`) || '{}');
      console.log('fresh install', JSON.stringify(empty));
      if (!(empty.stored === 0 && empty.noRuns && empty.got === 0 && empty.recFirst === '0')) errors.push('FRESH: ' + JSON.stringify(empty));
      if (empty.scoresBtn) errors.push('FRESH-MENU: high scores button shown with zero runs');
    }
  }

  console.log('HATALAR:', errors.length ? errors.join('\n  ') : 'yok');
  chrome.kill();
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); chrome.kill(); process.exit(1); });
