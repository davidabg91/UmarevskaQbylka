/* ===== Отзиви на страницата на продукт =====
   Показва одобрените отзиви (средна оценка, разпределение, списък) и формата за нов отзив.
   Отзив оставя само клиент с доставена поръчка на продукта: доказва го с телефона, с който е поръчал,
   или с личния линк от имейла след доставката (?otziv=…). Проверката и записът са във функцията
   supabase/functions/reviews — тук е само изгледът. Нищо не се публикува без одобрение от панела. */
(function () {
  'use strict';
  var sec = document.getElementById('otzivi');
  var root = document.getElementById('productRoot');
  if (!sec || !root) return;

  var D = window.UMData, C = window.UM_CONFIG || {};
  var BASE = String(C.supabaseUrl || '').trim().replace(/\/+$/, ''), KEY = String(C.supabaseKey || '').trim();
  var DEMO = !!(D && D.mode === 'demo');
  var PER = 5;
  var WORDS = ['', 'Слаб', 'Под очакванията', 'Добър', 'Много добър', 'Отличен'];
  var MONTHS = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];

  var S = { pid: '', name: '', list: [], loaded: false, shown: PER, sort: 'new', only: 0,
    step: '', phone: '', buyer: null, rating: 0, body: '', author: '', photo: '', dropPhoto: false, busy: false, err: '', sent: null,
    gift: 0 };   /* % отстъпка за отзив (0 = собственикът е изключил ваучерите) — от site_settings.review_voucher */

  /* личният линк от имейла: пази се за сесията и се маха от адреса */
  var TOKEN = '', FRESH = false;   /* FRESH: току-що дошъл от линка → формата се отваря сама */
  try {
    var q = new URLSearchParams(location.search), t = q.get('otziv');
    if (t) {
      FRESH = true;
      sessionStorage.setItem('um_review_token', t);
      q.delete('otziv');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    }
    TOKEN = sessionStorage.getItem('um_review_token') || '';
  } catch (e) {}

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function one(n) { return (Math.round(n * 10) / 10).toFixed(1).replace('.', ','); }
  function dateBg(d) { d = new Date(d); return isNaN(d) ? '' : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function monthBg(d) { d = new Date(d); return isNaN(d) ? '' : MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function plural(n) { return n === 1 ? '1 отзив' : n + ' отзива'; }
  function stars(v, cls) {
    return '<span class="rv-stars' + (cls ? ' ' + cls : '') + '" style="--v:' + Math.max(0, Math.min(5, +v || 0)) + '" role="img" aria-label="' + one(v) + ' от 5 звезди">'
      + '<span aria-hidden="true">★★★★★</span></span>';
  }

  /* ---------------------------------------------------------------- данни */
  function call(body) {
    if (DEMO) return demo(body);
    if (!BASE || !KEY) return Promise.reject(new Error('Отзивите временно не работят. Опитайте по-късно.'));
    return fetch(BASE + '/functions/v1/reviews', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || j.error) throw new Error(j.error || 'Възникна грешка. Опитайте пак след малко.');
        return j;
      }); }, function () { throw new Error('Няма връзка. Проверете интернета и опитайте пак.'); });
  }
  function loadGift() {
    if (!D || !D.publicSelect || D.mode === 'off') return Promise.resolve(0);
    return D.publicSelect('site_settings', { filters: [['key', 'eq', 'review_voucher']], order: 'key.asc' })
      .then(function (rows) {
        var v = (rows && rows[0] && rows[0].value) || (DEMO ? { enabled: true, percent: 5 } : null);
        if (!v || v.enabled === false) return 0;
        var pc = Math.round(+v.percent || 0);
        return pc >= 1 && pc <= 90 ? pc : 0;
      }).catch(function () { return 0; });
  }
  function load() {
    if (!D || !D.publicSelect || D.mode === 'off') return Promise.resolve([]);
    var f = [['product_id', 'eq', S.pid]];
    if (DEMO) f.push(['status', 'eq', 'approved']);   /* в базата правилата сами показват само одобрените */
    return D.publicSelect('reviews', { columns: 'id,created_at,product_id,rating,body,author,photo_url,purchased_on,reply,reply_at', filters: f, order: 'created_at.desc' })
      .catch(function () { return []; });
  }
  function stats() {
    var n = S.list.length, sum = 0, by = [0, 0, 0, 0, 0, 0];
    S.list.forEach(function (r) { sum += +r.rating; by[+r.rating]++; });
    return { n: n, avg: n ? sum / n : 0, by: by };
  }

  /* структурирани данни: средна оценка и последните отзиви към Product (um-products.js също вика това) */
  window.umReviewSchema = function (o) {
    var st = stats();
    if (!st.n || !o || !Array.isArray(o['@graph'])) return o;
    o['@graph'].forEach(function (node) {
      if (node['@type'] !== 'Product' && node['@type'] !== 'ProductGroup') return;
      node.aggregateRating = { '@type': 'AggregateRating', ratingValue: (Math.round(st.avg * 10) / 10).toString(), reviewCount: st.n, bestRating: 5, worstRating: 1 };
      node.review = S.list.slice(0, 10).map(function (r) {
        var x = { '@type': 'Review', author: { '@type': 'Person', name: r.author }, datePublished: String(r.created_at).slice(0, 10),
          reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 } };
        if (r.body) x.reviewBody = r.body;
        return x;
      });
    });
    return o;
  };
  function patchSchema() {
    var el = document.getElementById('ldProduct');
    if (!el) return;
    try { el.textContent = JSON.stringify(window.umReviewSchema(JSON.parse(el.textContent))); } catch (e) {}
  }

  /* оценката под заглавието на продукта */
  function badge() {
    var old = root.querySelector('.rv-badge'); if (old) old.remove();
    var h = root.querySelector('.product__title'), st = stats();
    if (!h || !st.n) return;
    h.insertAdjacentHTML('afterend', '<a class="rv-badge" href="#otzivi">' + stars(st.avg) + '<b>' + one(st.avg) + '</b><span>' + plural(st.n) + '</span></a>');
  }

  /* ---------------------------------------------------------------- изглед */
  function summaryHtml(st) {
    var bars = [5, 4, 3, 2, 1].map(function (v) {
      var pc = st.n ? Math.round(st.by[v] / st.n * 100) : 0;
      return '<button type="button" class="rv-bar' + (S.only === v ? ' on' : '') + '" data-only="' + v + '"' + (st.by[v] ? '' : ' disabled')
        + ' aria-label="' + v + ' звезди: ' + st.by[v] + '"><span>' + v + ' ★</span><i><em style="width:' + pc + '%"></em></i><small>' + st.by[v] + '</small></button>';
    }).join('');
    return (st.n
      ? '<div class="rv-sum__avg"><b>' + one(st.avg) + '</b><div>' + stars(st.avg, 'rv-stars--lg') + '<span>' + plural(st.n) + ' от потвърдени купувачи</span></div></div>'
        + '<div class="rv-sum__bars">' + bars + '</div>'
      : '<p class="rv-sum__none">Още няма отзиви за този продукт.</p>');
  }
  function howHtml() {
    return '<details class="rv-how"><summary>Как проверяваме отзивите</summary>'
      + '<p>Отзив може да остави само клиент с <b>доставена поръчка на този продукт</b>. Проверяваме го по телефона, с който е поръчал, или по личния линк, който изпращаме по имейл след доставката. Затова всеки отзив е отбелязан „Потвърдена покупка“.</p>'
      + '<p>Една поръчка дава право на един отзив за продукт — клиентът може да го редактира, но не и да пише нов. Преди публикуване прочитаме всеки отзив и махаме само обидно съдържание, реклама и лични данни. Не крием отзиви заради ниска оценка.</p>'
      + (S.gift ? '<p><b>За всеки отзив клиентът получава код за ' + S.gift + '% отстъпка</b> за следващата поръчка — независимо от оценката. Отстъпката не зависи от това какво пише клиентът и не влияе дали отзивът ще бъде публикуван.</p>' : '')
      + '<p>Публикуват се само оценката, текстът, името, което клиентът е избрал, снимката (ако има) и месецът на покупката. Повече в <a href="poveritelnost.html#otzivi">Политиката за поверителност</a>.</p></details>';
  }
  function itemHtml(r) {
    return '<article class="rv">'
      + '<header class="rv__head">' + stars(r.rating) + '<strong>' + esc(r.author) + '</strong>'
      + '<span class="rv__ok"><svg class="ico" aria-hidden="true"><use href="#i-shield"/></svg>Потвърдена покупка' + (r.purchased_on ? ' · ' + monthBg(r.purchased_on) : '') + '</span>'
      + '<time datetime="' + esc(String(r.created_at).slice(0, 10)) + '">' + dateBg(r.created_at) + '</time></header>'
      + (r.body ? '<p class="rv__body">' + esc(r.body).replace(/\n/g, '<br>') + '</p>' : '')
      + (r.photo_url ? '<a class="rv__photo" data-zoom href="' + esc(r.photo_url) + '" target="_blank" rel="noopener"><img src="' + esc(r.photo_url) + '" alt="Снимка от ' + esc(r.author) + '" loading="lazy" decoding="async"></a>' : '')
      + (r.reply ? '<div class="rv__reply"><b>Отговор от Умаревска Ябълка</b><p>' + esc(r.reply).replace(/\n/g, '<br>') + '</p></div>' : '')
      + '</article>';
  }
  function listHtml() {
    if (!S.list.length) return '<div class="rv-empty"><p><b>Купили сте „' + esc(S.name) + '“ от нас?</b> Разкажете на другите как ви се стори — вашият отзив ще бъде първият.</p></div>';
    var rows = S.list.filter(function (r) { return !S.only || +r.rating === S.only; });
    rows.sort(function (a, b) {
      if (S.sort === 'hi' && a.rating !== b.rating) return b.rating - a.rating;
      if (S.sort === 'lo' && a.rating !== b.rating) return a.rating - b.rating;
      return a.created_at < b.created_at ? 1 : -1;
    });
    var more = rows.length - S.shown;
    return '<div class="rv-tools"><span>' + (S.only ? 'Само с ' + S.only + ' ★ · <button type="button" class="rv-link" data-only="0">всички</button>' : plural(rows.length)) + '</span>'
      + '<label>Подреди: <select data-sort><option value="new"' + (S.sort === 'new' ? ' selected' : '') + '>Най-нови</option><option value="hi"' + (S.sort === 'hi' ? ' selected' : '') + '>С най-висока оценка</option><option value="lo"' + (S.sort === 'lo' ? ' selected' : '') + '>С най-ниска оценка</option></select></label></div>'
      + rows.slice(0, S.shown).map(itemHtml).join('')
      + (more > 0 ? '<button type="button" class="btn btn--dark btn--sm rv-more" data-more>Покажи още ' + Math.min(more, PER) + '</button>' : '');
  }

  function pickHtml() {
    return '<div class="rv-pick" role="radiogroup" aria-label="Оценка">' + [5, 4, 3, 2, 1].map(function (v) {
      return '<button type="button" role="radio" aria-checked="' + (S.rating === v) + '" aria-label="' + v + ' — ' + WORDS[v] + '" data-rate="' + v + '"' + (v <= S.rating ? ' class="on"' : '') + '>★</button>';
    }).join('') + '</div><span class="rv-pick__word">' + (S.rating ? WORDS[S.rating] : 'Изберете от 1 до 5 звезди') + '</span>';
  }
  function formHtml() {
    var err = S.err ? '<p class="rv-err" role="alert">' + esc(S.err) + '</p>' : '';
    var dis = S.busy ? ' disabled' : '';
    if (S.step === 'phone') {
      return '<form class="rv-form" data-form="phone" novalidate><h3>Напишете отзив</h3>'
        + '<p class="rv-hint">Отзив могат да оставят само купувачи. Въведете телефона, с който поръчахте — по него проверяваме, че поръчката ви е доставена.</p>'
        + '<label class="rv-field"><span>Телефон</span><input type="tel" name="phone" autocomplete="tel" inputmode="tel" placeholder="08X XXX XXXX" value="' + esc(S.phone) + '" required></label>'
        + err + '<div class="rv-actions"><button class="btn btn--primary btn--sm"' + dis + '>' + (S.busy ? 'Проверяваме…' : 'Продължи') + '</button><button type="button" class="rv-link" data-close>Отказ</button></div>'
        + '<p class="rv-fine">Телефонът се ползва само за проверката и не се публикува.</p></form>';
    }
    if (S.step === 'form') {
      var b = S.buyer || {}, old = b.review;
      return '<form class="rv-form" data-form="review" novalidate><h3>' + (b.first ? 'Здравейте, ' + esc(b.first) + '!' : 'Вашият отзив') + '</h3>'
        + '<p class="rv-verified"><svg class="ico" aria-hidden="true"><use href="#i-shield"/></svg>Потвърдена покупка' + (b.purchased_on ? ' от ' + dateBg(b.purchased_on) : '') + '</p>'
        + (old || !S.gift ? '' : '<p class="rv-gift"><span class="rv-gift__pc" aria-hidden="true">' + S.gift + '%</span><span>Оставете отзив и получете <b>код за ' + S.gift + '% отстъпка</b> за следващата поръчка — за всеки отзив, независимо от оценката.</span></p>')
        + (old ? '<p class="rv-hint">Вече сте оценили този продукт' + (old.status === 'approved' ? '' : ' (отзивът чака преглед)') + '. Можете да го редактирате — промененият отзив пак минава през преглед.</p>' : '')
        + '<div class="rv-field"><span>Оценка</span>' + pickHtml() + '</div>'
        + '<label class="rv-field"><span>Вашето мнение <small>по желание</small></span><textarea name="body" rows="5" maxlength="2000" placeholder="Какъв беше вкусът, свежестта, опаковката, доставката?">' + esc(S.body) + '</textarea></label>'
        + '<label class="rv-field"><span>Име, което да се вижда</span><input name="author" maxlength="60" autocomplete="off" value="' + esc(S.author) + '" required></label>'
        + '<div class="rv-field"><span>Снимка <small>по желание</small></span>'
        + (S.photo ? '<div class="rv-thumb"><img src="' + esc(S.photo) + '" alt=""><button type="button" class="rv-link" data-photo-x>Махни снимката</button></div>'
          : (old && old.photo_url && !S.dropPhoto ? '<div class="rv-thumb"><img src="' + esc(old.photo_url) + '" alt=""><button type="button" class="rv-link" data-photo-drop>Махни снимката</button></div>' : '')
            + '<label class="rv-file"><input type="file" accept="image/*" data-photo><span>' + (old && old.photo_url && !S.dropPhoto ? 'Смени снимката' : 'Добави снимка') + '</span></label>')
        + '</div>'
        + err + '<div class="rv-actions"><button class="btn btn--primary btn--sm"' + dis + '>' + (S.busy ? 'Изпращаме…' : (old ? 'Запази промените' : 'Изпрати отзива')) + '</button><button type="button" class="rv-link" data-close>Отказ</button></div>'
        + '<p class="rv-fine">Отзивът се публикува след като го прегледаме — обикновено до ден.' + (old || !S.gift ? '' : ' След изпращане получавате код за ' + S.gift + '% отстъпка.') + '</p></form>';
    }
    if (S.step === 'done') {
      var others = (S.buyer && S.buyer.others) || [];
      return '<div class="rv-form rv-done" role="status"><h3>Благодарим ви!</h3><p>' + (S.sent && S.sent.edited ? 'Промените са запазени' : 'Отзивът ви е изпратен')
        + ' и ще се появи тук след като го прегледаме.</p>'
        + voucherHtml(S.sent && S.sent.voucher)
        + (others.length ? '<p class="rv-hint">Оценете и другите продукти от поръчката си:</p><ul class="rv-others">' + others.map(function (o) {
          return '<li><a href="' + esc(o.url) + '">' + esc(o.name) + ' <svg class="ico" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>';
        }).join('') + '</ul>' : '')
        + '</div>';
    }
    return '<button type="button" class="btn btn--primary rv-write" data-write>Напишете отзив <svg class="ico"><use href="#i-arrow"/></svg></button>';
  }

  /* ваучерът за отстъпка след отзив: код за копиране, линк към магазина и как се ползва */
  function voucherHtml(v) {
    if (!v || !v.code) return '';
    if (v.used) return '<p class="rv-hint">Кодът за отстъпка към тази поръчка (' + esc(v.code) + ') вече е използван.</p>';
    return '<div class="rv-voucher">'
      + '<span class="rv-voucher__k">Вашият ваучер</span>'
      + '<b class="rv-voucher__pc">−' + esc(v.percent) + '%</b>'
      + '<span class="rv-voucher__sub">отстъпка за следващата ви поръчка</span>'
      + '<button type="button" class="rv-voucher__code" data-copy-code="' + esc(v.code) + '" aria-label="Копирай кода ' + esc(v.code) + '"><code>' + esc(v.code) + '</code><span data-copy-label>Копирай</span></button>'
      + '<ol class="rv-voucher__how"><li>Натиснете „Копирай“ или запомнете кода.</li><li>Във формата за поръчка натиснете „Имате код за отстъпка?“, поставете кода и натиснете „Приложи“.</li><li>Отстъпката се приспада от цената на продуктите.</li></ol>'
      + '<a class="btn btn--primary btn--sm" href="index.html?kod=' + encodeURIComponent(v.code) + '#shop">Пазарувайте с отстъпката</a>'
      + '<small>' + (v.emailed ? 'Изпратихме кода и на имейла ви. ' : '') + 'Важи за една поръчка, без доставката.</small>'
      + '</div>';
  }

  function render() {
    var st = stats();
    sec.hidden = false;
    sec.innerHTML = '<div class="rv-wrap"><div class="rv-top"><span class="kicker">Отзиви</span><h2 id="otziviTitle">Какво казват купувачите</h2></div>'
      + '<div class="rv-grid"><aside class="rv-sum">' + summaryHtml(st) + '<div class="rv-box" id="rvBox">' + formHtml() + '</div>' + howHtml() + '</aside>'
      + '<div class="rv-list" id="rvList">' + listHtml() + '</div></div></div>';
  }
  function renderBox(focus) {
    var box = document.getElementById('rvBox'); if (!box) return render();
    box.innerHTML = formHtml();
    if (focus) { var f = box.querySelector(focus); if (f) f.focus(); }
  }
  function renderList() { var l = document.getElementById('rvList'); if (l) l.innerHTML = listHtml(); }

  /* ---------------------------------------------------------------- писане */
  function start() {
    S.err = ''; S.photo = ''; S.dropPhoto = false;
    if (TOKEN) { S.busy = true; S.step = 'phone'; renderBox(); return check({ token: TOKEN }); }
    S.step = 'phone'; renderBox('input[name=phone]');
  }
  function check(proof) {
    S.busy = true; S.err = ''; renderBox();
    return call(Object.assign({ action: 'check', product_id: S.pid }, proof)).then(function (b) {
      S.busy = false; S.buyer = b; S.proof = proof;
      var old = b.review;
      S.rating = old ? +old.rating : 0; S.body = old ? old.body || '' : ''; S.author = (old && old.author) || b.author || '';
      S.step = 'form'; renderBox();
      var box = document.getElementById('rvBox'); if (box) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }).catch(function (e) {
      S.busy = false; S.err = e.message;
      if (proof.token) TOKEN = '';   /* линкът не важи за този продукт → може и с телефон (за другите от поръчката остава) */
      S.step = 'phone'; renderBox();
    });
  }
  function submit() {
    if (!S.rating) { S.err = 'Изберете оценка от 1 до 5 звезди.'; return renderBox(); }
    if (S.author.trim().length < 2) { S.err = 'Въведете име, което да се вижда до отзива.'; return renderBox('input[name=author]'); }
    S.busy = true; S.err = ''; renderBox();
    var body = Object.assign({ action: 'submit', product_id: S.pid, rating: S.rating, body: S.body, author: S.author.trim() }, S.proof || {});
    if (S.photo) body.photo = S.photo;
    else if (S.dropPhoto) body.remove_photo = true;
    call(body).then(function (r) {
      S.busy = false; S.sent = r; S.step = 'done'; S.photo = '';
      renderBox();
    }).catch(function (e) { S.busy = false; S.err = e.message; renderBox(); });
  }
  /* снимката се смалява в браузъра до JPEG ≤1280 px, за да се качва бързо */
  function shrink(file) {
    return new Promise(function (res, rej) {
      if (!/^image\//.test(file.type || 'image/')) return rej(new Error('Изберете снимка.'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var q = 0.85, d = c.toDataURL('image/jpeg', q);
        while (d.length > 2600000 && q > 0.4) { q -= 0.15; d = c.toDataURL('image/jpeg', q); }
        res(d);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Снимката не може да се отвори. Опитайте с JPEG или PNG.')); };
      img.src = url;
    });
  }

  sec.addEventListener('click', function (e) {
    var t = e.target;
    if (t.closest('[data-write]')) return start();
    var cp = t.closest('[data-copy-code]');
    if (cp) {
      var code = cp.getAttribute('data-copy-code'), lab = cp.querySelector('[data-copy-label]');
      try { localStorage.setItem('um_promo_code', code); } catch (x) {}   /* и така ще се приложи сам при поръчка */
      var done = function () { if (lab) { lab.textContent = 'Копирано ✓'; setTimeout(function () { lab.textContent = 'Копирай'; }, 2200); } };
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, done); else done();
      return;
    }
    if (t.closest('[data-close]')) { S.step = ''; S.err = ''; return renderBox(); }
    var rate = t.closest('[data-rate]');
    if (rate) { S.rating = +rate.dataset.rate; S.err = ''; var form = rate.closest('form'); if (form) { S.body = form.body.value; S.author = form.author.value; } return renderBox('[data-rate="' + S.rating + '"]'); }
    if (t.closest('[data-photo-x]')) { S.photo = ''; return renderBox(); }
    if (t.closest('[data-photo-drop]')) { S.dropPhoto = true; return renderBox(); }
    if (t.closest('[data-more]')) { S.shown += PER; return renderList(); }
    var only = t.closest('[data-only]');
    if (only) { S.only = S.only === +only.dataset.only ? 0 : +only.dataset.only; S.shown = PER; sec.querySelectorAll('.rv-bar').forEach(function (b) { b.classList.toggle('on', +b.dataset.only === S.only); }); return renderList(); }
  });
  sec.addEventListener('input', function (e) {
    if (e.target.name === 'body') S.body = e.target.value;
    else if (e.target.name === 'author') S.author = e.target.value;
    else if (e.target.name === 'phone') S.phone = e.target.value;
  });
  sec.addEventListener('change', function (e) {
    var t = e.target;
    if (t.matches('[data-sort]')) { S.sort = t.value; S.shown = PER; return renderList(); }
    if (t.matches('[data-photo]') && t.files && t.files[0]) {
      shrink(t.files[0]).then(function (d) { S.photo = d; S.dropPhoto = false; S.err = ''; renderBox(); })
        .catch(function (x) { S.err = x.message; renderBox(); });
    }
  });
  sec.addEventListener('submit', function (e) {
    e.preventDefault();
    if (S.busy) return;
    var f = e.target;
    if (f.dataset.form === 'phone') {
      S.phone = f.phone.value.trim();
      if (S.phone.replace(/\D/g, '').length < 9) { S.err = 'Въведете телефона, с който поръчахте.'; return renderBox('input[name=phone]'); }
      return check({ phone: S.phone });
    }
    if (f.dataset.form === 'review') { S.body = f.body.value; S.author = f.author.value; submit(); }
  });

  /* ---------------------------------------------------------------- старт */
  function begin(id, name) {
    if (!id || id === S.pid) { badge(); return; }
    S.pid = String(id);
    S.name = name || ((root.querySelector('.product__title') || {}).textContent || 'този продукт').trim();
    Promise.all([load(), loadGift()]).then(function (res) {
      var rows = res[0]; S.gift = res[1];
      S.list = (rows || []).filter(function (r) { return String(r.product_id) === S.pid; });
      S.loaded = true;
      render(); badge(); patchSchema();
      if (TOKEN && FRESH) start();
      if (location.hash === '#otzivi') sec.scrollIntoView();
    });
  }
  /* готовата страница знае продукта веднага; резервната (produkt.html?id=) — след като базата отговори */
  document.addEventListener('um:product', function (e) { var d = e.detail || {}; begin(d.id, d.name); });
  if (root.dataset.pid) begin(root.dataset.pid);

  /* ---------------------------------------------------------------- демо (локален преглед без база) */
  function demo(b) {
    var KEYD = 'um_demo_reviews';
    var read = function () { try { return JSON.parse(localStorage.getItem(KEYD)) || []; } catch (e) { return []; } };
    return new Promise(function (r) { setTimeout(r, 350); }).then(function () {
      var ph = String(b.phone || '').replace(/\D/g, '');
      if (!b.token && !/000$/.test(ph)) throw new Error('Не намираме доставена поръчка на „' + S.name + '“ с този телефон. (Демо: въведете телефон, завършващ на 000.)');
      var rows = read(), mine = rows.filter(function (r) { return r.product_id === S.pid && r.order_id === 'demo-order'; })[0];
      if (b.action === 'check') return { ok: true, first: 'Мария', author: mine ? mine.author : 'Мария Г.', purchased_on: '2026-11-20', review: mine || null,
        others: b.token ? [{ product_id: 'x', name: 'Ябълков оцет', url: '#' }] : [] };
      var now = new Date().toISOString();
      var row = mine || { id: 'demo-' + Date.now(), created_at: now, product_id: S.pid, order_id: 'demo-order', purchased_on: '2026-11-20', source: b.token ? 'link' : 'phone' };
      row.rating = b.rating; row.body = b.body; row.author = b.author; row.status = 'pending'; row.updated_at = now;
      if (b.photo) row.photo_url = b.photo; else if (b.remove_photo) row.photo_url = null;
      if (!mine) rows.unshift(row);
      try { localStorage.setItem(KEYD, JSON.stringify(rows)); } catch (e) {}
      return { ok: true, saved: true, edited: !!mine, voucher: S.gift ? { code: 'OTZIV-DEMO5KQ', percent: S.gift, used: false, emailed: false } : null };
    });
  }
})();
