/* CAFE RUSH destek kartının gerçek kanıtı: menüde duruyor, açılıyor, itch.io'ya gidiyor,
   360/390/844x390/1440 hiçbirmesinde yatay taşmıyor, kart dikey olarak sığıyor,
   dokunma hedefi >=44px, açıkken dil değişince yeniden boyanıyor, Back menüye döndürüyor
   ve sayfa tek bir harici istek bile atmıyor.
   Headless Chrome + CDP. Her iddia burada ölçülür, README'de değil.

     node tools/support-shot.cjs
     ONLY=phone-390 node tools/support-shot.cjs

   NOT: Karttaki tüm tıklamalar gerçek DOM .click() ile yapılıyor (bir <button>'a parmakla
   basmanın tarayıcıda ürettiği tam olay budur). Input.dispatchTouchEvent burada KULLANILMADI:
   kardeş bir harness'te o çağrı hiç olay üretmeden sessizce geçti ve testi yanlışlıkla
   yeşile çevirdi; PASS/FAIL kararını sentetik dokunuşa dayandırmak bu yüzden yasak.
   Dokunma hedefleri ise olay sentezine değil ölçüme bakıyor: getBoundingClientRect >= 44px. */
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');

const FILE = 'file://' + path.join(__dirname, '..', 'index.html');
const SRC = path.join(__dirname, '..', 'index.html');
const PORT = 9471;                                   /* the one port this harness owns */
const OUT = process.env.OUT || path.join(__dirname, '..', 'shots', 'support');
const UDD = path.join(os.tmpdir(), 'cafe-sup-chrome');
const HREF = 'https://engincanklmci.itch.io/cafe-rush';
const WANT = (process.env.ONLY || 'phone-360,phone-390,phone-land,desktop').split(',');

fs.rmSync(UDD, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!fs.existsSync(CHROME)) { console.error('Chrome bulunamadı: ' + CHROME); process.exit(2); }

const chrome = cp.spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${UDD}`, '--no-first-run', '--disable-gpu', '--mute-audio', 'about:blank'],
  { stdio: 'ignore' });

const wait = ms => new Promise(r => setTimeout(r, ms));
const F = [];
const ok = (c, label, extra) => { if (!c) F.push(label + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); };
const shots = [];

(async () => {
  let url = null;
  for (let i = 0; i < 120; i++) {
    try {
      /* /json/new is the PAGE endpoint. /json/version is the BROWSER one and answers no
         Page/Runtime domain, which is how a harness ends up "working" against nothing. */
      const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
      const t = await r.json();
      url = t.webSocketDebuggerUrl;
      if (url) break;
    } catch (e) {}
    await wait(250);
  }
  if (!url) throw new Error('chrome başlamadı');
  const ws = new WebSocket(url);
  await new Promise(res => ws.addEventListener('open', res));

  let id = 0;
  const pending = new Map();
  const external = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (!/^(file|data|about|devtools):/.test(u)) external.push(u);
    }
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}, ms = 20000) => new Promise(res => {
    const i = ++id;
    const to = setTimeout(() => { if (pending.has(i)) { pending.delete(i); res({ __timeout: true }); } }, ms);
    pending.set(i, m => { clearTimeout(to); if (m.error) console.log('CDP', method, JSON.stringify(m.error)); res(m); });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', {
      expression: '(function(){try{' + expr + '}catch(e){return JSON.stringify({__err:String(e.message||e)})}})()',
      returnByValue: true, awaitPromise: true });
    if (r.__timeout) return { __err: 'evaluate timed out' };
    const inner = r.result || {};
    if (inner.exceptionDetails) return { __err: String((inner.exceptionDetails.exception || {}).description || '').split('\n')[0] };
    const v = inner.result ? inner.result.value : null;
    try { return JSON.parse(v); } catch (e) { return v; }
  };
  const shot = async name => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    if (r.result && r.result.data) {
      const p = path.join(OUT, name + '.png');
      fs.writeFileSync(p, Buffer.from(r.result.data, 'base64'));
      shots.push(p);
    }
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');

  const VPS = {
    'phone-360': [360, 640, 2], 'phone-390': [390, 844, 3],
    'phone-land': [844, 390, 3], 'desktop': [1440, 900, 1],
  };
  const rows = [];

  for (const name of WANT) {
    const [w, h, dpr] = VPS[name];
    const touch = dpr > 1;
    const floor = touch ? 44 : 28;
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: touch });
    await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await send('Page.navigate', { url: FILE });
    await send('Page.bringToFront');
    await wait(1100);
    await ev('localStorage.clear()');            /* a cold device, the copy a first player reads */
    await send('Page.navigate', { url: FILE });
    await wait(1100);

    /* ---- 1. the entry point is in the menu, where the other secondary actions live ---- */
    const btn = await ev(`
      var b=document.querySelector('#card [data-act="support"]');
      if(!b) return JSON.stringify({btn:false,card:document.getElementById('card').innerHTML.length});
      var r=b.getBoundingClientRect(), de=document.documentElement;
      var sibs=[].slice.call(document.querySelectorAll('#card [data-act]')).map(function(x){return x.dataset.act;});
      return JSON.stringify({btn:true,tag:b.tagName,label:b.textContent.trim(),
        w:Math.round(r.width),h:Math.round(r.height),inRow:!!b.closest('.row'),inCard:!!b.closest('#card'),
        ghost:b.classList.contains('ghost'),sibs:sibs,
        ovfX:de.scrollWidth-window.innerWidth});`);
    ok(btn && btn.btn, name + ': menüde Support butonu yok', btn);
    ok(btn && btn.inCard, name + ': Support butonu kartın dışında');
    ok(btn && btn.inRow, name + ': Support butonu menü eylem satırında değil (.row)');
    ok(btn && btn.ghost, name + ': Support butonu ikincil eylem stilini (ghost) taşımıyor');
    ok(btn && btn.sibs && btn.sibs.indexOf('help') >= 0 && btn.sibs.indexOf('start') >= 0,
      name + ': Support, mevcut menü eylemlerinin yanında değil', btn && btn.sibs);
    ok(btn && btn.h >= floor, name + ': Support butonu dokunma hedefinin altında', btn && btn.h);
    ok(btn && btn.ovfX <= 0, name + ': menüde yatay taşma', btn && btn.ovfX);

    /* ---- 2. open the card with a real DOM click ---- */
    const open = await ev(`
      document.querySelector('#card [data-act="support"]').click();
      var a=document.getElementById('supLink'), c=document.getElementById('card');
      var de=document.documentElement, cr=c.getBoundingClientRect();
      var els=c.querySelectorAll('a,button'); var min=1e9, labels=[];
      for(var i=0;i<els.length;i++){ var r=els[i].getBoundingClientRect();
        if(r.width&&r.height) min=Math.min(min,Math.round(Math.min(r.width,r.height)));
        labels.push(els[i].textContent.trim()); }
      var cs=getComputedStyle(a);
      return JSON.stringify({
        mode:S.mode, overlay:document.getElementById('overlay').classList.contains('on'),
        title:document.getElementById('supTitle').textContent.trim(),
        body:document.getElementById('supBody').textContent.trim(),
        note:document.getElementById('supNote').textContent.trim(),
        href:a.getAttribute('href'), target:a.getAttribute('target'), rel:a.getAttribute('rel'),
        linkText:a.textContent.trim(), isAnchor:a.tagName==='A',
        hasSrc:a.hasAttribute('src')||a.hasAttribute('srcset')||a.hasAttribute('poster'),
        underline:cs.textDecorationLine,
        deco:getComputedStyle(document.getElementById('supBack')).textDecorationLine,
        ovfX:de.scrollWidth-window.innerWidth,
        fits:cr.top>=-1 && cr.bottom<=window.innerHeight+1,
        top:Math.round(cr.top), bottom:Math.round(cr.bottom), ih:window.innerHeight,
        cardScrolls:c.scrollHeight>c.clientHeight+1,
        overlayScrolls:(function(){var o=document.getElementById('overlay');return o.scrollHeight>o.clientHeight+1;})(),
        minTap:min===1e9?0:min, linkH:Math.round(a.getBoundingClientRect().height),
        backH:Math.round(document.getElementById('supBack').getBoundingClientRect().height),
        bodyH:Math.round(document.getElementById('supBody').getBoundingClientRect().height),
        coarse:matchMedia('(pointer:coarse)').matches, labels:labels});`);
    ok(open && !open.__err, name + ': kart okunamadı', open);
    if (!open || open.__err) { rows.push({ vp: name, error: open }); continue; }

    ok(open.mode === 'support', name + ': S.mode support değil', open.mode);
    ok(open.overlay, name + ': overlay açık değil');
    ok(open.isAnchor, name + ': bağış bağlantısı <a> değil (src tuzağı)', open.linkText);
    ok(!open.hasSrc, name + ': bağlantıda src/srcset/poster var (ağ isteği açar)');
    ok(open.href === HREF, name + ': href yanlış', open.href);
    ok(open.target === '_blank', name + ': target=_blank değil', open.target);
    ok(/noopener/.test(open.rel || '') && /noreferrer/.test(open.rel || ''), name + ': rel noopener noreferrer eksik', open.rel);
    ok(/itch\.io/i.test(open.linkText), name + ': bağlantı metninde itch.io geçmiyor', open.linkText);
    ok(open.ovfX <= 0, name + ': kartta yatay taşma', open.ovfX);
    ok(open.fits, name + ': kart dikey olarak ekrana sığmıyor', [open.top, open.bottom, open.ih]);
    ok(!open.overlayScrolls, name + ': destek kartı overlay içinde kaydırma istiyor', [open.top, open.bottom, open.ih]);
    ok(open.minTap >= floor, name + ': kart içi dokunma hedefi ' + floor + 'px altı', open.minTap);
    ok(open.linkH >= floor, name + ': itch.io bağlantısı ' + floor + 'px altı', open.linkH);
    ok(open.backH >= floor, name + ': Back ' + floor + 'px altı', open.backH);
    ok(open.body.length > 60, name + ': bağış metni boş', open.body.length);
    ok(!!open.title && !!open.note, name + ': başlık veya altnot boş');
    ok(open.underline !== 'underline', name + ': bağlantı hala metin bağlantısı gibi çizgili', open.underline);

    const EN = { label: btn.label, title: open.title, body: open.body, link: open.linkText, note: open.note };
    await shot(name + '-support-en');

    /* ---- 3. language flips WHILE the card is on screen: it has to repaint ---- */
    const lang = await ev(`
      var before={title:document.getElementById('supTitle').textContent.trim(),
        body:document.getElementById('supBody').textContent.trim(),
        link:document.getElementById('supLink').textContent.trim(),
        note:document.getElementById('supNote').textContent.trim()};
      var backMode=S.mode;
      document.getElementById('bLang').click();
      var tr={mode:S.mode,
        title:document.getElementById('supTitle').textContent.trim(),
        body:document.getElementById('supBody').textContent.trim(),
        link:document.getElementById('supLink').textContent.trim(),
        note:document.getElementById('supNote').textContent.trim(),
        href:document.getElementById('supLink').getAttribute('href'),
        label:(document.querySelector('#card [data-act=\\"support\\"]')||{}).textContent,
        ovfX:document.documentElement.scrollWidth-window.innerWidth};
      var cr=document.getElementById('card').getBoundingClientRect();
      tr.fits=cr.top>=-1&&cr.bottom<=window.innerHeight+1;
      tr.minTap=(function(){var e=document.getElementById('card').querySelectorAll('a,button'),m=1e9;
        for(var i=0;i<e.length;i++){var r=e[i].getBoundingClientRect();if(r.width&&r.height)m=Math.min(m,Math.round(Math.min(r.width,r.height)));}
        return m===1e9?0:m;})();
      return JSON.stringify({before:before,backMode:backMode,tr:tr});`);
    ok(lang && lang.tr && !lang.__err, name + ': dil değişimi okunamadı', lang);
    if (lang && lang.tr) {
      ok(lang.backMode === 'support', name + ': dil düğmesi kartı kapattı', lang.backMode);
      ok(lang.tr.mode === 'support', name + ': dil değişince kart ekrandan düştü', lang.tr.mode);
      const stale = ['title', 'body', 'link', 'note'].filter(k => lang.tr[k] === lang.before[k]);
      ok(stale.length === 0, name + ': açık kart dil değişince yeniden boyanmadı', stale);
      const same = ['title', 'body', 'link', 'note'].filter(k => lang.tr[k] === EN[k]);
      ok(same.length === 0, name + ': support alanında çevirisi yapılmamış metin', same);
      ok(['title', 'body', 'link', 'note'].every(k => lang.tr[k] && lang.tr[k].length > 0),
        name + ': TR support alanı boş');
      ok(/itch/i.test(lang.tr.link), name + ': TR bağlantı metninde itch yok', lang.tr.link);
      ok(/[çğıöşü]/.test(lang.tr.body + lang.tr.note + lang.tr.title),
        name + ': TR metinde Türkçe karakter yok, İngilizce sızıyor olabilir', lang.tr.body.slice(0, 40));
      ok(lang.tr.href === HREF, name + ': TR href değişti', lang.tr.href);
      ok(lang.tr.ovfX <= 0, name + ': TR kartta yatay taşma', lang.tr.ovfX);
      ok(lang.tr.fits, name + ': TR kart dikey olarak sığmıyor');
      ok(lang.tr.minTap >= floor, name + ': TR kart dokunma hedefi ' + floor + 'px altı', lang.tr.minTap);
      await shot(name + '-support-tr');

      const backToEn = await ev(`
        document.getElementById('bLang').click();
        return JSON.stringify({mode:S.mode,lang:lang,
          title:document.getElementById('supTitle').textContent.trim(),
          body:document.getElementById('supBody').textContent.trim()});`);
      ok(backToEn && backToEn.mode === 'support' && backToEn.title === EN.title && backToEn.body === EN.body,
        name + ': EN\'ye dönüş kartı doğru boyamadı', backToEn);
    }

    /* ---- 4. Back returns to the menu, and the menu stack is intact ---- */
    const back = await ev(`
      document.getElementById('supBack').click();
      return JSON.stringify({mode:S.mode,
        overlay:document.getElementById('overlay').classList.contains('on'),
        start:!!document.querySelector('#card [data-act="start"]'),
        support:!!document.querySelector('#card [data-act="support"]'),
        supLink:!!document.getElementById('supLink'),
        ovfX:document.documentElement.scrollWidth-window.innerWidth});`);
    ok(back && back.mode === 'menu' && back.start && back.support && !back.supLink,
      name + ': Back menüye döndürmüyor', back);
    ok(back && back.ovfX <= 0, name + ': menüde yatay taşma', back && back.ovfX);

    /* The menu's own Support label has to follow the language too, and the menu is where a
       Turkish player actually reads it. Checked back here because inside the card there is no
       menu left to measure. */
    const menuTr = await ev(`
      document.getElementById('bLang').click();
      var b=document.querySelector('#card [data-act="support"]');
      var out={lang:lang,label:b?b.textContent.trim():null,mode:S.mode,
        help:b?b.closest('.row').textContent.trim():'',
        ovfX:document.documentElement.scrollWidth-window.innerWidth};
      document.getElementById('bLang').click();
      out.backToEn=(document.querySelector('#card [data-act="support"]')||{}).textContent;
      return JSON.stringify(out);`);
    ok(menuTr && /Destek/i.test(menuTr.label || ''), name + ': TR menü etiketi çevrilmemiş', menuTr);
    ok(menuTr && menuTr.backToEn && menuTr.backToEn.trim() === EN.label,
      name + ': menü etiketi EN\'ye dönmeyince yeniden boyanmadı', menuTr && menuTr.backToEn);
    ok(menuTr && menuTr.ovfX <= 0, name + ': TR menüde yatay taşma', menuTr && menuTr.ovfX);

    /* ---- 5. Escape is the same question as Back (the wrapper maps the system bar to it) ---- */
    const esc = await ev(`
      document.querySelector('#card [data-act="support"]').click();
      dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
      return JSON.stringify({mode:S.mode,menu:!!document.querySelector('#card [data-act="start"]')});`);
    ok(esc && esc.mode === 'menu' && esc.menu, name + ': Escape kartı kapatmıyor', esc);

    /* ---- 6. the path a player actually walks: play, die, leave the report, then tip ---- */
    const walked = await ev(`
      document.querySelector('#card [data-act="start"]').click();
      var playing=S.mode;
      gameOver();
      return JSON.stringify({playing:playing,over:S.mode});`);
    ok(walked && walked.playing === 'play' && walked.over === 'over', name + ': tur testi akışı bozuldu', walked);
    /* showOver() is deferred 700 ms so the death animation can play, and headless Chrome clamps
       background timers to the next whole second. A fixed sleep here raced the render and lost;
       poll for the card instead of guessing how long a timer is allowed to take. */
    let report = null;
    for (let i = 0; i < 24; i++) {
      report = await ev('return JSON.stringify({mode:S.mode,on:document.getElementById("overlay").classList.contains("on"),menu:!!document.querySelector("#card [data-act=\\"menu\\"]")})');
      if (report && report.menu) break;
      await wait(200);
    }
    ok(report && report.menu, name + ': vardiya raporu ekrana gelmedi', report);
    const late = await ev(`
      var m=document.querySelector('#card [data-act="menu"]');
      if(!m) return JSON.stringify({__err:'raporda menu butonu yok',mode:S.mode,
        ovf:document.getElementById('overlay').classList.contains('on'),
        acts:[].slice.call(document.querySelectorAll('#card [data-act]')).map(function(x){return x.dataset.act;}),
        head:document.getElementById('card').innerHTML.slice(0,120)});
      m.click();
      var b=document.querySelector('#card [data-act="support"]');
      if(!b) return JSON.stringify({__err:'tur sonrası Support menüde yok',mode:S.mode});
      b.click();
      return JSON.stringify({mode:S.mode,href:document.getElementById('supLink').getAttribute('href'),
        link:document.getElementById('supLink').textContent.trim()});`);
    ok(late && late.mode === 'support', name + ': bir turdan sonra Support açılamadı', late);
    ok(late && late.href === HREF, name + ': tur sonrası href bozulmuş', late && late.href);
    await ev('document.getElementById("supBack").click()');

    rows.push({ vp: name, dpr: dpr, coarse: open.coarse, en: EN.label, tr: lang && lang.tr && lang.tr.label,
      minTap: open.minTap, linkH: open.linkH, ovfX: open.ovfX, trOvfX: lang && lang.tr && lang.tr.ovfX,
      fits: open.fits, trFits: lang && lang.tr && lang.tr.fits, href: open.href, mode: open.mode });
  }

  /* ---- static guarantees, independent of any viewport ---- */
  const src = fs.readFileSync(SRC, 'utf8');
  const inSrc = (src.match(/(?:^|[\s(])(?:src|srcset|poster)\s*=\s*["'][^"']*itch\.io/gim) || []);
  ok(inSrc.length === 0, 'bağış bağlantısı bir kaynak niteliğinde duruyor (ağ isteği açar)', inSrc.slice(0, 3));
  ok((src.match(/itch\.io/gi) || []).length >= 2, 'itch.io bağlantısı kaynakta yok');
  ok(src.includes(HREF) && /target="_blank"\s+rel="noopener noreferrer"/.test(src),
    'href/target/rel kaynağı beklenen biçimde değil');
  const dup = (src.match(/id="([A-Za-z0-9_-]+)"/g) || []).map(s => s.split('"')[1]);
  const dupIds = Array.from(new Set(dup.filter((v, i) => dup.indexOf(v) !== i)));
  ok(dupIds.length === 0, 'tekrarlanan DOM id', dupIds);
  ok(!/one person, one coffee/.test(src) && !/tek kişi, bir kahve/.test(src),
    '"one person, one coffee" ifadesi hala duruyor');
  ok(/Upstate Interactive/.test(src) && /kaynak GitHub/.test(src), 'yazarlık atfı kaybolmuş');
  /* both dictionaries, every key, both directions */
  const dicts = await ev(`
    var e=Object.keys(L.en), r=Object.keys(L.tr);
    var onlyEn=e.filter(function(k){return r.indexOf(k)<0;});
    var onlyTr=r.filter(function(k){return e.indexOf(k)<0;});
    var same=e.filter(function(k){return L.en[k]===L.tr[k];});
    var sup=['supBtn','supTitle','supBody','supLink','supNote'];
    var missing=sup.filter(function(k){return !L.en[k]||!L.tr[k];});
    var identicalSup=sup.filter(function(k){return L.en[k]===L.tr[k];});
    return JSON.stringify({nEn:e.length,nTr:r.length,onlyEn:onlyEn,onlyTr:onlyTr,same:same,
      missing:missing,identicalSup:identicalSup,supKeys:sup.filter(function(k){return k in L.en && k in L.tr;}).length});`);
  ok(dicts && !dicts.__err, 'sözlükler okunamadı', dicts);
  if (dicts && !dicts.__err) {
    ok(dicts.onlyEn.length === 0, 'yalnızca L.en\'de olan anahtar', dicts.onlyEn);
    ok(dicts.onlyTr.length === 0, 'yalnızca L.tr\'de olan anahtar', dicts.onlyTr);
    ok(dicts.missing.length === 0, 'support anahtarı bir sözlükte yok', dicts.missing);
    ok(dicts.identicalSup.length === 0, 'support değeri en/tr arasında aynı', dicts.identicalSup);
    ok(dicts.supKeys === 5, 'support anahtarı eksik', dicts.supKeys);
    console.log('sözlük anahtarları: en=' + dicts.nEn + ' tr=' + dicts.nTr +
      ' · en==tr olan değerler (proper noun olmalı): ' + (dicts.same.length ? dicts.same.join(',') : 'yok'));
  }
  await shot('final-menu');

  ok(external.length === 0, 'sayfa dışarı istek attı (zero-network iddiası kırıldı)', external.slice(0, 5));

  console.log('');
  console.log(JSON.stringify(rows, null, 1));
  console.log('');
  console.log('harici istek:', external.length ? external.slice(0, 5) : 'yok');
  console.log('çıktı dizini:', OUT);
  console.log('ekran görüntüleri:');
  shots.forEach(p => console.log('  ' + p));
  console.log('\nHATALAR:', F.length ? F.join(' ;; ') : 'yok');
  ws.close(); chrome.kill();
  process.exit(F.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); chrome.kill(); process.exit(1); });
