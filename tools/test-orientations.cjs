/* CAFE RUSH orientation gate: seven viewports, both ways round, with a notch faked on.
   The existing shots-cafe.cjs proves the game logic; this proves the layout claims the
   README makes. Three measurements, because a screenshot cannot show a clipped glyph:

     1. every fillText the game issues, resolved through the live CTM to CSS pixels,
        tested against the canvas box and the resolved safe-area insets;
     2. every leaf of DOM chrome, tested for horizontal overflow and for sitting under
        a notch or a home bar (env(safe-area-inset-*) is read back from the page);
     3. the decoded PNG, for where the room actually landed and how much of the screen
        it uses rather than a letterbox band.

     node tools/test-orientations.cjs
     ONLY=android-portrait node tools/test-orientations.cjs
*/
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const GAME = 'file://' + path.join(ROOT, 'index.html');
const OUT = process.env.OUT || path.join(ROOT, 'shots', 'orientations');
const UDD = process.env.UDD || path.join(process.env.TMPDIR || '/tmp', 'cafe-orient-chrome');
const PORT = 9412;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

fs.rmSync(UDD, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: 'iphone-portrait', w: 390, h: 844, mobile: true, touch: true,
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    insets: { top: 47, left: 0, right: 0, bottom: 34 } },
  { name: 'iphone-landscape', w: 844, h: 390, mobile: true, touch: true,
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    insets: { top: 0, left: 47, right: 47, bottom: 21 } },
  { name: 'android-portrait', w: 360, h: 640, mobile: true, touch: true,
    ua: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
    insets: { top: 24, left: 0, right: 0, bottom: 48 } },
  { name: 'android-landscape', w: 640, h: 360, mobile: true, touch: true,
    ua: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
    insets: { top: 0, left: 24, right: 24, bottom: 24 } },
  { name: 'tablet-portrait', w: 768, h: 1024, mobile: true, touch: true, ua: null, insets: null },
  { name: 'tablet-landscape', w: 1024, h: 768, mobile: true, touch: true, ua: null, insets: null },
  { name: 'desktop', w: 1440, h: 900, mobile: false, touch: false, ua: null, insets: null },
];

const RECORDER = `(function(){
  var P = CanvasRenderingContext2D.prototype;
  var of = P.fillText, os = P.strokeText;
  window.__labels = [];
  function box(ctx, text, x, y) {
    try {
      var cv = ctx.canvas;
      var cw = cv.clientWidth || cv.width;
      var dpr = cv.width / (cw || 1);
      var m = ctx.getTransform();
      var mt = ctx.measureText(String(text));
      var asc = mt.actualBoundingBoxAscent, desc = mt.actualBoundingBoxDescent;
      var lef = mt.actualBoundingBoxLeft, rig = mt.actualBoundingBoxRight;
      if (!isFinite(asc) || !isFinite(desc) || !isFinite(lef) || !isFinite(rig)) {
        var mm2 = (ctx.font || '16px').match(/([0-9.]+)(px|em)/);
        var size = mm2 ? parseFloat(mm2[1]) * (mm2[2] === 'em' ? 16 : 1) : 16;
        var al = ctx.textAlign, bl = ctx.textBaseline;
        lef = al === 'center' ? mt.width / 2 : (al === 'right' || al === 'end') ? mt.width : 0;
        rig = lef + mt.width;
        asc = bl === 'top' ? 0 : bl === 'middle' ? size / 2 : size * 0.8;
        desc = bl === 'top' ? size : bl === 'middle' ? size / 2 : size * 0.25;
      }
      var pts = [[x - lef, y - asc], [x + rig, y - asc], [x - lef, y + desc], [x + rig, y + desc]];
      var X0 = 1e9, Y0 = 1e9, X1 = -1e9, Y1 = -1e9;
      for (var i = 0; i < 4; i++) {
        var px = m.a * pts[i][0] + m.c * pts[i][1] + m.e;
        var py = m.b * pts[i][0] + m.d * pts[i][1] + m.f;
        if (px < X0) X0 = px; if (px > X1) X1 = px;
        if (py < Y0) Y0 = py; if (py > Y1) Y1 = py;
      }
      var fm = (ctx.font || '16px').match(/([0-9.]+)(px|em)/);
      var fUser = fm ? parseFloat(fm[1]) * (fm[2] === 'em' ? 16 : 1) : 16;
      window.__labels.push({
        t: String(text).slice(0, 26),
        x0: +(X0 / dpr).toFixed(1), y0: +(Y0 / dpr).toFixed(1),
        x1: +(X1 / dpr).toFixed(1), y1: +(Y1 / dpr).toFixed(1),
        fpx: +(fUser * Math.abs(m.a) / dpr).toFixed(1),
        hpx: +((Y1 - Y0) / dpr).toFixed(1), wpx: +((X1 - X0) / dpr).toFixed(1)
      });
    } catch (e) { window.__labels.push({ t: String(text).slice(0, 26), err: String(e).slice(0, 60) }); }
  }
  P.fillText = function (t, x, y) { box(this, t, x, y); return of.apply(this, arguments); };
  P.strokeText = function (t, x, y) { box(this, t, x, y); return os.apply(this, arguments); };
})();`;

const ENV_PROBE = `(function(){
  var d=document.createElement('div');
  d.style.cssText='position:fixed;top:0;left:0;width:0;height:0;pointer-events:none;'
    +'padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);'
    +'padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);';
  document.body.appendChild(d);
  var c=getComputedStyle(d);
  var out={top:c.paddingTop,right:c.paddingRight,bottom:c.paddingBottom,left:c.paddingLeft};
  d.remove();
  return JSON.stringify(out);
})()`;

const GEOM = `(function(){
  var iw=innerWidth, ih=innerHeight, off=[];
  var els=[].slice.call(document.querySelectorAll('body *'));
  function tag(el){
    if(el.id) return '#'+el.id;
    if(typeof el.className==='string'&&el.className) return '.'+el.className.trim().split(/\\s+/)[0];
    return el.tagName.toLowerCase();
  }
  function shown(el){
    var p=el;
    while(p&&p!==document.documentElement){var c=getComputedStyle(p);
      if(c.display==='none'||c.visibility==='hidden'||+c.opacity===0) return false; p=p.parentElement;}
    return true;
  }
  var leaves=[];
  els.forEach(function(el){
    var t=(el.textContent||'').trim();
    if(!t||el.childElementCount||!shown(el)) return;
    var r=el.getBoundingClientRect();
    if(!r.width||!r.height) return;
    leaves.push({ tag:tag(el), t:t.slice(0,18), l:r.left, r:r.right, tp:r.top, b:r.bottom,
                  f:parseFloat(getComputedStyle(el).fontSize) });
  });
  leaves.forEach(function(v){
    if(v.r>iw+0.5||v.l<-0.5||v.b>ih+0.5||v.tp<-0.5)
      off.push(v.tag+' L'+Math.round(v.l)+' R'+Math.round(v.r)+' T'+Math.round(v.tp)+' B'+Math.round(v.b)+' "'+v.t+'"');
  });
  var cv=document.getElementById('game').getBoundingClientRect();
  var hud=document.querySelector('.hud').getBoundingClientRect();
  var card=document.getElementById('card').getBoundingClientRect();
  var ov=document.getElementById('overlay');
  var chips=[].slice.call(document.querySelectorAll('.tbtn')).map(function(b){
    var r=b.getBoundingClientRect(); return Math.round(Math.min(r.width,r.height)); });
  return JSON.stringify({
    iw:iw, ih:ih, leaves: leaves.map(function(v){return {tag:v.tag,t:v.t,l:Math.round(v.l),r:Math.round(v.r),tp:Math.round(v.tp),b:Math.round(v.b),f:v.f};}),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    bodyOverflowX: document.body.scrollWidth - document.body.clientWidth,
    docW: [document.documentElement.scrollWidth, document.documentElement.clientWidth],
    pageScrolls: document.documentElement.scrollHeight - ih,
    textOffscreen: off,
    minDomFont: leaves.length ? +Math.min.apply(null, leaves.map(function(v){return v.f;})).toFixed(1) : -1,
    canvas: [Math.round(cv.left),Math.round(cv.top),Math.round(cv.width),Math.round(cv.height)],
    offCenter: [Math.round(cv.left+cv.width/2-iw/2), Math.round(cv.top+cv.height/2-ih/2)],
    areaPct: Math.round(cv.width*cv.height/(iw*ih)*100),
    hudBottom: Math.round(hud.bottom), hudTop: Math.round(hud.top),
    card: { l:Math.round(card.left), r:Math.round(card.right), t:Math.round(card.top), b:Math.round(card.bottom),
            ox: document.getElementById('card').scrollWidth - document.getElementById('card').clientWidth,
            oy: document.getElementById('card').scrollHeight - document.getElementById('card').clientHeight },
    overlayScroll: [ov.scrollHeight - ov.clientHeight, ov.scrollWidth - ov.clientWidth],
    overlayOn: ov.classList.contains('on'),
    smallestTap: chips.length ? Math.min.apply(null, chips) : 0,
    design: [W, H, PORTRAIT ? 'portrait' : 'landscape', 'TS=' + (+TS.toFixed(2))]
  });
})()`;

const LABELS = `(function(){
  var out=[], seen={};
  (window.__labels||[]).forEach(function(l){
    if(l.err){ out.push(l); return; }
    var k=l.t+'@'+l.x0+','+l.y0;
    if(seen[k]) return; seen[k]=1; out.push(l);
  });
  var cv=document.getElementById('game');
  return JSON.stringify({ drawn:(window.__labels||[]).length, uniq:out.length,
    box:[cv.clientWidth, cv.clientHeight], labels: out });
})()`;

function pngDecode(buf) {
  let o = 8, w = 0, h = 0, colorType = 6, interlace = 0; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8);
    const data = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      if (data[8] !== 8) throw new Error('bit depth ' + data[8]); colorType = data[9]; interlace = data[12]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  if (interlace !== 0) throw new Error('interlaced PNG');
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType];
  if (!ch) throw new Error('color type ' + colorType);
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * ch;
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)];
    const cur = out.subarray(y * stride, (y + 1) * stride);
    raw.copy(cur, 0, y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const prev = y ? out.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      if (ft === 1) cur[i] = (cur[i] + a) & 255;
      else if (ft === 2) cur[i] = (cur[i] + b) & 255;
      else if (ft === 3) cur[i] = (cur[i] + ((a + b) >> 1)) & 255;
      else if (ft === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        cur[i] = (cur[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      } else if (ft !== 0) throw new Error('filter ' + ft);
    }
  }
  return { w, h, ch, data: out };
}

/* The page background is the letterbox colour, so "not the dominant colour" is the
   honest definition of the drawn room: its box is what the player actually gets. */
function pngStats(img) {
  const { w, h, ch, data } = img, counts = new Map();
  for (let i = 0; i < data.length; i += ch) {
    const k = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  let bg = 0, best = -1;
  counts.forEach((v, k) => { if (v > best) { best = v; bg = k; } });
  const br = (bg >> 16) & 255, bgr = (bg >> 8) & 255, bb = bg & 255;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, ink = 0;
  let bsum = 0, bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
  const edge = [0, 0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * ch, R = data[i], G = data[i + 1], B = data[i + 2];
    if (Math.abs(R - br) + Math.abs(G - bgr) + Math.abs(B - bb) > 30) {
      ink++;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x < 2) edge[0]++; else if (x >= w - 2) edge[1]++;
      if (y < 2) edge[2]++; else if (y >= h - 2) edge[3]++;
    }
    if (0.299 * R + 0.587 * G + 0.114 * B > 170) {
      bsum++;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
      if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
  }
  return { dev: [w, h], bg: '#' + [br, bgr, bb].map(v => v.toString(16).padStart(2, '0')).join(''),
    inkPct: +(ink / (w * h) * 100).toFixed(1), inkBox: x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1],
    edgeInk: edge, brightPct: +(bsum / (w * h) * 100).toFixed(2),
    brightBox: bsum ? [bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1] : null };
}

const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${UDD}`, '--no-first-run', '--disable-gpu', '--mute-audio',
  '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let t = null;
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
      t = await r.json(); if (t.webSocketDebuggerUrl) break; } catch (e) {}
    await sleep(250);
  }
  if (!t) throw new Error('chrome bulunamadi');

  const errors = [], results = [];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(res => ws.addEventListener('open', res));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', m2 => {
    const m = JSON.parse(m2.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      errors.push('EXC: ' + (d.exception && d.exception.description ? d.exception.description.split('\n')[0] : d.text));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push('console: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 140));
    }
  });
  /* A CDP command that never answers must not park the whole run: every wait here is
     bounded, and a timeout is reported as a failure rather than swallowed. */
  const send = (method, params = {}, ms = 25000) => new Promise((res, rej) => {
    const i = ++id;
    const to = setTimeout(() => { pending.delete(i); rej(new Error('CDP timeout: ' + method)); }, ms);
    pending.set(i, r => { clearTimeout(to); res(r); });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const ev = async expr => {
    let r;
    try { r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); }
    catch (e) { errors.push('EVAL-TIMEOUT: ' + e.message + ' :: ' + expr.slice(0, 60)); return null; }
    const inner = r && r.result ? r.result : {};
    if (inner.exceptionDetails) {
      errors.push('EVAL: ' + (inner.exceptionDetails.exception
        ? (inner.exceptionDetails.exception.description || inner.exceptionDetails.exception.value || '').split('\n')[0]
        : inner.exceptionDetails.text));
      return null;
    }
    return inner.result ? inner.result.value : null;
  };
  /* Headless stops driving rAF when nothing forces a paint, so a bare double-raf await
     parks the run forever. Race it against a timer, the way shots-cafe.cjs already does. */
  const frames = () => send('Runtime.evaluate', {
    expression: 'Promise.race([new Promise(function(r){requestAnimationFrame(function(){requestAnimationFrame(r);});}),new Promise(function(r){setTimeout(r,1500);})])',
    awaitPromise: true, returnByValue: true });
  const shot = async file => {
    await send('Page.captureScreenshot', { format: 'jpeg', quality: 5 }).catch(() => {});
    await frames();
    const s = await send('Page.captureScreenshot', { format: 'png' });
    const buf = Buffer.from(s.result.data, 'base64');
    fs.writeFileSync(path.join(OUT, file), buf);
    return pngStats(pngDecode(buf));
  };
  const clearLabels = () => ev('window.__labels = []; 1');
  /* Headless parks the game's rAF chain until something demands a frame, and a parked chain
     means zero recorded fillText calls — which silently turns every canvas-text assert into a
     no-op. Forcing a few cheap captures is what actually pumps the loop. */
  const pump = async () => {
    for (let i = 0; i < 3; i++) {
      await send('Page.captureScreenshot', { format: 'jpeg', quality: 1 }).catch(() => {});
      await frames();
    }
  };
  /* A synthetic element.click() carries no user activation, so the audio clock stays
     locked and the start path behaves differently from a real thumb. */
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
  await send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });

  let insetSupport = 'yes';
  const setInsets = async insets => {
    const r = await send('Emulation.setSafeAreaInsetsOverride',
      { insets: insets || { top: 0, left: 0, right: 0, bottom: 0 } });
    if (r && r.error) insetSupport = 'UNSUPPORTED: ' + r.error.message;
  };

  const only = process.env.ONLY ? process.env.ONLY.split(',').map(s => s.trim()) : null;
  const minFontFloor = 9;   /* CSS px; cafe-rush's own F() floors canvas type at 9 */
  const tapFloor = 44;

  for (const v of VIEWPORTS) {
    if (only && !only.includes(v.name)) continue;
    const fail = [];
    const rep = { vp: v.name, size: v.w + 'x' + v.h, portrait: v.h >= v.w, frames: {}, notes: [] };

    await send('Emulation.setTouchEmulationEnabled', { enabled: v.touch, maxTouchPoints: v.touch ? 5 : 1 });
    await send('Emulation.setDeviceMetricsOverride', { width: v.w, height: v.h, deviceScaleFactor: 2, mobile: v.mobile });
    await send('Network.setUserAgentOverride', { userAgent: v.ua ||
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' });
    await setInsets(v.insets);
    await send('Page.navigate', { url: GAME });
    await sleep(1500);
    await ev('S.reduced = false; save.reduced = false; applyLang();');
    await sleep(200);

    const env = JSON.parse(await ev(ENV_PROBE) || '{}');
    rep.notes.push('env()=' + ['top', 'right', 'bottom', 'left'].map(k => k[0] + ':' + (env[k] || '0')).join(' '));
    const S = {
      top: Math.max(v.insets ? v.insets.top : 0, parseFloat(env.top) || 0),
      right: Math.max(v.insets ? v.insets.right : 0, parseFloat(env.right) || 0),
      bottom: Math.max(v.insets ? v.insets.bottom : 0, parseFloat(env.bottom) || 0),
      left: Math.max(v.insets ? v.insets.left : 0, parseFloat(env.left) || 0)
    };
    if (v.insets && v.insets.top && Math.abs((parseFloat(env.top) || 0) - v.insets.top) > 1) {
      fail.push(`SAFE-AREA-CSS: set ${v.insets.top}px top, env(safe-area-inset-top) resolved ${env.top}`);
    }

    const check = (tag, g, L, px, field) => {
      const sc = px.dev[0] / (g.iw || px.dev[0]);
      const rec = { shotPx: px.dev.join('x'), bg: px.bg, inkPct: px.inkPct,
        inkBoxCss: px.inkBox && px.inkBox.map(n => Math.round(n / sc)), edgeInkPx: px.edgeInk };

      if (g.overflowX !== 0) fail.push(`OVERFLOW-X ${tag}: scrollWidth ${g.docW[0]} vs clientWidth ${g.docW[1]}`);
      if (g.bodyOverflowX) fail.push(`BODY-OVERFLOW-X ${tag}: ${g.bodyOverflowX}px`);
      if (g.pageScrolls > 0) fail.push(`PAGE-SCROLLS ${tag}: +${g.pageScrolls}px`);
      if ((g.textOffscreen || []).length) fail.push(`TEXT-OFFSCREEN ${tag}: ${g.textOffscreen.join(' , ')}`);
      if (g.minDomFont >= 0 && g.minDomFont < minFontFloor) fail.push(`TINY-DOM ${tag}: ${g.minDomFont}px`);

      /* DOM chrome under the notch / home bar. The HUD row is the only thing a player
         has to read mid-shift, and in landscape it is pinned to both side edges. */
      const badDom = (g.leaves || []).filter(l =>
        l.tp < S.top - 0.5 || l.b > g.ih - S.bottom + 0.5 || l.l < S.left - 0.5 || l.r > g.iw - S.right + 0.5);
      if (badDom.length) fail.push(`DOM-UNDER-INSET ${tag}: ` + badDom.slice(0, 5).map(l =>
        `${l.tag} "${l.t}" [${l.l},${l.tp}..${l.r},${l.b}] vs safe [${Math.round(S.left)},${Math.round(S.top)}..${Math.round(g.iw - S.right)},${Math.round(g.ih - S.bottom)}]`).join(' | '));

      const [cw, ch] = L.box || [0, 0];
      if (field && !(L.labels || []).length) fail.push(`NO-LABELS ${tag}: the recorder captured zero fillText calls, so the canvas text/inset asserts did not run for this frame`);
      const cut = (L.labels || []).filter(l => !l.err && (l.x0 < -0.5 || l.y0 < -0.5 || l.x1 > cw + 0.5 || l.y1 > ch + 0.5));
      if (cut.length) fail.push(`CLIPPED ${tag}: ` + cut.slice(0, 5).map(l =>
        `"${l.t}" box[${l.x0},${l.y0}..${l.x1},${l.y1}] vs canvas ${cw}x${ch}`).join(' | '));
      const probeErr = (L.labels || []).filter(l => l.err);
      if (probeErr.length) fail.push(`LABEL-PROBE ${tag}: ${probeErr[0].err}`);
      const inSet = (L.labels || []).filter(l => !l.err &&
        (l.y0 < S.top - 0.5 || l.y1 > ch - S.bottom + 0.5 || l.x0 < S.left - 0.5 || l.x1 > cw - S.right + 0.5));
      if (inSet.length) fail.push(`CANVAS-UNDER-INSET ${tag}: ` + inSet.slice(0, 5).map(l =>
        `"${l.t}" box[${l.x0},${l.y0}..${l.x1},${l.y1}] vs safe [${Math.round(S.left)},${Math.round(S.top)}..${Math.round(cw - S.right)},${Math.round(ch - S.bottom)}]`).join(' | '));

      const sizes = (L.labels || []).filter(l => !l.err && l.fpx > 0).map(l => l.fpx);
      if (sizes.length) {
        rec.smallestFont = +Math.min.apply(null, sizes).toFixed(1);
        rec.labels = L.uniq;
        if (rec.smallestFont < minFontFloor) fail.push(`TINY ${tag}: smallest drawn label ${rec.smallestFont}px CSS`);
      }
      if (field) {
        rec.canvas = g.canvas; rec.canvasOffCenter = g.offCenter; rec.canvasAreaPct = g.areaPct;
        rec.design = g.design;
        if (g.offCenter[0] !== 0) fail.push(`CANVAS-OFF-CENTER ${tag}: horizontal ${g.offCenter[0]} px in a ${g.iw}px viewport`);
        if (px.inkBox && Math.max(px.inkBox[2], px.inkBox[3]) / sc < Math.min(g.iw, g.ih) * 0.55) {
          fail.push(`TINY-FIELD ${tag}: the room only spans ${Math.round(px.inkBox[2] / sc)}x${Math.round(px.inkBox[3] / sc)} CSS px of ${g.iw}x${g.ih} (canvas ${g.areaPct}% of the viewport)`);
        }
      }
      if (v.touch && g.smallestTap < tapFloor) fail.push(`TAP ${tag}: smallest HUD button ${g.smallestTap}px < ${tapFloor}`);
      rep.frames[tag] = rec;
    };

    const gm = JSON.parse(await ev(GEOM) || '{}');
    const pm = await shot(`${v.name}-menu.png`);
    check('menu', gm, JSON.parse(await ev(LABELS) || '{}'), pm, false);
    rep.notes.push('design=' + JSON.stringify(gm.design) + ' canvas=' + JSON.stringify(gm.canvas) +
      ' areaPct=' + gm.areaPct + ' hudBottom=' + gm.hudBottom);
    if (gm.overlayOn) {
      if (gm.card.ox > 0) fail.push(`MENU-CARD-X ${v.name}: card is ${gm.card.ox}px wider than itself`);
      if (gm.card.b > v.h - 2 || gm.card.t < 2) fail.push(`MENU-CARD-V ${v.name}: card ${gm.card.t}..${gm.card.b} in ${v.h}`);
      if (gm.overlayScroll[0] > 4) fail.push(`MENU-SCROLLS ${v.name}: overlay needs ${gm.overlayScroll[0]}px`);
    }

    await clearLabels();
    if (!await tap('[data-act="start"]')) fail.push('START: button not found');
    await sleep(2600);
    await ev(`(function(){
      if (S.mode !== 'play') return;
      S.score = 1240; S.coins = 18; S.wave = 3; S.lives = 3; S.combo = 41;
      S.tier = tierFor(41); S.tierHold = 2; setTierLabel();
      for (var i = 0; i < 5; i++) spawn();
      ui.score.textContent = S.score; ui.coins.textContent = S.coins;
      ui.wave.textContent = S.wave; ui.combo.textContent = 'x3'; setLives();
      S.banner = null; S.customers.forEach(function(x){ x.patience = x.maxPatience; });
      if (S.customers[1]) S.customers[1].type = 'golden';
      if (S.customers[3]) S.customers[3].type = 'rush';
    })()`);
    await sleep(400);
    await frames();
    const gp = JSON.parse(await ev(GEOM) || '{}');
    const pp = await shot(`${v.name}-play.png`);
    await pump();
    check('play', gp, JSON.parse(await ev(LABELS) || '{}'), pp, true);
    rep.notes.push('tierChip=' + await ev(`(function(){var r=document.getElementById('hTier').getBoundingClientRect();
      return document.getElementById('hTier').textContent.trim()+' ['+Math.round(r.left)+','+Math.round(r.top)+'..'+Math.round(r.right)+','+Math.round(r.bottom)+']';})()`));

    /* The shift banner is the widest thing the canvas ever draws. If it does not fit,
       this is where it shows. */
    await clearLabels();
    await ev(`banner(tf('bannerShift', { n: 12 }))`);
    await sleep(300);
    await frames();
    const gw = JSON.parse(await ev(GEOM) || '{}');
    const pw = await shot(`${v.name}-wave.png`);
    await pump();
    check('wave', gw, JSON.parse(await ev(LABELS) || '{}'), pw, true);

    await clearLabels();
    await ev(`(function(){
      save.best = 0; save.scores = [
        { s: 940, w: 3, d: Date.now() - 86400000, c: 11, t: 63, v: 21 },
        { s: 610, w: 2, d: Date.now() - 172800000, c: 7, t: 41, v: 14 }
      ]; save.longest = 3; save.mostServed = 21; save.longestRun = 63;
      S.mode = 'play'; S.score = 1500; S.runT = 95; S.bestCombo = 21; S.totalServed = 30; S.wave = 4; S.coins = 46;
      gameOver(); showOver(); S.banner = null;
    })()`);
    await sleep(500);
    const go = JSON.parse(await ev(GEOM) || '{}');
    const po = await shot(`${v.name}-over.png`);
    await pump();
    check('over', go, JSON.parse(await ev(LABELS) || '{}'), po, false);
    if (go.card.b > v.h - 2 || go.card.t < 2) fail.push(`OVER-CARD ${v.name}: ${go.card.t}..${go.card.b} in ${v.h}`);
    if (go.overlayScroll[0] > 4) fail.push(`OVER-SCROLLS ${v.name}: ${go.overlayScroll[0]}px`);
    if (go.card.ox > 0) fail.push(`OVER-CARD-X ${v.name}: ${go.card.ox}px`);

    await clearLabels();
    await ev(`document.querySelector('[data-act="scores"]').click()`);
    await sleep(400);
    const gb = JSON.parse(await ev(GEOM) || '{}');
    const pb = await shot(`${v.name}-board.png`);
    await pump();
    check('board', gb, JSON.parse(await ev(LABELS) || '{}'), pb, false);
    if (gb.overlayScroll[0] > 4) fail.push(`BOARD-SCROLLS ${v.name}: ${gb.overlayScroll[0]}px`);
    if (gb.overlayScroll[1] > 0) fail.push(`BOARD-SCROLLS-X ${v.name}: ${gb.overlayScroll[1]}px`);
    if (gb.card.ox > 0) fail.push(`BOARD-CARD-X ${v.name}: table is ${gb.card.ox}px wider than the card`);
    if (gb.card.b > v.h - 2 || gb.card.t < 2) fail.push(`BOARD-CARD-V ${v.name}: ${gb.card.t}..${gb.card.b} in ${v.h}`);
    rep.notes.push('board rows=' + await ev('document.querySelectorAll(".board tr").length') +
      ' card=' + JSON.stringify(gb.card));

    rep.status = fail.length ? 'FAIL' : 'PASS';
    rep.fail = fail;
    results.push(rep);
    errors.push(...fail.map(f => v.name + ' ' + f));
    console.log('==== ' + v.name + ' ' + v.w + 'x' + v.h + ' -> ' + rep.status);
    rep.notes.forEach(n => console.log('   · ' + n));
    for (const k of Object.keys(rep.frames)) console.log('   ' + k.padEnd(5) + ' ' + JSON.stringify(rep.frames[k]));
    fail.forEach(f => console.log('   !! ' + f));
  }

  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ insetSupport, results }, null, 1));
  console.log('\nsafe-area emulation: ' + insetSupport);
  console.log('screenshots: ' + OUT);
  console.log('HATALAR: ' + (errors.length ? errors.join('\n  ') : 'yok'));
  ws.close(); chrome.kill();
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); chrome.kill(); process.exit(1); });
