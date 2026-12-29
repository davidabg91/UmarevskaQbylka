/* Анонимна статистика за собственика: посещения, време по секции, кликове, кошница.
   Не се пазят имена, имейли, IP адреси или въведен текст — само случаен номер на посещението.
   Данните се изпращат на малки порции, когато страницата се скрие или затвори.

   Статистиката тръгва САМО след съгласие на посетителя (лентата долу на екрана). Изборът се пази
   в localStorage като um_consent = 'yes' | 'no'; без „yes“ нищо не се записва и не се изпраща.
   Връзка с атрибут data-consent-open (във футъра) показва лентата отново.

   Meta Pixel (реклама във Facebook и Instagram) също тръгва само след съгласие, и то дадено на лентата, в която
   рекламата вече е описана: um_consent_ads. Който е приел по-рано, когато лентата казваше „не ги използваме
   за реклама“, вижда лентата отново; дотогава за него работи само статистиката. На Meta се изпращат страницата,
   разгледаният продукт, добавянето в кошницата, отварянето на формата и стойността на поръчката.
   Собственикът (um_no_track) и ботовете не се броят и там.

   При изпратена поръчка към Meta тръгват и имейлът и телефонът, хеширани (SHA-256) в браузъра — само при
   um_consent_ads = '2', т.е. съгласие, дадено на лентата, която го казва. При '1' (по-старата лента) Pixel-ът
   работи както досега, без тези данни, и лентата се показва отново. Име и адрес не се изпращат никога; имейлът и
   телефонът не влизат в статистиката на сайта (4-ият аргумент на UMTrack.event отива само към Pixel-а).

   Проверка на Pixel-а от браузъра на собственика: сайтът се отваря с ?pixeltest=1 (напр. от „Test events“ в
   Events Manager). До затварянето на раздела лентата се показва и Pixel-ът работи въпреки um_no_track;
   статистиката на сайта остава изключена. */
(function () {
  'use strict';
  var PIXEL = '1117331671352139';
  var D = window.UMData;
  var noop = { event: function (type, name, data, who) { ad(type, name, data, who); }, sid: null };   /* без статистика: само към Pixel-а, ако е пуснат */
  window.UMTrack = noop;
  var off = !D || D.mode === 'off';
  try { if (localStorage.getItem('um_no_track') === '1') off = true; } catch (e) {}
  var bot = /bot|crawl|spider|lighthouse|headless|preview/i.test(navigator.userAgent);
  var test = false;
  try {
    if (/[?&]pixeltest=1(&|$)/.test(location.search)) sessionStorage.setItem('um_pixel_test', '1');
    test = sessionStorage.getItem('um_pixel_test') === '1';
  } catch (e) {}

  function choice() { try { return localStorage.getItem('um_consent'); } catch (e) { return null; } }
  function adsLevel() { try { return Number(localStorage.getItem('um_consent_ads')) || 0; } catch (e) { return 0; } }   /* 1 = Pixel; 2 = и имейл/телефон при поръчка */
  function dropCookie(n) {
    var host = location.hostname.replace(/^www\./, '');
    document.cookie = n + '=; Max-Age=0; path=/';
    document.cookie = n + '=; Max-Age=0; path=/; domain=.' + host;
  }
  function forget() {
    try { localStorage.removeItem('um_vid'); sessionStorage.removeItem('um_sid'); } catch (e) {}
    dropCookie('_fbp'); dropCookie('_fbc');
  }
  var started = false, pixelOn = false, bar = null, answered = false;
  function decide(yes) {
    answered = true;
    try {
      localStorage.setItem('um_consent', yes ? 'yes' : 'no');
      if (yes) localStorage.setItem('um_consent_ads', '2'); else localStorage.removeItem('um_consent_ads');
    } catch (e) {}
    if (bar) { bar.remove(); bar = null; }
    if (yes) {
      if (!off && !bot && !started) { started = true; start(); }
      if ((!off || test) && !bot) pixel();
    }
    else { forget(); if (started || pixelOn) location.reload(); }       /* спира вече тръгналите статистика и Pixel */
  }

  /* --- Meta Pixel --- */
  function pixel() {
    if (pixelOn) return;
    pixelOn = true;
    if (!window.fbq) {
      var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!window._fbq) window._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      var t = document.createElement('script');
      t.async = true; t.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(t);
    }
    fbq('set', 'autoConfig', false, PIXEL);   /* без автоматично събиране на кликове по бутони и полета — пращаме само изброеното тук */
    fbq('init', PIXEL);
    fbq('track', 'PageView');
    var m = document.querySelector('main.product');
    if (m) {
      var h = m.querySelector('h1'), v = { content_type: 'product' };
      if (h && h.textContent.trim()) v.content_name = h.textContent.trim().slice(0, 100);
      if (m.getAttribute('data-pid')) v.content_ids = [m.getAttribute('data-pid')];
      fbq('track', 'ViewContent', v);
    }
  }
  /* имейл и телефон от поръчката във вида, който Meta иска; хешират се от fbevents.js преди изпращане */
  function contacts(who) {
    var u = {}, em = String(who.email || '').trim().toLowerCase(), ph = String(who.phone || '').replace(/\D/g, '').replace(/^00/, '');
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) u.em = em;
    if (/^0[1-9]\d{7,8}$/.test(ph)) ph = '359' + ph.slice(1);
    if (/^[1-9]\d{9,14}$/.test(ph)) u.ph = ph;
    return u;
  }
  function money(x) { return Math.round((Number(x) || 0) * 100) / 100; }
  /* събитията на сайта (вж. UMTrack.event) → стандартните събития на Meta */
  function ad(type, name, d, who) {
    if (!pixelOn || !window.fbq) return;
    d = d || {};
    if (type === 'cart' && name === 'add') fbq('track', 'AddToCart', { content_name: String(d.item || '').slice(0, 100), content_type: 'product', value: money(d.qty * d.price), currency: 'EUR' });
    else if (type === 'checkout_open') fbq('track', 'InitiateCheckout', { value: money(d.total), currency: 'EUR', num_items: (d.cart || []).length });
    else if (type === 'order') {
      if (who && adsLevel() >= 2) fbq('init', PIXEL, contacts(who));
      fbq('track', 'Purchase', { value: money(d.total), currency: 'EUR', num_items: d.items || 0 });
    }
    else if (type === 'sub_order') fbq('track', 'Subscribe', { value: money(d.price), currency: 'EUR' });
    else if (type === 'contact_msg') fbq('track', 'Contact');
  }

  function showBar() {
    if (bar) return;
    bar = document.createElement('div');
    bar.className = 'consent';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', 'Бисквитки');
    bar.innerHTML = '<p><strong>Бисквитки</strong>Използваме бисквитки и подобни технологии, за да работи сайтът правилно, да го подобряваме с анонимна статистика и да измерваме рекламите си във Facebook и Instagram (Meta Pixel). При поръчка изпращаме на Meta имейла и телефона ви в кодиран вид. <a href="poveritelnost.html#biskvitki">Научете повече</a></p>'
      + '<div class="consent__btns"><button type="button" class="btn btn--sm consent__no">Само необходимите</button><button type="button" class="btn btn--sm consent__yes">Приемам всички</button></div>';
    bar.querySelector('.consent__yes').addEventListener('click', function () { decide(true); });
    bar.querySelector('.consent__no').addEventListener('click', function () { decide(false); });
    document.body.appendChild(bar);
  }
  /* Лентата излиза чак след входната анимация (script.js съобщава края ѝ с „introDone“) — иначе се показва
     през ябълката и върху входа на началния екран. Таванът е за случай, че script.js не тръгне. */
  function askBar() {
    if (window.umIntroDone || !document.getElementById('preloader')) return showBar();
    var done = false;
    function go() { if (done) return; done = true; if (!answered) showBar(); }
    document.addEventListener('introDone', go);
    setTimeout(go, 25000);
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('[data-consent-open]') : null;
    if (a) { e.preventDefault(); showBar(); }
  });
  if (bot || (off && !test)) return;
  var c = choice();
  if (off) {                                /* проверка на Pixel-а от собственика: само Pixel, без статистика */
    if (c === 'yes' && adsLevel()) pixel();
    if (c !== 'yes' || adsLevel() < 2) askBar();
    return;
  }
  if (c === 'yes') {
    started = true; start();
    if (adsLevel()) pixel();                /* съгласие отпреди рекламата: без Pixel */
    if (adsLevel() < 2) askBar();           /* съгласие по по-стара лента: питаме отново */
  }
  else { forget(); if (c !== 'no' || test) askBar(); }

  function start() {
  function rid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  var sid, vid, firstPage = false, returning = false;
  try {
    sid = sessionStorage.getItem('um_sid');
    if (!sid) { sid = rid(); sessionStorage.setItem('um_sid', sid); firstPage = true; }
    vid = localStorage.getItem('um_vid');
    if (vid) returning = firstPage; else { vid = rid(); localStorage.setItem('um_vid', vid); }
  } catch (e) { sid = sid || rid(); vid = vid || sid; firstPage = true; }

  var W = window.innerWidth;
  var device = W < 680 ? 'mobile' : (W < 1024 ? 'tablet' : 'desktop');
  var path = (location.pathname.split('/').pop() || 'index.html') + (/article\.html/.test(location.pathname) ? location.search.replace(/&.*/, '') : '');
  var ref = 'direct';
  try {
    var q = new URLSearchParams(location.search);
    var utm = q.get('utm_source');
    if (utm) ref = utm.slice(0, 60);
    else if (document.referrer) { var h = new URL(document.referrer).hostname.replace(/^www\./, ''); if (h && h !== location.hostname) ref = h; }
  } catch (e) {}

  function send(type, name, data, keepalive) {
    D.insert('events', {
      session_id: sid, visitor_id: vid, type: type, name: name ? String(name).slice(0, 150) : null,
      path: path.slice(0, 190), device: device, referrer: ref, data: data || null
    }, { keepalive: !!keepalive });
  }

  /* --- посещение / страница --- */
  if (firstPage) send('visit', null, { ret: returning, w: W, h: window.innerHeight, lang: (navigator.language || '').slice(0, 8) });
  else send('page', null, null);

  /* --- време по секции, скрол, кликове (събират се и се пращат на порции) --- */
  var NAMES = { hero: 'Начален екран', story: 'Нашата история', values: 'Нашето обещание', shop: 'Магазин', subscribe: 'Абонамент',
                gallery: 'Галерия', media: 'В медиите', blog: 'Блог', locations: 'Обекти', contact: 'Контакти' };
  function secKey(s) { return s.id || (s.className || '').split(' ')[0] || 'section'; }
  var sections = Array.prototype.slice.call(document.querySelectorAll('section'));
  var isArticle = !sections.length;
  var dwell = {}, clicks = {}, active = 0, maxScroll = 0, dirty = false;
  var lastAct = Date.now();
  ['scroll', 'pointerdown', 'keydown', 'pointermove', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, function () { lastAct = Date.now(); }, { passive: true });
  });

  /* Коя част от страницата е в средата на екрана. Гледа се какво реално се вижда там, а не координатите на
     секциите: началният екран е „залепен“ (sticky) и остава под всичко след него, така че по координати той
     винаги е в средата и цялото време на началната страница се броеше към него. Отворена кошница или форма
     не е част от никоя секция — под нея се намира секцията, над която е отворена.
     Съдържанието на продуктова страница и на статия не е в <section> — брои се като 'product' / 'article'. */
  var mainEl = document.querySelector('main');
  var mainKey = !mainEl ? null : mainEl.classList.contains('product') ? 'product' : mainEl.classList.contains('article') ? 'article' : null;
  function secAt() {
    if (isArticle) return 'article';
    var els = document.elementsFromPoint ? document.elementsFromPoint(window.innerWidth / 2, window.innerHeight / 2) : [];
    for (var i = 0; i < els.length; i++) {
      var s = els[i].closest('section');
      if (s) return secKey(s);
      if (els[i].closest('footer')) return 'footer';
      if (els[i].closest('main')) return mainKey;   /* на началната: лентите с надписи между началния екран и магазина — не се броят никъде */
    }
    return null;
  }

  setInterval(function () {
    if (document.hidden || Date.now() - lastAct > 60000) return;   /* брои само когато човекът наистина е тук */
    active++; dirty = true;
    var key = secAt();
    if (key) dwell[key] = (dwell[key] || 0) + 1;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (max > 0) maxScroll = Math.max(maxScroll, Math.min(100, Math.round(window.scrollY / max * 100)));
  }, 1000);

  function clickLabel(target) {
    var t = target.closest('[data-track]');
    if (t) return t.getAttribute('data-track');
    var el = target.closest('a,button,.gal__item,.post');
    if (!el) return null;
    var where = el.closest('.nav') ? 'Меню' : el.closest('.footer') ? 'Футър' : el.closest('.cart') ? 'Кошница'
      : el.closest('.wa-float') ? 'Плаващ бутон' : el.closest('.lightbox') ? 'Преглед на снимка'
      : el.closest('.modal,.sub-modal') ? 'Форма' : null;
    if (!where) { var s = el.closest('section'); where = s ? (NAMES[secKey(s)] || secKey(s)) : 'Друго'; }
    var text;
    if (el.classList.contains('gal__item')) text = 'Снимка';
    else if (el.classList.contains('post')) { var h = el.querySelector('.post__title'); text = 'Статия: ' + (h ? h.textContent : ''); }
    else text = el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '';
    text = text.replace(/\s+/g, ' ').trim().slice(0, 44);
    return text ? where + ' › ' + text : null;
  }
  document.addEventListener('click', function (e) {
    var l = e.target && e.target.closest ? clickLabel(e.target) : null;
    if (!l) return;
    clicks[l] = (clicks[l] || 0) + 1; dirty = true;
  }, true);

  function flush(keepalive) {
    if (!dirty) return;
    send('beat', null, { dur: active, dwell: dwell, clicks: clicks, scroll: maxScroll }, keepalive);
    dwell = {}; clicks = {}; active = 0; dirty = false;
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(true); });
  window.addEventListener('pagehide', function () { flush(true); });
  setInterval(function () { flush(false); }, 45000);

  /* --- именувани събития от сайта (кошница, поръчка, абонамент …) --- */
  window.UMTrack = {
    sid: sid,
    event: function (type, name, data, who) { flush(false); send(type, name, data, true); ad(type, name, data, who); }
  };
  }
})();
