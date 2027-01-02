/* Админ панел — Умаревска Ябълка */
(function () {
  'use strict';
  const D = window.UMData;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => {      /* 5,50 € и 22 € */
    const v = Math.round((+n || 0) * 100) / 100;
    return v.toLocaleString('bg-BG', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
  };
  const priceText = n => (Math.round((+n || 0) * 100) / 100).toFixed(2).replace('.', ',').replace(/,00$/, '');   /* за полетата за цена */
  const num = n => (+n || 0).toLocaleString('bg-BG');
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseDay = k => { const p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
  const fmtDT = iso => { const d = new Date(iso); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const fmtShort = iso => { const d = new Date(iso); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const fmtDay = d => d.toLocaleDateString('bg-BG', { day: 'numeric', month: 'long' });
  const fmtDur = s => { s = Math.round(s || 0); return s < 60 ? s + ' сек' : Math.floor(s / 60) + ' мин ' + pad(s % 60) + ' сек'; };
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const digits = p => String(p || '').replace(/[^\d+]/g, '');
  const intl = p => { let d = digits(p); if (d.startsWith('0')) d = '+359' + d.slice(1); return d; };

  const ORDER_ST = { new: ['Нова', 'new'], confirmed: ['Потвърдена', 'info'], shipped: ['Изпратена', 'warn'], done: ['Завършена', 'ok'], cancelled: ['Отказана', 'off'] };
  const SUB_ST = { new: ['Нова заявка', 'new'], active: ['Активен', 'ok'], paused: ['На пауза', 'warn'], cancelled: ['Прекратен', 'off'] };
  const SECTIONS = { hero: 'Начален екран', story: 'Нашата история', values: 'Нашето обещание', shop: 'Магазин', subscribe: 'Абонамент',
    gallery: 'Галерия', media: 'В медиите', blog: 'Блог', locations: 'Обекти', faq: 'Въпроси', contact: 'Контакти', footer: 'Футър', article: 'Статии от блога',
    product: 'Продуктова страница', otzivi: 'Отзиви за продукта', more: 'Вижте също' };
  const DEVICES = { mobile: 'Телефон', tablet: 'Таблет', desktop: 'Компютър' };
  const TITLES = { home: 'Табло', orders: 'Поръчки', ships: 'Пратки', subs: 'Абонаменти', calendar: 'Доставки по абонаменти', messages: 'Запитвания', reviews: 'Отзиви', waits: 'Чакат наличност', codes: 'Кодове за отстъпка', emails: 'Имейли до клиентите', xmas: 'Коледна украса', stats: 'Статистика', carts: 'Изоставени кошници', products: 'Продукти и промоции', plans: 'Абонаментни планове' };
  const COURIER = { econt: 'Еконт', speedy: 'Спиди', pigeon: 'Pigeon Express' };
  /* как и къде се получава поръчката — с думи */
  const deliveryText = o => o.delivery === 'pickup' ? 'Вземане от обект: ' + (o.pickup_place || '—')
    : o.delivery === 'office' ? (COURIER[o.courier] || 'Куриер') + ' — до офис' + (o.city ? ', ' + o.city : '')
    : (COURIER[o.courier] || 'Куриер') + ' — до адрес' + (o.city ? ', ' + o.city : '');
  /* същото за екрана: вместо името на куриера — логото му (в Excel файловете остава с думи) */
  const deliveryHtml = o => o.delivery === 'pickup' || !COURIER[o.courier] ? esc(deliveryText(o))
    : `<span class="dlv">${logo(o.courier)}${o.delivery === 'office' ? 'до офис' : 'до адрес'}${o.city ? ', ' + esc(o.city) : ''}</span>`;
  const shipText = o => o.delivery === 'pickup' ? 'няма' : o.delivery_price != null ? money(o.delivery_price) : 'уточнява се';
  const badge = (map, st) => { const m = map[st] || [st, 'off']; return `<span class="badge badge--${m[1]}">${esc(m[0])}</span>`; };

  const S = { view: 'home', range: 7, orders: [], subs: [], msgs: [], reviews: [], deliveries: [], events: [], stats: null, products: [], plans: [], alerts: [], banner: null,
              shipments: [], courierCfg: null, lb: null, oe: null, drawerOrder: null, orderFilter: 'all', orderSearch: '', calMonth: null,
              orderTab: 'list', ostat: { preset: '30', from: '', to: '' },
              codes: [], rvSet: { enabled: true, percent: 5 }, xmas: {}, newyear: true, codeFilter: 'all', codeSrc: 'all', codeSearch: '', codeFresh: [],
              codeGen: { percent: 10, n: 1, prefix: '', until: '', note: '' },
              mailSets: [], mailLog: [], optouts: [], mailBy: {}, mailPrev: null, mailWait: null, mailInfo: null, mailDefs: null, mailDraft: {}, mailErr: '', mailBusy: false, mailTab: 'types', mailKind: 'all', mailSearch: '', mailMax: 100 };

  /* ====================================================================== вход */
  const loginEl = $('#login'), appEl = $('#app');
  function showLogin(msg) {
    appEl.hidden = true; loginEl.hidden = false;
    paintInstall();
    $('#loginSub').textContent = D.mode === 'demo' ? 'Демо режим: влезте с произволен имейл и парола.'
      : D.mode === 'off' ? 'Базата данни още не е свързана (config.js).' : 'Влезте с имейла и паролата на собственика.';
    const e = $('#loginError'); e.hidden = !msg; e.textContent = msg || '';
  }
  $('#loginForm').addEventListener('submit', ev => {
    ev.preventDefault();
    const f = ev.target, btn = f.querySelector('button[type="submit"]');
    btn.disabled = true; $('#loginError').hidden = true;
    D.signIn(f.email.value.trim(), f.password.value).then(() => { f.password.value = ''; start(); })
      .catch(err => showLogin(err.message || 'Неуспешен вход.'))
      .finally(() => { btn.disabled = false; });
  });
  $('#logoutBtn').addEventListener('click', () => D.signOut().then(() => showLogin()));

  function start() {
    D.getSession().then(s => {
      if (!s) return showLogin();
      try { localStorage.setItem('um_no_track', '1'); } catch (e) {}   /* собственикът не се брои в статистиката */
      loginEl.hidden = true; appEl.hidden = false;
      $('#userEmail').textContent = s.email || '';
      $('#demoNote').hidden = D.mode !== 'demo';
      $('#seedBtn').hidden = D.mode !== 'demo';
      const h = location.hash.slice(1); if (TITLES[h]) S.view = h;
      loadAll();
      initPush();
    });
  }

  /* ====================================================================== данни */
  function rangeFrom() { const d = today0(); d.setDate(d.getDate() - (S.range - 1)); return d; }
  function loadAll() {
    $('#view').innerHTML = '<div class="empty">Зареждане…</div>';
    const from = rangeFrom().toISOString();
    return Promise.all([
      D.select('orders'), D.select('subscriptions'), D.select('messages'), D.select('sub_deliveries'),
      D.select('events', { filters: [['created_at', 'gte', from]], order: 'created_at.asc',
        columns: 'created_at,session_id,visitor_id,type,name,path,device,referrer,data' }),
      D.select('products', { order: 'sort.asc' }), D.select('plans', { order: 'sort.asc' }),
      D.select('site_settings', { order: 'key.asc' }),
      D.select('shipments').catch(err => { if (err && err.auth) throw err; return []; }),
      D.select('reviews').catch(err => { if (err && err.auth) throw err; return []; }),
      D.select('discount_codes').catch(err => { if (err && err.auth) throw err; return []; }),
      D.select('email_settings', { order: 'kind.asc' }).catch(err => { if (err && err.auth) throw err; return []; }),
      D.select('email_log').catch(err => { if (err && err.auth) throw err; return []; }),
      D.select('email_optouts').catch(err => { if (err && err.auth) throw err; return []; }),
      D.select('stock_alerts').catch(err => { if (err && err.auth) throw err; return []; })
    ]).then(r => {
      S.orders = r[0]; S.subs = r[1]; S.msgs = r[2]; S.deliveries = r[3]; S.events = r[4];
      S.products = r[5]; S.plans = r[6]; S.shipments = r[8] || []; S.reviews = r[9] || [];
      const bn = (r[7] || []).find(x => x.key === 'promo_banner'); S.banner = bn ? bn.value : null;
      const rvs = (r[7] || []).find(x => x.key === 'review_voucher'); S.rvSet = Object.assign({ enabled: true, percent: 5 }, rvs ? rvs.value : {});
      S.codes = r[10] || [];
      S.mailSets = r[11] || []; S.mailLog = r[12] || []; S.optouts = r[13] || []; S.alerts = r[14] || []; S.mailPrev = null;
      S.mailBy = {}; S.mailLog.forEach(x => { if (x.status === 'sent' && x.order_id && AFTER_MAIL[x.kind]) (S.mailBy[x.order_id] || (S.mailBy[x.order_id] = [])).push(x); });
      const xm = (r[7] || []).find(x => x.key === 'xmas'); S.xmas = xm && xm.value || {};
      const ny = (r[7] || []).find(x => x.key === 'newyear'); S.newyear = !(ny && ny.value && ny.value.enabled === false);
      S.stats = analyze(S.events);
      render();
      ensureCfg().then(() => { if (S.view === 'ships') renderQuiet(); }).catch(() => {});
    }).catch(err => {
      if (err && err.auth) return showLogin(err.message);
      $('#view').innerHTML = `<div class="card"><div class="empty">Данните не се заредиха: ${esc(err && err.message || err)}<br><br>Ако току-що сте създали базата, проверете дали сте пуснали <b>supabase/schema.sql</b> и дали имейлът ви е в таблицата <b>admins</b>.</div></div>`;
    });
  }
  const guard = p => p.catch(err => { if (err && err.auth) showLogin(err.message); else toast('Грешка: ' + (err && err.message || err)); throw err; });

  /* ====================================================================== приложение и известия */
  const PUSH = { supported: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, reg: null, sub: null, busy: false };
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; paintInstall(); if (!appEl.hidden) render(); });
  window.addEventListener('appinstalled', () => { installEvt = null; paintInstall(); if (!appEl.hidden) render(); });
  /* блокът „Инсталирай приложението“ на екрана за вход */
  function paintInstall() {
    const box = $('#installBox'); if (!box) return;
    box.hidden = isStandalone();   /* вече е отворено като приложение */
    $('#installBtn').textContent = installEvt ? 'Инсталирай приложението' : 'Как да инсталирам приложението';
  }
  $('#installBtn').addEventListener('click', () => {
    if (installEvt) { const ev = installEvt; installEvt = null; ev.prompt(); if (ev.userChoice) ev.userChoice.then(paintInstall); return; }
    const help = $('#installHelp');
    $('#installIos').hidden = !isIOS; $('#installOther').hidden = isIOS;
    help.hidden = !help.hidden;
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const keyBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  const saveSub = sub => { const j = sub.toJSON(); return D.adminInsert('push_subscriptions', { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 280) })
    .catch(err => { if (!(err && err.status === 409)) throw err; }); };   /* 409 = това устройство вече е записано */

  function initPush() {
    if (D.mode !== 'supabase' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then(reg => {
      PUSH.reg = reg;
      return PUSH.supported ? reg.pushManager.getSubscription() : null;
    }).then(sub => {
      PUSH.sub = sub;
      if (sub) saveSub(sub).catch(() => {});   /* ако записът в базата е изчезнал, го връща */
      render();
    }).catch(() => {});
  }
  function pushOn() {
    if (PUSH.busy) return;
    PUSH.busy = true;
    Notification.requestPermission().then(perm => {
      if (perm !== 'granted') throw new Error('Известията не са разрешени за този сайт.');
      return navigator.serviceWorker.ready;
    }).then(reg => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(D.vapidPublicKey) }))
      .then(sub => { PUSH.sub = sub; return saveSub(sub); })
      .then(() => toast('Известията са включени на това устройство'))
      .catch(err => { if (err && err.auth) showLogin(err.message); else toast(err && err.message || 'Известията не се включиха'); })
      .finally(() => { PUSH.busy = false; render(); });
  }
  function pushOff() {
    const sub = PUSH.sub; if (!sub) return;
    D.select('push_subscriptions', { filters: [['endpoint', 'eq', sub.endpoint]] })
      .then(rows => Promise.all(rows.map(r => D.remove('push_subscriptions', r.id))))
      .catch(() => {})
      .then(() => sub.unsubscribe())
      .then(() => { PUSH.sub = null; render(); toast('Известията са изключени на това устройство'); });
  }
  function pushTest() {
    guard(D.callFunction('notify', '?test=1')).then(r => toast(r.sent ? 'Пробното известие е изпратено до ' + r.sent + ' устройства' : 'Няма устройство с включени известия'));
  }
  function appCard() {
    if (D.mode !== 'supabase') return '';
    let body, actions = '';
    const install = installEvt ? '<button class="btn btn--ghost btn--sm" data-install>Инсталирай като приложение</button>' : '';
    if (!PUSH.supported) {
      body = isIOS && !isStandalone()
        ? 'За известия на iPhone: натиснете „Сподели“ → „Към началния екран“, отворете панела от новата икона и включете известията оттам.'
        : 'Този браузър не поддържа известия. Отворете панела в Chrome или го добавете на началния екран.';
      actions = install;
    } else if (Notification.permission === 'denied') {
      body = 'Известията са забранени за този сайт. Разрешете ги от настройките на браузъра и презаредете панела.';
      actions = install;
    } else if (PUSH.sub) {
      body = 'Известията са включени на това устройство — ще получавате съобщение при нова поръчка, заявка за абонамент или запитване.';
      actions = '<button class="btn btn--ghost btn--sm" data-push="test">Изпрати пробно известие</button><button class="btn btn--ghost btn--sm" data-push="off">Изключи</button>' + install;
    } else {
      body = 'Получавайте известие на това устройство при нова поръчка, заявка за абонамент или запитване.';
      actions = '<button class="btn btn--green btn--sm" data-push="on">Включи известията</button>' + install;
    }
    return `<div class="card appcard"><div class="appcard__text"><b>Известия на телефона</b><span>${body}</span></div><div class="actions">${actions}</div></div>`;
  }

  /* ====================================================================== статистика */
  function analyze(events) {
    const ses = new Map();
    const get = e => {
      let s = ses.get(e.session_id);
      if (!s) { s = { id: e.session_id, start: e.created_at, end: e.created_at, visitor: e.visitor_id, device: e.device || 'desktop', ref: e.referrer || 'direct',
                      ret: false, pages: 0, dur: 0, scroll: 0, dwell: {}, clicks: {}, cart: null, cartTotal: 0, added: false, checkout: false, ordered: false, subOrdered: false };
        ses.set(e.session_id, s); }
      if (e.created_at > s.end) s.end = e.created_at;
      return s;
    };
    const products = {};
    events.forEach(e => {
      const s = get(e), d = e.data || {};
      switch (e.type) {
        case 'visit': s.pages++; s.ret = !!d.ret; break;
        case 'page': s.pages++; break;
        case 'beat':
          s.dur += +d.dur || 0; s.scroll = Math.max(s.scroll, +d.scroll || 0);
          /* до 7.12.2026 съдържанието на продуктовата страница се записваше като „footer“ — броим го като продуктова страница */
          const oldProduct = /^produkt/.test(e.path || '') && !(d.dwell && 'product' in d.dwell);
          Object.keys(d.dwell || {}).forEach(k => { const key = oldProduct && k === 'footer' ? 'product' : k; s.dwell[key] = (s.dwell[key] || 0) + (+d.dwell[k] || 0); });
          Object.keys(d.clicks || {}).forEach(k => { s.clicks[k] = (s.clicks[k] || 0) + (+d.clicks[k] || 0); });
          break;
        case 'cart':
          s.added = true; s.cart = d.cart || []; s.cartTotal = +d.total || 0;
          if (e.name === 'add' && d.item) products[d.item] = (products[d.item] || 0) + (+d.qty || 1);
          break;
        case 'checkout_open': s.checkout = true; break;
        case 'order': s.ordered = true; break;
        case 'sub_order': s.subOrdered = true; break;
      }
    });
    const list = Array.from(ses.values());
    const visits = list.length;
    const byDay = {}, devices = {}, refs = {}, hours = new Array(24).fill(0), dwell = {}, reach = {}, clicks = {};
    let durSum = 0, durN = 0, scrollSum = 0, scrollN = 0, returning = 0, bounces = 0, pages = 0;
    const visitors = new Set();
    list.forEach(s => {
      const t = new Date(s.start);
      byDay[dayKey(t)] = (byDay[dayKey(t)] || 0) + 1;
      hours[t.getHours()]++;
      devices[s.device] = (devices[s.device] || 0) + 1;
      refs[s.ref] = (refs[s.ref] || 0) + 1;
      visitors.add(s.visitor || s.id);
      if (s.ret) returning++;
      pages += s.pages;
      if (s.dur > 0) { durSum += s.dur; durN++; scrollSum += s.scroll; scrollN++; }
      if (s.dur < 10 && !Object.keys(s.clicks).length) bounces++;
      Object.keys(s.dwell).forEach(k => { dwell[k] = (dwell[k] || 0) + s.dwell[k]; if (s.dwell[k] >= 2) reach[k] = (reach[k] || 0) + 1; });
      Object.keys(s.clicks).forEach(k => { clicks[k] = (clicks[k] || 0) + s.clicks[k]; });
    });
    const cutoff = Date.now() - 30 * 60000;   /* кошница се брои за изоставена 30 минути след последната активност */
    const abandoned = list.filter(s => s.added && !s.ordered && s.cart && s.cart.length && new Date(s.end).getTime() < cutoff)
      .sort((a, b) => (a.end < b.end ? 1 : -1));
    return {
      visits, visitors: visitors.size, returning, pages, bounces,
      avgDur: durN ? durSum / durN : 0, avgScroll: scrollN ? scrollSum / scrollN : 0,
      byDay, devices, refs, hours, dwell, reach, clicks, products,
      funnel: [visits, list.filter(s => (s.dwell.shop || 0) >= 2 || (s.dwell.product || 0) >= 2).length, list.filter(s => s.added).length,
               list.filter(s => s.checkout).length, list.filter(s => s.ordered).length],
      abandoned, abandonedValue: abandoned.reduce((a, s) => a + s.cartTotal, 0)
    };
  }

  /* ====================================================================== абонаментни доставки */
  function clampDay(y, m, day) { return new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate())); }
  /* всички дати за доставка на активните абонаменти между две дати */
  function duesBetween(from, to) {
    const done = new Map(S.deliveries.map(d => [d.subscription_id + '|' + d.due_date, d]));
    const out = [], t0 = today0().getTime();
    S.subs.filter(s => s.status === 'active' && s.delivery_day).forEach(sub => {
      const first = sub.started_on ? parseDay(sub.started_on) : new Date(sub.created_at);
      first.setHours(0, 0, 0, 0);
      for (let y = from.getFullYear(), m = from.getMonth(); new Date(y, m, 1) <= to; m++) {
        if (m > 11) { m = 0; y++; }
        const d = clampDay(y, m, sub.delivery_day);
        if (d < from || d > to || d < first) continue;
        const key = dayKey(d), rec = done.get(sub.id + '|' + key);
        out.push({ sub, date: d, key, done: rec || null, late: !rec && d.getTime() < t0, today: d.getTime() === t0 });
      }
    });
    return out.sort((a, b) => a.date - b.date);
  }
  function reminders() {
    const from = today0(); from.setDate(from.getDate() - 62);
    const to = today0(); to.setDate(to.getDate() + 7);
    return duesBetween(from, to).filter(x => !x.done);
  }
  function nextDue(sub) {
    if (sub.status !== 'active' || !sub.delivery_day) return null;
    const from = today0(), to = today0(); to.setDate(to.getDate() + 62);
    const one = duesBetween(from, to).find(x => x.sub.id === sub.id && !x.done);
    return one ? one.date : null;
  }
  function toggleDelivered(subId, key) {
    const rec = S.deliveries.find(d => d.subscription_id === subId && d.due_date === key);
    const p = rec ? D.remove('sub_deliveries', rec.id) : D.adminInsert('sub_deliveries', { subscription_id: subId, due_date: key });
    return guard(p).then(() => D.select('sub_deliveries')).then(rows => { S.deliveries = rows; render(); toast(rec ? 'Отметката е махната' : 'Отбелязано като изпратено'); });
  }

  /* ====================================================================== графики */
  function niceMax(v) { if (v <= 4) return 4; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
  /* колони: една серия, един цвят; стойността се вижда при посочване и в таблицата под графиката */
  function columns(points, unit) {
    if (!points.length || !points.some(p => p.v > 0)) return '<div class="empty">Още няма данни за този период.</div>';
    const max = niceMax(Math.max.apply(null, points.map(p => p.v)));
    const step = Math.ceil(points.length / 8);
    return `<div class="cols"><div class="cols__y"><span>${num(max)}</span><span>${num(max / 2)}</span><span>0</span></div><div class="cols__plot">` +
      points.map((p, i) => `<div class="col"><span class="col__bar" style="height:${(p.v / max * 100).toFixed(2)}%"></span>` +
        `<span class="col__tip">${esc(p.tip || p.label)}<br>${num(p.v)} ${esc(unit)}</span>` +
        ((i % step === 0) ? `<span class="col__x">${esc(p.label)}</span>` : '') + `</div>`).join('') +
      `</div></div><details class="tableview"><summary>Виж като таблица</summary><table><thead><tr><th>Период</th><th class="num">${esc(unit)}</th></tr></thead><tbody>` +
      points.map(p => `<tr><td>${esc(p.tip || p.label)}</td><td class="num">${num(p.v)}</td></tr>`).join('') + '</tbody></table></details>';
  }
  /* хоризонтални ленти със стойност в края */
  function hbars(rows, opts) {
    opts = opts || {};
    if (!rows.length) return '<div class="empty">Още няма данни за този период.</div>';
    const max = opts.max || Math.max.apply(null, rows.map(r => r.v)) || 1;
    return '<div class="hbars">' + rows.map(r => `<div class="hbar" title="${esc(r.label)}"><span class="hbar__label">${r.html || esc(r.label)}</span>` +
      `<span class="hbar__track"><span class="hbar__fill" style="width:${Math.max(0, r.v / max * 100).toFixed(2)}%"></span></span>` +
      `<span class="hbar__val">${esc(r.text != null ? r.text : num(r.v))}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span></div>`).join('') + '</div>';
  }
  const top = (obj, n) => Object.keys(obj).map(k => ({ k, v: obj[k] })).sort((a, b) => b.v - a.v).slice(0, n);
  const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;

  function dailyPoints() {
    const pts = [], d = rangeFrom(), end = today0();
    if (S.range === 1) {
      return S.stats.hours.map((v, h) => ({ label: pad(h) + ':00', tip: pad(h) + ':00–' + pad(h) + ':59', v }));
    }
    for (; d <= end; d.setDate(d.getDate() + 1)) {
      pts.push({ label: pad(d.getDate()) + '.' + pad(d.getMonth() + 1), tip: d.toLocaleDateString('bg-BG', { weekday: 'long', day: 'numeric', month: 'long' }), v: S.stats.byDay[dayKey(d)] || 0 });
    }
    return pts;
  }
  const inRange = iso => new Date(iso) >= rangeFrom();
  const rangeLabel = () => S.range === 1 ? 'днес' : 'последните ' + S.range + ' дни';

  /* ====================================================================== изгледи */
  function viewHome() {
    const st = S.stats;
    const ordersIn = S.orders.filter(o => inRange(o.created_at) && o.status !== 'cancelled');
    const revenue = ordersIn.reduce((a, o) => a + (+o.total || 0), 0);
    const active = S.subs.filter(s => s.status === 'active');
    const mrr = active.reduce((a, s) => a + (+s.price || 0), 0);
    const newOrders = S.orders.filter(o => o.status === 'new').length;
    const rem = reminders();
    return appCard() + waitCallCard() + giftDueCard(giftDue()) + officeWaitCard(officeWaits(), true) + stuckCard(stuckShips(), true) + (rem.length ? remindCard(rem) : '') +
      `<div class="tiles">
        <div class="tile${newOrders ? ' tile--accent' : ''}"><span class="tile__label">Нови поръчки</span><span class="tile__value">${num(newOrders)}</span><span class="tile__sub">чакат потвърждение</span></div>
        <div class="tile"><span class="tile__label">Поръчки</span><span class="tile__value">${num(ordersIn.length)}</span><span class="tile__sub">${rangeLabel()}</span></div>
        <div class="tile"><span class="tile__label">Оборот</span><span class="tile__value">${money(revenue)}</span><span class="tile__sub">без отказаните</span></div>
        <div class="tile"><span class="tile__label">Посещения</span><span class="tile__value">${num(st.visits)}</span><span class="tile__sub">${num(st.visitors)} уникални посетители</span></div>
        <div class="tile"><span class="tile__label">Поръчали от посетилите</span><span class="tile__value">${pct(st.funnel[4], st.visits)}%</span><span class="tile__sub">${num(st.funnel[4])} от ${num(st.visits)} посещения</span></div>
        <div class="tile"><span class="tile__label">Активни абонаменти</span><span class="tile__value">${num(active.length)}</span><span class="tile__sub">${money(mrr)} на месец</span></div>
        <div class="tile"><span class="tile__label">Изоставени кошници</span><span class="tile__value">${num(st.abandoned.length)}</span><span class="tile__sub">на стойност ${money(st.abandonedValue)}</span></div>
      </div>
      <div class="card"><div class="card__head"><h2>Посещения ${S.range === 1 ? 'по часове' : 'по дни'}</h2><small>${rangeLabel()}</small></div>${columns(dailyPoints(), 'посещения')}</div>
      <div class="grid2">
        <div class="card"><div class="card__head"><h2>Последни поръчки</h2><button class="linkbtn" data-go="orders">Всички</button></div>${ordersTable(S.orders.slice(0, 5), true)}</div>
        <div class="card"><div class="card__head"><h2>Къде се задържат хората</h2><small>средно на посещение</small></div>${sectionBars(6)}</div>
      </div>`;
  }
  function remindCard(rem) {
    return `<div class="card remind"><div class="card__head"><h2>Напомняне: абонаментни доставки</h2><button class="linkbtn" data-go="calendar">Към календара</button></div>
      <ul class="remind__list">${rem.slice(0, 8).map(remindItem).join('')}</ul></div>`;
  }
  function remindItem(x) {
    const when = x.late ? `<span class="badge badge--new">Закъсняла · ${esc(fmtDay(x.date))}</span>` : x.today ? '<span class="badge badge--warn">Днес</span>' : `<span class="badge badge--info">${esc(fmtDay(x.date))}</span>`;
    return `<li class="remind__item"><span class="remind__date">${when}</span>
      <span class="remind__who"><b>${esc(x.sub.customer_name)} — ${esc(x.sub.plan)}</b><span>${esc(x.sub.address || 'няма адрес')} · ${esc(x.sub.phone)}</span></span>
      <button class="btn btn--green btn--sm" data-deliver="${esc(x.sub.id)}|${x.key}">Изпратено</button></li>`;
  }
  function sectionBars(n) {
    const st = S.stats;
    const rows = top(st.dwell, 20).filter(r => r.k !== 'footer').slice(0, n || 20).map(r => ({
      label: SECTIONS[r.k] || r.k, v: st.visits ? r.v / st.visits : 0, text: fmtDur(st.visits ? r.v / st.visits : 0),
      sub: pct(st.reach[r.k] || 0, st.visits) + '% стигат дотук'
    }));
    return hbars(rows);
  }

  function ordersTable(rows, compact, gift) {
    if (!rows.length) return '<div class="empty">Няма поръчки.</div>';
    if (compact) {
      return '<div class="tablewrap"><table><tbody>' + rows.map(o => `<tr class="rowlink" data-order="${esc(o.id)}" tabindex="0">
        <td>${esc(o.customer_name)}<small><span class="mono">${esc(o.code)}</span> · ${esc(fmtShort(o.created_at))}</small></td>
        <td class="num">${money(o.total)}</td><td class="num">${badge(ORDER_ST, o.status)}${shipMini(o)}</td></tr>`).join('') + '</tbody></table></div>';
    }
    const idx = revIndex(), ci = custIndex();
    return `<div class="tablewrap"><table><thead><tr><th>Номер</th><th>Дата</th><th>Клиент</th><th>Продукти</th>${gift ? '<th>Изпращане</th>' : ''}<th class="num">Сума</th><th>Статус</th></tr></thead><tbody>` +
      rows.map(o => `<tr class="rowlink" data-order="${esc(o.id)}" tabindex="0"><td class="mono">${esc(o.code)}</td><td>${esc(fmtDT(o.created_at))}</td>
        <td>${esc(o.customer_name)}<small>${esc(o.phone)}</small>${mailMarks(o, idx, ci)}</td>
        <td>${(o.items || []).map(i => esc(i.name) + ' × ' + esc(i.qty)).join('<br>')}<small>${deliveryHtml(o)}</small></td>${gift ? `<td>${giftShipBadge(o)}</td>` : ''}
        <td class="num">${money(o.total)}${o.discount_code ? `<small class="disc-mini" title="код ${esc(o.discount_code)}">−${esc(o.discount_percent)}% код</small>` : ''}</td><td>${badge(ORDER_ST, o.status)}${shipMini(o)}</td></tr>`).join('') + '</tbody></table></div>';
  }
  /* какво е пратено на клиента: имейл с потвърждение, имейл с покана за отзив,
     и съобщение за отзив, копирано от панела или отворено в Viber/SMS (пратено ръчно) */
  const AFTER_MAIL = { voucher: ['% Ваучер за отзив', 'Имейл с ваучер за отзив'], thanks: ['♥ Благодарност с ваучер', 'Благодарствено писмо с ваучер'], reminder: ['↺ Подсещане', 'Имейл с подсещане да поръча отново'],
    holiday: ['❄ Празнично писмо', 'Имейл с поздрав за празник'] };
  const SHARED_VIA = { copy: 'копирано', sms: 'SMS', viber: 'Viber' };
  function sentList(o) {
    const out = [];
    if (o.emailed_at) out.push({ at: o.emailed_at, cls: '', label: '✉ Потвърждение', text: 'Имейл с потвърждение на поръчката' });
    if (o.review_invited_at) out.push({ at: o.review_invited_at, cls: ' mailmark--rv', label: '★ Покана за отзив', text: 'Имейл с покана за отзив' });
    (S.mailBy[o.id] || []).forEach(x => out.push({ at: x.created_at, cls: ' mailmark--rv', label: AFTER_MAIL[x.kind][0], text: AFTER_MAIL[x.kind][1] }));
    if (o.review_shared_at) {
      const v = o.review_shared_via || 'copy';
      out.push({ at: o.review_shared_at, cls: ' mailmark--hand', label: '✆ Отзив: ' + (SHARED_VIA[v] || v),
        text: 'Съобщение за отзив — ' + (v === 'copy' ? 'копирано' : 'отворено в ' + (SHARED_VIA[v] || v)) + ', вероятно е пратено ръчно' });
    }
    return out;
  }
  const sentText = o => sentList(o).map(x => esc(x.text) + ' — ' + esc(fmtDT(x.at))).join('<br>') || '<span class="note">Още нищо</span>';
  /* отзивите на клиента: по поръчката, към която е вързан отзивът, и по телефона (същият клиент от друга своя поръчка) */
  const phoneKey = p => String(p || '').replace(/\D/g, '').slice(-9);
  function revIndex() {
    const byOrder = {}, phones = {};
    S.reviews.forEach(r => {
      if (!r.order_id) return;
      (byOrder[r.order_id] || (byOrder[r.order_id] = [])).push(r);
      const o = S.orders.find(x => x.id === r.order_id), k = o && phoneKey(o.phone);
      if (k) (phones[k] || (phones[k] = new Set())).add(o.id);
    });
    return { byOrder, phones };
  }
  /* всички поръчки на един клиент (по телефона, иначе по имейла), подредени от първата към последната */
  const custKey = o => phoneKey(o.phone) || String(o.email || '').trim().toLowerCase();
  function custIndex() {
    const by = {};
    S.orders.forEach(o => { const k = custKey(o); if (k) (by[k] || (by[k] = [])).push(o); });
    Object.keys(by).forEach(k => by[k].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0)));
    return by;
  }
  /* 1-ва, 2-ра, 3-та, 7-ма, 11-та, 21-ва … */
  const ordinal = n => { const t = n % 100, u = n % 10; return n + '-' + (t > 10 && t < 20 ? 'та' : u === 1 ? 'ва' : u === 2 ? 'ра' : u === 7 || u === 8 ? 'ма' : 'та'); };
  function custPlace(o, ci) { const list = ci[custKey(o)] || [o]; return { list, n: list.indexOf(o) + 1, total: list.length }; }
  function repeatMark(o, ci) {
    const p = custPlace(o, ci);
    if (p.total < 2) return '';
    return `<span class="mailmark mailmark--repeat" title="${esc('Клиентът има общо ' + p.total + ' поръчки (по телефона). Тази е ' + ordinal(p.n) + 'та.')}">↻ ${ordinal(p.n)} поръчка от ${p.total}</span>`;
  }
  /* други поръчки на същия клиент, от които има отзив */
  const otherRevOrders = (o, idx) => { const k = phoneKey(o.phone), set = k && idx.phones[k]; return set ? [...set].filter(id => id !== o.id) : []; };
  const revWord = n => n === 1 ? 'отзив' : 'отзива';
  function revMarks(o, idx) {
    const own = idx.byOrder[o.id] || [];
    if (own.length) {
      const tip = own.map(r => starsTxt(r.rating) + ' ' + productName(r.product_id) + ' (' + REV_ST[r.status][0].toLowerCase() + ')').join('\n');
      const pend = own.some(r => r.status === 'pending');
      return `<span class="mailmark mailmark--got${pend ? ' mailmark--gotnew' : ''}" title="${esc('Клиентът е оставил ' + revWord(own.length) + ' за тази поръчка:\n' + tip)}">★ ${own.length === 1 ? 'Отзив ' + esc(own[0].rating) + '/5' : own.length + ' отзива'}${pend ? ' · чака' : ''}</span>`;
    }
    const other = otherRevOrders(o, idx);
    return other.length ? `<span class="mailmark mailmark--got2" title="Този клиент (същият телефон) е оставил отзив от друга своя поръчка">☆ Има отзив (друга поръчка)</span>` : '';
  }
  function mailMarks(o, idx, ci) {
    const m = (ci ? repeatMark(o, ci) : '') + sentList(o).map(x => `<span class="mailmark${x.cls}" title="${esc(x.text + ' — ' + fmtDT(x.at))}">${x.label}</span>`).join('') + (idx ? revMarks(o, idx) : '');
    return m ? '<span class="mailmarks">' + m + '</span>' : '';
  }
  /* отбелязва в поръчката, че съобщението за отзив е копирано / отворено в Viber или SMS */
  function markShared(id, via, msg) {
    if (!id) return;
    const patch = { review_shared_at: new Date().toISOString(), review_shared_via: via };
    guard(D.update('orders', id, patch)).then(() => {
      patchLocal(S.orders, id, patch);
      const o = S.orders.find(x => x.id === id), n = $('#rvShared'), d = $('#oSent');
      if (n) n.innerHTML = sharedNote(o);
      if (d) d.innerHTML = sentText(o);
      const y = window.scrollY; renderQuiet(); window.scrollTo(0, y);
      if (msg) toast(msg);
    }).catch(() => {});
  }
  const sharedNote = o => o && o.review_shared_at
    ? '✓ Отбелязано: съобщението е ' + (o.review_shared_via === 'copy' || !o.review_shared_via ? 'копирано' : 'отворено в ' + SHARED_VIA[o.review_shared_via]) + ' на ' + esc(fmtDT(o.review_shared_at)) + ' — вероятно е пратено на клиента.'
    : '';
  /* Коледните подаръчни кутии се изпращат по-късно от останалите поръчки, затова са в отделен раздел.
     Поръчка, в която има поне една кутия, отива там цялата (и с другите продукти в нея) и не се показва в „Списък“. */
  const GIFT_ID = '1771b64c-ecb6-4f8e-80bd-c0f5f8c4a76d';
  const isGiftItem = i => String((i && i.id) || '').indexOf(GIFT_ID) >= 0 || /коледна\s+подаръчна\s+кутия/i.test((i && i.name) || '');
  const giftQty = o => (o.items || []).reduce((a, i) => a + (isGiftItem(i) ? (+i.qty || 0) : 0), 0);
  const isGiftOrder = o => giftQty(o) > 0;
  const giftWaiting = o => isGiftOrder(o) && (o.status === 'new' || o.status === 'confirmed');
  /* уговорената с клиента дата за изпращане (orders.ship_date); shipIn: дни до нея — 0 днес, 1 утре, под 0 закъсняла */
  const shipDay = o => (o.ship_date ? parseDay(String(o.ship_date).slice(0, 10)) : null);
  const shipIn = o => { const d = shipDay(o); return d ? Math.round((d.getTime() - today0().getTime()) / 864e5) : null; };
  const fmtShipDay = d => d.toLocaleDateString('bg-BG', { weekday: 'short', day: 'numeric', month: 'long' });
  function giftShipBadge(o) {
    const d = shipDay(o), n = shipIn(o);
    if (!d) return giftWaiting(o) ? '<span class="badge badge--off">Без дата</span>' : '<span class="note">—</span>';
    if (!giftWaiting(o)) return `<span class="note">${esc(fmtDay(d))}</span>`;
    if (n < 0) return `<span class="badge badge--new">Закъснява · ${esc(fmtDay(d))}</span>`;
    if (n === 0) return '<span class="badge badge--warn">Днес</span>';
    if (n === 1) return '<span class="badge badge--warn">Утре</span>';
    return `<span class="badge badge--info">${esc(fmtShipDay(d))}</span>`;
  }
  /* чакащи кутии с дата до утре включително — за тях панелът напомня */
  const giftDue = () => S.orders.filter(o => giftWaiting(o) && o.ship_date && shipIn(o) <= 1).sort((a, b) => (a.ship_date < b.ship_date ? -1 : a.ship_date > b.ship_date ? 1 : 0));
  function giftDueCard(due) {
    if (!due.length) return '';
    return `<div class="card remind"><div class="card__head"><h2>Напомняне: коледни кутии за изпращане</h2><button class="linkbtn" data-go="orders" data-gifttab>Към кутиите</button></div>
      <ul class="remind__list">${due.slice(0, 12).map(o => `<li class="remind__item"><span class="remind__date">${giftShipBadge(o)}</span>
        <span class="remind__who"><b>${esc(o.customer_name)} — ${num(giftQty(o))} ${giftQty(o) === 1 ? 'кутия' : 'кутии'}</b><span>${deliveryHtml(o)} · ${esc(o.phone)} · <span class="mono">${esc(o.code)}</span></span></span>
        <button class="btn btn--ghost btn--sm" data-order="${esc(o.id)}">Отвори</button></li>`).join('')}</ul>
      ${due.length > 12 ? `<p class="note">и още ${num(due.length - 12)}</p>` : ''}</div>`;
  }
  const orderTabs = () => { const wait = S.orders.filter(giftWaiting).length;
    return `<div class="otabs" role="tablist">${[['list', 'Списък'], ['gift', '🎁 Коледни кутии'], ['stats', 'Статистика']].map(t =>
    `<button role="tab" aria-selected="${S.orderTab === t[0]}" class="${S.orderTab === t[0] ? 'active' : ''}" data-otab="${t[0]}">${t[1]}${t[0] === 'gift' && wait ? `<b class="otabs__n">${num(wait)}</b>` : ''}</button>`).join('')}</div>`; };
  function viewOrders() {
    if (S.orderTab === 'stats') return orderTabs() + viewOrderStats();
    if (S.orderTab === 'gift') return orderTabs() + viewOrderList(true);
    return orderTabs() + viewOrderList(false);
  }

  /* --- статистика на поръчките за избран период --- */
  const OPER = [['today', 'Днес'], ['7', '7 дни'], ['30', '30 дни'], ['month', 'Този месец'], ['prev', 'Миналия месец'], ['year', 'Тази година'], ['all', 'Всичко']];
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const dayOf = iso => { const d = new Date(iso); d.setHours(0, 0, 0, 0); return d; };
  function ostatRange() {
    const t = today0(), y = t.getFullYear(), m = t.getMonth(), p = S.ostat.preset;
    if (p === 'today') return { from: t, to: t };
    if (p === '7' || p === '30') return { from: addDays(t, 1 - +p), to: t };
    if (p === 'month') return { from: new Date(y, m, 1), to: t };
    if (p === 'prev') return { from: new Date(y, m - 1, 1), to: new Date(y, m, 0) };
    if (p === 'year') return { from: new Date(y, 0, 1), to: t };
    if (p === 'all') {
      const first = S.orders.reduce((a, o) => (!a || o.created_at < a ? o.created_at : a), null);
      return { from: first ? dayOf(first) : t, to: t };
    }
    let from = S.ostat.from ? parseDay(S.ostat.from) : t, to = S.ostat.to ? parseDay(S.ostat.to) : t;
    if (from > to) { const x = from; from = to; to = x; }
    return { from, to };
  }
  /* с какво се сравнява: месец с предходния месец, година с миналата, иначе същия брой дни точно преди това */
  function prevRange(from, to, days) {
    const p = S.ostat.preset, y = from.getFullYear(), m = from.getMonth();
    if (p === 'all') return null;
    if (p === 'prev') return { from: new Date(y, m - 1, 1), to: new Date(y, m, 0), text: 'с предходния месец' };
    if (p === 'month') return { from: new Date(y, m - 1, 1), to: new Date(y, m - 1, Math.min(to.getDate(), new Date(y, m, 0).getDate())), text: 'със същите дни на предходния месец' };
    if (p === 'year') return { from: new Date(y - 1, 0, 1), to: new Date(y - 1, to.getMonth(), to.getDate()), text: 'със същия период миналата година' };
    return { from: addDays(from, -days), to: addDays(from, -1), text: days === 1 ? 'с предходния ден' : 'с предходните ' + num(days) + ' дни' };
  }
  const ordersBetween = (from, to) => { const a = from.getTime(), b = addDays(to, 1).getTime();
    return S.orders.filter(o => { const t = new Date(o.created_at).getTime(); return t >= a && t < b; }); };
  /* „10 кг, Едър (8,5+ см) · 2 €/кг“ → 10; продуктите на бройка (сок, оцет) нямат килограми.
     Коледната кутия се продава на бройка („22 € / кутия“), но вътре са 10 кг ябълки — брои се като килограми. */
  const GIFT_KG = 10;
  const itemKg = i => { if (isGiftItem(i)) return GIFT_KG; const m = /^\s*(\d+(?:[.,]\d+)?)\s*кг/i.exec(i.meta || ''); return m ? parseFloat(m[1].replace(',', '.')) : 0; };
  const kgText = v => (Math.round(v * 10) / 10).toLocaleString('bg-BG') + ' кг';
  const delta = (now, before) => {
    if (!before) return '';
    const d = Math.round((now - before) / before * 100);
    return `<span class="delta delta--${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '↑' : '↓'} ${Math.abs(d)}%</span>`;
  };
  function orderSums(list) {
    const ok = list.filter(o => o.status !== 'cancelled');
    const r = { ok, cancelled: list.length - ok.length, revenue: 0, kg: 0, pcs: 0, products: {}, packs: {}, couriers: {} };
    ok.forEach(o => {
      r.revenue += +o.total || 0;
      (o.items || []).forEach(i => {
        const q = +i.qty || 0, kg = itemKg(i) * q, name = i.name || 'Без име';
        const p = r.products[name] || (r.products[name] = { kg: 0, pcs: 0, revenue: 0, orders: new Set() });
        p.revenue += q * (+i.price || 0); p.orders.add(o.id);
        if (kg) { p.kg += kg; r.kg += kg; const pk = itemKg(i) + ' кг'; r.packs[pk] = (r.packs[pk] || 0) + q; }
        else { p.pcs += q; r.pcs += q; }
      });
      const c = o.delivery === 'pickup' ? 'pickup' : (o.courier || 'other');
      const k = r.couriers[c] || (r.couriers[c] = { n: 0, office: 0, address: 0, ship: 0, shipN: 0, revenue: 0 });
      k.n++; k.revenue += +o.total || 0;
      if (o.delivery === 'office') k.office++; else if (o.delivery === 'address') k.address++;
      if (o.delivery !== 'pickup' && o.delivery_price != null) { k.ship += +o.delivery_price || 0; k.shipN++; }
    });
    return r;
  }
  function revenuePoints(list, from, to) {
    const days = Math.round((to - from) / 86400000) + 1, sum = {};
    const ok = list.filter(o => o.status !== 'cancelled');
    if (days === 1) {
      ok.forEach(o => { const h = new Date(o.created_at).getHours(); sum[h] = (sum[h] || 0) + (+o.total || 0); });
      return Array.from({ length: 24 }, (_, h) => ({ label: pad(h) + ':00', tip: pad(h) + ':00–' + pad(h) + ':59', v: Math.round((sum[h] || 0) * 100) / 100 }));
    }
    if (days <= 62) {
      ok.forEach(o => { const k = dayKey(new Date(o.created_at)); sum[k] = (sum[k] || 0) + (+o.total || 0); });
      const pts = [];
      for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) pts.push({ label: pad(d.getDate()) + '.' + pad(d.getMonth() + 1),
        tip: d.toLocaleDateString('bg-BG', { weekday: 'long', day: 'numeric', month: 'long' }), v: Math.round((sum[dayKey(d)] || 0) * 100) / 100 });
      return pts;
    }
    ok.forEach(o => { const d = new Date(o.created_at), k = d.getFullYear() + '-' + pad(d.getMonth() + 1); sum[k] = (sum[k] || 0) + (+o.total || 0); });
    const pts = [];
    for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d <= to; d.setMonth(d.getMonth() + 1)) {
      const k = d.getFullYear() + '-' + pad(d.getMonth() + 1);
      pts.push({ label: d.toLocaleDateString('bg-BG', { month: 'short' }) + ' ' + String(d.getFullYear()).slice(2), tip: d.toLocaleDateString('bg-BG', { month: 'long', year: 'numeric' }), v: Math.round((sum[k] || 0) * 100) / 100 });
    }
    return pts;
  }
  function viewOrderStats() {
    const { from, to } = ostatRange();
    const days = Math.round((to - from) / 86400000) + 1;
    const list = ordersBetween(from, to), r = orderSums(list);
    const pr = prevRange(from, to, days), prev = pr ? orderSums(ordersBetween(pr.from, pr.to)) : null;
    const n = r.ok.length, avg = n ? r.revenue / n : 0;
    const label = from.getTime() === to.getTime() ? fmtDay(from) + ' ' + from.getFullYear()
      : from.toLocaleDateString('bg-BG') + ' – ' + to.toLocaleDateString('bg-BG');
    const vs = pr ? ` Стрелките сравняват ${pr.text}.` : '';
    const prods = Object.keys(r.products).map(k => Object.assign({ name: k }, r.products[k])).sort((a, b) => b.revenue - a.revenue);
    const byKg = prods.filter(p => p.kg).sort((a, b) => b.kg - a.kg);
    const CNAME = Object.assign({}, COURIER, { pickup: 'Вземане от обект', other: 'Друг' });
    const cname = k => COURIER[k] ? `<span class="dlv">${logo(k)}</span>` : esc(CNAME[k] || k);
    const cour = Object.keys(r.couriers).map(k => Object.assign({ k }, r.couriers[k])).sort((a, b) => b.n - a.n);
    const packs = top(r.packs, 8);
    return `<div class="card ostat-bar">
        <div class="chips">${OPER.map(p => `<button class="chip${S.ostat.preset === p[0] ? ' active' : ''}" data-oper="${p[0]}">${p[1]}</button>`).join('')}</div>
        <div class="dates"><label>От<input type="date" id="osFrom" value="${dayKey(from)}" max="${dayKey(today0())}" /></label>
          <label>До<input type="date" id="osTo" value="${dayKey(to)}" max="${dayKey(today0())}" /></label>
          <button class="btn btn--ghost btn--sm" data-xlsx title="Статистиката и поръчките за избрания период в Excel">Свали в Excel</button></div>
        <p class="note">Период: <b>${esc(label)}</b> · отказаните поръчки не се броят${r.cancelled ? ` (${num(r.cancelled)} в периода)` : ''}.${vs}</p>
      </div>
      <div class="tiles">
        <div class="tile"><span class="tile__label">Оборот</span><span class="tile__value">${money(r.revenue)}</span><span class="tile__sub">${prev ? delta(r.revenue, prev.revenue) + ' ' : ''}за продуктите, без доставката</span></div>
        <div class="tile"><span class="tile__label">Поръчки</span><span class="tile__value">${num(n)}</span><span class="tile__sub">${prev ? delta(n, prev.ok.length) + ' ' : ''}${days > 1 ? (n / days).toLocaleString('bg-BG', { maximumFractionDigits: 1 }) + ' на ден' : 'за деня'}</span></div>
        <div class="tile"><span class="tile__label">Средна поръчка</span><span class="tile__value">${money(avg)}</span><span class="tile__sub">${prev && prev.ok.length ? delta(avg, prev.revenue / prev.ok.length) + ' ' : ''}на поръчка</span></div>
        <div class="tile"><span class="tile__label">Продадени ябълки</span><span class="tile__value">${kgText(r.kg)}</span><span class="tile__sub">${prev ? delta(r.kg, prev.kg) + ' ' : ''}${n ? kgText(r.kg / n) + ' на поръчка' : ''}</span></div>
        <div class="tile"><span class="tile__label">На бройка</span><span class="tile__value">${num(r.pcs)} бр.</span><span class="tile__sub">сок, оцет и други</span></div>
      </div>
      <div class="card"><div class="card__head"><h2>Оборот ${days === 1 ? 'по часове' : days <= 62 ? 'по дни' : 'по месеци'}</h2><small>${esc(label)}</small></div>${columns(revenuePoints(list, from, to), '€')}</div>
      <div class="grid2">
        <div class="card"><div class="card__head"><h2>Най-продавани продукти</h2><small>по оборот</small></div>${hbars(prods.slice(0, 10).map(p => ({ label: p.name, v: p.revenue, text: money(p.revenue),
          sub: [p.kg ? kgText(p.kg) : '', p.pcs ? num(p.pcs) + ' бр.' : '', num(p.orders.size) + ' пор.'].filter(Boolean).join(' · ') })))}</div>
        <div class="card"><div class="card__head"><h2>Най-много килограми</h2><small>по продукт</small></div>${hbars(byKg.slice(0, 10).map(p => ({ label: p.name, v: p.kg, text: kgText(p.kg), sub: pct(p.kg, r.kg) + '%' })))}</div>
      </div>
      <div class="grid2">
        <div class="card"><div class="card__head"><h2>Куриери</h2><small>брой поръчки</small></div>${hbars(cour.map(c => ({ label: CNAME[c.k] || c.k, html: cname(c.k), v: c.n, text: num(c.n), sub: pct(c.n, n) + '%' })))}
          ${cour.length ? `<div class="tablewrap tight" style="margin-top:1rem"><table><thead><tr><th>Куриер</th><th class="num">До офис</th><th class="num">До адрес</th><th class="num">Ср. доставка</th></tr></thead><tbody>` +
            cour.map(c => `<tr><td>${cname(c.k)}</td><td class="num">${c.k === 'pickup' ? '—' : num(c.office)}</td><td class="num">${c.k === 'pickup' ? '—' : num(c.address)}</td>
              <td class="num">${c.shipN ? money(c.ship / c.shipN) : '—'}</td></tr>`).join('') + '</tbody></table></div>' : ''}</div>
        <div class="card"><div class="card__head"><h2>Разфасовки</h2><small>брой продадени опаковки</small></div>${hbars(packs.map(p => ({ label: p.k, v: p.v, text: num(p.v) + ' бр.', sub: kgText(parseFloat(p.k) * p.v) })))}</div>
      </div>
      ${prods.length ? `<div class="card"><div class="card__head"><h2>Всички продукти</h2><small>${esc(label)}</small></div><div class="tablewrap"><table><thead><tr><th>Продукт</th><th class="num">Поръчки</th><th class="num">Килограми</th><th class="num">Бройки</th><th class="num">Оборот</th></tr></thead><tbody>` +
        prods.map(p => `<tr><td>${esc(p.name)}</td><td class="num">${num(p.orders.size)}</td><td class="num">${p.kg ? kgText(p.kg) : '—'}</td><td class="num">${p.pcs ? num(p.pcs) : '—'}</td><td class="num">${money(p.revenue)}</td></tr>`).join('') +
        `</tbody><tfoot><tr><th>Общо</th><th class="num">${num(n)}</th><th class="num">${kgText(r.kg)}</th><th class="num">${num(r.pcs)}</th><th class="num">${money(prods.reduce((a, p) => a + p.revenue, 0))}</th></tr></tfoot></table></div></div>` : ''}`;
  }

  /* --- статистиката за избрания период като Excel файл (няколко листа) --- */
  function statsXlsx() {
    if (!window.UMXlsx) return toast('Файлът не можа да се създаде — презаредете страницата');
    const { from, to } = ostatRange();
    const days = Math.round((to - from) / 86400000) + 1;
    const list = ordersBetween(from, to), r = orderSums(list);
    const pr = prevRange(from, to, days), prev = pr ? orderSums(ordersBetween(pr.from, pr.to)) : null;
    const n = r.ok.length, r2 = v => Math.round((+v || 0) * 100) / 100;
    const dmy = d => pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear();
    const label = from.getTime() === to.getTime() ? dmy(from) : dmy(from) + ' – ' + dmy(to);
    const H = a => a.map(v => ({ v, s: 'h' }));
    const orderKg = o => (o.items || []).reduce((a, i) => a + itemKg(i) * (+i.qty || 0), 0);
    const orderPcs = o => (o.items || []).reduce((a, i) => a + (itemKg(i) ? 0 : (+i.qty || 0)), 0);
    const CNAME = Object.assign({}, COURIER, { pickup: 'Вземане от обект', other: 'Друг' });

    /* Обобщение */
    const kpi = (name, now, before, s) => {
      const ch = prev && before ? (now - before) / before : null;
      return [name, { v: now, s }].concat(prev ? [{ v: before, s }, ch == null ? '—' : { v: ch, s: 'pct' }] : []);
    };
    const pAvg = prev && prev.ok.length ? prev.revenue / prev.ok.length : 0;
    const sum = [[{ v: 'Статистика на поръчките — Умаревска Ябълка', s: 'title' }], ['Период', label],
      ['Изтеглено на', fmtDT(new Date().toISOString())], [],
      H(['Показател', 'Този период'].concat(prev ? ['Предходен период', 'Промяна'] : [])),
      kpi('Оборот (продукти, без доставката)', r2(r.revenue), prev && r2(prev.revenue), 'eur'),
      kpi('Поръчки', n, prev && prev.ok.length, 'int'),
      kpi('Средна поръчка', r2(n ? r.revenue / n : 0), r2(pAvg), 'eur'),
      kpi('Поръчки на ден', n / days, prev && prev.ok.length / days, 'dec'),
      kpi('Продадени ябълки', r.kg, prev && prev.kg, 'kg'),
      kpi('Ябълки на поръчка', n ? r.kg / n : 0, prev && prev.ok.length ? prev.kg / prev.ok.length : 0, 'kg'),
      kpi('Продукти на бройка (сок, оцет и др.)', r.pcs, prev && prev.pcs, 'int'),
      kpi('Отказани поръчки', r.cancelled, prev && prev.cancelled, 'int'),
      kpi('Поръчки с код за отстъпка', r.ok.filter(o => o.discount_code).length, prev && prev.ok.filter(o => o.discount_code).length, 'int'),
      kpi('Дадена отстъпка с кодове', r2(r.ok.reduce((a, o) => a + (+o.discount_amount || 0), 0)), prev && r2(prev.ok.reduce((a, o) => a + (+o.discount_amount || 0), 0)), 'eur'),
      [], [{ v: 'Отказаните поръчки не се броят в оборота и продажбите.' + (pr ? ' Предходният период е ' + dmy(pr.from) + ' – ' + dmy(pr.to) + ' (сравнение ' + pr.text + ').' : ''), s: 'note' }]];

    /* По дни или по месеци */
    const byMonth = days > 92, buckets = {}, order = [];
    const keyOf = d => byMonth ? d.getFullYear() + '-' + pad(d.getMonth() + 1) : dayKey(d);
    if (byMonth) for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d <= to; d.setMonth(d.getMonth() + 1)) order.push(keyOf(d));
    else for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) order.push(keyOf(d));
    order.forEach(k => { buckets[k] = { n: 0, rev: 0, kg: 0, pcs: 0, off: 0 }; });
    list.forEach(o => {
      const b = buckets[keyOf(new Date(o.created_at))]; if (!b) return;
      if (o.status === 'cancelled') { b.off++; return; }
      b.n++; b.rev += +o.total || 0; b.kg += orderKg(o); b.pcs += orderPcs(o);
    });
    const per = [H([byMonth ? 'Месец' : 'Дата'].concat(byMonth ? [] : ['Ден']).concat(['Поръчки', 'Оборот', 'Ябълки', 'Бройки', 'Отказани']))]
      .concat(order.map(k => {
        const b = buckets[k], d = byMonth ? new Date(+k.slice(0, 4), +k.slice(5) - 1, 1) : parseDay(k);
        const name = byMonth ? d.toLocaleDateString('bg-BG', { month: 'long', year: 'numeric' }) : dmy(d);
        return [name].concat(byMonth ? [] : [d.toLocaleDateString('bg-BG', { weekday: 'long' })])
          .concat([{ v: b.n, s: 'int' }, { v: r2(b.rev), s: 'eur' }, { v: b.kg, s: 'kg' }, { v: b.pcs, s: 'int' }, { v: b.off, s: 'int' }]);
      }))
      .concat([[{ v: 'Общо', s: 'b' }].concat(byMonth ? [] : ['']).concat([{ v: n, s: 'intB' }, { v: r2(r.revenue), s: 'eurB' }, { v: r.kg, s: 'kgB' }, { v: r.pcs, s: 'intB' }, { v: r.cancelled, s: 'intB' }])]);

    /* Продукти */
    const prods = Object.keys(r.products).map(k => Object.assign({ name: k }, r.products[k])).sort((a, b) => b.revenue - a.revenue);
    const pTotal = prods.reduce((a, p) => a + p.revenue, 0);
    const prodRows = [H(['Продукт', 'Поръчки', 'Килограми', 'Бройки', 'Оборот', 'Дял от оборота'])]
      .concat(prods.map(p => [p.name, { v: p.orders.size, s: 'int' }, p.kg ? { v: p.kg, s: 'kg' } : '—', p.pcs ? { v: p.pcs, s: 'int' } : '—',
        { v: r2(p.revenue), s: 'eur' }, { v: pTotal ? p.revenue / pTotal : 0, s: 'pct' }]))
      .concat([[{ v: 'Общо', s: 'b' }, { v: n, s: 'intB' }, { v: r.kg, s: 'kgB' }, { v: r.pcs, s: 'intB' }, { v: r2(pTotal), s: 'eurB' }, { v: pTotal ? 1 : 0, s: 'pctB' }]]);

    /* Куриери */
    const cour = Object.keys(r.couriers).map(k => Object.assign({ k }, r.couriers[k])).sort((a, b) => b.n - a.n);
    const courRows = [H(['Куриер / начин', 'Поръчки', 'Дял', 'До офис', 'До адрес', 'Оборот', 'Средна цена на доставката'])]
      .concat(cour.map(c => [CNAME[c.k] || c.k, { v: c.n, s: 'int' }, { v: n ? c.n / n : 0, s: 'pct' },
        c.k === 'pickup' ? '—' : { v: c.office, s: 'int' }, c.k === 'pickup' ? '—' : { v: c.address, s: 'int' },
        { v: r2(c.revenue), s: 'eur' }, c.shipN ? { v: r2(c.ship / c.shipN), s: 'eur' } : '—']));

    /* Разфасовки */
    const packs = top(r.packs, 999);
    const packRows = [H(['Опаковка', 'Продадени опаковки', 'Килограми'])]
      .concat(packs.map(p => [p.k, { v: p.v, s: 'int' }, { v: parseFloat(p.k) * p.v, s: 'kg' }]))
      .concat(packs.length ? [[{ v: 'Общо', s: 'b' }, { v: packs.reduce((a, p) => a + p.v, 0), s: 'intB' }, { v: r.kg, s: 'kgB' }]] : []);

    /* Поръчките в периода */
    const ordRows = [H(['Номер', 'Дата', 'Статус', 'Клиент', 'Телефон', 'Имейл', 'Получаване', 'Адрес / офис / обект', 'Продукти', 'Ябълки', 'Бройки', 'Стоки', 'Отстъпка', 'Код', 'Доставка', 'Бележка'])]
      .concat(list.slice().sort((a, b) => (a.created_at < b.created_at ? -1 : 1)).map(o => [o.code, fmtDT(o.created_at), (ORDER_ST[o.status] || [o.status])[0],
        o.customer_name, o.phone, o.email, deliveryText(o),
        o.delivery === 'pickup' ? o.pickup_place : o.delivery === 'office' ? o.office_name : [o.city, o.address].filter(Boolean).join(', '),
        (o.items || []).map(i => i.name + (i.meta ? ' (' + i.meta + ')' : '') + ' × ' + i.qty).join('; '),
        orderKg(o) ? { v: orderKg(o), s: 'kg' } : '', orderPcs(o) ? { v: orderPcs(o), s: 'int' } : '',
        { v: r2(o.total), s: 'eur' }, o.discount_amount ? { v: r2(o.discount_amount), s: 'eur' } : '', o.discount_code || '',
        o.delivery_price == null ? '' : { v: r2(o.delivery_price), s: 'eur' }, o.note]));

    const b = UMXlsx.blob([
      { name: 'Обобщение', cols: [40, 18, 18, 12], rows: sum },
      { name: byMonth ? 'По месеци' : 'По дни', cols: byMonth ? [20, 11, 14, 13, 11, 11] : [13, 14, 11, 14, 13, 11, 11], rows: per, freeze: 1 },
      { name: 'Продукти', cols: [34, 11, 13, 11, 14, 15], rows: prodRows, freeze: 1 },
      { name: 'Куриери', cols: [22, 11, 9, 10, 10, 14, 16], rows: courRows, freeze: 1 },
      { name: 'Разфасовки', cols: [14, 20, 13], rows: packRows, freeze: 1 },
      { name: 'Поръчки', cols: [12, 17, 12, 24, 15, 26, 26, 34, 50, 11, 9, 11, 11, 18, 11, 30], rows: ordRows, freeze: 1, filter: 1 }
    ]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = 'statistika-' + (from.getTime() === to.getTime() ? dayKey(from) : dayKey(from) + '_' + dayKey(to)) + '.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Изтеглен е Excel файл за ' + label);
  }

  function viewOrderList(gift) {
    const idx = revIndex();
    const base = S.orders.filter(o => isGiftOrder(o) === !!gift);
    const counts = { all: base.length, reviewed: 0 };
    base.forEach(o => { counts[o.status] = (counts[o.status] || 0) + 1; if (idx.byOrder[o.id]) counts.reviewed++; });
    const q = S.orderSearch.trim().toLowerCase();
    const live = base.filter(o => o.status !== 'cancelled'), wait = base.filter(giftWaiting);
    const boxes = list => list.reduce((a, o) => a + giftQty(o), 0);
    const mixed = wait.filter(o => (o.items || []).some(i => !isGiftItem(i))).length;
    const due = gift ? giftDue() : [], noDate = wait.filter(o => !o.ship_date).length;
    const head = !gift ? '' : giftDueCard(due) + `<div class="tiles" style="margin-bottom:1rem">
        <div class="tile${due.length ? ' tile--accent' : ''}"><span class="tile__label">За днес и утре</span><span class="tile__value">${num(due.length)}</span><span class="tile__sub">${num(boxes(due))} кутии${due.some(o => shipIn(o) < 0) ? ' · има закъснели' : ''}</span></div>
        <div class="tile"><span class="tile__label">Чакат изпращане</span><span class="tile__value">${num(wait.length)}</span><span class="tile__sub">${num(boxes(wait))} кутии${noDate ? ' · ' + num(noDate) + ' без дата' : ''}</span></div>
        <div class="tile"><span class="tile__label">Всички поръчки с кутии</span><span class="tile__value">${num(live.length)}</span><span class="tile__sub">${num(boxes(live))} кутии · без отказаните</span></div>
        <div class="tile"><span class="tile__label">Оборот</span><span class="tile__value">${money(live.reduce((a, o) => a + (+o.total || 0), 0))}</span><span class="tile__sub">без отказаните</span></div>
      </div>
      <p class="note" style="margin-bottom:1rem">Тук са само поръчките с коледна подаръчна кутия — те не се показват в „Списък“, за да не се изпратят заедно с другите. Отворете поръчка и въведете датата, за която сте се разбрали с клиента: панелът ще напомни тук и с известие на телефона предния ден и в деня на изпращане.${mixed ? ` <b>${num(mixed)} от чакащите имат и други продукти</b> в същата поръчка.` : ''}</p>`;
    const rows = base.filter(o => (S.orderFilter === 'all' || o.status === S.orderFilter || (S.orderFilter === 'reviewed' && idx.byOrder[o.id])) &&
      (!q || [o.code, o.customer_name, o.phone, o.email, o.address, o.city, o.office_name].join(' ').toLowerCase().includes(q)));
    return head + `<div class="card"><div class="bar" style="margin-bottom:1rem">
        <div class="chips">${[['all', 'Всички']].concat(Object.keys(ORDER_ST).map(k => [k, ORDER_ST[k][0]]), [['reviewed', '★ С отзив']]).map(c =>
          `<button class="chip${S.orderFilter === c[0] ? ' active' : ''}" data-ofilter="${c[0]}">${esc(c[1])}<b>${num(counts[c[0]] || 0)}</b></button>`).join('')}</div>
        <input class="search" id="orderSearch" type="search" placeholder="Търси по име, телефон, номер…" value="${esc(S.orderSearch)}" aria-label="Търсене в поръчките" />
        <button class="btn btn--ghost btn--sm" data-csv="${gift ? 'gift' : 'list'}">Свали в Excel (CSV)</button>
      </div>${ordersTable(gift ? giftSort(rows) : rows, false, gift)}</div>`;
  }
  /* кутиите: първо чакащите по дата на изпращане (без дата — след тях), после останалите както са */
  function giftSort(rows) {
    const key = o => (giftWaiting(o) ? (o.ship_date ? '0' + String(o.ship_date).slice(0, 10) : '1') : '2');
    return rows.map((o, i) => [key(o), i, o]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1])).map(x => x[2]);
  }

  function viewSubs() {
    const active = S.subs.filter(s => s.status === 'active');
    const mrr = active.reduce((a, s) => a + (+s.price || 0), 0);
    const kg = active.reduce((a, s) => a + (+s.kg || 0), 0);
    const fresh = S.subs.filter(s => s.status === 'new').length;
    const noDay = active.filter(s => !s.delivery_day).length;
    const rows = S.subs;
    return `<div class="tiles">
        <div class="tile${fresh ? ' tile--accent' : ''}"><span class="tile__label">Нови заявки</span><span class="tile__value">${num(fresh)}</span><span class="tile__sub">чакат обаждане</span></div>
        <div class="tile"><span class="tile__label">Активни абонаменти</span><span class="tile__value">${num(active.length)}</span><span class="tile__sub">${num(kg)} кг ябълки на месец</span></div>
        <div class="tile"><span class="tile__label">Месечен приход</span><span class="tile__value">${money(mrr)}</span><span class="tile__sub">от активните</span></div>
      </div>
      ${noDay ? `<div class="demo-note">${num(noDay)} активни абонамента нямат зададен ден за доставка и не излизат в календара. Отворете ги и изберете ден.</div>` : ''}
      <div class="card"><div class="card__head"><h2>Всички абонаменти</h2><small>натиснете ред за подробности</small></div>` +
      (rows.length ? `<div class="tablewrap"><table><thead><tr><th>Клиент</th><th>План</th><th class="num">Цена</th><th>Доставка</th><th>Следваща</th><th>Статус</th></tr></thead><tbody>` +
        rows.map(s => { const nd = nextDue(s); return `<tr class="rowlink" data-sub="${esc(s.id)}" tabindex="0"><td>${esc(s.customer_name)}<small>${esc(s.phone)}</small></td>
          <td>${esc(s.plan)}<small>от ${esc(fmtDT(s.created_at))}</small></td><td class="num">${money(s.price)}<small>на месец</small></td>
          <td>${s.delivery_day ? 'всяко ' + esc(s.delivery_day) + '-о число' : '<span class="note">не е зададен ден</span>'}</td>
          <td>${nd ? esc(fmtDay(nd)) : '—'}</td><td>${badge(SUB_ST, s.status)}</td></tr>`; }).join('') + '</tbody></table></div>'
        : '<div class="empty">Още няма заявки за абонамент.</div>') + '</div>';
  }

  function viewCalendar() {
    if (!S.calMonth) { const t = today0(); S.calMonth = new Date(t.getFullYear(), t.getMonth(), 1); }
    const m0 = S.calMonth, y = m0.getFullYear(), m = m0.getMonth();
    const last = new Date(y, m + 1, 0);
    const dues = duesBetween(m0, last), tKey = dayKey(today0());
    const lead = (m0.getDay() + 6) % 7;   /* седмицата започва в понеделник */
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<div class="cal__day cal__day--out"></div>';
    for (let d = 1; d <= last.getDate(); d++) {
      const key = dayKey(new Date(y, m, d));
      const evs = dues.filter(x => x.key === key);
      cells += `<div class="cal__day${key === tKey ? ' cal__day--today' : ''}"><span class="cal__num">${d}</span>` +
        evs.map(x => `<button class="cal__ev${x.done ? ' cal__ev--done' : x.late ? ' cal__ev--late' : ''}" data-sub="${esc(x.sub.id)}" title="${esc(x.sub.customer_name + ' — ' + x.sub.plan)}">${esc(x.sub.customer_name.split(' ')[0])} · ${esc(x.sub.kg || '')} кг</button>`).join('') + '</div>';
    }
    const rem = reminders();
    const monthList = dues.length ? `<div class="tablewrap"><table><thead><tr><th>Дата</th><th>На кого</th><th>Какво</th><th>Адрес</th><th></th></tr></thead><tbody>` +
      dues.map(x => `<tr><td>${esc(fmtDay(x.date))}${x.late ? '<small>закъсняла</small>' : x.today ? '<small>днес</small>' : ''}</td>
        <td>${esc(x.sub.customer_name)}<small>${esc(x.sub.phone)}</small></td><td>${esc(x.sub.plan)}</td><td>${esc(x.sub.address || '—')}</td>
        <td class="num"><button class="btn ${x.done ? 'btn--ghost' : 'btn--green'} btn--sm" data-deliver="${esc(x.sub.id)}|${x.key}">${x.done ? 'Върни' : 'Изпратено'}</button></td></tr>`).join('') + '</tbody></table></div>'
      : '<div class="empty">Няма доставки през този месец.</div>';
    return (rem.length ? remindCard(rem) : '') +
      `<div class="card"><div class="card__head"><div class="cal__nav"><button class="btn btn--ghost btn--sm" data-cal="-1" aria-label="Предишен месец">←</button>
          <h2>${esc(m0.toLocaleDateString('bg-BG', { month: 'long', year: 'numeric' }))}</h2>
          <button class="btn btn--ghost btn--sm" data-cal="1" aria-label="Следващ месец">→</button></div>
          <button class="btn btn--ghost btn--sm" data-ics>Добави в календара на телефона</button></div>
        <div class="cal">${['Пон', 'Вт', 'Ср', 'Чет', 'Пет', 'Съб', 'Нед'].map(d => `<div class="cal__dow">${d}</div>`).join('')}${cells}</div>
        <div class="legend"><span><i style="background:var(--viz-soft)"></i>предстои</span><span><i style="background:color-mix(in srgb,var(--red) 14%,#fff)"></i>закъсняла</span><span><i style="background:var(--cream-2)"></i>изпратена</span></div>
      </div>
      <div class="card"><div class="card__head"><h2>Доставки през месеца</h2><small>кога, на кого и какво</small></div>${monthList}</div>`;
  }

  function viewMessages() {
    if (!S.msgs.length) return '<div class="card"><div class="empty">Още няма запитвания от формата за контакт.</div></div>';
    return '<div class="msgs">' + S.msgs.map(m => `<article class="msg${m.status === 'new' ? ' msg--new' : ''}">
      <div class="msg__head"><b>${esc(m.customer_name || 'Без име')}</b><span class="note">${esc(fmtDT(m.created_at))} ${m.status === 'new' ? badge({ new: ['Ново', 'new'] }, 'new') : ''}</span></div>
      <p class="msg__text">${esc(m.message)}</p>
      <div class="msg__foot">${m.phone ? `<a class="btn btn--ghost btn--sm" href="tel:${esc(digits(m.phone))}">Обади се: ${esc(m.phone)}</a>` : ''}
        ${m.email ? `<a class="btn btn--ghost btn--sm" href="mailto:${esc(m.email)}">Пиши: ${esc(m.email)}</a>` : ''}
        ${m.status === 'new' ? `<button class="btn btn--green btn--sm" data-msgread="${esc(m.id)}" title="Отбележи като прочетено">Прочетено ✓</button>` : ''}
        <button class="btn btn--danger btn--sm" data-msgdel="${esc(m.id)}">Изтрий</button></div></article>`).join('') + '</div>';
  }

  /* ====================================================================== чакат изчерпан продукт (stock_alerts)
     Имейлите ги праща сайтът; телефоните са за собственика: щом продуктът е наличен, излизат тук и на таблото. */
  const inStock = p => !!p && p.active && !p.sold_out;
  const waitOf = pid => S.alerts.filter(a => !a.notified_at && a.product_id === pid);
  const waitCalls = () => S.alerts.filter(a => a.phone && !a.notified_at && inStock(S.products.find(p => p.id === a.product_id)));
  const nPhones = n => num(n) + (n === 1 ? ' телефон' : ' телефона'), nMails = n => num(n) + (n === 1 ? ' имейл' : ' имейла');
  const waitCount = list => { const t = list.filter(a => a.phone).length, m = list.length - t; return [m ? nMails(m) : '', t ? nPhones(t) : ''].filter(Boolean).join(' и '); };
  /* името идва от поръчките, ако човекът вече е купувал */
  const waitName = a => { const o = S.orders.find(x => a.phone ? phoneKey(x.phone) === phoneKey(a.phone) : String(x.email || '').trim().toLowerCase() === a.email); return o ? o.customer_name : ''; };
  const waitText = a => 'Здравейте! „' + productName(a.product_id) + '“ е отново в наличност в Умаревска Ябълка. Можете да поръчате тук: https://umarevska-yabalka.com/produkt.html?id=' + a.product_id;
  function waitCallItem(a) {
    const who = waitName(a), t = encodeURIComponent(waitText(a));
    return `<li class="remind__item"><span class="remind__who"><b>${esc(productName(a.product_id))}</b><span>${esc(a.phone)}${who ? ' · ' + esc(who) : ''} · чака от ${esc(fmtD(a.created_at))}</span></span>
      <span class="actions"><a class="btn btn--green btn--sm" href="tel:${esc(digits(a.phone))}">Обади се</a>
        <a class="btn btn--ghost btn--sm" href="sms:${esc(digits(a.phone))}?body=${t}">SMS</a>
        <a class="btn btn--ghost btn--sm" href="viber://forward?text=${t}">Viber</a>
        <button class="btn btn--ghost btn--sm" data-wdone="${esc(a.id)}">Уведомен ✓</button></span></li>`;
  }
  function waitCallCard(full) {
    const list = waitCalls(); if (!list.length) return '';
    return `<div class="card remind"><div class="card__head"><h2>Напомняне: обадете се, продуктът вече е наличен</h2>${full ? `<small>${nPhones(list.length)}</small>` : '<button class="linkbtn" data-go="waits">Към списъка</button>'}</div>
      <ul class="remind__list">${(full ? list : list.slice(0, 6)).map(waitCallItem).join('')}</ul>
      ${!full && list.length > 6 ? `<p class="note">и още ${num(list.length - 6)}</p>` : ''}</div>`;
  }
  function viewWaits() {
    const wait = S.alerts.filter(a => !a.notified_at), done = S.alerts.filter(a => a.notified_at).sort((a, b) => (a.notified_at < b.notified_at ? 1 : -1));
    const mailOff = !mailSet('stock').enabled;
    const groups = S.products.map(p => ({ p, list: waitOf(p.id).filter(a => !(a.phone && inStock(p))) })).filter(g => g.list.length || (g.p.active && g.p.sold_out));
    return waitCallCard(true) + `<div class="card"><div class="card__head"><h2>Кой какво чака</h2><small>${wait.length ? waitCount(wait) : 'никой'}</small></div>
        <p class="note">Посетителите се записват от бутона „Уведоми ме“ на изчерпан продукт. Върнете ли го в продажба, на имейлите пишем автоматично след около 5 минути, а телефоните се появяват горе, за да им се обадите.</p>
        ${mailOff ? '<p class="mail__warn">Писмото „Отново в наличност“ е спряно и имейлите няма да бъдат уведомени. Включва се от <button class="linkbtn" data-go="emails">Имейли</button>.</p>' : ''}
        ${groups.length ? groups.map(g => `<section class="wait"><div class="wait__head"><b>${esc(productName(g.p.id))}</b>
            ${inStock(g.p) ? badge({ x: [mailOff ? 'В наличност' : 'В наличност, писмата тръгват', 'ok'] }, 'x') : badge({ x: [g.p.active ? 'Изчерпан' : 'Скрит', 'off'] }, 'x')}
            <button class="btn btn--ghost btn--sm" data-product="${esc(g.p.id)}">Промени наличността</button></div>
          ${g.list.length ? `<ul class="items">${g.list.map(a => `<li><span>${esc(a.email || a.phone)}<small>${[waitName(a), 'от ' + fmtDT(a.created_at)].filter(Boolean).map(esc).join(' · ')}</small></span><button class="oedit__del" data-wdel="${esc(a.id)}" aria-label="Изтрий ${esc(a.email || a.phone)}">✕</button></li>`).join('')}</ul>` : '<p class="note">Още никой не се е записал.</p>'}</section>`).join('')
          : '<div class="empty">Няма изчерпани продукти и никой не чака. Продукт се отбелязва като изчерпан от „Продукти и промоции“.</div>'}</div>
      ${done.length ? `<div class="card"><details class="tableview"><summary>Уведомени: ${num(done.length)}</summary>
        <div class="tablewrap" style="margin:.6rem 0 0"><table><thead><tr><th>Кого</th><th>Продукт</th><th>Кога</th><th></th></tr></thead><tbody>${done.map(a =>
          `<tr><td>${esc(a.email || a.phone)}<small>${esc(waitName(a))}</small></td><td>${esc(productName(a.product_id))}</td><td>${esc(fmtDT(a.notified_at))}<small>${a.email ? 'с писмо' : 'от вас'}</small></td><td class="num">${a.phone ? `<button class="btn btn--ghost btn--sm" data-wback="${esc(a.id)}">Върни</button>` : ''}</td></tr>`).join('')}</tbody></table></div></details>
        <p class="note">Уведомените се изтриват сами след 30 дни, а чакащите след една година, както пише в политиката за поверителност.</p></div>` : ''}`;
  }

  /* ====================================================================== отзиви */
  const REV_ST = { pending: ['Чака одобрение', 'new'], approved: ['Публикуван', 'ok'], hidden: ['Скрит', 'off'] };
  const starsTxt = n => '★'.repeat(+n || 0) + '☆'.repeat(5 - (+n || 0));
  const productName = id => { const p = S.products.find(x => x.id === id); return p ? (p.category === 'variety' ? 'Ябълки ' + p.name : p.name) : 'Изтрит продукт'; };
  /* Откъде е дошъл отзивът: 'mail' — след имейла с покана, 'hand' — след съобщение, което сте копирали / пратили
     по Viber или SMS, 'self' — без покана. Ако клиентът е получил и двете, брои се последното преди отзива. */
  const REV_FROM = { mail: ['★ От имейл поканата', ' mailmark--rv'], hand: ['✆ От ваше съобщение', ' mailmark--hand'], self: ['Без покана', ''] };
  function revOrigin(r, o) {
    o = o || S.orders.find(x => x.id === r.order_id);
    if (!o) return '';
    const t = Date.parse(r.created_at) || Date.now();
    const before = v => { const d = v ? Date.parse(v) : 0; return d && d <= t ? d : 0; };
    const mail = before(o.review_invited_at), hand = before(o.review_shared_at);
    return !mail && !hand ? 'self' : mail >= hand ? 'mail' : 'hand';
  }
  /* колко покани са довели до отзив (по поръчки — един клиент може да оцени няколко продукта) */
  function inviteStats() {
    const got = { mail: new Set(), hand: new Set(), self: new Set() };
    S.reviews.forEach(r => { const k = revOrigin(r); if (k) got[k].add(r.order_id); });
    return {
      mail: { sent: S.orders.filter(o => o.review_invited_at).length, won: got.mail.size },
      hand: { sent: S.orders.filter(o => o.review_shared_at).length, won: got.hand.size },
      self: got.self.size
    };
  }
  function viewReviews() {
    const f = S.revFilter || 'pending', src = S.revSrc || 'all', all = S.reviews;
    const counts = { all: all.length }; all.forEach(r => { counts[r.status] = (counts[r.status] || 0) + 1; });
    const pub = all.filter(r => r.status === 'approved');
    const avg = pub.length ? pub.reduce((a, r) => a + +r.rating, 0) / pub.length : 0;
    const inStatus = all.filter(r => f === 'all' || r.status === f);
    const srcCounts = { all: inStatus.length }; inStatus.forEach(r => { const k = revOrigin(r); if (k) srcCounts[k] = (srcCounts[k] || 0) + 1; });
    const list = inStatus.filter(r => src === 'all' || revOrigin(r) === src);
    const chips = [['pending', 'Чакат одобрение'], ['approved', 'Публикувани'], ['hidden', 'Скрити'], ['all', 'Всички']];
    const srcChips = [['all', 'Всички'], ['mail', 'От имейл поканата'], ['hand', 'От ваше съобщение'], ['self', 'Без покана']];
    const inv = inviteStats();
    const orders = n => num(n) + (n === 1 ? ' поръчка' : ' поръчки');
    const share = x => x.sent ? String(pct(x.won, x.sent)).replace('.', ',') + '%' : '—';
    return `<div class="tiles">
        <div class="tile"><span class="tile__label">Чакат одобрение</span><span class="tile__value">${num(counts.pending || 0)}</span><span class="tile__sub">не се виждат на сайта</span></div>
        <div class="tile"><span class="tile__label">Публикувани</span><span class="tile__value">${num(pub.length)}</span><span class="tile__sub">на страниците на продуктите</span></div>
        <div class="tile"><span class="tile__label">Средна оценка</span><span class="tile__value">${pub.length ? avg.toFixed(1).replace('.', ',') : '—'}</span><span class="tile__sub">от публикуваните</span></div>
        <div class="tile" title="Колко от клиентите, получили автоматичния имейл с покана, са оставили отзив след него"><span class="tile__label">Отзив след имейл</span><span class="tile__value">${share(inv.mail)}</span><span class="tile__sub">${inv.mail.sent ? num(inv.mail.won) + ' от ' + num(inv.mail.sent) + ' изпратени покани' : 'още няма изпратени покани'}</span></div>
        <div class="tile" title="Колко от клиентите, на които сте копирали или пратили съобщението за отзив (Viber, SMS), са оставили отзив след него"><span class="tile__label">Отзив след съобщение</span><span class="tile__value">${share(inv.hand)}</span><span class="tile__sub">${inv.hand.sent ? num(inv.hand.won) + ' от ' + num(inv.hand.sent) + ' съобщения' : 'още няма пратени съобщения'}${inv.self ? ' · без покана: ' + orders(inv.self) : ''}</span></div>
      </div>
      <div class="card"><div class="card__head"><div class="chips">${chips.map(c => `<button class="chip${f === c[0] ? ' active' : ''}" data-rvf="${c[0]}">${esc(c[1])}<b>${num(counts[c[0]] || 0)}</b></button>`).join('')}</div></div>
      <div class="chips" style="margin-bottom:.9rem" aria-label="Откъде е дошъл отзивът">${srcChips.map(c => `<button class="chip${src === c[0] ? ' active' : ''}" data-rvsrc="${c[0]}">${esc(c[1])}<b>${num(srcCounts[c[0]] || 0)}</b></button>`).join('')}</div>
      <p class="note">Отзив може да остави само клиент с доставена поръчка на продукта (проверка по телефона или по личния линк от имейла). Публикувайте и отрицателните — скривайте само обидни, рекламни или с лични данни. Така пише на сайта („Как проверяваме отзивите“) и така изисква законът.</p></div>
      ${list.length ? '<div class="msgs">' + list.map(revCard).join('') + '</div>' : `<div class="card"><div class="empty">${f === 'pending' ? 'Няма отзиви, които чакат одобрение.' : 'Няма отзиви тук.'}</div></div>`}`;
  }
  function revCard(r) {
    const o = S.orders.find(x => x.id === r.order_id);
    const from = REV_FROM[revOrigin(r, o)];
    const via = from === REV_FROM.hand && o.review_shared_via && o.review_shared_via !== 'copy' ? ' (' + (SHARED_VIA[o.review_shared_via] || o.review_shared_via) + ')' : '';
    const when = from === REV_FROM.mail ? o.review_invited_at : from === REV_FROM.hand ? o.review_shared_at : '';
    return `<article class="msg rev${r.status === 'pending' ? ' msg--new' : ''}">
      <div class="msg__head"><span><span class="rev__stars" aria-label="${esc(r.rating)} от 5">${starsTxt(r.rating)}</span> <b>${esc(r.author)}</b> · ${esc(productName(r.product_id))}</span>
        <span class="note">${esc(fmtDT(r.created_at))} ${badge(REV_ST, r.status)}</span></div>
      ${r.body ? `<p class="msg__text">${esc(r.body)}</p>` : '<p class="note">(само оценка, без текст)</p>'}
      ${r.photo_url ? `<a data-zoom href="${esc(r.photo_url)}" target="_blank" rel="noopener"><img class="rev__photo" src="${esc(r.photo_url)}" alt="Снимка от ${esc(r.author)}" loading="lazy"></a>` : ''}
      <p class="note">Потвърдена покупка: ${o ? `<button class="linkbtn" data-order="${esc(o.id)}">поръчка ${esc(o.code)}</button> · ${esc(o.customer_name)}` : 'поръчката е изтрита'} · ${r.source === 'link' ? 'с личния линк' : 'с телефона от поръчката'}${from ? ` <span class="mailmark${from[1]}" title="${when ? esc((from === REV_FROM.mail ? 'Имейлът с покана е пратен на ' : 'Съобщението е от ') + fmtDT(when)) : 'Клиентът не е получавал покана преди отзива'}">${esc(from[0] + via)}</span>` : ''}</p>
      <label class="field">Отговор от вас (вижда се под отзива)<textarea id="rvReply-${esc(r.id)}" maxlength="2000" rows="2">${esc(r.reply || '')}</textarea></label>
      <div class="msg__foot">
        ${r.status !== 'approved' ? `<button class="btn btn--green btn--sm" data-rvst="${esc(r.id)}" data-st="approved">Публикувай</button>` : ''}
        ${r.status !== 'hidden' ? `<button class="btn btn--ghost btn--sm" data-rvst="${esc(r.id)}" data-st="hidden">Скрий</button>` : ''}
        <button class="btn btn--ghost btn--sm" data-rvreply="${esc(r.id)}">Запази отговора</button>
        <button class="btn btn--danger btn--sm" data-rvdel="${esc(r.id)}">Изтрий</button></div></article>`;
  }
  /* личните линкове за отзив към поръчка — за SMS / Viber, ако клиентът няма имейл */
  function revLinks(id, btn) {
    const o = S.orders.find(x => x.id === id), box = $('#rvLinks'); if (!o || !box) return;
    btn.disabled = true; box.innerHTML = '<p class="note">Зареждане…</p>';
    guard(D.callFunction('reviews', '', { action: 'link', order_id: id })).then(r => {
      const links = (r && r.links) || [];
      if (!links.length) { box.innerHTML = '<p class="note">Продуктите от тази поръчка вече не се продават — няма за какво да се остави отзив.</p>'; return; }
      const first = String(o.customer_name || '').trim().split(/\s+/)[0];
      const vs = (r && r.voucher) || S.rvSet;
      const text = 'Здравейте' + (first ? ', ' + first : '') + '! Благодарим за поръчката от Умаревска Ябълка. Ще се радваме на кратък отзив'
        + (vs && vs.enabled ? ' — за него ще получите код за ' + vs.percent + '% отстъпка за следващата поръчка' : '') + ': ' + links.map(l => l.url).join(' ');
      S.revText = text; S.revOrder = id;
      box.innerHTML = `<ul class="items">${links.map(l => `<li><span>${esc(l.name)}<small>${esc(l.url)}</small></span></li>`).join('')}</ul>
        <div class="actions"><button class="btn btn--ghost btn--sm" data-rvcopy>Копирай съобщението</button>
          ${o.phone ? `<a class="btn btn--ghost btn--sm" data-rvsent="sms" href="sms:${esc(digits(o.phone))}?body=${encodeURIComponent(text)}">SMS</a>
          <a class="btn btn--ghost btn--sm" data-rvsent="viber" href="viber://forward?text=${encodeURIComponent(text)}">Viber</a>` : ''}</div>
        <p class="note" id="rvShared">${sharedNote(o)}</p>
        <p class="note">Линкът е личен за тази поръчка — с него клиентът оставя отзив без да въвежда телефон.</p>`;
    }).catch(() => { box.innerHTML = '<p class="note">Линкът не се зареди. Опитайте пак.</p>'; }).finally(() => { btn.disabled = false; });
  }

  function viewStats() {
    const st = S.stats;
    const fLabels = ['Посетиха сайта', 'Разгледаха продуктите', 'Сложиха в кошницата', 'Отвориха поръчката', 'Поръчаха'];
    const funnel = st.funnel.map((v, i) => ({ label: fLabels[i], v, text: num(v), sub: i ? pct(v, st.funnel[i - 1]) + '% от предната стъпка' : '100%' }));
    const hoursPts = st.hours.map((v, h) => ({ label: pad(h), tip: pad(h) + ':00–' + pad(h) + ':59', v }));
    return `<div class="tiles">
        <div class="tile"><span class="tile__label">Посещения</span><span class="tile__value">${num(st.visits)}</span><span class="tile__sub">${rangeLabel()}</span></div>
        <div class="tile"><span class="tile__label">Уникални посетители</span><span class="tile__value">${num(st.visitors)}</span><span class="tile__sub">${num(st.returning)} се връщат отново</span></div>
        <div class="tile"><span class="tile__label">Средно време на сайта</span><span class="tile__value">${fmtDur(st.avgDur)}</span><span class="tile__sub">активно време</span></div>
        <div class="tile"><span class="tile__label">Докъде скролват</span><span class="tile__value">${Math.round(st.avgScroll)}%</span><span class="tile__sub">от страницата, средно</span></div>
        <div class="tile"><span class="tile__label">Излизат веднага</span><span class="tile__value">${pct(st.bounces, st.visits)}%</span><span class="tile__sub">под 10 сек, без клик</span></div>
        <div class="tile"><span class="tile__label">Разгледани страници</span><span class="tile__value">${num(st.pages)}</span><span class="tile__sub">${st.visits ? (st.pages / st.visits).toFixed(1) : 0} на посещение</span></div>
      </div>
      <div class="card"><div class="card__head"><h2>Посещения ${S.range === 1 ? 'по часове' : 'по дни'}</h2><small>${rangeLabel()}</small></div>${columns(dailyPoints(), 'посещения')}</div>
      <div class="card funnel"><div class="card__head"><h2>Път до поръчката</h2><small>къде се отказват хората</small></div>${hbars(funnel, { max: st.funnel[0] || 1 })}</div>
      <div class="grid2">
        <div class="card"><div class="card__head"><h2>Къде гледат и колко време</h2><small>средно на посещение</small></div>${sectionBars()}</div>
        <div class="card"><div class="card__head"><h2>Какво натискат</h2><small>брой кликове</small></div>${hbars(top(st.clicks, 14).map(r => ({ label: r.k, v: r.v })))}</div>
      </div>
      <div class="grid2">
        <div class="card"><div class="card__head"><h2>Откъде идват</h2><small>посещения</small></div>${hbars(top(st.refs, 8).map(r => ({ label: r.k === 'direct' ? 'Директно / от линк' : r.k, v: r.v, sub: pct(r.v, st.visits) + '%' })))}</div>
        <div class="card"><div class="card__head"><h2>От какво устройство</h2><small>посещения</small></div>${hbars(top(st.devices, 3).map(r => ({ label: DEVICES[r.k] || r.k, v: r.v, sub: pct(r.v, st.visits) + '%' })))}</div>
      </div>
      <div class="grid2">
        <div class="card"><div class="card__head"><h2>В кои часове влизат</h2><small>посещения по час от денонощието</small></div>${columns(hoursPts, 'посещения')}</div>
        <div class="card"><div class="card__head"><h2>Най-добавяни в кошницата</h2><small>брой</small></div>${hbars(top(st.products, 8).map(r => ({ label: r.k, v: r.v })))}</div>
      </div>
      <p class="note">Статистиката е анонимна: не се пазят имена, имейли или IP адреси. Вашите собствени посещения от този браузър не се броят.</p>`;
  }

  function viewCarts() {
    const st = S.stats;
    return `<div class="tiles">
        <div class="tile"><span class="tile__label">Изоставени кошници</span><span class="tile__value">${num(st.abandoned.length)}</span><span class="tile__sub">${rangeLabel()}</span></div>
        <div class="tile"><span class="tile__label">Пропуснат оборот</span><span class="tile__value">${money(st.abandonedValue)}</span><span class="tile__sub">стойност на кошниците</span></div>
        <div class="tile"><span class="tile__label">Отказали се на формата</span><span class="tile__value">${num(st.abandoned.filter(s => s.checkout).length)}</span><span class="tile__sub">отвориха поръчката, но не я изпратиха</span></div>
        <div class="tile"><span class="tile__label">Завършили поръчка</span><span class="tile__value">${pct(st.funnel[4], st.funnel[2])}%</span><span class="tile__sub">от сложилите в кошницата</span></div>
      </div>
      <div class="card"><div class="card__head"><h2>Какво са оставили</h2><small>посетителите са анонимни — няма данни за връзка</small></div>` +
      (st.abandoned.length ? `<div class="tablewrap"><table><thead><tr><th>Кога</th><th>В кошницата</th><th class="num">Стойност</th><th>Докъде стигна</th><th>Устройство</th><th>Откъде дойде</th></tr></thead><tbody>` +
        st.abandoned.slice(0, 200).map(s => `<tr><td>${esc(fmtDT(s.end))}</td><td>${s.cart.map(i => esc(i.n) + ' × ' + esc(i.q)).join('<br>')}</td>
          <td class="num">${money(s.cartTotal)}</td><td>${s.checkout ? badge({ x: ['Отвори формата за поръчка', 'warn'] }, 'x') : badge({ x: ['Само сложи в кошницата', 'off'] }, 'x')}</td>
          <td>${esc(DEVICES[s.device] || s.device)}</td><td>${esc(s.ref === 'direct' ? 'Директно' : s.ref)}</td></tr>`).join('') + '</tbody></table></div>'
        : '<div class="empty">Няма изоставени кошници за този период.</div>') + '</div>';
  }

  /* ====================================================================== кодове за отстъпка */
  const CODE_ST = { active: ['Активен', 'ok'], used: ['Използван', 'info'], expired: ['Изтекъл', 'warn'], off: ['Спрян', 'off'] };
  const codeSt = c => c.used_at ? 'used' : !c.active ? 'off' : c.expires_at && new Date(c.expires_at) < new Date() ? 'expired' : 'active';
  const CODE_ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   /* без 0/O, 1/I/L — да не се бъркат при преписване */
  const randCode = n => { const a = new Uint32Array(n); crypto.getRandomValues(a); return Array.from(a, x => CODE_ALPHA[x % CODE_ALPHA.length]).join(''); };
  const TRANSLIT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya' };
  /* началото на кода: кирилицата се пише на латиница (коледа → KOLEDA), остават само букви, цифри и тире */
  const codePrefix = s => String(s || '').toLowerCase().replace(/[а-я]/g, ch => TRANSLIT[ch] || '').toUpperCase()
    .replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, '').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').slice(0, 12).replace(/-+$/, '');
  const endOfDay = k => { const d = parseDay(k); d.setHours(23, 59, 59, 0); return d.toISOString(); };
  const dateOnly = iso => iso ? dayKey(new Date(iso)) : '';
  const fmtD = iso => { const d = new Date(iso); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear(); };
  const codeFrom = c => c.source === 'review' ? 'За отзив' : c.source === 'thanks' ? 'Благодарност' : c.source === 'reminder' ? 'Подсещане' : c.source === 'holiday' ? 'Подарък за празник' : 'Създаден от вас';
  const orderById = id => id ? S.orders.find(o => o.id === id) : null;
  const orderBtn = o => o ? `<button class="linkbtn" data-order="${esc(o.id)}">${esc(o.code)}</button>` : '';

  function viewCodes() {
    const all = S.codes, rv = S.rvSet;
    const counts = { all: all.length }; all.forEach(c => { const k = codeSt(c); counts[k] = (counts[k] || 0) + 1; });
    const withCode = S.orders.filter(o => o.discount_code && o.status !== 'cancelled');
    const given = withCode.reduce((a, o) => a + (+o.discount_amount || 0), 0);
    const reviewCodes = all.filter(c => c.source === 'review');
    const f = S.codeFilter, src = S.codeSrc, q = S.codeSearch.trim().toLowerCase();
    const rows = all.filter(c => (f === 'all' || codeSt(c) === f) && (src === 'all' || c.source === src) && (!q || [c.code, c.note,
      (orderById(c.order_id) || {}).code, (orderById(c.order_id) || {}).customer_name, (orderById(c.used_order_id) || {}).code, (orderById(c.used_order_id) || {}).customer_name].join(' ').toLowerCase().includes(q)));
    const chips = [['all', 'Всички'], ['active', 'Активни'], ['used', 'Използвани'], ['expired', 'Изтекли'], ['off', 'Спрени']];
    const fresh = S.codeFresh;
    return `<div class="tiles">
        <div class="tile"><span class="tile__label">Активни кодове</span><span class="tile__value">${num(counts.active || 0)}</span><span class="tile__sub">могат да се използват сега</span></div>
        <div class="tile"><span class="tile__label">Използвани</span><span class="tile__value">${num(counts.used || 0)}</span><span class="tile__sub">от ${num(all.length)} издадени${all.length ? ' · ' + String(pct(counts.used || 0, all.length)).replace('.', ',') + '%' : ''}</span></div>
        <div class="tile"><span class="tile__label">Дадена отстъпка</span><span class="tile__value">${money(given)}</span><span class="tile__sub">в ${num(withCode.length)} ${withCode.length === 1 ? 'поръчка' : 'поръчки'}</span></div>
        <div class="tile"><span class="tile__label">Кодове за отзив</span><span class="tile__value">${num(reviewCodes.length)}</span><span class="tile__sub">${num(reviewCodes.filter(c => c.used_at).length)} използвани · ${rv.enabled ? 'включени' : 'изключени'}</span></div>
      </div>
      <div class="grid2">
        <div class="card"><div class="card__head"><h2>Ваучер за отзив</h2>${badge({ on: ['Включен', 'ok'], off: ['Изключен', 'off'] }, rv.enabled ? 'on' : 'off')}</div>
          <label class="check"><input type="checkbox" id="rvOn"${rv.enabled ? ' checked' : ''} /> Давай код за отстъпка на всеки, който остави отзив</label>
          <div class="fields2" style="margin-top:.9rem"><label class="field">Отстъпка (%)<input id="rvPc" type="number" min="1" max="90" step="1" value="${esc(rv.percent)}" /></label></div>
          <p class="note" style="margin-top:.8rem">Когато е включен: поканата за отзив и страниците на продуктите казват „${esc(rv.percent)}% отстъпка за отзив“, а след изпращане на отзива клиентът вижда кода на екрана и го получава по имейл. Важи за всеки отзив, независимо от оценката — така е честно и така пише на сайта.</p>
          <p class="note">Когато е изключен: не се дават нови кодове и текстовете за отстъпка изчезват. Вече дадените кодове остават валидни — можете да спрете отделен код от таблицата долу.</p>
          <div class="actions" style="margin-top:.9rem"><button class="btn btn--primary btn--sm" data-rvsetsave>Запази</button></div>
        </div>
        <div class="card"><div class="card__head"><h2>Нови кодове</h2><small>всеки код важи за една поръчка</small></div>
          <div class="fields2">
            <label class="field">Отстъпка (%)<input id="cgPc" type="number" min="1" max="90" step="1" value="${esc(S.codeGen.percent)}" /></label>
            <label class="field">Брой кодове<input id="cgN" type="number" min="1" max="100" step="1" value="${esc(S.codeGen.n)}" /></label>
            <label class="field">Начало на кода (по желание)<input id="cgPre" maxlength="12" placeholder="напр. KOLEDA" value="${esc(S.codeGen.prefix)}" /></label>
            <label class="field">Валиден до (по желание)<input id="cgExp" type="date" min="${todayKey()}" value="${esc(S.codeGen.until)}" /></label>
          </div>
          <label class="field" style="margin-top:.8rem">Бележка (за кого / по какъв повод)<input id="cgNote" maxlength="200" placeholder="напр. за Мария от пазара" value="${esc(S.codeGen.note)}" /></label>
          <div class="actions" style="margin-top:.9rem"><button class="btn btn--green btn--sm" data-cgen>Генерирай</button></div>
          <p class="note" style="margin-top:.6rem">Отстъпката се смята от цената на продуктите, без доставката. Базата проверява кода при поръчката и го затваря след първото използване.</p>
          ${fresh.length ? `<div class="codes-new"><div class="card__head" style="margin:0 0 .5rem"><b>Готово — ${num(fresh.length)} ${fresh.length === 1 ? 'нов код' : 'нови кода'}</b>
            <button class="btn btn--ghost btn--sm" data-ccopyall>Копирай ${fresh.length === 1 ? 'кода' : 'всички'}</button></div>
            <ul>${fresh.map(c => `<li><code>${esc(c)}</code><button class="linkbtn" data-ccopy="${esc(c)}">Копирай</button></li>`).join('')}</ul></div>` : ''}
        </div>
      </div>
      <div class="card"><div class="bar" style="margin-bottom:1rem">
          <div class="chips">${chips.map(c => `<button class="chip${f === c[0] ? ' active' : ''}" data-cf="${c[0]}">${esc(c[1])}<b>${num(counts[c[0]] || 0)}</b></button>`).join('')}</div>
          <select id="codeSrc" class="search" style="flex:0 1 190px" aria-label="Източник"><option value="all"${src === 'all' ? ' selected' : ''}>Всички кодове</option><option value="admin"${src === 'admin' ? ' selected' : ''}>Създадени от вас</option><option value="review"${src === 'review' ? ' selected' : ''}>За отзив</option><option value="thanks"${src === 'thanks' ? ' selected' : ''}>От благодарствено писмо</option><option value="reminder"${src === 'reminder' ? ' selected' : ''}>От подсещане</option><option value="holiday"${src === 'holiday' ? ' selected' : ''}>Подарък за празник</option></select>
          <input class="search" id="codeSearch" type="search" placeholder="Търси по код, бележка, клиент…" value="${esc(S.codeSearch)}" aria-label="Търсене в кодовете" />
          <button class="btn btn--ghost btn--sm" data-cxlsx>Свали в Excel</button>
        </div>
        ${rows.length ? `<div class="tablewrap"><table class="codes"><thead><tr><th>Код</th><th class="num">Отстъпка</th><th>Откъде</th><th>Създаден</th><th>Валиден до</th><th>Статус</th><th>Използван</th><th></th></tr></thead><tbody>` +
          rows.map(codeRow).join('') + '</tbody></table></div>'
        : `<div class="empty">${all.length ? 'Няма кодове по този филтър.' : 'Още няма кодове. Създайте първия от „Нови кодове“ горе.'}</div>`}
      </div>`;
  }
  function codeRow(c) {
    const st = codeSt(c), from = orderById(c.order_id), used = orderById(c.used_order_id);
    return `<tr><td><span class="mono">${esc(c.code)}</span> <button class="linkbtn" data-ccopy="${esc(c.code)}" aria-label="Копирай ${esc(c.code)}">копирай</button>${c.note ? `<small>${esc(c.note)}</small>` : ''}</td>
      <td class="num"><b>−${esc(c.percent)}%</b></td>
      <td>${codeFrom(c)}${c.source !== 'admin' && from ? '<small>поръчка ' + orderBtn(from) + ' · ' + esc(from.customer_name) + '</small>' : ''}</td>
      <td>${esc(fmtD(c.created_at))}</td><td>${c.expires_at ? esc(fmtD(c.expires_at)) : '<span class="note">без срок</span>'}</td>
      <td>${badge(CODE_ST, st)}</td>
      <td>${c.used_at ? esc(fmtD(c.used_at)) + (used ? '<small>' + orderBtn(used) + ' · ' + esc(used.customer_name) + (used.discount_amount ? ' · −' + money(used.discount_amount) : '') + '</small>' : '') : '—'}</td>
      <td class="num"><div class="actions" style="justify-content:flex-end;flex-wrap:nowrap">
        ${c.used_at ? '' : `<button class="btn btn--ghost btn--sm" data-ctoggle="${esc(c.id)}">${c.active ? 'Спри' : 'Пусни'}</button>`}
        <button class="btn btn--ghost btn--sm" data-cedit="${esc(c.id)}">Детайли</button></div></td></tr>`;
  }
  function codeDrawer(id) {
    const c = S.codes.find(x => x.id === id); if (!c) return;
    const st = codeSt(c), from = orderById(c.order_id), used = orderById(c.used_order_id);
    openDrawer(`<div class="drawer__head"><div><h2 class="mono">${esc(c.code)}</h2><span class="note">${c.source === 'review' ? 'код за отзив' : c.source === 'thanks' ? 'от благодарствено писмо' : c.source === 'reminder' ? 'от писмото за подсещане' : c.source === 'holiday' ? 'от празнично писмо' : 'създаден от вас'} · ${esc(fmtDT(c.created_at))}</span></div><button class="drawer__close" data-close-drawer aria-label="Затвори">✕</button></div>
      <div>${badge(CODE_ST, st)}</div>
      <dl class="kv"><dt>Отстъпка</dt><dd>−${esc(c.percent)}% от продуктите</dd>
        ${c.source !== 'admin' ? `<dt>${c.source === 'review' ? 'За отзив към' : 'Последна поръчка'}</dt><dd>${from ? 'поръчка ' + orderBtn(from) + ' · ' + esc(from.customer_name) : '—'}</dd><dt>По имейл</dt><dd>${c.emailed_at ? 'пратен ' + esc(fmtDT(c.emailed_at)) : 'не е пратен (няма имейл или още не е изпратен)'}</dd>` : ''}
        <dt>Използван</dt><dd>${c.used_at ? esc(fmtDT(c.used_at)) + (used ? ' · поръчка ' + orderBtn(used) + ' · ' + esc(used.customer_name) + (used.discount_amount ? ' · отстъпка ' + money(used.discount_amount) : '') : '') : 'не'}</dd></dl>
      <button class="btn btn--ghost btn--sm" data-ccopy="${esc(c.code)}" style="align-self:flex-start">Копирай кода</button>
      ${c.used_at ? '<p class="note">Използваният код не може да се променя — пазим го като история на поръчката.</p>' : `
      <div class="fields2">
        <label class="field">Отстъпка (%)<input id="ceP" type="number" min="1" max="90" step="1" value="${esc(c.percent)}" /></label>
        <label class="field">Валиден до<input id="ceExp" type="date" value="${esc(dateOnly(c.expires_at))}" /></label>
      </div>
      <label class="field">Бележка<input id="ceNote" maxlength="200" value="${esc(c.note || '')}" /></label>
      <label class="check"><input type="checkbox" id="ceOn"${c.active ? ' checked' : ''} /> Кодът е активен (може да се използва)</label>
      <div class="actions"><button class="btn btn--primary btn--sm" data-csave="${esc(c.id)}">Запази</button>
        <button class="btn btn--danger btn--sm" data-cdel="${esc(c.id)}">Изтрий</button></div>
      ${c.source === 'review' ? '<p class="note">Ако изтриете код за отзив, клиентът ще получи нов, когато редактира отзива си. За да не ползва отстъпката, по-добре махнете отметката „активен“.</p>' : ''}`}`);
  }
  /* ====================================================================== имейли до клиентите
     email_settings — кое писмо е включено; email_log — какво, кога и на кого е пратено (пишат го функциите);
     email_optouts — адреси, които не искат покани и отстъпки. Прегледите идват от функцията emails, която ползва
     същите шаблони, с които писмата се пращат. */
  const MAILS = {
    order: { name: 'Потвърждение на поръчка', when: () => 'Веднага след всяка поръчка, в която клиентът е оставил имейл.',
      off: 'Законът изисква клиентът да получи потвърждение на поръчката си. Ако спрете писмото, трябва да го давате по друг начин.\n\nДа го спра ли все пак?' },
    shipped: { name: 'Пратката е изпратена', when: () => 'След като куриерът приеме пратката. Сайтът проверява за това 4 пъти на ден и когато отворите „Пратки“, затова писмото може да тръгне няколко часа по-късно. В писмото са номерът на товарителницата, бутон за проследяване, очакваната дата и сумата за плащане. Ако анулирате товарителницата преди предаването, писмо не тръгва. При ръчно въведен номер тръгва след половин час.' },
    stock: { name: 'Отново в наличност', when: () => 'Веднъж на всеки, който е оставил имейл на изчерпан продукт. Тръгва около 5 минути след като върнете продукта в продажба. Кой чака, виждате в „Чакат наличност“.' },
    withdrawal: { name: 'Потвърждение за отказ от договор', when: () => 'Веднага след като клиент подаде отказ през формата в Общите условия.',
      off: 'Законът изисква да потвърдите всеки получен отказ, а сайтът казва на клиента, че писмото е изпратено.\n\nДа го спра ли все пак?' },
    invite: { name: 'Покана за отзив', when: () => 'Веднъж за всяка поръчка, 2 дни след като стане „Завършена“. Тръгва всяка сутрин около 9 часа.' },
    voucher: { name: 'Ваучер за оставен отзив', when: () => 'Веднага след като клиентът изпрати отзив. Кодът се показва и на екрана му.' },
    thanks: { name: 'Благодарност с ваучер', when: () => { const o = thanksOpt(); return `Веднъж на клиент, който е оставил отзив с 5 звезди и ${num(o.days)} дни не е поръчвал със същия телефон или имейл. За всеки сайтът създава личен код за ${num(o.percent)}% отстъпка. Тръгва всяка сутрин около 9:30.`; } },
    reminder: { name: 'Подсещане за нова поръчка', when: () => { const o = remOpt(); return `На всеки клиент, който ${num(o.days)} дни не е поръчвал със същия телефон или имейл, със или без отзив. Праща се веднъж след последната му поръчка${o.percent ? `, с личен код за ${num(o.percent)}% отстъпка` : ''}. Тръгва всяка сутрин около 9:30.`; } },
    holiday: { name: 'Празнично писмо', when: () => { const o = holOpt(); return `Поздрав за празник до всички клиенти с имейл, по веднъж за всеки празник${o.percent ? `, с личен код за ${num(o.percent)}% отстъпка като подарък` : ''}. За Коледа и Нова година писмото е с коледна украса.`; } }
  };
  const MAIL_OFF = ['thanks', 'reminder', 'holiday'];                              /* без запис в базата се смятат за спрени */
  const mailSet = k => S.mailSets.find(x => x.kind === k) || { kind: k, enabled: !MAIL_OFF.includes(k), options: {} };
  const thanksOpt = () => { const o = mailSet('thanks').options || {}; return { percent: +o.percent || 5, days: +o.days || 30 }; };
  /* запазеното за писмата с редактор; каквото липсва, идва от началния текст в шаблона */
  const mailTexts = (o, d) => { const x = {}; ['subject', 'title', 'text', 'button'].forEach(k => { x[k] = o[k] || (d || {})[k] || ''; }); return x; };
  const remOpt = () => { const o = mailSet('reminder').options || {};
    return Object.assign({ days: +o.days || 50, percent: +o.percent || 0, products: o.products !== false }, mailTexts(o, (S.mailDefs || {}).reminder)); };
  const HOLIDAYS = { xmas: 'Коледа', newyear: 'Нова година', other: 'Друг празник' };
  const holOpt = () => { const o = mailSet('holiday').options || {}, h = HOLIDAYS[o.holiday] ? o.holiday : 'xmas';
    return Object.assign({ holiday: h, date: o.date || '', until: o.until || '', percent: +o.percent || 0, products: o.products === true }, mailTexts(o, ((S.mailDefs || {}).holiday || {})[h])); };
  const mailSent = k => S.mailLog.filter(x => x.status === 'sent' && (!k || x.kind === k));
  const people = n => num(n) + (n === 1 ? ' клиент' : ' клиенти');
  const codeById = id => id ? S.codes.find(c => c.id === id) : null;
  /* поканите, които ще тръгнат при следващата проверка */
  const invitesDue = () => { const now = Date.now(), gone = new Set(S.optouts.map(x => x.email));
    return S.orders.filter(o => o.status === 'done' && o.email && !o.review_invited_at && o.done_at && !gone.has(String(o.email).trim().toLowerCase())
      && now - Date.parse(o.done_at) >= 2 * 864e5 && now - Date.parse(o.done_at) <= 20 * 864e5); };

  function loadMail(force) {
    if (S.mailBusy) { if (force) S.mailAgain = true; return; }          /* смяна, докато се зарежда → още веднъж след това */
    if (S.mailPrev && !force) return;
    S.mailBusy = true;
    Promise.all([D.callFunction('emails', '', { action: 'previews' }), D.callFunction('emails', '', { action: 'waiting' })])
      .then(r => { S.mailPrev = r[0].previews; S.mailWait = r[1].list || []; S.mailInfo = r[1]; S.mailDefs = r[0].defaults || null; S.mailErr = ''; })
      .catch(err => { if (err && err.auth) return showLogin(err.message); S.mailPrev = {}; S.mailErr = err && err.message || String(err); })
      .finally(() => { S.mailBusy = false; if (S.mailAgain) { S.mailAgain = false; loadMail(true); } if (S.view === 'emails') { const y = window.scrollY; renderQuiet(); window.scrollTo(0, y); } });
  }
  function viewEmails() {
    loadMail();
    const tabs = [['types', 'Видове писма'], ['log', 'Изпратени'], ['out', 'Отписани']];
    return `<div class="otabs" role="tablist">${tabs.map(t => `<button role="tab" aria-selected="${S.mailTab === t[0]}" class="${S.mailTab === t[0] ? 'active' : ''}" data-mtab="${t[0]}">${t[1]}</button>`).join('')}</div>`
      + (S.mailTab === 'log' ? mailLogView() : S.mailTab === 'out' ? mailOutView() : mailTypesView());
  }
  function mailTypesView() {
    const sent = mailSent(), month = Date.now() - 30 * 864e5, failed = S.mailLog.filter(x => x.status === 'failed').length;
    return `<div class="tiles">
        <div class="tile"><span class="tile__label">Пратени писма</span><span class="tile__value">${num(sent.length)}</span><span class="tile__sub">до ${people(new Set(sent.map(x => x.email.toLowerCase())).size)}</span></div>
        <div class="tile"><span class="tile__label">Последните 30 дни</span><span class="tile__value">${num(sent.filter(x => Date.parse(x.created_at) >= month).length)}</span><span class="tile__sub">всички видове</span></div>
        <div class="tile${failed ? ' tile--accent' : ''}"><span class="tile__label">Неуспешни опити</span><span class="tile__value">${num(failed)}</span><span class="tile__sub">писмото не е прието за изпращане</span></div>
        <div class="tile"><span class="tile__label">Отписани</span><span class="tile__value">${num(S.optouts.length)}</span><span class="tile__sub">не искат реклами и покани</span></div>
      </div>
      <div class="mails">${Object.keys(MAILS).map(mailCard).join('')}</div>`;
  }
  /* първата поръчка на клиента (същият телефон или имейл) до 30 дни след писмото */
  function orderedAfter(x) {
    const from = orderById(x.order_id), ph = from ? phoneKey(from.phone) : '', em = String(x.email).trim().toLowerCase(), t = Date.parse(x.created_at);
    return S.orders.filter(o => { const at = Date.parse(o.created_at); return o.status !== 'cancelled' && at > t && at <= t + 30 * 864e5
      && ((ph.length === 9 && phoneKey(o.phone) === ph) || String(o.email || '').trim().toLowerCase() === em); }).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))[0];
  }
  function mailFacts(k) {
    const sent = mailSent(k), month = Date.now() - 30 * 864e5, out = [];
    out.push(['Пратени', num(sent.length)], ['За 30 дни', num(sent.filter(x => Date.parse(x.created_at) >= month).length)]);
    const failed = S.mailLog.filter(x => x.kind === k && x.status === 'failed').length;
    if (k === 'invite') { const w = inviteStats().mail.won; out.push(['Довели до отзив', num(w) + (sent.length ? ' (' + String(pct(w, sent.length)).replace('.', ',') + '%)' : '')]); }
    if (k === 'reminder' || k === 'holiday') {
      const back = sent.map(orderedAfter).filter(Boolean);
      out.push(['Поръчали до 30 дни след него', num(back.length) + (sent.length ? ' (' + String(pct(back.length, sent.length)).replace('.', ',') + '%)' : '')], ['Поръчки за', money(back.reduce((a, o) => a + (+o.total || 0), 0))]);
    }
    if (k === 'voucher' || k === 'thanks' || k === 'holiday') {
      const used = sent.map(x => codeById(x.code_id)).filter(c => c && c.used_at), sum = used.reduce((a, c) => { const o = orderById(c.used_order_id); return a + (o && o.status !== 'cancelled' ? +o.total || 0 : 0); }, 0);
      out.push(['Използвани кодове', num(used.length) + (sent.length ? ' (' + String(pct(used.length, sent.length)).replace('.', ',') + '%)' : '')]);
      if (k !== 'holiday') out.push(['Поръчки с тях', money(sum)]);
    }
    if (failed) out.push(['Неуспешни', num(failed)]);
    out.push(['Последно', sent.length ? fmtD(sent.reduce((a, x) => (x.created_at > a ? x.created_at : a), '')) : 'още няма']);
    return `<dl class="mail__facts">${out.map(x => `<div><dt>${x[0]}</dt><dd>${esc(x[1])}</dd></div>`).join('')}</dl>`;
  }
  function mailCard(k) {
    const m = MAILS[k], on = mailSet(k).enabled, pv = S.mailPrev && S.mailPrev[k];
    const due = k === 'invite' ? invitesDue().length : 0;
    const extra = k === 'voucher' && !S.rvSet.enabled ? `<p class="mail__warn">Ваучерите за отзив са изключени, затова това писмо сега не тръгва. Включват се от <button class="linkbtn" data-go="codes">Кодове за отстъпка</button>.</p>`
      : due ? `<p class="mail__warn">${on ? 'При следващата проверка ще тръгнат' : 'Ако го пуснете, при следващата проверка ще тръгнат'} покани за ${num(due)} ${due === 1 ? 'поръчка' : 'поръчки'}.</p>` : '';
    const hol = k === 'holiday' && holStatus(on);
    return `<article class="card mail${on ? '' : ' mail--off'}${MAIL_OFF.includes(k) ? ' mail--wide' : ''}"><div class="mail__main">
        <div class="card__head"><h2>${esc(m.name)}</h2>
          <button class="switch" role="switch" aria-checked="${on}" aria-label="${esc(m.name)}" data-mswitch="${k}"><span>${on ? 'Включено' : 'Спряно'}</span><i></i></button></div>
        <p class="note">${esc(m.when())}</p>${extra}${hol ? `<p class="mail__warn">${esc(hol)}</p>` : ''}
        ${mailFacts(k)}
        ${k === 'thanks' ? thanksBox() : MAIL_OFF.includes(k) ? editBox(k) : ''}</div>
        <div class="mail__side"><div class="mail__prev">${pv ? `<p class="mail__subj"><small>Тема</small>${esc(pv.subject)}</p>
          <button class="mail__shot" data-mprev="${k}" aria-label="Виж цялото писмо: ${esc(m.name)}"><iframe sandbox="" scrolling="no" tabindex="-1" title="${esc(m.name)}" srcdoc="${esc(pv.html)}"></iframe></button>`
          : `<div class="empty">${S.mailErr ? 'Прегледът не се зареди: ' + esc(S.mailErr) : 'Зареждане на прегледа…'}</div>`}</div>
        <div class="actions">${pv ? `<button class="btn btn--ghost btn--sm" data-mprev="${k}">Виж цялото писмо</button>` : ''}
          <button class="btn btn--ghost btn--sm" data-mlog="${k}">На кого е пратено</button></div></div>
      </article>`;
  }
  function thanksBox() {
    const o = thanksOpt();
    return `<div class="fields2"><label class="field">Отстъпка (%)<input id="thPc" type="number" min="1" max="90" step="1" value="${esc(o.percent)}" /></label>
        <label class="field">Дни без поръчка<input id="thDays" type="number" min="7" max="365" step="1" value="${esc(o.days)}" /></label></div>
      <div class="actions"><button class="btn btn--green btn--sm" data-mthanks>Запази</button></div>
      ${waitBox(S.mailWait)}
      <p class="note">Прескачат се отписаните, клиентите с абонамент и тези с поръчка, която още не е изпратена. Ако клиентът поръча отново, срокът започва отначало.</p>`;
  }
  /* кой предстои да получи писмото и кога */
  function waitBox(all) {
    const list = all || [], now = Date.now(), ready = list.filter(x => Date.parse(x.due_at) <= now).length;
    return all ? `<details class="tableview"><summary>${list.length ? `Предстоят ${people(list.length)}${ready ? ', от тях ' + num(ready) + ' още при следващата проверка' : ''}` : 'Засега никой не отговаря на условията'}</summary>
        ${list.length ? `<div class="tablewrap" style="margin:.6rem 0 0"><table><thead><tr><th>Клиент</th><th>Последна поръчка</th><th>Писмо след</th></tr></thead><tbody>${list.map(x =>
          `<tr><td>${esc(x.customer_name)}<small>${esc(x.email)}</small></td><td>${orderBtn(orderById(x.order_id)) || esc(x.order_code)}<small>${esc(fmtD(x.last_order_at))}</small></td><td>${Date.parse(x.due_at) <= now ? 'готов' : esc(fmtD(x.due_at))}</td></tr>`).join('')}</tbody></table></div>` : ''}</details>` : '';
  }
  /* празничното писмо: кога тръгва и докога ще стигне до всички (сайтът праща най-много day_room писма на ден, общо с другите) */
  const HOL_DAYS = 3;
  const isoAdd = (d, n) => { const x = parseDay(d); x.setDate(x.getDate() + n); return dayKey(x); };
  const dayTxt = d => d.split('-').reverse().join('.');
  function holPlan() {
    const o = holOpt(), i = S.mailInfo || {}, n = (i.holiday || []).length, per = i.day_room || 75, today = dayKey(new Date());
    if (!o.date) return { o, n };
    const late = new Date().getHours() >= 20, from = o.date > today ? o.date : late ? isoAdd(today, 1) : today, last = isoAdd(o.date, HOL_DAYS - 1);
    const first = from === today ? Math.min(i.room == null ? per : i.room, per) : per, days = n <= first ? 1 : 1 + Math.ceil((n - first) / per);
    return { o, n, per, from, last, today, over: from > last, end: isoAdd(from, days - 1) };
  }
  function holStatus(on) {
    if (!S.mailInfo) return '';
    const p = holPlan(), sent = S.mailLog.filter(x => x.kind === 'holiday' && x.status === 'sent' && x.campaign === S.mailInfo.campaign).length;
    if (!p.o.date) return 'Изберете дата на изпращане и запазете.';
    if (!p.n) return sent ? 'Пратено е на всички: ' + people(sent) + '.' : 'Няма на кого да се прати.';
    if (p.over) return 'Датата е минала' + (sent ? ', пратено е на ' + people(sent) : '') + '. За да тръгне писмото, сложете нова дата.';
    const until = p.end > p.last ? 'Лимитът е ' + num(p.per) + ' писма на ден, затова до ' + dayTxt(p.last) + ' няма да стигне до всички.' : p.end === p.from ? 'Всички го получават същия ден.' : 'На ден тръгват най-много ' + num(p.per) + ' писма, последните на ' + dayTxt(p.end) + '.';
    return (sent ? 'Пратено на ' + people(sent) + ', остават ' + num(p.n) + '. ' : (on ? 'Ще го получат ' : 'Ако го пуснете, ще го получат ') + people(p.n) + ' от ' + dayTxt(p.from) + ' след 9 часа. ') + until;
  }
  /* редакторът на подсещането и празничното писмо; незапазеното стои в S.mailDraft, за да не се губи при прерисуване */
  const editOpt = k => S.mailDraft[k] || (k === 'holiday' ? holOpt() : remOpt());
  function editBox(k) {
    if (!S.mailDefs) return S.mailErr ? '' : '<p class="note">Зареждане на текста…</p>';
    const o = editOpt(k), hol = k === 'holiday', inp = (f, label, attrs) => `<label class="field">${label}<input data-ef="${f}" ${attrs} value="${esc(o[f])}" /></label>`;
    return `<div class="mail__edit" data-edit="${k}">
        ${hol ? `<div class="fields2"><label class="field">Празник<select data-ef="holiday">${Object.keys(HOLIDAYS).map(h => `<option value="${h}"${o.holiday === h ? ' selected' : ''}>${HOLIDAYS[h]}</option>`).join('')}</select></label>
          ${inp('date', 'Дата на изпращане', 'type="date"')}</div>
        <div class="fields2">${inp('percent', 'Подарък: отстъпка (%)', 'type="number" min="0" max="90" step="1"')}${inp('until', 'Кодът важи до', 'type="date"')}</div>`
        : `<div class="fields2">${inp('days', 'Дни без поръчка', 'type="number" min="7" max="365" step="1"')}${inp('percent', 'Отстъпка (%), 0 = без код', 'type="number" min="0" max="90" step="1"')}</div>`}
        ${inp('subject', 'Тема на писмото', 'type="text" maxlength="150"')}
        ${inp('title', 'Заглавие в писмото', 'type="text" maxlength="150"')}
        <label class="field">Текст<textarea data-ef="text" rows="${hol ? 6 : 9}" maxlength="3000">${esc(o.text)}</textarea></label>
        <p class="note">На мястото на <b>{име}</b> излиза малкото име на клиента. Празен ред започва нов абзац. ${hol ? 'Ако зададете отстъпка, под текста сам се добавя кодът с надпис „Подарък за празника“. При 0 писмото е само поздрав. Без дата кодът няма краен срок.' : 'Ако зададете отстъпка, кодът се добавя сам под текста.'}</p>
        ${inp('button', 'Надпис на бутона', 'type="text" maxlength="40"')}
        <label class="check"><input type="checkbox" data-ef="products"${o.products ? ' checked' : ''} /> Покажи и първите три продукта от магазина</label>
        <p class="mail__warn" data-dirty${S.mailDraft[k] ? '' : ' hidden'}>Имате незапазени промени. Клиентите получават последно запазения вариант.</p>
        <div class="actions"><button class="btn btn--green btn--sm" data-mesave="${k}">Запази</button><button class="btn btn--ghost btn--sm" data-meprev="${k}">Виж как ще изглежда</button><button class="btn btn--ghost btn--sm" data-mereset="${k}">Върни началния текст</button></div>
      </div>
      ${hol ? `<p class="note">Прескачат се само отписаните. Всеки код важи за една поръчка. Писмото тръгва между 9 и 20 часа на избраната дата и ако лимитът за деня свърши, продължава още най-много 2 дни.</p>`
      : waitBox((S.mailInfo || {}).reminder) + `<p class="note">Прескачат се отписаните, клиентите с абонамент и тези с поръчка, която още не е изпратена. Ако клиентът е получил благодарственото писмо, подсещането тръгва най-рано 30 дни след него, а след празничното — 14 дни. При нова поръчка броенето започва отначало.</p>`}`;
  }
  const editEl = k => document.querySelector('[data-edit="' + k + '"]');
  const readEdit = k => { const o = {}; editEl(k).querySelectorAll('[data-ef]').forEach(i => { o[i.dataset.ef] = i.type === 'checkbox' ? i.checked : i.value; }); return o; };
  function checkEdit(k) {
    const o = readEdit(k), bad = m => { toast(m); return null; };
    ['subject', 'title', 'text', 'button'].forEach(f => { o[f] = o[f].trim(); });
    o.percent = Math.round(+o.percent);
    if (k === 'reminder') { o.days = Math.round(+o.days); if (!(o.days >= 7 && o.days <= 365)) return bad('Дните трябва да са между 7 и 365'); }
    if (!(o.percent >= 0 && o.percent <= 90)) return bad('Отстъпката трябва да е между 0 и 90%');
    if (k === 'holiday') {
      if (!o.date) return bad('Изберете дата на изпращане');
      if (o.percent && o.until && o.until <= isoAdd(o.date, HOL_DAYS - 1)) return bad('Кодът трябва да важи поне няколко дни след изпращането');
    }
    if (!o.subject) return bad('Напишете тема на писмото');
    if (!o.title) return bad('Напишете заглавие');
    if (!o.text) return bad('Напишете текст');
    if (!o.button) return bad('Напишете надпис на бутона');
    return o;
  }
  function saveEdit(k) {
    const o = checkEdit(k); if (!o) return;
    const cur = k === 'holiday' && mailSet(k).enabled && holOpt(), stop = cur && (cur.holiday !== o.holiday || cur.date !== o.date);   /* друг празник или дата → тръгва само ако собственикът пак го пусне */
    S.mailDraft[k] = null;
    saveMailSet(k, stop ? { options: o, enabled: false } : { options: o }, stop ? 'Запазено. Писмото е спряно заради новата дата, пуснете го пак с ключа горе.' : 'Запазено', () => { S.mailDraft[k] = o; });
  }
  function previewEdit(k, btn) {
    const o = checkEdit(k); if (!o) return;
    btn.disabled = true;
    guard(D.callFunction('emails', '', { action: 'previews', kind: k, draft: o })).then(r => mailPreview(k, r.previews[k])).catch(() => {}).finally(() => { btn.disabled = false; });
  }
  const editDefs = (k, o) => mailTexts({}, k === 'holiday' ? S.mailDefs.holiday[o.holiday] : S.mailDefs.reminder);
  function redraw() { const y = window.scrollY; render(); window.scrollTo(0, y); }
  function resetEdit(k) { const o = readEdit(k); S.mailDraft[k] = Object.assign(o, editDefs(k, o)); redraw(); }
  /* друг празник → и неговите дата и текст; ако текстът е променян, първо пита */
  function nextDay(md) { const y = new Date().getFullYear(), d = y + '-' + md; return d >= dayKey(new Date()) ? d : (y + 1) + '-' + md; }
  function changeHoliday() {
    const was = editOpt('holiday'), o = Object.assign(readEdit('holiday'), { until: '' }); o.date = o.holiday === 'xmas' ? nextDay('12-23') : o.holiday === 'newyear' ? nextDay('12-30') : '';
    const old = editDefs('holiday', was), same = Object.keys(old).every(f => o[f] === old[f]);
    S.mailDraft.holiday = same || confirm('Да сложа ли готовия текст за „' + HOLIDAYS[o.holiday] + '“?\n\nСега написаният ще се изтрие от полетата. „Отказ“ го оставя.') ? Object.assign(o, editDefs('holiday', o)) : o;
    redraw();
  }
  function mailPreview(k, draft) {
    const pv = draft || S.mailPrev && S.mailPrev[k]; if (!pv) return;
    openDrawer(`<div class="drawer__head"><div><h2>${esc(MAILS[k].name)}</h2><span class="note">с примерни данни</span></div><button class="drawer__close" data-close-drawer aria-label="Затвори">✕</button></div>
      <p class="mail__subj"><small>Тема</small>${esc(pv.subject)}</p>
      <iframe class="mail__full" sandbox="" title="${esc(MAILS[k].name)}" srcdoc="${esc(pv.html.replace('<head>', '<head><base target="_blank">'))}"></iframe>`);
  }
  /* какво е станало след писмото: отзив или използван код */
  function mailResult(x) {
    if (x.status === 'failed') return badge({ f: ['Неуспешно', 'new'] }, 'f') + (x.error ? `<small>${esc(x.error)}</small>` : '');
    if (x.status !== 'sent') return badge({ s: ['Изпраща се', 'warn'] }, 's');
    if (x.kind === 'invite') {
      const r = S.reviews.filter(v => v.order_id === x.order_id && v.created_at >= x.created_at);
      return r.length ? badge({ r: ['Остави отзив ' + r[0].rating + '/5', 'ok'] }, 'r') : badge({ s: ['Пратено', 'info'] }, 's');
    }
    if (x.kind === 'reminder' || x.kind === 'holiday') {
      const o = orderedAfter(x), c = codeById(x.code_id);
      return (o ? badge({ o: ['Поръча отново', 'ok'] }, 'o') + `<small>${orderBtn(o)} · ${money(o.total)}</small>` : badge({ s: ['Пратено', 'info'] }, 's')) + (c ? `<small><span class="mono">${esc(c.code)}</span>${c.used_at ? ' · използван' : ''}</small>` : '');
    }
    if (x.kind === 'voucher' || x.kind === 'thanks') {
      const c = codeById(x.code_id), u = c && orderById(c.used_order_id);
      return (c && c.used_at ? badge({ u: ['Кодът е използван', 'ok'] }, 'u') : badge({ s: ['Пратено', 'info'] }, 's')) + (c ? `<small><span class="mono">${esc(c.code)}</span>${u ? ' · ' + orderBtn(u) + ' · ' + money(u.total) : ''}</small>` : '');
    }
    return badge({ s: ['Пратено', 'info'] }, 's');
  }
  function mailLogView() {
    const f = S.mailKind, q = S.mailSearch.trim().toLowerCase(), all = S.mailLog;
    const rows = all.filter(x => (f === 'all' || x.kind === f) && (!q || [x.email, x.name, x.subject, (orderById(x.order_id) || {}).code, (orderById(x.order_id) || {}).phone, (codeById(x.code_id) || {}).code].join(' ').toLowerCase().includes(q)));
    const shown = rows.slice(0, S.mailMax), old = all.some(x => x.restored);
    return `<div class="card"><div class="bar" style="margin-bottom:1rem">
        <div class="chips">${[['all', 'Всички']].concat(Object.keys(MAILS).map(k => [k, MAILS[k].name])).map(c => `<button class="chip${f === c[0] ? ' active' : ''}" data-mkind="${c[0]}">${esc(c[1])}<b>${num(c[0] === 'all' ? all.length : all.filter(x => x.kind === c[0]).length)}</b></button>`).join('')}</div>
        <input class="search" id="mailSearch" type="search" placeholder="Търси по име, имейл, телефон, поръчка…" value="${esc(S.mailSearch)}" aria-label="Търсене в изпратените писма" /></div>
        ${old ? '<p class="note" style="margin-bottom:1rem">Писмата отпреди 23.12.2026 са възстановени от поръчките. За тях се знае кога и на кого са пратени, но не и дали е имало неуспешни опити.</p>' : ''}
        ${shown.length ? `<div class="tablewrap"><table class="codes"><thead><tr><th>Кога</th><th>До</th><th>Писмо</th><th>Поръчка</th><th>Резултат</th></tr></thead><tbody>${shown.map(x =>
          `<tr><td>${esc(fmtDT(x.created_at))}</td><td>${esc(x.name || '—')}<small>${esc(x.email)}</small></td><td>${esc(MAILS[x.kind].name)}<small>${esc(x.subject || '')}</small></td><td>${orderBtn(orderById(x.order_id)) || '—'}</td><td>${mailResult(x)}</td></tr>`).join('')}</tbody></table></div>
          ${rows.length > shown.length ? `<div class="actions" style="justify-content:center;margin-top:2.2rem"><button class="btn btn--ghost btn--sm" data-mmore>Покажи още (${num(rows.length - shown.length)})</button></div>` : ''}`
        : `<div class="empty">${all.length ? 'Няма писма по този филтър.' : 'Още не са пращани писма.'}</div>`}</div>`;
  }
  function mailOutView() {
    return `<div class="card"><div class="card__head"><h2>Отписани адреси</h2><small>${num(S.optouts.length)}</small></div>
        <p class="note">На тези хора не се пращат покани за отзив, благодарствени писма, подсещания и празнични писма. Потвържденията на поръчките и писмата с товарителница продължават да идват. Клиентът се отписва сам от линка в писмото, а ако ви се обади или ви пише, добавете го тук.</p>
        <form class="bar" id="optForm" style="margin:1rem 0"><input class="search" type="email" name="email" required maxlength="320" placeholder="Имейл на клиента" aria-label="Имейл на клиента" /><button class="btn btn--green btn--sm">Отпиши</button></form>
        ${S.optouts.length ? `<div class="tablewrap"><table><thead><tr><th>Имейл</th><th>Кога</th><th>Как</th><th></th></tr></thead><tbody>${S.optouts.map(x =>
          `<tr><td>${esc(x.email)}</td><td>${esc(fmtDT(x.created_at))}</td><td>${x.source === 'link' ? 'сам, от писмото' : 'добавен от вас'}</td><td class="num"><button class="btn btn--ghost btn--sm" data-moptdel="${esc(x.id)}">Махни</button></td></tr>`).join('')}</tbody></table></div>`
        : '<div class="empty">Още никой не се е отписал.</div>'}</div>`;
  }
  function saveMailSet(k, patch, msg, undo) {
    const cur = mailSet(k), row = Object.assign({ kind: k, enabled: cur.enabled, options: cur.options || {}, updated_at: new Date().toISOString() }, patch);
    return guard(D.adminUpsert('email_settings', row, 'kind')).then(() => {
      S.mailSets = S.mailSets.filter(x => x.kind !== k).concat(row);
      const y = window.scrollY; renderQuiet(); window.scrollTo(0, y); toast(msg);
      if (k === 'voucher' || MAIL_OFF.includes(k)) loadMail(true);          /* прегледът и списъкът зависят от настройките */
    }).catch(() => { if (undo) undo(); });
  }
  function switchMail(k) {
    const on = !mailSet(k).enabled, m = MAILS[k];
    if (!on && m.off && !confirm(m.off)) return;
    if (on && S.mailDraft[k]) return toast('Първо запазете промените в писмото');
    if (on && k === 'holiday') {
      if (!S.mailInfo) return toast('Изчакайте да се заредят данните');
      const p = holPlan();
      if (!p.o.date || p.over) return toast('Първо сложете дата на изпращане, която не е минала');
      if (!confirm('Да пусна ли празничното писмо („' + p.o.subject + '“)?\n\n' + holStatus(true) + (p.from === p.today ? ' Първите тръгват до 15 минути.' : '') + (p.o.percent ? '\n\nВсеки получава личен код за ' + p.o.percent + '% отстъпка' + (p.o.until ? ', който важи до ' + dayTxt(p.o.until) : ' без краен срок') + '.' : ''))) return;
    } else if (on && MAIL_OFF.includes(k)) {
      const n = ((k === 'thanks' ? S.mailWait : (S.mailInfo || {}).reminder) || []).filter(x => Date.parse(x.due_at) <= Date.now()).length;
      if (!confirm('Да пусна ли ' + (k === 'thanks' ? 'благодарственото писмо' : 'подсещането') + '?\n\n' + (n ? 'При следващата проверка (всяка сутрин около 9:30) ще го ' + (n === 1 ? 'получи 1 клиент' : 'получат ' + num(Math.min(n, 25)) + ' клиенти') + '. ' : '') + 'След това всеки ден го получават новите, които отговарят на условията.')) return;
    }
    saveMailSet(k, { enabled: on }, on ? 'Писмото е включено' : 'Писмото е спряно — вече не се праща');
  }
  function saveThanks() {
    const percent = Math.round(+$('#thPc').value), days = Math.round(+$('#thDays').value);
    if (!(percent >= 1 && percent <= 90)) return toast('Отстъпката трябва да е между 1 и 90%');
    if (!(days >= 7 && days <= 365)) return toast('Дните трябва да са между 7 и 365');
    saveMailSet('thanks', { options: { percent, days } }, 'Запазено');
  }

  /* ====================================================================== коледна украса
     site_settings 'xmas' = { mode: 'auto' | 'on' | 'off', hat, snow, buttons, panel } — сайтът (script.js) я чете при всяко отваряне.
     Липсващ ред = 'auto' и всичко включено. Изключено → сайтът е точно какъвто беше преди украсата. */
  const XMAS_ITEMS = [
    ['hat', 'Коледна шапка', 'на буквата „У“ в надписа „УМАРЕВСКА“ в началото на сайта'],
    ['snow', 'Снеговалеж', 'лек сняг, който вали по всички страници'],
    ['buttons', 'Сняг върху бутоните', 'натрупан сняг по горния ръб на бутоните („Към магазина“, „Поръчай“ и др.)'],
    ['panel', 'Сняг на панела', 'тънък слой сняг върху „от с. Умаревци · България“ над надписа']
  ];
  const xmasSeason = () => { const d = new Date(), m = d.getMonth(); return m === 11 || (m === 0 && d.getDate() <= 7); };
  function viewXmas() {
    const x = S.xmas || {}, mode = ['on', 'off'].includes(x.mode) ? x.mode : 'auto';
    const on = mode === 'on' || (mode === 'auto' && xmasSeason());
    const shown = XMAS_ITEMS.filter(it => on && x[it[0]] !== false);
    const modes = [
      ['auto', 'Автоматично', 'показва се от 1 декември до 7 януари и после изчезва сама'],
      ['on', 'Включена', 'показва се, без значение от датата'],
      ['off', 'Изключена', 'сайтът е точно какъвто беше преди украсата']
    ];
    return `<div class="grid2">
        <div class="card"><div class="card__head"><h2>Коледна украса</h2>${badge({ on: ['Показва се', 'ok'], off: ['Не се показва', 'off'] }, shown.length ? 'on' : 'off')}</div>
          <p class="note" style="margin-top:0">${shown.length ? 'Сега на сайта: ' + shown.map(it => it[1].toLowerCase()).join(', ') + '.' : 'Сега сайтът е без коледна украса.'}</p>
          <div class="xm-modes">${modes.map(m => `<label class="xm-opt"><input type="radio" name="xmMode" value="${m[0]}"${mode === m[0] ? ' checked' : ''} /><span><b>${esc(m[1])}</b><small>${esc(m[2])}</small></span></label>`).join('')}</div>
          <div class="actions" style="margin-top:1rem"><button class="btn btn--primary btn--sm" data-xmsave>Запази</button></div>
        </div>
        <div class="card"><div class="card__head"><h2>Какво да има</h2><small>махнете отметката на това, което не ви харесва</small></div>
          <div class="xm-items">${XMAS_ITEMS.map(it => `<label class="xm-opt"><input type="checkbox" id="xm_${it[0]}"${x[it[0]] !== false ? ' checked' : ''} /><span><b>${esc(it[1])}</b><small>${esc(it[2])}</small></span></label>`).join('')}</div>
          <p class="note" style="margin-top:.9rem">Отметките важат, когато украсата е включена (или е „Автоматично“ и е сезонът). Промяната се вижда на сайта при следващото отваряне или презареждане на страницата.</p>
          <div class="actions" style="margin-top:.6rem"><button class="btn btn--primary btn--sm" data-xmsave>Запази</button></div>
        </div>
        ${viewNewYear()}
      </div>`;
  }
  /* новогодишният поздрав: site_settings 'newyear' = { enabled }; липсващ ред = включен. Сроковете са и в index.html (#newyear: data-from / data-to) */
  const NY_FROM = Date.parse('2027-01-01T00:00:00+02:00'), NY_TO = Date.parse('2027-01-03T00:00:00+02:00');
  function viewNewYear() {
    const t = Date.now(), st = t >= NY_TO ? 'past' : !S.newyear ? 'off' : t < NY_FROM ? 'wait' : 'on';
    return `<div class="card"><div class="card__head"><h2>Новогодишен поздрав</h2>${badge({ on: ['Показва се', 'ok'], wait: ['Чака 1 януари', 'new'], off: ['Изключен', 'off'], past: ['Приключи', 'off'] }, st)}</div>
          <p class="note" style="margin-top:0">„Честита Нова 2027 година“ с фойерверки на началната страница, под първия екран. Появява се сам в 00:00 ч. на 1 януари 2027 и изчезва сам в края на 2 януари.</p>
          <div class="xm-items"><label class="xm-opt"><input type="checkbox" id="nyOn"${S.newyear ? ' checked' : ''} /><span><b>Показвай поздрава</b><small>махнете отметката, ако не ви харесва. Не зависи от коледната украса</small></span></label></div>
          <div class="actions" style="margin-top:1rem"><button class="btn btn--primary btn--sm" data-nysave>Запази</button><a class="btn btn--ghost btn--sm" href="index.html?newyear=preview" target="_blank" rel="noopener">Виж как изглежда</a></div>
        </div>`;
  }
  function saveNewYear() {
    const enabled = document.getElementById('nyOn').checked;
    guard(D.adminUpsert('site_settings', { key: 'newyear', value: { enabled } }, 'key')).then(() => {
      S.newyear = enabled; render();
      const t = Date.now();
      toast(!enabled ? 'Новогодишният поздрав е изключен' : t < NY_FROM ? 'Запазено: поздравът ще се появи на 1 януари в 00:00 ч.' : t < NY_TO ? 'Запазено: поздравът се вижда на сайта' : 'Запазено');
    });
  }
  function saveXmas() {
    const r = document.querySelector('input[name="xmMode"]:checked');
    const value = { mode: r ? r.value : 'auto' };
    XMAS_ITEMS.forEach(it => { const c = document.getElementById('xm_' + it[0]); value[it[0]] = c ? c.checked : true; });
    guard(D.adminUpsert('site_settings', { key: 'xmas', value }, 'key')).then(() => {
      S.xmas = value; render();
      const on = value.mode === 'on' || (value.mode === 'auto' && xmasSeason());
      toast(!on ? 'Коледната украса е изключена — сайтът е както преди'
        : XMAS_ITEMS.some(it => value[it[0]]) ? 'Запазено — вижда се на сайта при презареждане' : 'Запазено — всички елементи са махнати');
    });
  }
  /* „НОВО“ на таба „Коледа“ (последен в менюто): свети 2 дни от първото отваряне на панела на това устройство */
  (function navNew() {
    const KEY = 'um_admin_new_xmas', DAYS = 2;
    let since = +localStorage.getItem(KEY);
    if (!since) { since = Date.now(); try { localStorage.setItem(KEY, String(since)); } catch (e) {} }
    if (Date.now() - since > DAYS * 864e5) return;
    const tabs = Array.from(document.querySelectorAll('[data-new-until]'));
    tabs.forEach(b => { b.classList.add('is-new'); const n = b.querySelector('.nav-new'); if (n) n.hidden = false; });
    /* новият таб е последен в менюто. Ако менюто не се побира (телефон: лента, плъзга се надясно; компютър с нисък
       екран: колона, плъзга се надолу), докато табът не се види за първи път краят на менюто свети с „НОВО ›“;
       докосване → менюто отива до таба */
    const nav = document.getElementById('nav'), hint = document.getElementById('navHint'), SEEN = KEY + '_seen', tab = tabs[0];
    if (!nav || !hint || !tab || localStorage.getItem(SEEN)) return;
    let ro = null;
    const seen = () => {
      try { localStorage.setItem(SEEN, '1'); } catch (e) {}
      hint.hidden = true; nav.removeEventListener('scroll', check); removeEventListener('resize', check); if (ro) ro.disconnect();
    };
    function check() {
      const across = nav.scrollWidth > nav.clientWidth + 2, down = !across && nav.scrollHeight > nav.clientHeight + 2;
      if (!across && !down) { hint.hidden = true; return; }                                  /* всичко се побира: табът се вижда */
      const n = nav.getBoundingClientRect(), t = tab.getBoundingClientRect();
      if (!t.width) { hint.hidden = true; return; }                                           /* панелът още е скрит (вход) */
      const seenNow = across
        ? t.left >= n.left && (t.right <= n.right - 8 || nav.scrollLeft >= nav.scrollWidth - nav.clientWidth - 2)
        : t.top >= n.top && (t.bottom <= n.bottom - 8 || nav.scrollTop >= nav.scrollHeight - nav.clientHeight - 2);
      if (seenNow) return seen();
      hint.hidden = false;
      hint.classList.toggle('nav-hint--right', across); hint.classList.toggle('nav-hint--down', down);
      hint.setAttribute('aria-label', 'Ново в менюто: плъзнете ' + (across ? 'надясно' : 'надолу'));
      const p = hint.offsetParent; if (!p) return;
      const o = p.getBoundingClientRect(), b = nav.firstElementChild.getBoundingClientRect();
      if (across) Object.assign(hint.style, { top: (b.top - o.top) + 'px', height: b.height + 'px', left: '', right: '0px', width: '' });
      else Object.assign(hint.style, { top: (n.bottom - o.top - 46) + 'px', height: '46px', left: (n.left - o.left) + 'px', right: '', width: n.width + 'px' });
    }
    nav.addEventListener('scroll', check, { passive: true });
    addEventListener('resize', check);
    tab.addEventListener('click', seen);
    hint.addEventListener('click', () => nav.scrollTo({ left: nav.scrollWidth, top: nav.scrollHeight, behavior: 'smooth' }));
    requestAnimationFrame(check);
    if ('ResizeObserver' in window) { ro = new ResizeObserver(check); ro.observe(nav); }    /* лентата се появява чак след вход */
  })();

  function saveRvSet() {
    const pc = Math.round(+$('#rvPc').value);
    if (!(pc >= 1 && pc <= 90)) return toast('Отстъпката трябва да е между 1 и 90%');
    const value = { enabled: $('#rvOn').checked, percent: pc };
    guard(D.adminUpsert('site_settings', { key: 'review_voucher', value }, 'key')).then(() => {
      S.rvSet = value; render();
      toast(value.enabled ? 'Ваучерът за отзив е включен — ' + pc + '% отстъпка' : 'Ваучерите за отзив са изключени');
    });
  }
  function genCodes(btn) {
    const g = { percent: Math.round(+$('#cgPc').value), n: Math.round(+$('#cgN').value), prefix: $('#cgPre').value, until: $('#cgExp').value, note: $('#cgNote').value.trim() };
    if (!(g.percent >= 1 && g.percent <= 90)) return toast('Отстъпката трябва да е между 1 и 90%');
    if (!(g.n >= 1 && g.n <= 100)) return toast('Броят кодове трябва да е между 1 и 100');
    if (g.until && g.until < todayKey()) return toast('Датата „Валиден до“ е минала');
    S.codeGen = g;
    const pre = codePrefix(g.prefix), have = new Set(S.codes.map(c => c.code));
    const make = () => { const set = new Set(); while (set.size < g.n) { const k = (pre ? pre + '-' : 'UY' + g.percent + '-') + randCode(7); if (!have.has(k)) set.add(k); } return Array.from(set); };
    const rowsOf = codes => codes.map(code => ({ code, percent: g.percent, source: 'admin', note: g.note || null, expires_at: g.until ? endOfDay(g.until) : null, active: true }));
    btn.disabled = true;
    let codes = make();
    D.adminInsert('discount_codes', rowsOf(codes))
      .catch(err => { if (err && err.auth) throw err; codes = make(); return D.adminInsert('discount_codes', rowsOf(codes)); })   /* рядко съвпадение — нов опит */
      .then(() => D.select('discount_codes'))
      .then(list => { S.codes = list; S.codeFresh = codes; S.codeFilter = 'all'; render(); toast(codes.length === 1 ? 'Кодът е създаден' : 'Създадени са ' + codes.length + ' кода'); })
      .catch(err => { if (err && err.auth) showLogin(err.message); else toast('Кодовете не бяха създадени: ' + (err && err.message || err)); })
      .finally(() => { btn.disabled = false; });
  }
  function saveCode(id) {
    const c = S.codes.find(x => x.id === id); if (!c) return;
    const pc = Math.round(+$('#ceP').value), exp = $('#ceExp').value;
    if (!(pc >= 1 && pc <= 90)) return toast('Отстъпката трябва да е между 1 и 90%');
    const patch = { percent: pc, expires_at: exp ? endOfDay(exp) : null, note: $('#ceNote').value.trim() || null, active: $('#ceOn').checked };
    guard(D.update('discount_codes', id, patch)).then(() => { patchLocal(S.codes, id, patch); render(); codeDrawer(id); toast('Кодът е запазен'); });
  }
  function copyText(text, msg) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast(msg || 'Копирано'), () => toast('Копирането не успя — маркирайте кода ръчно'));
  }
  function codesXlsx() {
    if (!window.UMXlsx) return toast('Файлът не можа да се създаде — презаредете страницата');
    const H = a => a.map(v => ({ v, s: 'h' })), r2 = v => Math.round((+v || 0) * 100) / 100;
    const list = S.codes.slice().sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    const rows = [H(['Код', 'Отстъпка %', 'Откъде', 'Бележка', 'Създаден', 'Валиден до', 'Статус', 'Използван на', 'Поръчка', 'Клиент', 'Отстъпка €'])]
      .concat(list.map(c => {
        const from = orderById(c.order_id), used = orderById(c.used_order_id);
        return [c.code, { v: +c.percent, s: 'int' }, codeFrom(c) + (c.source !== 'admin' && from ? ' (поръчка ' + from.code + ')' : ''), c.note || '',
          fmtD(c.created_at), c.expires_at ? fmtD(c.expires_at) : 'без срок', CODE_ST[codeSt(c)][0], c.used_at ? fmtDT(c.used_at) : '',
          used ? used.code : '', used ? used.customer_name : '', used && used.discount_amount ? { v: r2(used.discount_amount), s: 'eur' } : ''];
      }));
    const used = S.codes.filter(c => c.used_at).length, given = S.orders.filter(o => o.discount_code && o.status !== 'cancelled').reduce((a, o) => a + (+o.discount_amount || 0), 0);
    const sum = [[{ v: 'Кодове за отстъпка — Умаревска Ябълка', s: 'title' }], ['Изтеглено на', fmtDT(new Date().toISOString())], [],
      H(['Показател', 'Стойност']), ['Издадени кодове', { v: S.codes.length, s: 'int' }], ['Активни', { v: S.codes.filter(c => codeSt(c) === 'active').length, s: 'int' }],
      ['Използвани', { v: used, s: 'int' }], ['Изтекли', { v: S.codes.filter(c => codeSt(c) === 'expired').length, s: 'int' }], ['Спрени', { v: S.codes.filter(c => codeSt(c) === 'off').length, s: 'int' }],
      ['Кодове за отзив', { v: S.codes.filter(c => c.source === 'review').length, s: 'int' }], ['Дадена отстъпка (без отказаните поръчки)', { v: r2(given), s: 'eurB' }]];
    const b = UMXlsx.blob([{ name: 'Обобщение', cols: [40, 16], rows: sum }, { name: 'Кодове', cols: [20, 11, 30, 30, 12, 12, 12, 17, 12, 24, 12], rows, freeze: 1, filter: 1 }]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'kodove-za-otstapka-' + dayKey(new Date()) + '.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Изтеглен е Excel файл с кодовете');
  }

  /* ====================================================================== продукти, промоции и планове */
  const CATS = { variety: 'Сортове ябълки', 'mix-juice': 'Сок и други' };
  const todayKey = () => dayKey(new Date());
  const promoOn = p => +p.promo_percent > 0 && (!p.promo_until || p.promo_until >= todayKey());
  const priceNow = p => Math.round(p.price * (100 - (promoOn(p) ? +p.promo_percent : 0))) / 100;
  const sizesOf = p => (p.sale_type === 'kg' && Array.isArray(p.sizes) ? p.sizes : []).filter(s => s && s.name && +s.price > 0);
  const offNow = (p, v) => Math.round(v * (100 - (promoOn(p) ? +p.promo_percent : 0))) / 100;
  const priceLine = p => p.sale_type === 'kg'
    ? (sizesOf(p).length ? sizesOf(p).map(s => s.name + ' ' + money(offNow(p, +s.price))).join(' · ') : money(priceNow(p))) + ' / кг · ' + ((p.weights || []).join(', ') || '—') + ' кг'
    : money(priceNow(p)) + ' / ' + (p.unit_label || 'бр.');
  const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
  const val = id => { const el = $('#' + id); return el ? el.value.trim() : ''; };
  const checked = id => { const el = $('#' + id); return !!(el && el.checked); };
  const numOr = (v, d) => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : d; };

  function viewProducts() {
    const b = S.banner || { active: false, text: '', until: null };
    const promos = S.products.filter(promoOn).length;
    return `<div class="card">
        <div class="card__head"><h2>Промоционална лента</h2><small>показва се над продуктите в магазина</small></div>
        <div class="fields2">
          <label class="field">Текст на промоцията<input id="bnText" maxlength="160" value="${esc(b.text || '')}" placeholder="напр. −10% на всички сортове до неделя" /></label>
          <label class="field">Валидна до (по желание)<input id="bnUntil" type="date" value="${esc(b.until || '')}" /></label>
        </div>
        <div class="actions" style="margin-top:.9rem;align-items:center">
          <label class="check"><input type="checkbox" id="bnActive"${b.active ? ' checked' : ''} /> Показвай лентата на сайта</label>
          <button class="btn btn--primary btn--sm" data-bnsave>Запази лентата</button>
        </div>
      </div>
      <div class="card"><div class="card__head"><h2>Продукти</h2><div class="actions"><small>${num(S.products.length)} продукта · ${num(promos)} в промоция</small>
          <button class="btn btn--green btn--sm" data-pnew>+ Нов продукт</button></div></div>
        ${S.products.length ? `<div class="pgrid">${S.products.map(p => `<button class="pcard${inStock(p) ? '' : ' pcard--off'}" data-product="${esc(p.id)}">
            <span class="pcard__img"><img src="${esc(p.image_url || 'img/apples.jpg')}" alt="" loading="lazy" /></span>
            <span class="pcard__body"><b>${esc(p.name)}</b><span>${esc(priceLine(p))}</span>
              <span class="pcard__tags">${p.active ? '' : badge({ x: ['Скрит', 'off'] }, 'x')}${p.active && p.sold_out ? badge({ x: ['Изчерпан', 'warn'] }, 'x') : ''}${waitOf(p.id).length ? badge({ x: ['Чакат ' + num(waitOf(p.id).length), 'info'] }, 'x') : ''}${promoOn(p) ? badge({ x: ['Промоция −' + String(+p.promo_percent).replace('.', ',') + '%', 'new'] }, 'x') : ''}${p.featured ? badge({ x: ['Голяма карта', 'info'] }, 'x') : ''}</span></span>
          </button>`).join('')}</div>` : '<div class="empty">Още няма продукти. Натиснете „Нов продукт“.</div>'}
      </div>`;
  }
  const P_STATE = { on: 'В продажба', out: 'Изчерпан: вижда се, но не може да се поръча', off: 'Скрит: не се вижда в магазина' };
  const pState = p => !p.active ? 'off' : p.sold_out ? 'out' : 'on';
  function productDrawer(id) {
    const p = id ? S.products.find(x => x.id === id) : null;
    const d = p || { name: '', description: '', tag: '', color: '#c1272d', image_url: '', category: 'variety', sale_type: 'kg', price: 2, weights: [5, 10, 20], sizes: [],
      unit_label: 'бр.', unit_kg: 1, featured: false, badge: '', lead: '', note: '', bullets: [], promo_percent: null, promo_label: '', promo_until: null, active: true, sold_out: false,
      origin: 'България', quality_class: '', varieties: '', volume_l: null, storage: '', nutrition: [],
      sort: (S.products.reduce((m, x) => Math.max(m, +x.sort || 0), 0) + 10) };
    openDrawer(`<div class="drawer__head"><div><h2>${p ? esc(p.name) : 'Нов продукт'}</h2><span class="note">${p ? 'промените се виждат на сайта веднага след запазване' : 'попълнете и запазете'}</span></div><button class="drawer__close" data-close-drawer aria-label="Затвори">✕</button></div>
      <div class="upload"><img id="pImgPrev" src="${esc(d.image_url || 'img/apples.jpg')}" alt="" />
        <label class="btn btn--ghost btn--sm">Смени снимката<input type="file" id="pImg" accept="image/*" hidden /></label>
        <span class="note">Снимката се смалява автоматично преди качване.</span></div>
      <label class="field">Състояние в магазина<select id="pState">${Object.keys(P_STATE).map(k => `<option value="${k}"${pState(d) === k ? ' selected' : ''}>${P_STATE[k]}</option>`).join('')}</select></label>
      <p class="note" id="pStateNote" data-wait="${p ? esc(waitCount(waitOf(p.id))) : ''}" data-was="${p ? pState(d) : ''}"></p>
      <label class="field">Име<input id="pName" maxlength="120" value="${esc(d.name)}" /></label>
      <label class="field">Описание<textarea id="pDesc" maxlength="600">${esc(d.description || '')}</textarea></label>
      <div class="fields2">
        <label class="field">Етикет върху снимката<input id="pTag" maxlength="80" value="${esc(d.tag || '')}" placeholder="напр. Сладка · Хрупкава" /></label>
        <label class="field">Раздел в магазина<select id="pCat">${Object.keys(CATS).map(k => `<option value="${k}"${d.category === k ? ' selected' : ''}>${CATS[k]}</option>`).join('')}</select></label>
      </div>
      <div class="fields2">
        <label class="field">Продава се<select id="pSale"><option value="kg"${d.sale_type === 'kg' ? ' selected' : ''}>На килограм (с грамажи)</option><option value="unit"${d.sale_type === 'unit' ? ' selected' : ''}>На брой</option></select></label>
        <label class="field"><span id="pPriceLbl">Цена</span><input id="pPrice" inputmode="decimal" value="${esc(priceText(d.price))}" /></label>
      </div>
      <div data-sale="kg"><label class="field">Грамажи за избор (кг, разделени със запетая)<input id="pWeights" value="${esc((d.weights || []).join(', '))}" placeholder="5, 10, 20" /></label>
        <label class="field">Размери на плода — по един на ред: Име | калибър | цена за 1 кг<textarea id="pSizes" placeholder="Едър | 8,5+ см | 2&#10;Среден | 7,5–8,5 см | 1,80">${esc((d.sizes || []).map(z => (z.name || '') + ' | ' + (z.range || '') + ' | ' + (z.price == null ? '' : priceText(z.price))).join('\n'))}</textarea></label>
        <p class="note">Клиентът избира размера в обявата; първият ред е избран по подразбиране и неговата цена е основната. Оставете празно, ако продуктът е с една цена.</p></div>
      <div data-sale="unit" class="fields2">
        <label class="field">Мерна единица<input id="pUnit" maxlength="20" value="${esc(d.unit_label || 'бр.')}" placeholder="бр." /></label>
        <label class="field">Тегло на 1 бр. в кг (за доставката)<input id="pUnitKg" inputmode="decimal" value="${esc(String(d.unit_kg == null ? 1 : d.unit_kg).replace('.', ','))}" /></label>
      </div>
      <fieldset class="fieldset"><legend>Информация по закон (вижда се преди поръчката)</legend>
        <label class="field">Държава на произход<input id="pOrigin" maxlength="60" value="${esc(d.origin || '')}" placeholder="България" /></label>
        <div data-sale="kg" class="fields2">
          <label class="field">Клас на качество<input id="pClass" maxlength="30" value="${esc(d.quality_class || '')}" placeholder="Екстра, I или II" /></label>
          <label class="field">Сортове в микса (само за микс)<input id="pVarieties" maxlength="200" value="${esc(d.varieties || '')}" placeholder="Фуджи, Пинова, Флорина" /></label>
        </div>
        <div data-sale="unit">
          <label class="field">Нетно количество в литри (напр. 3 или 0,7)<input id="pVolume" inputmode="decimal" value="${d.volume_l ? esc(String(+d.volume_l).replace('.', ',')) : ''}" placeholder="3" /></label>
          <p class="note">От него сайтът сам изчислява и показва цената за литър.</p>
        </div>
        <label class="field">Условия на съхранение<textarea id="pStorage" maxlength="600">${esc(d.storage || '')}</textarea></label>
        <label class="field">Хранителна стойност на 100 мл / 100 г — по един на ред: Показател | стойност<textarea id="pNutrition" style="min-height:150px" placeholder="Енергийна стойност | 195 kJ / 46 kcal&#10;Мазнини | < 0,5 g">${esc((d.nutrition || []).map(n => (n.label || '') + ' | ' + (n.value || '')).join('\n'))}</textarea></label>
        <p class="note">Стойностите трябва да са същите като на етикета на опаковката.</p>
      </fieldset>
      <fieldset class="fieldset"><legend>Промоция</legend>
        <div class="fields2">
          <label class="field">Намаление в %<input id="pPromo" inputmode="decimal" value="${d.promo_percent ? esc(String(+d.promo_percent).replace('.', ',')) : ''}" placeholder="напр. 15" /></label>
          <label class="field">Валидна до (по желание)<input id="pPromoUntil" type="date" value="${esc(d.promo_until || '')}" /></label>
        </div>
        <label class="field">Надпис на значката (по желание)<input id="pPromoLabel" maxlength="40" value="${esc(d.promo_label || '')}" placeholder="ако е празно, излиза „−15%“" /></label>
        <p class="note" id="pPromoNote"></p>
      </fieldset>
      <fieldset class="fieldset"><legend>Голяма карта (като сока)</legend>
        <label class="check"><input type="checkbox" id="pFeat"${d.featured ? ' checked' : ''} /> Покажи продукта като голяма карта на цял ред</label>
        <div data-feat>
          <div class="fields2">
            <label class="field">Значка над името<input id="pBadge" maxlength="60" value="${esc(d.badge || '')}" placeholder="Премиум продукт" /></label>
            <label class="field">Стикер върху снимката<input id="pNote" maxlength="60" value="${esc(d.note || '')}" placeholder="без добавена захар!" /></label>
          </div>
          <label class="field">Въвеждащ текст<textarea id="pLead" maxlength="800">${esc(d.lead || '')}</textarea></label>
          <label class="field">Акценти — по един на ред: Заглавие | текст<textarea id="pBullets" style="min-height:120px">${esc((d.bullets || []).map(b => (b.title || '') + ' | ' + (b.text || '')).join('\n'))}</textarea></label>
        </div>
      </fieldset>
      <div class="fields2">
        <label class="field">Цвят на рамката<input id="pColor" type="color" value="${esc(/^#[0-9a-f]{6}$/i.test(d.color || '') ? d.color : '#c1272d')}" /></label>
        <label class="field">Подредба (по-малко = по-напред)<input id="pSort" inputmode="numeric" value="${esc(d.sort)}" /></label>
      </div>
      <p class="login__error" id="pError" role="alert" hidden></p>
      <div class="actions"><button class="btn btn--primary btn--sm" data-psave="${p ? esc(p.id) : ''}">Запази продукта</button>
        ${p ? `<button class="btn btn--danger btn--sm" data-pdel="${esc(p.id)}">Изтрий</button>` : ''}</div>`);
    syncProductForm();
  }
  /* редовете „Име | калибър | цена“ от полето за размери */
  function readSizes() {
    const out = { list: [], bad: '' };
    lines($('#pSizes') ? $('#pSizes').value : '').forEach(l => {
      const c = l.split('|').map(x => x.trim());
      const price = numOr(c.length > 2 ? c[2] : c[1], 0);
      if (!c[0] || !(price > 0) || price >= 10000) { if (!out.bad) out.bad = l; return; }
      out.list.push({ name: c[0].slice(0, 30), range: c.length > 2 ? c[1].slice(0, 30) : '', price: Math.round(price * 100) / 100 });
    });
    return out;
  }
  function syncProductForm() {
    if (!$('#pSale')) return;
    const sn = $('#pStateNote'), now = val('pState'), w = sn.dataset.wait;
    sn.textContent = now === 'out' ? 'Клиентите виждат „Изчерпан“ и могат да оставят имейл или телефон, за да ги уведомим.' + (w ? ' Вече чакат: ' + w + '.' : '')
      : now === 'on' && w && sn.dataset.was !== 'on' ? 'Чакат го: ' + w + '. След запазване на имейлите пишем автоматично след около 5 минути, а телефоните излизат в „Чакат наличност“, за да им се обадите.'
      : w ? 'Чакат го: ' + w + '.' : '';
    sn.hidden = !sn.textContent;
    const kg = $('#pSale').value === 'kg';
    $$('[data-sale]').forEach(el => { el.hidden = el.dataset.sale !== (kg ? 'kg' : 'unit'); });
    const sized = kg && readSizes().list.length > 0;   /* при размери цената идва от първия ред */
    $('#pPriceLbl').textContent = sized ? 'Цена за 1 кг (€) — от първия размер' : kg ? 'Цена за 1 кг (€)' : 'Цена за 1 бр. (€)';
    $('#pPrice').disabled = sized;
    if (sized) $('#pPrice').value = priceText(readSizes().list[0].price);
    $$('[data-feat]').forEach(el => { el.hidden = !checked('pFeat'); });
    const price = numOr(val('pPrice'), 0), pr = numOr(val('pPromo'), 0);
    $('#pPromoNote').textContent = pr > 0 ? 'Цена с намалението: ' + money(Math.round(price * (100 - pr)) / 100) + (kg ? ' / кг' : '') + ' вместо ' + money(price) : 'Без промоция.';
  }
  /* смалява снимката в браузъра (до 1400 px) преди качване */
  function shrinkImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        c.toBlob(b => b ? resolve(b) : reject(new Error('Снимката не можа да се обработи.')), 'image/jpeg', 0.86);
      };
      img.onerror = () => reject(new Error('Файлът не е снимка.'));
      img.src = URL.createObjectURL(file);
    });
  }
  function uploadPicked(inputId, prefix) {
    const f = $('#' + inputId) && $('#' + inputId).files[0];
    if (!f) return Promise.resolve(null);
    return shrinkImage(f).then(blob => D.upload('products', prefix + '-' + Date.now().toString(36) + '.jpg', blob));
  }
  function saveProduct(id) {
    const err = $('#pError'), show = m => { err.textContent = m; err.hidden = false; };
    err.hidden = true;
    const kg = val('pSale') === 'kg';
    const weights = val('pWeights').split(/[,;\s]+/).map(x => numOr(x, 0)).filter(x => x > 0);
    const promo = numOr(val('pPromo'), 0);
    const sz = kg ? readSizes() : { list: [], bad: '' };
    if (sz.bad) return show('Размерът „' + sz.bad + '“ не е разбран. Пишете го така: Среден | 7,5–8,5 см | 1,80');
    if (sz.list.length > 6) return show('Най-много 6 размера.');
    const row = {
      name: val('pName'), description: val('pDesc') || null, tag: val('pTag') || null, category: val('pCat'), sale_type: kg ? 'kg' : 'unit',
      price: sz.list.length ? sz.list[0].price : numOr(val('pPrice'), -1), weights: kg ? weights : [], sizes: sz.list, unit_label: val('pUnit') || 'бр.', unit_kg: numOr(val('pUnitKg'), 1),
      promo_percent: promo > 0 ? promo : null, promo_label: val('pPromoLabel') || null, promo_until: val('pPromoUntil') || null,
      featured: checked('pFeat'), badge: val('pBadge') || null, note: val('pNote') || null, lead: val('pLead') || null,
      bullets: lines($('#pBullets').value).map((l, i) => { const k = l.indexOf('|'); return { icon: ['drop', 'shield', 'box'][i % 3], title: (k < 0 ? l : l.slice(0, k)).trim(), text: k < 0 ? '' : l.slice(k + 1).trim() }; }),
      color: val('pColor') || '#c1272d', sort: Math.round(numOr(val('pSort'), 0)), active: val('pState') !== 'off', sold_out: val('pState') === 'out',
      origin: val('pOrigin') || null, quality_class: kg ? val('pClass') || null : null, varieties: kg ? val('pVarieties') || null : null,
      volume_l: !kg && numOr(val('pVolume'), 0) > 0 ? Math.round(numOr(val('pVolume'), 0) * 1000) / 1000 : null, storage: val('pStorage') || null,
      nutrition: lines($('#pNutrition').value).map(l => { const k = l.lastIndexOf('|'); return { label: (k < 0 ? l : l.slice(0, k)).trim().slice(0, 80), value: k < 0 ? '' : l.slice(k + 1).trim().slice(0, 40) }; })
        .filter(n => n.label && n.value).slice(0, 14)
    };
    if (row.volume_l != null && row.volume_l >= 1000) return show('Нетното количество е твърде голямо.');
    if (!row.name) return show('Въведете име на продукта.');
    if (row.price < 0) return show('Въведете цена.');
    if (kg && !weights.length) return show('Въведете поне един грамаж, напр. 5, 10, 20.');
    if (promo > 90) return show('Намалението може да е най-много 90%.');
    const btn = $('[data-psave]'); btn.disabled = true;
    guard(uploadPicked('pImg', 'product').then(url => {
      if (url) row.image_url = url;
      return id ? D.update('products', id, row) : D.adminInsert('products', row);
    }).then(() => D.select('products', { order: 'sort.asc' })))
      .then(rows => { S.products = rows; closeDrawer(); render(); const calls = waitCalls().filter(a => a.product_id === id).length; toast('Продуктът е запазен' + (calls ? '. За обаждане: ' + nPhones(calls) : '')); })
      .catch(e => { btn.disabled = false; if (!(e && e.auth)) show(e && e.message || 'Продуктът не беше запазен.'); });
  }

  function viewPlans() {
    return `<div class="card"><div class="card__head"><h2>Абонаментни планове</h2><div class="actions"><small>показват се в раздел „Абонамент“ на сайта</small>
        <button class="btn btn--green btn--sm" data-plnew>+ Нов план</button></div></div>
      ${S.plans.length ? `<div class="pgrid">${S.plans.map(p => `<button class="pcard${p.active ? '' : ' pcard--off'}" data-plan="${esc(p.id)}">
          <span class="pcard__img"><img src="${esc(p.image_url || 'img/apples.jpg')}" alt="" loading="lazy" /></span>
          <span class="pcard__body"><b>${esc(p.tier)} — ${esc(p.title)}</b><span>${money(p.price)} на месец · ${esc(String(p.kg).replace('.', ','))} кг</span>
            <span class="pcard__tags">${p.active ? '' : badge({ x: ['Скрит', 'off'] }, 'x')}${p.hot ? badge({ x: ['Откроен', 'warn'] }, 'x') : ''}${p.badge ? badge({ x: [p.badge, 'info'] }, 'x') : ''}</span></span>
        </button>`).join('')}</div>` : '<div class="empty">Още няма планове.</div>'}
      <p class="note" style="margin-top:1rem">Промяната на план не засяга вече записаните абонати — те остават с цената, на която са се записали.</p></div>`;
  }
  function planDrawer(id) {
    const p = id ? S.plans.find(x => x.id === id) : null;
    const d = p || { tier: '', title: '', kg: 10, price: 18, description: '', perks: [], save_note: '', badge: '', hot: false, image_url: '', active: true,
      sort: (S.plans.reduce((m, x) => Math.max(m, +x.sort || 0), 0) + 10) };
    openDrawer(`<div class="drawer__head"><div><h2>${p ? esc(p.tier) : 'Нов план'}</h2><span class="note">абонаментен план</span></div><button class="drawer__close" data-close-drawer aria-label="Затвори">✕</button></div>
      <div class="upload"><img id="plImgPrev" src="${esc(d.image_url || 'img/apples.jpg')}" alt="" />
        <label class="btn btn--ghost btn--sm">Смени снимката<input type="file" id="plImg" accept="image/*" hidden /></label></div>
      <div class="fields2">
        <label class="field">Име на плана<input id="plTier" maxlength="40" value="${esc(d.tier)}" placeholder="Семейно" /></label>
        <label class="field">Заглавие<input id="plTitle" maxlength="80" value="${esc(d.title)}" placeholder="20 кг / месец" /></label>
      </div>
      <div class="fields2">
        <label class="field">Килограми на месец<input id="plKg" inputmode="decimal" value="${esc(String(d.kg).replace('.', ','))}" /></label>
        <label class="field">Цена на месец (€)<input id="plPrice" inputmode="decimal" value="${esc(priceText(d.price))}" /></label>
      </div>
      <label class="field">Описание<textarea id="plDesc" maxlength="400">${esc(d.description || '')}</textarea></label>
      <label class="field">Предимства — по едно на ред<textarea id="plPerks" style="min-height:110px">${esc((d.perks || []).join('\n'))}</textarea></label>
      <label class="field">Ред под цената (по желание)<input id="plSave" maxlength="120" value="${esc(d.save_note || '')}" placeholder="Спестявате 6 € спрямо еднократна поръчка" /></label>
      <div class="fields2">
        <label class="field">Значка (по желание)<input id="plBadge" maxlength="40" value="${esc(d.badge || '')}" placeholder="Най-популярен" /></label>
        <label class="field">Подредба<input id="plSort" inputmode="numeric" value="${esc(d.sort)}" /></label>
      </div>
      <label class="check"><input type="checkbox" id="plHot"${d.hot ? ' checked' : ''} /> Открои плана (златна рамка)</label>
      <label class="check"><input type="checkbox" id="plActive"${d.active ? ' checked' : ''} /> Показвай плана на сайта</label>
      <p class="login__error" id="plError" role="alert" hidden></p>
      <div class="actions"><button class="btn btn--primary btn--sm" data-plsave="${p ? esc(p.id) : ''}">Запази плана</button>
        ${p ? `<button class="btn btn--danger btn--sm" data-pldel="${esc(p.id)}">Изтрий</button>` : ''}</div>`);
  }
  function savePlan(id) {
    const err = $('#plError'), show = m => { err.textContent = m; err.hidden = false; };
    err.hidden = true;
    const row = { tier: val('plTier'), title: val('plTitle'), kg: numOr(val('plKg'), 0), price: numOr(val('plPrice'), -1), description: val('plDesc') || null,
      perks: lines($('#plPerks').value), save_note: val('plSave') || null, badge: val('plBadge') || null, hot: checked('plHot'), active: checked('plActive'),
      sort: Math.round(numOr(val('plSort'), 0)) };
    if (!row.tier || !row.title) return show('Въведете име и заглавие на плана.');
    if (row.price < 0) return show('Въведете цена.');
    const btn = $('[data-plsave]'); btn.disabled = true;
    guard(uploadPicked('plImg', 'plan').then(url => {
      if (url) row.image_url = url;
      return id ? D.update('plans', id, row) : D.adminInsert('plans', row);
    }).then(() => D.select('plans', { order: 'sort.asc' })))
      .then(rows => { S.plans = rows; closeDrawer(); render(); toast('Планът е запазен'); })
      .catch(e => { btn.disabled = false; if (!(e && e.auth)) show(e && e.message || 'Планът не беше запазен.'); });
  }
  function saveBanner() {
    const value = { active: checked('bnActive'), text: val('bnText'), until: val('bnUntil') || null };
    if (value.active && !value.text) return toast('Напишете текст на промоцията');
    guard(D.adminUpsert('site_settings', { key: 'promo_banner', value: value }, 'key')).then(() => { S.banner = value; render(); toast('Лентата е запазена'); });
  }
  document.addEventListener('change', e => {
    if (e.target.id === 'pSale' || e.target.id === 'pFeat' || e.target.id === 'pState') syncProductForm();
    if (e.target.id === 'pImg' || e.target.id === 'plImg') {
      const f = e.target.files[0], prev = $(e.target.id === 'pImg' ? '#pImgPrev' : '#plImgPrev');
      if (f && prev) prev.src = URL.createObjectURL(f);
    }
  });
  document.addEventListener('input', e => { if (e.target.id === 'pPrice' || e.target.id === 'pPromo' || e.target.id === 'pSizes') syncProductForm(); });

  /* ====================================================================== чекмедже */
  const drawer = $('#drawer'), panel = $('#drawerPanel');
  function openDrawer(html) { S.drawerOrder = null; panel.innerHTML = html; drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); const c = $('.drawer__close', panel); if (c) c.focus(); }
  function closeDrawer() { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); S.drawerOrder = null; S.oe = null; }
  const contactBtns = (phone, email) => `<div class="actions">
      ${phone ? `<a class="btn btn--green btn--sm" href="tel:${esc(digits(phone))}">Обади се</a>
      <a class="btn btn--ghost btn--sm" href="viber://chat?number=${encodeURIComponent(intl(phone))}">Viber</a>
      <a class="btn btn--ghost btn--sm" href="https://wa.me/${esc(intl(phone).replace('+', ''))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      ${email ? `<a class="btn btn--ghost btn--sm" href="mailto:${esc(email)}">Имейл</a>` : ''}</div>`;

  /* в поръчката: коя поред е за клиента и кои са другите му поръчки */
  function custHistory(o) {
    const p = custPlace(o, custIndex());
    if (p.total < 2) return '<dt>Поръчки</dt><dd>Първа поръчка на клиента</dd>';
    return `<dt>Поръчки</dt><dd><b>${ordinal(p.n)} поръчка</b> от общо ${p.total} на този клиент
      <ul class="chist">${p.list.map((x, i) => x === o ? `<li class="is-cur"><span>${ordinal(i + 1)}</span> ${esc(x.code)} · ${esc(fmtShort(x.created_at))} · ${money(x.total)} <span class="note">(тази)</span></li>`
        : `<li><span>${ordinal(i + 1)}</span> <button class="linkbtn" data-order="${esc(x.id)}">${esc(x.code)}</button> · ${esc(fmtShort(x.created_at))} · ${money(x.total)} ${badge(ORDER_ST, x.status)}</li>`).join('')}</ul></dd>`;
  }
  /* в поръчката: какви отзиви е оставил клиентът */
  function orderRevs(o) {
    const idx = revIndex(), own = idx.byOrder[o.id] || [], other = otherRevOrders(o, idx).map(id => S.orders.find(x => x.id === id)).filter(Boolean);
    if (!own.length && !other.length) return '';
    return `<div class="field orevs">${own.length ? '★ Клиентът е оставил ' + revWord(own.length) : '☆ Клиентът е оставил отзив от друга своя поръчка'}
      ${own.length ? '<ul class="orev">' + own.map(r => `<li><span class="rev__stars" aria-label="${esc(r.rating)} от 5">${starsTxt(r.rating)}</span> <b>${esc(productName(r.product_id))}</b> ${badge(REV_ST, r.status)}<span class="note">${esc(fmtDT(r.created_at))}</span>${r.body ? `<small>„${esc(r.body.length > 160 ? r.body.slice(0, 160) + '…' : r.body)}“</small>` : ''}</li>`).join('') + '</ul>' : ''}
      ${other.length ? `<p class="note">${own.length ? 'Има отзив и от ' : 'От '}${other.map(x => `<button class="linkbtn" data-order="${esc(x.id)}">поръчка ${esc(x.code)}</button>`).join(', ')}</p>` : ''}
      ${own.length ? '<div class="actions"><button class="btn btn--ghost btn--sm" data-go="reviews" data-rvall>Към отзивите</button></div>' : ''}</div>`;
  }
  /* --- продуктите в поръчката: клиентът добавя (или маха) нещо по телефона ---
     Сумата и отстъпката се смятат окончателно в базата (um_order_items_edit); тук са само за преглед преди запис. */
  const numText = n => String(Math.round((+n || 0) * 100) / 100).replace('.', ',');
  const lineName = i => i.name + (i.meta ? ' (' + String(i.meta).split(' · ')[0] + ')' : '') + ' × ' + i.qty;
  const itemsSum = list => Math.round((list || []).reduce((a, i) => a + (+i.price || 0) * (+i.qty || 0), 0) * 100) / 100;
  /* теглото на един брой: килограмите от описанието, иначе от продукта (сок, оцет) */
  const lineKg = i => { const kg = itemKg(i); if (kg) return kg; const p = S.products.find(x => String(i.id || '').indexOf('p-' + x.id) === 0) || S.products.find(x => x.name === i.name); return p ? +p.unit_kg || 0 : 0; };
  const packKg = list => Math.max(1, Math.round(list.reduce((a, i) => a + lineKg(i) * (+i.qty || 0), 0) * 10) / 10);     /* както го смята сайтът */
  function editSums(o, list) {
    const sub = itemsSum(list), disc = o.discount_percent ? Math.round(sub * o.discount_percent) / 100 : 0, was = o.items || [];
    const kg = o.weight_kg == null ? packKg(list) : Math.max(0.1, Math.round((packKg(list) + (+o.weight_kg) - packKg(was)) * 100) / 100);
    return { sub: sub, disc: disc, total: Math.round((sub - disc) * 100) / 100, kg: kg };
  }
  /* продукт от каталога → редове за поръчката, със същите имена, описания и цени като в магазина */
  function catalogLines(p) {
    const promo = promoOn(p) ? ' (−' + numText(p.promo_percent) + '%)' : '';
    if (p.sale_type !== 'kg') { const u = priceNow(p); return [{ id: 'p-' + p.id, name: p.name, meta: priceText(u) + ' € / ' + (p.unit_label || 'бр.') + promo, qty: 1, price: u }]; }
    const packs = (Array.isArray(p.weights) ? p.weights : []).map(Number).filter(x => x > 0), sizes = sizesOf(p), out = [];
    (packs.length ? packs : [1]).forEach(kg => (sizes.length ? sizes : [null]).forEach((z, si) => {
      const u = z ? offNow(p, +z.price) : priceNow(p);
      out.push({ id: 'p-' + p.id + '-' + kg + (z ? '-s' + si : ''), name: p.category === 'variety' ? 'Ябълки ' + p.name : p.name,
        meta: numText(kg) + ' кг' + (z ? ', ' + z.name + (z.range ? ' (' + z.range + ')' : '') : '') + ' · ' + priceText(u) + ' €/кг' + promo, qty: 1, price: Math.round(kg * u * 100) / 100 });
    }));
    return out;
  }
  const oeDirty = () => !!S.oe && JSON.stringify(S.oe.items) !== S.oe.was;
  const oeLeave = () => !oeDirty() || confirm('Промените в продуктите не са запазени. Да изляза ли без да ги запазя?');

  function itemsBox(o) {
    if (S.oe && S.oe.id === o.id) return itemsEdit(o);
    return `<ul class="items">${(o.items || []).map(i => `<li><span>${esc(i.name)}<small>${esc(i.meta || '')} × ${esc(i.qty)}</small></span><b>${money((+i.price || 0) * (+i.qty || 1))}</b></li>`).join('')}
        ${o.discount_code ? `<li><span>Стоки</span><b>${money(o.subtotal)}</b></li>
        <li class="disc"><span>Отстъпка −${esc(o.discount_percent)}%<small>код <button class="linkbtn mono" data-go="codes">${esc(o.discount_code)}</button></small></span><b>−${money(o.discount_amount)}</b></li>
        <li><span>Стоки след отстъпката</span><b>${money(o.total)}</b></li>` : `<li><span>Стоки</span><b>${money(o.total)}</b></li>`}
        ${o.delivery_price ? `<li><span>Доставка</span><b>${money(o.delivery_price)}</b></li>` : ''}
        <li><span>Общо</span><b class="sum">${money((+o.total || 0) + (+o.delivery_price || 0))}</b></li></ul>
      ${o.edited_at ? `<p class="note">Продуктите са променени от вас на ${esc(fmtDT(o.edited_at))}. Клиентът първоначално поръча: ${esc((o.items_before || []).map(lineName).join(', '))} за ${money(itemsSum(o.items_before))}.</p>` : ''}
      ${o.status !== 'cancelled' ? `<div class="actions"><button class="btn btn--green btn--sm" data-oedit="${esc(o.id)}">+ Добави или промени продукт</button></div>` : ''}`;
  }
  function itemsEdit(o) {
    const E = S.oe, t = editSums(o, E.items), dirty = oeDirty(), had = JSON.parse(E.was).map(i => i.id + '|' + i.price);
    const units = S.products.filter(p => p.active && p.sale_type !== 'kg'), kilos = S.products.filter(p => p.active && p.sale_type === 'kg');
    E.cat = {};
    const reg = l => { E.cat[l.id] = l; return l; };
    const ship = shipsOf(o.id).find(liveShip), off = ship && !ship.manual && Math.abs((+ship.cod_amount || 0) - t.total) > 0.009;
    const dis = E.busy ? ' disabled' : '';
    return `<div class="oedit" role="group" aria-label="Промяна на продуктите">
      <ul class="items">${E.items.map((i, n) => `<li${had.indexOf(i.id + '|' + i.price) < 0 ? ' class="is-new"' : ''}><span>${esc(i.name)}<small>${esc(i.meta || '')}</small></span>
          <span class="oedit__ctl"><span class="stepper"><button data-oq="${n}|-1" aria-label="По-малко: ${esc(i.name)}"${i.qty <= 1 || E.busy ? ' disabled' : ''}>−</button><b>${esc(i.qty)}</b><button data-oq="${n}|1" aria-label="Повече: ${esc(i.name)}"${dis}>+</button></span>
          <b class="oedit__sum">${money((+i.price || 0) * i.qty)}</b><button class="oedit__del" data-orm="${n}" aria-label="Махни: ${esc(i.name)}"${dis}>✕</button></span></li>`).join('') || '<li><span class="note">Няма продукти — добавете поне един.</span></li>'}</ul>
      <div class="field">Добави към поръчката
        ${units.length ? `<div class="actions">${units.map(p => reg(catalogLines(p)[0])).map(l => `<button class="btn btn--ghost btn--sm" data-oadd="${esc(l.id)}"${dis}>+ ${esc(l.name)}${units.find(p => 'p-' + p.id === l.id && p.sold_out) ? ' (изчерпан)' : ''} · ${money(l.price)}</button>`).join('')}</div>` : ''}
        ${kilos.length ? `<div class="oedit__pick"><select id="oePick" aria-label="Ябълки за добавяне"${dis}><option value="">Ябълки: изберете сорт и количество</option>${kilos.map(p => `<optgroup label="${esc(p.name + (p.sold_out ? ' (изчерпан)' : ''))}">${catalogLines(p).map(reg).map(l =>
          `<option value="${esc(l.id)}">${esc(p.name)}, ${esc(l.meta.split(' · ')[0])} — ${money(l.price)}</option>`).join('')}</optgroup>`).join('')}</select><button class="btn btn--ghost btn--sm" data-oadd=""${dis}>Добави</button></div>` : ''}</div>
      <ul class="items" role="status">${t.disc ? `<li><span>Стоки</span><b>${money(t.sub)}</b></li><li class="disc"><span>Отстъпка −${esc(o.discount_percent)}%<small>кодът ${esc(o.discount_code || '')} важи за цялата поръчка</small></span><b>−${money(t.disc)}</b></li>` : ''}
        <li><span>Тегло${dirty && o.weight_kg != null && +o.weight_kg !== t.kg ? `<small>беше ${numText(o.weight_kg)} кг</small>` : ''}</span><b>${numText(t.kg)} кг</b></li>
        <li><span>${t.disc ? 'Стоки след отстъпката' : 'Стоки'}${dirty && +o.total !== t.total ? `<small>беше ${money(o.total)}</small>` : ''}</span><b class="sum">${money(t.total)}</b></li></ul>
      ${off && dirty ? `<p class="demo-note">Има товарителница № ${esc(ship.number)} с наложен платеж ${money(ship.cod_amount)}. Тя няма да се промени сама.</p>` : ''}
      <div class="actions"><button class="btn btn--primary btn--sm" data-osave="${esc(o.id)}"${!dirty || !E.items.length || E.busy ? ' disabled' : ''}>${E.busy ? 'Запазване…' : 'Запази промените'}</button>
        <button class="btn btn--ghost btn--sm" data-ocancel${dis}>Откажи</button></div></div>`;
  }
  function paintItems(focus) {
    const o = S.oe && S.orders.find(x => x.id === S.oe.id) || S.orders.find(x => x.id === S.drawerOrder), box = $('#oItems'); if (!o || !box) return;
    const pick = $('#oePick'), keep = pick ? pick.value : '';
    box.innerHTML = itemsBox(o);
    if (keep && $('#oePick')) $('#oePick').value = keep;
    const el = focus && $(focus, box); if (el) (el.disabled ? $('[data-osave]', box) || el : el).focus({ preventScroll: true });
  }
  function editItems(id) {
    const o = S.orders.find(x => x.id === id); if (!o) return;
    S.oe = { id: id, items: JSON.parse(JSON.stringify(o.items || [])), was: JSON.stringify(o.items || []), busy: false };
    paintItems('[data-oadd]');
  }
  function addItem(id) {
    const E = S.oe, pick = $('#oePick'); if (!E) return;
    const l = E.cat[id || (pick && pick.value) || '']; if (!l) return toast('Изберете сорт и количество');
    const same = E.items.find(i => i.id === l.id && +i.price === l.price);
    if (same) same.qty = +same.qty + 1; else E.items.push(Object.assign({}, l));
    if (!id && pick) pick.value = '';
    paintItems(id ? '[data-oadd="' + id + '"]' : '#oePick');
  }
  function saveItems(id) {
    const E = S.oe, o = S.orders.find(x => x.id === id); if (!E || !o || E.busy || !E.items.length) return;
    const t = editSums(o, E.items), one = () => D.select('orders', { filters: [['id', 'eq', id]] }).then(r => { if (!r[0]) throw new Error('поръчката вече не съществува.'); return r[0]; });
    const patch = { items: E.items, subtotal: t.sub, discount_amount: o.discount_percent ? t.disc : null, total: t.total, weight_kg: t.kg };
    if (D.mode === 'demo') Object.assign(patch, { items_before: o.items_before || o.items, edited_at: new Date().toISOString() });     /* в базата ги попълва тригерът */
    const show = (fresh, msg) => {
      patchLocal(S.orders, id, fresh); S.oe = null;
      if (S.lb && S.lb.orderId === id) { lbRead(); Object.assign(S.lb, { cod: +fresh.total || 0, weight: fresh.weight_kg || 1, quote: null, err: '' }); lbPaint(); }     /* новата товарителница тръгва с новата сума и тегло */
      const w = window.scrollY, y = panel.scrollTop, open = S.drawerOrder === id; renderQuiet(); window.scrollTo(0, w);
      if (open) { orderDrawer(id); panel.scrollTop = y; }
      toast(msg);
    };
    E.busy = true; paintItems();
    guard(one().then(now => {
      if (JSON.stringify(now.items || []) !== E.was) return show(now, 'Поръчката е сменена от друго устройство — ето я, пробвайте пак');
      return D.update('orders', id, patch).then(one).then(fresh => show(fresh, 'Запазено: ' + money(fresh.total) + ', ' + numText(fresh.weight_kg) + ' кг'));
    })).catch(() => { if (S.oe === E) { E.busy = false; paintItems(); } });
  }

  function orderDrawer(id) {
    const o = S.orders.find(x => x.id === id); if (!o) return;
    if (!S.lb || S.lb.orderId !== o.id) lbInit(o); else lbRead();
    if (S.oe && S.oe.id !== o.id) S.oe = null;
    openDrawer(`<div class="drawer__head"><div><h2>Поръчка ${esc(o.code)}</h2><span class="note">${esc(fmtDT(o.created_at))}</span></div><button class="drawer__close" data-close-drawer aria-label="Затвори">✕</button></div>
      <div>${badge(ORDER_ST, o.status)}</div>
      ${isGiftOrder(o) ? `<div class="field shipdate">🎁 Дата за изпращане, уговорена с клиента ${o.ship_date ? giftShipBadge(o) : ''}
        <div class="actions"><input type="date" id="oShip" value="${esc(o.ship_date ? String(o.ship_date).slice(0, 10) : '')}" aria-label="Дата за изпращане" />
          <button class="btn btn--primary btn--sm" data-oship="${esc(o.id)}">Запази датата</button>
          ${o.ship_date ? `<button class="btn btn--ghost btn--sm" data-oship="${esc(o.id)}" data-clear="1">Махни</button>` : ''}</div>
        <p class="note">Напомняне идва в панела и като известие на телефона — предния ден и в деня на изпращане, докато поръчката не стане „Изпратена“.</p></div>` : ''}
      <dl class="kv"><dt>Клиент</dt><dd>${esc(o.customer_name)}</dd>${custHistory(o)}<dt>Телефон</dt><dd>${esc(o.phone)}</dd>${o.email ? `<dt>Имейл</dt><dd>${esc(o.email)}</dd>` : ''}
        <dt>Получаване</dt><dd>${deliveryHtml(o)}</dd>
        ${o.delivery === 'office' ? `<dt>Офис</dt><dd>${esc(o.office_name || '—')}${o.office_code ? ' <span class="note">(код ' + esc(o.office_code) + ')</span>' : ''}</dd>` : ''}
        ${o.delivery === 'address' ? `<dt>Адрес</dt><dd>${esc([o.city, o.address].filter(Boolean).join(', ') || '—')}</dd>` : ''}
        ${o.weight_kg ? `<dt>Тегло</dt><dd>${esc(String(o.weight_kg).replace('.', ','))} кг</dd>` : ''}
        <dt>Доставка</dt><dd>${esc(shipText(o))}</dd>${o.note ? `<dt>Бележка</dt><dd>${esc(o.note)}</dd>` : ''}
        <dt>Пратено</dt><dd id="oSent">${sentText(o)}</dd></dl>
      ${contactBtns(o.phone, o.email)}
      <div class="oitems" id="oItems">${itemsBox(o)}</div>
      <section class="ships" id="shipSec">${shipSection(o)}</section>
      ${orderRevs(o)}
      ${o.status !== 'cancelled' ? `<div class="field">Отзив от клиента<div class="actions"><button class="btn btn--ghost btn--sm" data-rvlink="${esc(o.id)}">Линк за отзив</button></div></div><div id="rvLinks"></div>` : ''}
      <div class="field">Смени статуса<div class="actions">${Object.keys(ORDER_ST).map(k => `<button class="btn ${o.status === k ? 'btn--green' : 'btn--ghost'} btn--sm" data-ostatus="${k}" data-id="${esc(o.id)}">${esc(ORDER_ST[k][0])}</button>`).join('')}</div></div>
      <label class="field">Вътрешна бележка (вижда я само собственикът)<textarea id="oNote" maxlength="2000">${esc(o.admin_note || '')}</textarea></label>
      <div class="actions"><button class="btn btn--primary btn--sm" data-onote="${esc(o.id)}">Запази бележката</button>
        <button class="btn btn--danger btn--sm" data-odel="${esc(o.id)}">Изтрий поръчката</button></div>`);
    S.drawerOrder = o.id;                 /* след openDrawer — той го нулира за другите чекмеджета */
    afterShipPaint(o);
  }
  function subDrawer(id) {
    const s = S.subs.find(x => x.id === id); if (!s) return;
    const nd = nextDue(s);
    const days = Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}"${+s.delivery_day === i + 1 ? ' selected' : ''}>${i + 1}-о число</option>`).join('');
    openDrawer(`<div class="drawer__head"><div><h2>${esc(s.customer_name)}</h2><span class="note">заявка от ${esc(fmtDT(s.created_at))}</span></div><button class="drawer__close" data-close-drawer aria-label="Затвори">✕</button></div>
      <div>${badge(SUB_ST, s.status)}</div>
      <dl class="kv"><dt>План</dt><dd>${esc(s.plan)}</dd><dt>Цена</dt><dd>${money(s.price)} на месец</dd><dt>Телефон</dt><dd>${esc(s.phone)}</dd>${s.email ? `<dt>Имейл</dt><dd>${esc(s.email)}</dd>` : ''}
        ${s.variety ? `<dt>Сорт</dt><dd>${esc(s.variety)}</dd>` : ''}<dt>Адрес</dt><dd>${esc(s.address || '—')}</dd>${s.note ? `<dt>Бележка от клиента</dt><dd>${esc(s.note)}</dd>` : ''}${s.start_pref ? `<dt>Желано начало</dt><dd>${esc(s.start_pref)}</dd>` : ''}
        <dt>Следваща доставка</dt><dd>${nd ? esc(fmtDay(nd)) : 'няма (не е активен или няма зададен ден)'}</dd></dl>
      ${contactBtns(s.phone, s.email)}
      <div class="field">Статус<div class="actions">${Object.keys(SUB_ST).map(k => `<button class="btn ${s.status === k ? 'btn--green' : 'btn--ghost'} btn--sm" data-sstatus="${k}" data-id="${esc(s.id)}">${esc(SUB_ST[k][0])}</button>`).join('')}</div></div>
      <div class="fields2">
        <label class="field">Ден за доставка всеки месец<select id="sDay"><option value="">— изберете —</option>${days}</select></label>
        <label class="field">Първа доставка<input type="date" id="sStart" value="${esc(s.started_on || '')}" /></label>
      </div>
      <label class="field">Вътрешна бележка<textarea id="sNote" maxlength="2000">${esc(s.admin_note || '')}</textarea></label>
      <p class="note">За да излезе в календара с напомняне, абонаментът трябва да е „Активен" и да има зададен ден за доставка.</p>
      <div class="actions"><button class="btn btn--primary btn--sm" data-ssave="${esc(s.id)}">Запази</button>
        <button class="btn btn--danger btn--sm" data-sdel="${esc(s.id)}">Изтрий</button></div>`);
  }

  /* ====================================================================== пратки и товарителници (Еконт, Спиди, Pigeon Express) */
  /* Всичко минава през функцията supabase/functions/courier: тя държи акаунтите и говори с куриерите. */
  const SHIPPERS = { econt: 'Еконт', speedy: 'Спиди', pigeon: 'Pigeon Express' };
  const LOGOS = { econt: ['img/couriers/econt.svg', 86, 18], speedy: ['img/couriers/speedy.png', 54, 24], pigeon: ['img/couriers/pigeon.svg', 70, 24] };
  const logo = c => LOGOS[c] ? `<img class="lg-${c}" src="${LOGOS[c][0]}" alt="${esc(COURIER[c] || c)}" width="${LOGOS[c][1]}" height="${LOGOS[c][2]}" />` : esc(COURIER[c] || c);
  const trackUrl = s => s.courier === 'econt' ? 'https://www.econt.com/services/track-shipment/' + encodeURIComponent(s.number)
    : s.courier === 'speedy' ? 'https://www.speedy.bg/bg/track-shipment?shipmentNumber=' + encodeURIComponent(s.number) : 'https://track.pigeonexpress.com/?tracking_number=' + encodeURIComponent(s.number);
  const call = (action, payload) => D.callFunction('courier', '', Object.assign({ action: action }, payload || {}));
  const normCity = s => String(s || '').trim().toLowerCase().replace(/^(гр\.|с\.|град|село)\s*/, '');
  const cur = (n, c) => c && c !== 'EUR' ? (Math.round((+n || 0) * 100) / 100).toLocaleString('bg-BG') + ' ' + c : money(n);
  const fmtDate = iso => new Date(iso).toLocaleDateString('bg-BG', { weekday: 'short', day: 'numeric', month: 'long' });
  const shipsOf = id => S.shipments.filter(s => s.order_id === id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const liveShip = s => !s.cancelled_at;
  /* цвят и текст на статуса */
  function shipState(s) {
    if (s.cancelled_at) return ['Анулирана', 'off'];
    if (s.delivered_at) return [s.status || 'Доставена', 'ok'];
    if (s.final) return [s.status || 'Приключила', 'new'];               /* върната, унищожена… */
    if (s.manual) return [s.status || 'Въведена ръчно', 'info'];
    return [s.status || 'Създадена', /подготвена|създадена|очаква/i.test(s.status || 'създадена') ? 'warn' : 'info'];
  }
  const shipBadge = s => badge({ x: shipState(s) }, 'x');
  function shipMini(o) {
    const s = shipsOf(o.id).find(liveShip);
    return s ? `<small class="shipmini dlv">${logo(s.courier)}${esc(shipState(s)[0])}${s.env === 'demo' ? ' (тест)' : ''}</small>` : '';
  }

  /* --- настройките на куриерите (без паролите — те не излизат от сървъра) --- */
  let cfgP = null;
  function ensureCfg(force) {
    if (D.mode !== 'supabase') return Promise.resolve(null);
    if (!cfgP || force) cfgP = call('settings').then(r => { S.courierCfg = r; return r; }).catch(err => { cfgP = null; throw err; });
    return cfgP;
  }

  /* --- офиси за избор (публичните списъци, същите като във формата за поръчка) --- */
  const OFFICES = {};
  function officesFor(courier) {
    if (!OFFICES[courier]) {
      OFFICES[courier] = (courier === 'econt'
        ? fetch('https://ee.econt.com/services/Nomenclatures/NomenclaturesService.getOffices.json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ countryCode: 'BGR' }) })
            .then(r => { if (!r.ok) throw new Error('econt ' + r.status); return r.json(); })
            .then(d => (d.offices || []).filter(o => !o.isMPS && o.address && o.address.city && o.address.city.name)
              .map(o => ({ code: String(o.code), name: o.name, aps: !!o.isAPS, city: o.address.city.name, addr: String(o.address.fullAddress || '').trim() })))
        : D.publicSelect('courier_offices', { columns: 'code,name,city,address,kind', filters: [['courier', 'eq', courier]], order: 'code.asc', all: true })
            .then(rows => rows.map(r => ({ code: String(r.code), name: r.name, aps: r.kind === 'automat', city: r.city, addr: String(r.address || '') }))))
        .catch(err => { delete OFFICES[courier]; throw err; });
    }
    return OFFICES[courier];
  }
  const officeText = o => (o.aps ? 'Автомат: ' : '') + o.name + (o.addr ? ' — ' + o.addr : '') + ' (№ ' + o.code + ')';
  function officeFields(px, city, code, label) {
    return `<div class="fields2">
        <label class="field">${esc(label || 'Населено място')}<input id="${px}City" list="${px}Cities" value="${esc(city || '')}" autocomplete="off" placeholder="започнете да пишете" /><datalist id="${px}Cities"></datalist></label>
        <label class="field">Офис или автомат<select id="${px}Office" data-code="${esc(code || '')}"><option value="">Зареждане на офисите…</option></select></label>
      </div>`;
  }
  function fillOffices(px, courier) {
    const sel = $('#' + px + 'Office'); if (!sel) return;
    officesFor(courier).then(list => {
      const sel2 = $('#' + px + 'Office'), cityEl = $('#' + px + 'City'); if (!sel2 || !cityEl) return;
      const dl = $('#' + px + 'Cities');
      if (dl && dl.dataset.for !== courier) {
        dl.dataset.for = courier;
        dl.innerHTML = Array.from(new Set(list.map(o => o.city))).sort((a, b) => a.localeCompare(b, 'bg')).map(c => `<option value="${esc(c)}"></option>`).join('');
      }
      const key = normCity(cityEl.value), want = sel2.dataset.code;
      const hits = key ? list.filter(o => normCity(o.city) === key).sort((a, b) => (a.aps - b.aps) || a.name.localeCompare(b.name, 'bg')) : [];
      const keep = want && list.find(o => o.code === want);
      const opts = (keep && hits.indexOf(keep) < 0 ? [keep] : []).concat(hits);
      sel2.innerHTML = opts.length
        ? `<option value="">— изберете (${opts.length}) —</option>` + opts.map(o => `<option value="${esc(o.code)}"${o.code === want ? ' selected' : ''}>${esc(officeText(o))}</option>`).join('')
        : `<option value="">${key ? 'Няма офис на ' + esc(COURIER[courier]) + ' в това населено място' : 'Първо изберете населено място'}</option>`;
      if (!want && hits.length === 1) { sel2.value = hits[0].code; sel2.dataset.code = hits[0].code; }
    }).catch(() => { const s2 = $('#' + px + 'Office'); if (s2) s2.innerHTML = '<option value="">Списъкът с офиси не се зареди</option>'; });
  }
  const pickedOfficeName = px => { const sel = $('#' + px + 'Office'); return sel && sel.value ? sel.options[sel.selectedIndex].text : ''; };

  /* --- формата за нова товарителница в поръчката --- */
  function lbInit(o) {
    const c = SHIPPERS[o.courier] ? o.courier : 'econt', st = S.courierCfg && S.courierCfg.settings;
    S.lb = { orderId: o.id, courier: c, to: o.delivery === 'address' ? 'address' : 'office',
      city: o.city || '', office: SHIPPERS[o.courier] && o.delivery === 'office' ? (o.office_code || '') : '', postCode: '', address: o.address || '',
      name: o.customer_name || '', phone: o.phone || '', weight: o.weight_kg || 1, packs: 1, cod: +o.total || 0,
      contents: st ? st.contents : 'Ябълки', pay: st ? !!st.payAfterAccept : false, box: null, quote: null, err: '', busy: false };
  }
  function lbRead() {
    const L = S.lb; if (!L || !$('#lbName')) return L;
    const v = id => { const el = $('#' + id); return el ? el.value.trim() : null; };
    if (v('lbCity') != null) L.city = v('lbCity');
    if ($('#lbOffice')) L.office = $('#lbOffice').dataset.code || '';     /* и докато списъкът още се зарежда */
    if (v('lbPost') != null) L.postCode = v('lbPost');
    if (v('lbAddr') != null) L.address = v('lbAddr');
    L.name = v('lbName'); L.phone = v('lbPhone'); L.contents = v('lbContents');
    L.weight = numOr(v('lbWeight'), 0); L.packs = Math.round(numOr(v('lbPacks'), 1)); L.cod = numOr(v('lbCod'), 0);
    L.pay = checked('lbPay');
    if ($('#lbLen')) L.box = { length: Math.round(numOr(v('lbLen'), 0)), width: Math.round(numOr(v('lbWid'), 0)), height: Math.round(numOr(v('lbHei'), 0)) };
    return L;
  }
  function lbForm() {
    const L = S.lb, o = S.orders.find(x => x.id === L.orderId) || {};
    return { courier: L.courier, to: L.to, office: L.to === 'office' ? L.office : '', officeName: L.to === 'office' ? pickedOfficeName('lb') : '',
      city: L.city, postCode: L.postCode, address: L.to === 'address' ? L.address : '', name: L.name, phone: L.phone,
      weight: L.weight, packs: L.packs, cod: L.cod, contents: L.contents, payAfterAccept: L.pay, note: o.note || '',
      length: L.box ? L.box.length : undefined, width: L.box ? L.box.width : undefined, height: L.box ? L.box.height : undefined };
  }
  /* Pigeon иска размерите на пакета: взимат се от настройките, докато не се сменят за тази пратка */
  function lbBox() {
    const L = S.lb, g = S.courierCfg && S.courierCfg.settings.pigeon || {};
    return { length: L.box && L.box.length || g.length || 40, width: L.box && L.box.width || g.width || 30, height: L.box && L.box.height || g.height || 25 };
  }
  function quoteHtml(q) {
    return `<ul class="items">${(q.lines || []).map(l => `<li><span>${esc(l.text)}</span><b>${cur(l.price, q.currency)}</b></li>`).join('')}
      <li><span>Доставка<small>плаща получателят при получаване</small></span><b class="sum">${cur(q.price, q.currency)}</b></li></ul>
      ${q.expected ? `<p class="note">Очаквана доставка: ${esc(fmtDate(q.expected))}</p>` : ''}`;
  }
  function lbHtml() {
    const L = S.lb, cfg = S.courierCfg, o = S.orders.find(x => x.id === L.orderId) || {};
    const demo = L.courier === 'econt' && cfg && cfg.settings.econt.demo;
    const noAcc = cfg && !demo && !(cfg.accounts[L.courier] || {}).set;
    const noSender = cfg && !(cfg.settings.sender.name && cfg.settings.sender.phone);
    const seg = (name, val, items) => `<div class="seg" role="radiogroup">${items.map(it => `<label><input type="radio" name="${name}" value="${it[0]}"${val === it[0] ? ' checked' : ''} /><span>${it[1]}</span></label>`).join('')}</div>`;
    const bx = L.courier === 'pigeon' ? lbBox() : null;
    return `${seg('lbCourier', L.courier, Object.keys(SHIPPERS).map(k => [k, logo(k)]))}
      ${seg('lbTo', L.to, [['office', 'До офис / автомат'], ['address', 'До адрес']])}
      ${L.to === 'office' ? officeFields('lb', L.city, L.office)
        : `<div class="fields2"><label class="field">Населено място<input id="lbCity" value="${esc(L.city)}" maxlength="120" /></label>
             <label class="field">Пощенски код (по желание)<input id="lbPost" value="${esc(L.postCode)}" inputmode="numeric" maxlength="10" /></label></div>
           <label class="field">Адрес<textarea id="lbAddr" maxlength="300">${esc(L.address)}</textarea></label>`}
      <div class="fields2"><label class="field">Получател<input id="lbName" value="${esc(L.name)}" maxlength="120" /></label>
        <label class="field">Телефон<input id="lbPhone" value="${esc(L.phone)}" inputmode="tel" maxlength="30" /></label></div>
      <div class="fields3"><label class="field">Тегло, кг<input id="lbWeight" value="${esc(String(L.weight).replace('.', ','))}" inputmode="decimal" /></label>
        <label class="field">Пакети<input id="lbPacks" value="${esc(L.packs)}" inputmode="numeric" /></label>
        <label class="field">Наложен платеж, €<input id="lbCod" value="${esc(String(L.cod).replace('.', ','))}" inputmode="decimal" /></label></div>
      ${bx ? `<div class="fields3"><label class="field">Дължина, см<input id="lbLen" value="${esc(bx.length)}" inputmode="numeric" /></label>
        <label class="field">Ширина, см<input id="lbWid" value="${esc(bx.width)}" inputmode="numeric" /></label>
        <label class="field">Височина, см<input id="lbHei" value="${esc(bx.height)}" inputmode="numeric" /></label></div>
        <p class="note">Размерите са на един пакет. При автомат пратката трябва да се събира в клетка — ако Pigeon откаже, пробвайте с офис.</p>` : ''}
      <label class="field">Съдържание<input id="lbContents" value="${esc(L.contents)}" maxlength="100" /></label>
      <label class="check"><input type="checkbox" id="lbPay"${L.pay ? ' checked' : ''} /> Преглед преди плащане</label>
      ${L.courier === 'econt' && cfg && !demo ? `<p class="note">Наложеният платеж се изплаща: ${cfg.settings.econt.payout
        ? '<b>' + esc(cfg.settings.econt.payoutName || 'по споразумение № ' + cfg.settings.econt.payout) + '</b>'
        : 'както е по подразбиране в Еконт (без споразумение). За превод по банка изберете споразумение в <button class="linkbtn" data-scfg>Настройки на куриерите</button>.'}</p>` : ''}
      ${demo ? '<p class="demo-note">Еконт е в <b>тестов режим</b> — товарителницата ще е пробна, не истинска. Сменя се в <button class="linkbtn" data-scfg>Настройки на куриерите</button>.</p>' : ''}
      ${noAcc ? `<p class="demo-note">Няма въведен акаунт за ${esc(COURIER[L.courier])}. Въведете го в <button class="linkbtn" data-scfg>Настройки на куриерите</button>.</p>` : ''}
      ${noSender ? '<p class="demo-note">Липсват име и телефон на подателя — попълнете ги в <button class="linkbtn" data-scfg>Настройки на куриерите</button>.</p>' : ''}
      ${L.quote ? quoteHtml(L.quote) : ''}
      <p class="login__error" role="alert"${L.err ? '' : ' hidden'}>${esc(L.err)}</p>
      <div class="actions"><button class="btn btn--ghost btn--sm" data-lb="quote"${L.busy ? ' disabled' : ''}>Изчисли цена</button>
        <button class="btn btn--green btn--sm" data-lb="create"${L.busy ? ' disabled' : ''}>${L.busy === 'create' ? 'Създаване…' : 'Създай товарителница'}</button></div>
      <details class="lbmanual"><summary>Имам номер на товарителница от другаде</summary>
        <div class="fields2"><label class="field">Куриер<select id="mnCourier">${Object.keys(COURIER).map(k => `<option value="${k}"${(o.courier || 'econt') === k ? ' selected' : ''}>${esc(COURIER[k])}</option>`).join('')}</select></label>
          <label class="field">Номер<input id="mnNumber" maxlength="40" class="mono" /></label></div>
        <div class="actions"><button class="btn btn--ghost btn--sm" data-lb="manual">Запази номера</button></div></details>`;
  }
  /* писмото с товарителницата до клиента */
  function shipMail(s, o) {
    const x = S.mailLog.find(m => m.shipment_id === s.id && m.status === 'sent');
    const t = x ? 'изпратен на клиента ' + fmtDT(x.created_at)
      : s.cancelled_at || s.final || s.env === 'demo' || !o ? ''
      : !o.email ? 'клиентът не е оставил имейл'
      : !mailSet('shipped').enabled ? 'писмото е спряно в „Имейли“'
      : s.manual || NOT_SENT.test([s.status_en, s.status].join(' ')) ? 'тръгва, когато куриерът приеме пратката' : '';
    return t ? `<dt>Имейл</dt><dd class="note">${esc(t)}</dd>` : '';
  }
  function shipCard(s) {
    const ev = (s.events || []).slice().reverse();
    const row = e => `<li><time>${esc(e.time ? fmtDT(e.time) : '')}</time><span>${esc(e.text)}</span>${e.place ? `<small>${esc(e.place)}</small>` : ''}</li>`;
    const canCancel = !s.cancelled_at && !s.final && !s.delivered_at;
    const o = S.orders.find(x => x.id === s.order_id), cod = +s.cod_amount || 0, diff = o && cod && !s.manual && !s.cancelled_at && s.env !== 'demo' ? Math.round((cod - (+o.total || 0)) * 100) / 100 : 0;
    const warn = diff < 0 && canCancel ? `Поръчката вече е ${money(o.total)}, а товарителницата е за ${money(cod)}. Ако пратката още не е предадена, анулирайте я и направете нова — сумата и теглото ще са попълнени.`
      : diff > 0 ? `Наложеният платеж е с ${money(diff)} повече от поръчката. Ако в кашона има и друг продукт, добавете го горе в поръчката, за да влезе в статистиката.` : '';
    return `<article class="ship${s.cancelled_at ? ' ship--off' : ''}${s.env === 'demo' ? ' ship--demo' : ''}">
      <div class="ship__head">${logo(s.courier)}<span class="ship__num"><b class="mono">${esc(s.number)}</b><span class="note">създадена ${esc(fmtDT(s.created_at))}</span></span>${shipBadge(s)}</div>
      ${s.env === 'demo' ? '<p class="note"><b>Пробна товарителница</b> от тестовата система на Еконт — не е истинска пратка.</p>' : ''}
      <dl class="kv">${s.receiver ? `<dt>До</dt><dd>${esc(s.receiver)}</dd>` : ''}
        <dt>Наложен платеж</dt><dd>${s.cod_amount ? money(s.cod_amount) : 'няма'}</dd>
        ${s.price != null ? `<dt>Доставка</dt><dd>${cur(s.price, s.currency)} <span class="note">— плаща получателят</span></dd>` : ''}
        ${s.weight_kg ? `<dt>Тегло</dt><dd>${esc(String(+s.weight_kg).replace('.', ','))} кг${s.packs > 1 ? ', ' + esc(s.packs) + ' пакета' : ''}</dd>` : ''}
        ${s.delivered_at ? `<dt>Доставена</dt><dd>${esc(fmtDT(s.delivered_at))}</dd>` : s.expected_at && !s.final ? `<dt>Очаквана</dt><dd>${esc(fmtDate(s.expected_at))}</dd>` : ''}
        ${s.tracked_at && !s.manual ? `<dt>Проверено</dt><dd class="note">${esc(fmtDT(s.tracked_at))}</dd>` : ''}
        ${shipMail(s, o)}</dl>
      ${warn ? `<p class="demo-note">${warn}</p>` : ''}
      ${ev.length ? `<ol class="tl">${ev.slice(0, 4).map(row).join('')}</ol>${ev.length > 4 ? `<details class="tlmore"><summary>Още ${ev.length - 4} събития</summary><ol class="tl">${ev.slice(4).map(row).join('')}</ol></details>` : ''}` : ''}
      <div class="actions">
        ${s.manual || s.cancelled_at ? '' : s.courier === 'econt' && s.pdf_url ? `<a class="btn btn--primary btn--sm" href="${esc(econtPdf(s.pdf_url))}" data-epdf="${esc(s.pdf_url)}" target="_blank" rel="noopener">Етикет (PDF)</a>` : s.courier !== 'econt' ? `<button class="btn btn--primary btn--sm" data-spdf="${esc(s.id)}">Етикет (PDF)</button>` : ''}
        ${s.cancelled_at || s.env === 'demo' ? '' : `<a class="btn btn--ghost btn--sm" href="${esc(trackUrl(s))}" target="_blank" rel="noopener">Проследяване при куриера</a>`}
        ${s.manual || s.cancelled_at || s.final ? '' : `<button class="btn btn--ghost btn--sm" data-strack="${esc(s.id)}">Обнови статуса</button>`}
        ${canCancel ? `<button class="btn btn--danger btn--sm" data-scancel="${esc(s.id)}">Анулирай</button>` : ''}
      </div></article>`;
  }
  function shipSection(o) {
    const list = shipsOf(o.id), live = list.filter(liveShip), old = list.filter(s => !liveShip(s));
    const form = `<div class="lb" id="lbBox">${lbHtml()}</div>`;
    return `<h3 class="ships__title">Доставка с куриер</h3>
      ${live.map(shipCard).join('')}
      ${live.length ? `<details class="lbmore"><summary>Нова товарителница за същата поръчка</summary>${form}</details>`
        : o.delivery === 'pickup' ? `<p class="note">Клиентът ще вземе поръчката от обект.</p><details class="lbmore"><summary>Изпрати все пак с куриер</summary>${form}</details>` : form}
      ${old.length ? `<details class="lbmore"><summary>Анулирани (${old.length})</summary>${old.map(shipCard).join('')}</details>` : ''}`;
  }
  /* след като чекмеджето с поръчката е нарисувано */
  function afterShipPaint(o) {
    if (D.mode !== 'supabase') return;
    if ($('#lbOffice')) fillOffices('lb', S.lb.courier);
    if (!S.courierCfg) ensureCfg().then(() => { if (S.drawerOrder === o.id) { lbRead(); lbPaint(); } }).catch(() => {});
    autoTrack(shipsOf(o.id));
  }
  function lbPaint() {
    const box = $('#lbBox'); if (!box || !S.lb) return;
    box.innerHTML = lbHtml();
    if ($('#lbOffice')) fillOffices('lb', S.lb.courier);
  }
  /* след промяна: пратките и статусите на поръчките може да са се сменили */
  function reloadShips() {
    return Promise.all([D.select('shipments'), D.select('orders')]).then(r => {
      S.shipments = r[0]; S.orders = r[1];
      if (S.view === 'ships' || S.view === 'orders' || S.view === 'home') { const y = window.scrollY; renderQuiet(); window.scrollTo(0, y); }
      if (S.drawerOrder && S.orders.some(o => o.id === S.drawerOrder)) {     /* отворената поръчка — на същото място */
        const y = panel.scrollTop; orderDrawer(S.drawerOrder); panel.scrollTop = y;
      }
    });
  }
  let renderingQuiet = false;
  function renderQuiet() { renderingQuiet = true; try { render(); } finally { renderingQuiet = false; } }

  /* --- проследяване: при отваряне се обновяват пратките, проверени преди повече от 15 минути --- */
  const autoAt = {};
  function autoTrack(list) {
    if (D.mode !== 'supabase' || renderingQuiet) return;
    const now = Date.now();
    const ids = list.filter(s => !s.manual && !s.final && !s.cancelled_at && (!s.tracked_at || now - new Date(s.tracked_at).getTime() > 15 * 60000) && !(autoAt[s.id] > now - 10 * 60000))
      .map(s => { autoAt[s.id] = now; return s.id; });
    if (ids.length) trackShips(ids, true);
  }
  function trackShips(ids, quiet) {
    return call('track', ids ? { ids: ids } : {}).then(r => {
      if (!quiet) toast(r.skipped ? 'Статусите са обновени преди малко' : (r.errors && r.errors.length ? r.errors[0] : 'Статусите са обновени'));
      if ((r.updated || []).length || !quiet) return reloadShips();
    }).catch(err => { if (!quiet) { if (err && err.auth) showLogin(err.message); else toast('Грешка: ' + (err && err.message || err)); } });
  }

  function lbAction(kind) {
    const L = lbRead(); if (!L) return;
    const o = S.orders.find(x => x.id === L.orderId); if (!o) return;
    if (kind === 'manual') {
      const number = $('#mnNumber').value.trim(), courier = $('#mnCourier').value;
      if (!number) return toast('Въведете номера на товарителницата');
      return guard(call('manual', { order_id: o.id, courier: courier, number: number }))
        .then(() => { toast('Номерът е записан'); return reloadShips(); }).catch(() => {});
    }
    if (S.oe && S.oe.id === o.id && oeDirty()) { L.err = 'Първо запазете промените в продуктите — сумата и теглото ще се обновят.'; return lbPaint(); }
    if (L.to === 'office' && !L.office) { L.err = 'Изберете офис или автомат.'; return lbPaint(); }
    if (L.to === 'address' && (!L.city || !L.address)) { L.err = 'Въведете населено място и адрес.'; return lbPaint(); }
    if (kind === 'create') {
      const live = shipsOf(o.id).filter(liveShip);
      const what = (COURIER[L.courier]) + (L.to === 'office' ? ' до офис' : ' до адрес') + ', наложен платеж ' + money(L.cod);
      if (!confirm((live.length ? 'Поръчката вече има товарителница. Да създам ли ВТОРА? ' : 'Да създам ли товарителница? ') + what)) return;
    }
    const form = lbForm();                                   /* преди прерисуването: името на офиса е в менюто */
    L.err = ''; L.busy = kind; if (kind === 'quote') L.quote = null; lbPaint();
    call(kind, { order_id: o.id, form: form, again: kind === 'create' && shipsOf(o.id).some(liveShip) })
      .then(r => {
        L.busy = false;
        if (kind === 'quote') { L.quote = r.quote; lbPaint(); return; }
        toast('Товарителницата е създадена: № ' + r.shipment.number);
        L.quote = null;
        return reloadShips();
      })
      .catch(err => { L.busy = false; if (err && err.auth) return showLogin(err.message); L.err = err && err.message || 'Неуспешно.'; lbPaint(); });
  }
  function cancelShip(id) {
    const s = S.shipments.find(x => x.id === id); if (!s) return;
    if (!confirm('Да анулирам ли товарителница № ' + s.number + (s.manual ? '? (тя е въведена ръчно — анулирайте я и при куриера)' : ' при ' + COURIER[s.courier] + '?'))) return;
    guard(call('cancel', { id: id })).then(() => { toast('Товарителницата е анулирана'); return reloadShips(); }).catch(() => {});
  }
  /* Еконт дава етикета по адрес и по подразбиране го слага върху лист A4 (малък, в ъгъла).
     С „label=10x15“ същият адрес връща етикет 10×15 см — колкото A6 етикетите на Спиди и Pigeon. */
  function econtPdf(url) {
    const paper = (S.courierCfg && S.courierCfg.settings && S.courierCfg.settings.paper) || 'A6';
    if (!url || paper !== 'A6' || /[?&]label=/.test(url)) return url;
    return url + (url.indexOf('?') < 0 ? '?' : '&') + 'label=10x15';
  }
  /* PDF на Спиди и Pigeon идва като файл: прозорецът се отваря веднага (иначе браузърът го спира), после се пълни */
  function openPdf(id) {
    const w = window.open('', '_blank');
    if (w) w.document.write('<p style="font:16px sans-serif;padding:2rem">Зареждане на етикета…</p>');
    guard(call('pdf', { id: id })).then(r => {
      if (r.url) { const u = econtPdf(r.url); if (w) w.location.href = u; else window.open(u, '_blank'); return; }
      const bin = atob(r.pdf), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      if (w) w.location.href = url;
      else { const a = document.createElement('a'); a.href = url; a.download = r.name || 'tovaritelnica.pdf'; document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    }).catch(() => { if (w) w.close(); });
  }

  /* --- пратки, които чакат клиента в офис: след 4 дни — напомняне да му се звънне --- */
  const OFFICE_WAIT_DAYS = 4;
  const SPEEDY_WAIT = /предаване на клиент в офис|известие за пратка в офис|автомат|чака в офис|съхранение/i;
  /* от кога пратката е в офиса за получаване (или null, ако не е там) */
  function officeSince(s, o) {
    if (s.cancelled_at || s.delivered_at || s.final || s.manual || s.env === 'demo') return null;
    const ev = s.events || [], last = ev[ev.length - 1], at = x => (x && x.time) || s.tracked_at || null;
    if (s.courier === 'econt') return /in delivery office|пристигнала в офис/i.test((s.status_en || '') + ' ' + (s.status || '')) ? at(last) : null;
    if (s.courier === 'speedy') {
      let i = ev.length - 1;
      while (i >= 0 && SPEEDY_WAIT.test(ev[i].text || '')) i--;
      return i < ev.length - 1 ? at(ev[i + 1]) : null;
    }
    if (s.courier === 'pigeon') {
      /* „Готова за взимане в офис/АПС“ — чака клиента от този момент */
      if (/delivered_to_(office|locker)|готова за взимане/i.test((s.status_en || '') + ' ' + (s.status || ''))) return at(last);
      return null;
    }
    return null;
  }
  const daysSince = iso => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  function officeWaits() {
    const out = [];
    S.shipments.forEach(s => {
      const o = S.orders.find(x => x.id === s.order_id), since = officeSince(s, o);
      if (!since) return;
      const days = daysSince(since);
      if (days < OFFICE_WAIT_DAYS) return;
      /* „Обадих се“ скрива напомнянето; ако пратката още стои, то излиза пак след още 4 дни */
      const called = o && o.office_called_at && new Date(o.office_called_at) > new Date(since) ? o.office_called_at : null;
      if (called && daysSince(called) < OFFICE_WAIT_DAYS) return;
      out.push({ s, o, since, days, called });
    });
    return out.sort((a, b) => b.days - a.days);
  }
  function officeWaitCard(list, compact) {
    if (!list.length) return '';
    return `<div class="card remind"><div class="card__head"><h2>Обадете се: пратки чакат в офис над ${OFFICE_WAIT_DAYS} дни</h2>${compact ? '<button class="linkbtn" data-go="ships">Към пратките</button>' : `<small>${num(list.length)} ${list.length === 1 ? 'пратка' : 'пратки'}</small>`}</div>
      <p class="note" style="margin:-.4rem 0 .8rem">Напомнете на клиента, че пратката го чака, преди куриерът да я върне.</p>
      <ul class="remind__list">${list.map(x => {
        const o = x.o, name = o ? o.customer_name : 'Изтрита поръчка';
        return `<li class="remind__item"><span class="remind__date"><span class="badge badge--new">${num(x.days)} ${x.days === 1 ? 'ден' : 'дни'} в офиса</span></span>
          <span class="remind__who"><b>${esc(name)}${x.s.cod_amount ? ' — ' + money(x.s.cod_amount) + ' наложен платеж' : ''}</b>
            <span>${esc(COURIER[x.s.courier] || x.s.courier)} ${esc(x.s.number)} · ${esc((o && o.office_name) || x.s.receiver || '')} · от ${esc(fmtDay(new Date(x.since)))}${x.called ? ' · звъняно на ' + esc(fmtDay(new Date(x.called))) : ''}</span></span>
          <span class="actions">${o && o.phone ? `<a class="btn btn--ghost btn--sm" href="tel:${esc(digits(o.phone))}">Обади се: ${esc(o.phone)}</a>` : ''}
            ${o ? `<button class="btn btn--green btn--sm" data-ocalled="${esc(o.id)}">Обадих се</button>` : ''}</span></li>`; }).join('')}</ul></div>`;
  }

  /* --- заседнали пратки: куриерът ги е приел, не чакат клиента в офис, а няма ново движение повече от 2 дни --- */
  const STUCK_DAYS = 2;
  /* още не е предадена на куриера (само е направена товарителница) */
  const NOT_SENT = /awaiting delivery|подготвена|създадена|очаква предаване|регистрирана|shipment_registered|получена информация/i;
  /* времето без неделите — тогава куриерите не возят и всяка пратка от събота щеше да излиза в понеделник */
  function movingTime(iso) {
    const a = new Date(iso).getTime(), b = Date.now(), d = new Date(a);
    let ms = b - a;
    for (d.setHours(0, 0, 0, 0); d.getTime() < b; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== 0) continue;
      const next = new Date(d); next.setDate(next.getDate() + 1);
      ms -= Math.max(0, Math.min(b, next.getTime()) - Math.max(a, d.getTime()));
    }
    return ms;
  }
  function stuckShips() {
    const out = [], long = iso => movingTime(iso) > STUCK_DAYS * 86400000;
    S.shipments.forEach(s => {
      if (s.cancelled_at || s.delivered_at || s.final || s.manual || s.env === 'demo') return;
      const ev = s.events || [], last = ev[ev.length - 1];
      if (!last || !last.time || NOT_SENT.test([s.status_en, s.status, last.text].join(' '))) return;
      const o = S.orders.find(x => x.id === s.order_id);
      if (officeSince(s, o) || !long(last.time)) return;
      /* „Проверих“ скрива предупреждението; без ново движение то излиза пак след още 2 дни */
      const checked = o && o.office_called_at && new Date(o.office_called_at) > new Date(last.time) ? o.office_called_at : null;
      if (checked && !long(checked)) return;
      out.push({ s, o, last, days: daysSince(last.time), checked });
    });
    return out.sort((a, b) => b.days - a.days);
  }
  function stuckCard(list, compact) {
    if (!list.length) return '';
    return `<div class="card remind"><div class="card__head"><h2>Заседнали пратки: без движение над ${STUCK_DAYS} дни</h2>${compact ? '<button class="linkbtn" data-go="ships">Към пратките</button>' : `<small>${num(list.length)} ${list.length === 1 ? 'пратка' : 'пратки'}</small>`}</div>
      <p class="note" style="margin:-.4rem 0 .8rem">Обадете се на куриера и попитайте къде е пратката. Неделите не се броят.</p>
      <ul class="remind__list">${list.map(x => {
        const o = x.o, s = x.s;
        return `<li class="remind__item"><span class="remind__date"><span class="badge badge--new">${num(x.days)} ${x.days === 1 ? 'ден' : 'дни'} без движение</span></span>
          <span class="remind__who"><b>${esc(o ? o.customer_name : 'Изтрита поръчка')}${s.cod_amount ? ' — ' + money(s.cod_amount) + ' наложен платеж' : ''}</b>
            <span>${esc(COURIER[s.courier] || s.courier)} ${esc(s.number)}${o ? ' · ' + esc(o.code) : ''} · последно: ${esc(s.status || x.last.text)}${x.last.place ? ', ' + esc(x.last.place) : ''} на ${esc(fmtDT(x.last.time))}${x.checked ? ' · проверено на ' + esc(fmtDay(new Date(x.checked))) : ''}</span></span>
          <span class="actions"><a class="btn btn--ghost btn--sm" href="${esc(trackUrl(s))}" target="_blank" rel="noopener">Проследяване при куриера</a>
            ${o ? `<button class="btn btn--green btn--sm" data-ochecked="${esc(o.id)}">Проверих</button>` : ''}</span></li>`; }).join('')}</ul></div>`;
  }

  /* --- изглед „Пратки“ --- */
  function viewShips() {
    if (!S.courierCfg && D.mode === 'supabase') ensureCfg().then(() => { if (S.view === 'ships') renderQuiet(); }).catch(() => {});
    const cfg = S.courierCfg, list = S.shipments.slice().sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const real = list.filter(s => s.env !== 'demo' && liveShip(s));
    const moving = real.filter(s => !s.final && !s.delivered_at);
    const month = Date.now() - 30 * 86400000;
    const delivered = real.filter(s => s.delivered_at && new Date(s.delivered_at).getTime() > month);
    const trouble = real.filter(s => s.final && !s.delivered_at);
    const setup = cfg && (!cfg.settings.sender.name || !Object.keys(SHIPPERS).some(k => (cfg.accounts[k] || {}).set));
    const ord = id => S.orders.find(o => o.id === id);
    /* Анулираните са в отделен списък: редът отваря поръчката, а тя е със статуса на новата си товарителница —
       смесени с останалите изглеждаха като „анулирана“ пратка на изпратена или завършена поръчка. */
    const active = list.filter(liveShip), off = list.filter(s => !liveShip(s));
    const heir = s => S.shipments.filter(x => x.order_id === s.order_id && liveShip(x) && x.created_at > s.created_at).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))[0];
    const head = '<div class="tablewrap"><table><thead><tr><th>Създадена</th><th>Поръчка</th><th>Куриер и номер</th><th>Статус</th><th class="num">Нал. платеж</th><th class="num">Доставка</th></tr></thead><tbody>';
    const row = s => { const o = ord(s.order_id), h = s.cancelled_at ? heir(s) : null; return `<tr class="rowlink${s.cancelled_at ? ' ship--off' : ''}" ${o ? `data-sorder="${esc(o.id)}"` : ''} tabindex="0">
            <td>${esc(fmtDT(s.created_at))}</td>
            <td>${o ? esc(o.customer_name) + `<small class="mono">${esc(o.code)}</small>` : '<span class="note">изтрита поръчка</span>'}</td>
            <td class="shipco">${logo(s.courier)}<small class="mono">${esc(s.number)}${s.env === 'demo' ? ' · тест' : ''}${s.manual ? ' · ръчно' : ''}</small></td>
            <td>${shipBadge(s)}${s.cancelled_at ? `<small>${h ? 'заменена с ' + esc(COURIER[h.courier] || h.courier) + ' № <span class="mono">' + esc(h.number) + '</span>' : 'без нова товарителница'}</small>` : s.events && s.events.length ? `<small>${esc(s.events[s.events.length - 1].place || '')}</small>` : ''}</td>
            <td class="num">${s.cod_amount ? money(s.cod_amount) : '—'}</td><td class="num">${s.price != null ? cur(s.price, s.currency) : '—'}</td></tr>`; };
    return officeWaitCard(officeWaits()) + stuckCard(stuckShips()) + `${setup ? `<div class="card remind"><div class="card__head"><h2>Свържете куриерите</h2><button class="btn btn--green btn--sm" data-scfg>Настройки на куриерите</button></div>
        <p class="note">За истински товарителници въведете данните на подателя и акаунтите си в e-Econt, Спиди и Pigeon Express. Дотогава Еконт работи в тестов режим — пробните товарителници не са истински.</p></div>` : ''}
      <div class="tiles">
        <div class="tile"><span class="tile__label">В движение</span><span class="tile__value">${num(moving.length)}</span><span class="tile__sub">пратки на път</span></div>
        <div class="tile"><span class="tile__label">Наложен платеж на път</span><span class="tile__value">${money(moving.reduce((a, s) => a + (+s.cod_amount || 0), 0))}</span><span class="tile__sub">за събиране от куриерите</span></div>
        <div class="tile"><span class="tile__label">Доставени</span><span class="tile__value">${num(delivered.length)}</span><span class="tile__sub">последните 30 дни</span></div>
        <div class="tile${trouble.length ? ' tile--accent' : ''}"><span class="tile__label">Върнати / проблемни</span><span class="tile__value">${num(trouble.length)}</span><span class="tile__sub">приключили без доставка</span></div>
      </div>
      <div class="card"><div class="card__head"><h2>Всички пратки</h2><div class="actions">
          <button class="btn btn--ghost btn--sm" data-srefresh>Обнови статусите</button>
          <button class="btn btn--ghost btn--sm" data-scfg>Настройки на куриерите</button></div></div>
        ${active.length ? head + active.map(row).join('') + '</tbody></table></div>'
          : `<div class="empty">${off.length ? 'Няма действащи товарителници.' : 'Още няма товарителници. Отворете поръчка и натиснете „Създай товарителница“.'}</div>`}
        <p class="note" style="margin-top:1rem">Статусите се обновяват сами 4 пъти на ден и при отваряне на тази страница. Цената на доставката се плаща от получателя.</p></div>
      ${off.length ? `<div class="card"><details class="lbmore"><summary>Анулирани товарителници (${off.length})</summary>
        <p class="note">Товарителници, които сте анулирали. Не са пратки на път и не влизат в сметките горе. Редът отваря поръчката — тя е със статуса на новата си товарителница.</p>
        ${head + off.map(row).join('')}</tbody></table></div></details></div>` : ''}`;
  }

  /* --- настройки на куриерите --- */
  function cfgDrawer() {
    openDrawer('<div class="empty">Зареждане…</div>');
    guard(ensureCfg(true)).then(paintCfg).catch(() => closeDrawer());
  }
  function accBox(c) {
    const a = S.courierCfg.accounts[c] || {};
    return a.set ? `Свързан акаунт: <b>${esc(a.user)}</b>${a.source === 'env' ? ' (от тайните на функцията в Supabase)' : ''}` : 'Няма въведен акаунт.';
  }
  /* Еконт: по кое споразумение се изплаща наложеният платеж (списъкът идва от профила в Еконт) */
  function payoutOptions(cur) {
    const list = (S.courierCfg.econtPayouts || {}).list || [], E = S.courierCfg.settings.econt;
    const known = list.some(p => p.num === cur);
    return `<option value="">Без споразумение — както е по подразбиране в Еконт</option>`
      + (cur && !known ? `<option value="${esc(cur)}" selected>${esc(E.payoutName || 'Споразумение № ' + cur)}</option>` : '')
      + list.map(p => `<option value="${esc(p.num)}"${p.num === cur ? ' selected' : ''}>${esc(p.text)}</option>`).join('');
  }
  function payoutNote() {
    const po = S.courierCfg.econtPayouts || {}, list = po.list || [];
    if (!(S.courierCfg.accounts.econt || {}).set) return 'Списъкът със споразумения излиза, след като въведете акаунта си в e-Econt.';
    if (po.error) return 'Списъкът със споразумения не се зареди: ' + esc(po.error) + ' Натиснете „Провери връзката“.';
    if (!list.length) return 'В профила ви в Еконт няма споразумение за изплащане на наложен платеж. Сключете го в офис на Еконт или в e-Econt (по банков път) и натиснете „Провери връзката“.';
    const sel = $('#cfEPayout'), cur = sel ? sel.value : S.courierCfg.settings.econt.payout, hit = list.find(p => p.num === cur);
    const name = $('#cfName') ? val('cfName') : S.courierCfg.settings.sender.name;
    const other = hit && hit.client && hit.client.toLowerCase() !== String(name || '').trim().toLowerCase();
    return 'Изберете споразумението, по което Еконт да ви превежда парите (напр. по банка), и запазете. Товарителниците излизат направо с него и няма да ги поправят в офиса. В тестов режим не се прилага.'
      + (other ? ' По това споразумение подателят в Еконт е <b>' + esc(hit.client) + '</b> — товарителниците на Еконт ще излизат с това име, иначе Еконт ги отказва.' : '');
  }
  function paintCfg() {
    const st = S.courierCfg.settings, E = st.econt, P = st.speedy, G = st.pigeon || {};
    const fromSel = (id, v, addrLabel) => `<label class="field">Изпращам от<select id="${id}" data-fromsel><option value="office"${v === 'office' ? ' selected' : ''}>Офис на куриера (занасям пратките)</option><option value="address"${v === 'address' ? ' selected' : ''}>${addrLabel}</option></select></label>`;
    const accForm = (c, help, userLabel, passLabel) => `<div class="accbox" id="acc_${c}">${accBox(c)}</div>
      <div class="fields2"><label class="field">${userLabel || 'Потребител'}${help ? ` <span class="note" style="text-transform:none;letter-spacing:0">(${help})</span>` : ''}<input id="${c}User" autocomplete="off" maxlength="120" /></label>
        <label class="field">${passLabel || 'Парола'}<input id="${c}Pass" type="password" autocomplete="new-password" maxlength="200" /></label></div>
      <div class="actions"><button class="btn btn--green btn--sm" data-acc="${c}">Запази и провери акаунта</button>
        <button class="btn btn--ghost btn--sm" data-acctest="${c}">Провери връзката</button>
        ${(S.courierCfg.accounts[c] || {}).source === 'panel' ? `<button class="btn btn--danger btn--sm" data-accdel="${c}">Премахни акаунта</button>` : ''}</div>
      <div class="accbox" id="test_${c}" hidden></div>`;
    panel.innerHTML = `<div class="drawer__head"><div><h2>Настройки на куриерите</h2><span class="note">за товарителниците от панела</span></div><button class="drawer__close" data-close-drawer aria-label="Затвори">✕</button></div>
      <fieldset class="fieldset"><legend>Подател</legend>
        <label class="field">Име или фирма (както е в договора с куриера)<input id="cfName" maxlength="120" value="${esc(st.sender.name)}" /></label>
        <div class="fields2"><label class="field">Лице за контакт (при фирма)<input id="cfContact" maxlength="60" value="${esc(st.sender.contact)}" /></label>
          <label class="field">Телефон<input id="cfPhone" maxlength="30" inputmode="tel" value="${esc(st.sender.phone)}" /></label></div>
        <label class="field">Имейл (по желание)<input id="cfEmail" type="email" maxlength="160" value="${esc(st.sender.email)}" /></label>
      </fieldset>
      <fieldset class="fieldset"><legend>Еконт</legend>
        ${accForm('econt', 'от e-Econt')}
        <label class="check"><input type="checkbox" id="cfDemo"${E.demo ? ' checked' : ''} /> Тестов режим — пробни товарителници в demo.econt.com</label>
        ${fromSel('cfEFrom', E.from, 'Моят адрес (куриерът идва да вземе пратката)')}
        <div data-from="cfEFrom:office">${officeFields('ce', '', E.office, 'Населено място на офиса')}${E.officeName ? `<p class="note">Сега: ${esc(E.officeName)}</p>` : ''}</div>
        <div data-from="cfEFrom:address"><div class="fields2"><label class="field">Населено място<input id="cfECity" maxlength="120" value="${esc(E.city)}" /></label>
          <label class="field">Пощенски код<input id="cfEPost" maxlength="10" inputmode="numeric" value="${esc(E.postCode)}" /></label></div>
          <label class="field">Адрес<input id="cfEAddr" maxlength="300" value="${esc(E.address)}" placeholder="ул., №, или местност" /></label></div>
        <label class="field">Изплащане на наложения платеж<select id="cfEPayout">${payoutOptions(E.payout || '')}</select></label>
        <p class="note" id="cfEPayoutNote">${payoutNote()}</p>
        <label class="check"><input type="checkbox" id="cfESms"${E.sms !== false ? ' checked' : ''} /> SMS известие до получателя</label>
        <label class="check"><input type="checkbox" id="cfEFragile"${E.fragile !== false ? ' checked' : ''} /> Чуплива пратка — „ЧУПЛИВО!“ пред съдържанието на товарителницата</label>
        <p class="note">SMS известието е платена услуга на Еконт (около 0,11 €). Влиза в цената на доставката, която плаща получателят, и в цената, която сайтът показва при поръчка.</p>
      </fieldset>
      <fieldset class="fieldset"><legend>Спиди</legend>
        ${accForm('speedy', 'API акаунт от Спиди')}
        ${fromSel('cfSFrom', P.from, 'Адреса от договора (куриерът идва да вземе пратката)')}
        <div data-from="cfSFrom:office">${officeFields('cs', '', P.office, 'Населено място на офиса')}${P.officeName ? `<p class="note">Сега: ${esc(P.officeName)}</p>` : ''}</div>
        <label class="field">Услуга на Спиди<select id="cfSService"><option value="${esc(P.service)}">${P.service === 505 ? '505 — Стандарт' : esc(P.service)}</option></select></label>
        <p class="note">Списъкът с услуги излиза след „Провери връзката“.</p>
      </fieldset>
      <fieldset class="fieldset"><legend>Pigeon Express</legend>
        ${accForm('pigeon', '', 'API ключ', 'API секрет')}
        <p class="note">Ключът и секретът са в имейла от Pigeon Express „API ключове“. Копирайте ги оттам — интервалите и новите редове се махат сами.</p>
        ${fromSel('cfGFrom', G.from, 'Адреса от профила ми в Pigeon (куриерът идва да вземе пратката)')}
        <div data-from="cfGFrom:office">${officeFields('cg', G.city || '', G.office, 'Населено място на офиса')}${G.officeName ? `<p class="note">Сега: ${esc(G.officeName)}</p>` : ''}</div>
        <div class="fields3"><label class="field">Дължина, см<input id="cfGLen" inputmode="numeric" value="${esc(G.length || 40)}" /></label>
          <label class="field">Ширина, см<input id="cfGWid" inputmode="numeric" value="${esc(G.width || 30)}" /></label>
          <label class="field">Височина, см<input id="cfGHei" inputmode="numeric" value="${esc(G.height || 25)}" /></label></div>
        <p class="note">Обичайният размер на един пакет — Pigeon го иска за всяка пратка. Може да се смени и за отделна товарителница.</p>
      </fieldset>
      <fieldset class="fieldset"><legend>Пратките</legend>
        <label class="field">Съдържание по подразбиране<input id="cfContents" maxlength="100" value="${esc(st.contents)}" /></label>
        <label class="field">Размер на етикета<select id="cfPaper"><option value="A6"${st.paper === 'A6' ? ' selected' : ''}>A6 (10×15 см) — за термопринтер за етикети</option><option value="A4"${st.paper === 'A4' ? ' selected' : ''}>A4 — за обикновен принтер</option></select></label>
        <label class="check"><input type="checkbox" id="cfPay"${st.payAfterAccept ? ' checked' : ''} /> Преглед преди плащане (по подразбиране)</label>
        <label class="check"><input type="checkbox" id="cfAuto"${st.autoStatus ? ' checked' : ''} /> Сменяй статуса на поръчката сам („Изпратена“ / „Завършена“)</label>
        <p class="note">Наложеният платеж е сумата на поръчката; доставката се плаща от получателя — както пише в общите условия.</p>
      </fieldset>
      <p class="login__error" id="cfError" role="alert" hidden></p>
      <div class="actions"><button class="btn btn--primary btn--sm" data-cfgsave>Запази настройките</button></div>`;
    drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false');
    syncFrom();
    fillOffices('ce', 'econt'); fillOffices('cs', 'speedy'); fillOffices('cg', 'pigeon');
  }
  function syncFrom() { $$('[data-from]').forEach(el => { const p = el.dataset.from.split(':'); const s = $('#' + p[0]); el.hidden = !s || s.value !== p[1]; }); }
  function saveCfg() {
    const err = $('#cfError'); err.hidden = true;
    const st = S.courierCfg.settings;
    const settings = {
      sender: { name: val('cfName'), contact: val('cfContact'), phone: val('cfPhone'), email: val('cfEmail') },
      econt: { demo: checked('cfDemo'), from: val('cfEFrom'), office: $('#ceOffice').value || st.econt.office, officeName: pickedOfficeName('ce') || st.econt.officeName,
        city: val('cfECity'), postCode: val('cfEPost'), address: val('cfEAddr'),
        payout: val('cfEPayout'), payoutName: val('cfEPayout') ? $('#cfEPayout').selectedOptions[0].textContent : '',
        sms: checked('cfESms'), fragile: checked('cfEFragile') },
      speedy: { from: val('cfSFrom'), office: $('#csOffice').value || st.speedy.office, officeName: pickedOfficeName('cs') || st.speedy.officeName, service: +val('cfSService') || 505 },
      pigeon: { from: val('cfGFrom'), office: $('#cgOffice').value || (st.pigeon || {}).office || '', officeName: pickedOfficeName('cg') || (st.pigeon || {}).officeName || '',
        city: $('#cgOffice').value ? val('cgCity') : (st.pigeon || {}).city || '', length: numOr(val('cfGLen'), 40), width: numOr(val('cfGWid'), 30), height: numOr(val('cfGHei'), 25) },
      contents: val('cfContents'), paper: val('cfPaper'), payAfterAccept: checked('cfPay'), autoStatus: checked('cfAuto')
    };
    if (!settings.sender.name || !settings.sender.phone) { err.textContent = 'Въведете име и телефон на подателя.'; err.hidden = false; return; }
    if (settings.econt.from === 'office' && !settings.econt.office) { err.textContent = 'Изберете офиса на Еконт, от който изпращате.'; err.hidden = false; return; }
    if (settings.econt.from === 'address' && (!settings.econt.city || !settings.econt.address)) { err.textContent = 'Въведете адреса, от който изпращате с Еконт.'; err.hidden = false; return; }
    const btn = $('[data-cfgsave]'); btn.disabled = true;
    guard(call('save_settings', { settings: settings })).then(r => {
      S.courierCfg.settings = r.settings; closeDrawer(); toast('Настройките са запазени'); if (S.view === 'ships') renderQuiet();
    }).catch(e => { btn.disabled = false; if (!(e && e.auth)) { err.textContent = e && e.message || 'Не се запазиха.'; err.hidden = false; } });
  }
  function accountInfo(c, a, demo) {
    const box = $('#test_' + c); if (!box) return;
    box.hidden = false;
    box.innerHTML = `<b>${demo ? 'Тестов акаунт на Еконт: ' : 'Връзката работи: '}${esc(a.name)}</b>` + (a.details || []).map(d => `<br><span class="note">${esc(d)}</span>`).join('');
    if (c === 'econt' && !demo && a.payouts && $('#cfEPayout')) {   /* пресен списък със споразумения, без да се губи изборът */
      S.courierCfg.econtPayouts = { list: a.payouts, at: Date.now() };
      $('#cfEPayout').innerHTML = payoutOptions($('#cfEPayout').value);
      $('#cfEPayoutNote').innerHTML = payoutNote();
    }
    if (a.services && a.services.length && $('#cfSService')) {
      const curV = +$('#cfSService').value || 505;
      $('#cfSService').innerHTML = a.services.map(s => `<option value="${s.id}"${s.id === curV ? ' selected' : ''}>${s.id} — ${esc(s.name)}</option>`).join('');
    }
  }
  function saveAccount(c, remove) {
    const user = remove ? '' : $('#' + c + 'User').value.trim(), pass = remove ? '' : $('#' + c + 'Pass').value;
    if (!remove && (!user || !pass)) return toast(c === 'pigeon' ? 'Въведете API ключа и API секрета' : 'Въведете потребител и парола');
    if (remove && !confirm('Да премахна ли акаунта за ' + COURIER[c] + ' от панела?')) return;
    const btn = $(remove ? '[data-accdel="' + c + '"]' : '[data-acc="' + c + '"]'); if (btn) btn.disabled = true;
    call('save_account', { courier: c, user: user, pass: pass }).then(r => {
      if ($('#' + c + 'Pass')) $('#' + c + 'Pass').value = '';
      if (btn) btn.disabled = false;
      toast(remove ? 'Акаунтът е премахнат' : 'Акаунтът е запазен и работи');
      return ensureCfg(true).then(() => {
        /* без прерисуване: да не се загубят другите попълнени полета */
        const box = $('#acc_' + c); if (box) box.innerHTML = accBox(c);
        if (c === 'econt' && !remove && $('#cfDemo')) $('#cfDemo').checked = false;   /* истински акаунт → истински товарителници */
        if (r.account) accountInfo(c, r.account, false); else { const tb = $('#test_' + c); if (tb) tb.hidden = true; }
        if (S.view === 'ships') renderQuiet();
      });
    }).catch(e => {
      if (btn) btn.disabled = false;
      if (e && e.auth) return showLogin(e.message);
      const box = $('#test_' + c); if (box) { box.hidden = false; box.innerHTML = '<b style="color:var(--red)">' + esc(e && e.message || 'Не се запази.') + '</b>'; }
    });
  }
  function testAccount(c) {
    const box = $('#test_' + c); if (box) { box.hidden = false; box.textContent = 'Проверка…'; }
    call('test', { courier: c }).then(r => accountInfo(c, r.account, r.demo))
      .catch(e => { if (e && e.auth) return showLogin(e.message); if (box) box.innerHTML = '<b style="color:var(--red)">' + esc(e && e.message || 'Няма връзка.') + '</b>'; });
  }

  /* --- събития --- */
  document.addEventListener('click', e => {
    /* размерът на етикета на Еконт се взима от настройките в момента на отварянето */
    const ep = e.target.closest('a[data-epdf]');
    if (ep) { ep.href = econtPdf(ep.dataset.epdf); return; }
    const t = e.target.closest('[data-lb],[data-spdf],[data-strack],[data-scancel],[data-scfg],[data-srefresh],[data-sorder],[data-cfgsave],[data-acc],[data-accdel],[data-acctest]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.lb) lbAction(ds.lb);
    else if (ds.spdf) openPdf(ds.spdf);
    else if (ds.strack) { t.disabled = true; trackShips([ds.strack], false); }
    else if (ds.scancel) cancelShip(ds.scancel);
    else if ('scfg' in ds) cfgDrawer();
    else if ('srefresh' in ds) { t.disabled = true; trackShips(null, false).then(() => { t.disabled = false; }); }
    else if (ds.sorder) orderDrawer(ds.sorder);
    else if ('cfgsave' in ds) saveCfg();
    else if (ds.acc) saveAccount(ds.acc, false);
    else if (ds.accdel) saveAccount(ds.accdel, true);
    else if (ds.acctest) testAccount(ds.acctest);
  });
  document.addEventListener('change', e => {
    const n = e.target.name, id = e.target.id;
    if ((n === 'lbCourier' || n === 'lbTo') && S.lb) {
      lbRead();
      if (n === 'lbCourier') { const o = S.orders.find(x => x.id === S.lb.orderId); S.lb.courier = e.target.value; S.lb.office = o && o.courier === e.target.value && o.delivery === 'office' ? (o.office_code || '') : ''; }
      else S.lb.to = e.target.value;
      S.lb.quote = null; S.lb.err = '';
      lbPaint();
    }
    if (e.target.matches && e.target.matches('[data-fromsel]')) syncFrom();
    if (id === 'lbOffice' || id === 'ceOffice' || id === 'csOffice' || id === 'cgOffice') { e.target.dataset.code = e.target.value; if (id === 'lbOffice' && S.lb) { S.lb.office = e.target.value; S.lb.quote = null; } }
  });
  document.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'lbCity' && $('#lbOffice')) fillOffices('lb', S.lb.courier);
    else if (id === 'ceCity') fillOffices('ce', 'econt');
    else if (id === 'csCity') fillOffices('cs', 'speedy');
    else if (id === 'cgCity') fillOffices('cg', 'pigeon');
    else if ((id === 'cfEPayout' || id === 'cfName') && $('#cfEPayoutNote')) $('#cfEPayoutNote').innerHTML = payoutNote();
  });

  /* ====================================================================== действия */
  function patchLocal(list, id, patch) { const r = list.find(x => x.id === id); if (r) Object.assign(r, patch); }
  function csv(which) {
    const list = which === 'gift' ? S.orders.filter(isGiftOrder) : which === 'list' ? S.orders.filter(o => !isGiftOrder(o)) : S.orders;
    const head = ['Номер', 'Дата', 'Статус', 'Клиент', 'Телефон', 'Имейл', 'Получаване', 'Адрес / офис / обект', 'Тегло (кг)', 'Продукти', 'Стоки (€)', 'Код за отстъпка', 'Отстъпка (€)', 'Доставка (€)', 'Товарителница', 'Бележка'].concat(which === 'gift' ? ['Дата за изпращане'] : []);
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [head.map(q).join(';')].concat(list.map(o => [o.code, fmtDT(o.created_at), (ORDER_ST[o.status] || [o.status])[0], o.customer_name, o.phone, o.email,
      deliveryText(o), o.delivery === 'pickup' ? o.pickup_place : o.delivery === 'office' ? o.office_name : [o.city, o.address].filter(Boolean).join(', '),
      o.weight_kg == null ? '' : String(o.weight_kg).replace('.', ','),
      (o.items || []).map(i => i.name + ' ' + (i.meta || '') + ' x' + i.qty).join(' | '), String(o.total).replace('.', ','),
      o.discount_code ? o.discount_code + ' (−' + o.discount_percent + '%)' : '', o.discount_amount == null ? '' : String(o.discount_amount).replace('.', ','),
      o.delivery_price == null ? '' : String(o.delivery_price).replace('.', ','),
      S.shipments.filter(x => x.order_id === o.id && !x.cancelled_at).map(x => (COURIER[x.courier] || x.courier) + ' ' + x.number).join(', '), o.note].concat(which === 'gift' ? [o.ship_date ? String(o.ship_date).slice(0, 10) : ''] : []).map(q).join(';')));
    download((which === 'gift' ? 'koledni-kutii-' : 'porachki-') + dayKey(new Date()) + '.csv', '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  }
  function ics() {
    const act = S.subs.filter(s => s.status === 'active' && s.delivery_day);
    if (!act.length) return toast('Няма активни абонаменти със зададен ден');
    const z = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\r?\n/g, '\\n');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const body = act.map(s => {
      const nd = nextDue(s) || clampDay(today0().getFullYear(), today0().getMonth() + 1, s.delivery_day);
      const d0 = nd.getFullYear() + pad(nd.getMonth() + 1) + pad(nd.getDate());
      const e = new Date(nd); e.setDate(e.getDate() + 1);
      const d1 = e.getFullYear() + pad(e.getMonth() + 1) + pad(e.getDate());
      return ['BEGIN:VEVENT', 'UID:' + s.id + '@umarevska-yabalka', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + d0, 'DTEND;VALUE=DATE:' + d1,
        'RRULE:FREQ=MONTHLY;BYMONTHDAY=' + s.delivery_day, 'SUMMARY:' + z('Абонамент: ' + s.customer_name + ' — ' + s.plan),
        'DESCRIPTION:' + z('Телефон: ' + s.phone + '\nАдрес: ' + (s.address || '—')), 'BEGIN:VALARM', 'ACTION:DISPLAY',
        'DESCRIPTION:' + z('Утре: доставка по абонамент — ' + s.customer_name), 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT'].join('\r\n');
    }).join('\r\n');
    download('abonamenti-dostavki.ics', 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Umarevska Yabalka//Admin//BG\r\nCALSCALE:GREGORIAN\r\n' + body + '\r\nEND:VCALENDAR\r\n', 'text/calendar;charset=utf-8');
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-wdone],[data-wback],[data-wdel],[data-view],[data-go],[data-range],[data-order],[data-sub],[data-close-drawer],[data-ofilter],[data-csv],[data-xlsx],[data-ics],[data-cal],[data-deliver],[data-ostatus],[data-onote],[data-oship],[data-odel],[data-oedit],[data-oadd],[data-oq],[data-orm],[data-osave],[data-ocancel],[data-sstatus],[data-ssave],[data-sdel],[data-msgread],[data-msgdel],[data-push],[data-install],[data-product],[data-pnew],[data-psave],[data-pdel],[data-plan],[data-plnew],[data-plsave],[data-pldel],[data-bnsave],[data-otab],[data-oper],[data-ocalled],[data-ochecked],[data-rvf],[data-rvsrc],[data-rvst],[data-rvreply],[data-rvdel],[data-rvlink],[data-rvcopy],[data-rvsent],[data-cf],[data-cgen],[data-ccopy],[data-ccopyall],[data-ctoggle],[data-cedit],[data-csave],[data-cdel],[data-cxlsx],[data-rvsetsave],[data-xmsave],[data-nysave],[data-mtab],[data-mswitch],[data-mprev],[data-mlog],[data-mkind],[data-mmore],[data-mthanks],[data-mesave],[data-meprev],[data-mereset],[data-moptdel]');
    if (!t) return;
    const ds = t.dataset;
    if ((ds.go || 'closeDrawer' in ds || (ds.order && S.oe && ds.order !== S.oe.id)) && !oeLeave()) return;
    if (ds.view || ds.go) { if (ds.go) closeDrawer(); if ('rvall' in ds) { S.revFilter = 'all'; S.revSrc = 'all'; } if ('gifttab' in ds) S.orderTab = 'gift'; S.view = ds.view || ds.go; try { history.replaceState(null, '', '#' + S.view); } catch (err) {} render(); window.scrollTo(0, 0); }
    else if (ds.push) ({ on: pushOn, off: pushOff, test: pushTest })[ds.push]();
    else if ('install' in ds) { if (installEvt) { installEvt.prompt(); installEvt = null; } }
    else if (ds.range) { S.range = +ds.range; $$('#range button').forEach(b => b.classList.toggle('active', b === t)); loadAll(); }
    else if ('closeDrawer' in ds) closeDrawer();
    else if (ds.deliver) { const p = ds.deliver.split('|'); toggleDelivered(p[0], p[1]); }
    else if ('pnew' in ds) productDrawer(null);
    else if (ds.product) productDrawer(ds.product);
    else if ('psave' in ds) saveProduct(ds.psave || null);
    else if (ds.pdel) { if (confirm('Да изтрия ли този продукт завинаги? Ако искате само да го скриете, изберете състояние „Скрит“.')) guard(D.remove('products', ds.pdel)).then(() => { S.products = S.products.filter(p => p.id !== ds.pdel); closeDrawer(); render(); toast('Продуктът е изтрит'); }); }
    else if ('plnew' in ds) planDrawer(null);
    else if (ds.plan) planDrawer(ds.plan);
    else if ('plsave' in ds) savePlan(ds.plsave || null);
    else if (ds.pldel) { if (confirm('Да изтрия ли този план завинаги?')) guard(D.remove('plans', ds.pldel)).then(() => { S.plans = S.plans.filter(p => p.id !== ds.pldel); closeDrawer(); render(); toast('Планът е изтрит'); }); }
    else if ('bnsave' in ds) saveBanner();
    else if (ds.order) orderDrawer(ds.order);
    else if (ds.sub) subDrawer(ds.sub);
    else if (ds.ofilter) { S.orderFilter = ds.ofilter; render(); }
    else if (ds.otab) { S.orderTab = ds.otab; render(); }
    else if (ds.ocalled) { const at = new Date().toISOString(); guard(D.update('orders', ds.ocalled, { office_called_at: at })).then(() => { patchLocal(S.orders, ds.ocalled, { office_called_at: at }); render(); toast('Отбелязано — ще напомня пак след ' + OFFICE_WAIT_DAYS + ' дни, ако пратката още стои'); }); }
    else if (ds.ochecked) { const at = new Date().toISOString(); guard(D.update('orders', ds.ochecked, { office_called_at: at })).then(() => { patchLocal(S.orders, ds.ochecked, { office_called_at: at }); render(); toast('Отбелязано — ще предупредя пак след ' + STUCK_DAYS + ' дни, ако няма движение'); }); }
    else if (ds.oper) { S.ostat.preset = ds.oper; render(); }
    else if ('csv' in ds) csv(ds.csv);
    else if ('xlsx' in ds) statsXlsx();
    else if ('ics' in ds) ics();
    else if (ds.cal) { S.calMonth = new Date(S.calMonth.getFullYear(), S.calMonth.getMonth() + (+ds.cal), 1); render(); }
    else if (ds.ostatus) guard(D.update('orders', ds.id, { status: ds.ostatus })).then(() => { patchLocal(S.orders, ds.id, { status: ds.ostatus }); render(); orderDrawer(ds.id); toast('Статусът е сменен'); });
    else if (ds.oship) {
      const v = ds.clear ? '' : $('#oShip').value;
      if (!ds.clear && !v) { toast('Изберете дата'); return; }
      const patch = { ship_date: v || null, ship_reminded_on: null };
      guard(D.update('orders', ds.oship, patch)).then(() => { patchLocal(S.orders, ds.oship, patch); render(); orderDrawer(ds.oship); toast(v ? 'Датата е запазена — ще напомня предния ден' : 'Датата е махната'); });
    }
    else if (ds.oedit) editItems(ds.oedit);
    else if ('oadd' in ds) addItem(ds.oadd);
    else if (ds.oq) { const p = ds.oq.split('|'), it = S.oe && S.oe.items[+p[0]]; if (it) { it.qty = Math.min(999, Math.max(1, (+it.qty || 1) + (+p[1]))); paintItems('[data-oq="' + ds.oq + '"]'); } }
    else if (ds.orm) { if (S.oe) { S.oe.items.splice(+ds.orm, 1); paintItems('[data-oadd]'); } }
    else if (ds.osave) saveItems(ds.osave);
    else if ('ocancel' in ds) { S.oe = null; paintItems('[data-oedit]'); }
    else if (ds.onote) { const v = $('#oNote').value; guard(D.update('orders', ds.onote, { admin_note: v })).then(() => { patchLocal(S.orders, ds.onote, { admin_note: v }); toast('Бележката е запазена'); }); }
    else if (ds.odel) { if (confirm('Да изтрия ли тази поръчка завинаги? Това не може да се върне.')) guard(D.remove('orders', ds.odel)).then(() => { S.orders = S.orders.filter(o => o.id !== ds.odel); closeDrawer(); render(); toast('Поръчката е изтрита'); }); }
    else if (ds.sstatus) guard(D.update('subscriptions', ds.id, { status: ds.sstatus })).then(() => { patchLocal(S.subs, ds.id, { status: ds.sstatus }); render(); subDrawer(ds.id); toast('Статусът е сменен'); });
    else if (ds.ssave) {
      const patch = { delivery_day: +$('#sDay').value || null, started_on: $('#sStart').value || null, admin_note: $('#sNote').value };
      guard(D.update('subscriptions', ds.ssave, patch)).then(() => { patchLocal(S.subs, ds.ssave, patch); render(); subDrawer(ds.ssave); toast('Запазено'); });
    }
    else if (ds.sdel) { if (confirm('Да изтрия ли този абонамент завинаги?')) guard(D.remove('subscriptions', ds.sdel)).then(() => { S.subs = S.subs.filter(s => s.id !== ds.sdel); closeDrawer(); render(); toast('Абонаментът е изтрит'); }); }
    else if (ds.wdone || ds.wback) { const id = ds.wdone || ds.wback, at = ds.wdone ? new Date().toISOString() : null; guard(D.update('stock_alerts', id, { notified_at: at })).then(() => { patchLocal(S.alerts, id, { notified_at: at }); render(); toast(at ? 'Отбелязан като уведомен' : 'Върнат при чакащите'); }).catch(() => {}); }
    else if (ds.wdel) { if (confirm('Да изтрия ли това записване? Човекът няма да бъде уведомен.')) guard(D.remove('stock_alerts', ds.wdel)).then(() => { S.alerts = S.alerts.filter(a => a.id !== ds.wdel); render(); }).catch(() => {}); }
    else if (ds.msgread) guard(D.update('messages', ds.msgread, { status: 'read' })).then(() => { patchLocal(S.msgs, ds.msgread, { status: 'read' }); render(); });
    else if (ds.msgdel) { if (confirm('Да изтрия ли това запитване?')) guard(D.remove('messages', ds.msgdel)).then(() => { S.msgs = S.msgs.filter(m => m.id !== ds.msgdel); render(); }); }
    else if (ds.rvf) { S.revFilter = ds.rvf; render(); }
    else if (ds.rvsrc) { S.revSrc = ds.rvsrc; render(); }
    else if (ds.rvst) {
      const patch = { status: ds.st, updated_at: new Date().toISOString() };
      guard(D.update('reviews', ds.rvst, patch)).then(() => { patchLocal(S.reviews, ds.rvst, patch); render(); toast(ds.st === 'approved' ? 'Отзивът е публикуван на сайта' : 'Отзивът е скрит от сайта'); });
    }
    else if (ds.rvreply) {
      const v = ($('#rvReply-' + ds.rvreply) || {}).value || '', patch = { reply: v.trim() || null, reply_at: v.trim() ? new Date().toISOString() : null };
      guard(D.update('reviews', ds.rvreply, patch)).then(() => { patchLocal(S.reviews, ds.rvreply, patch); toast(patch.reply ? 'Отговорът е запазен' : 'Отговорът е махнат'); });
    }
    else if (ds.rvdel) { if (confirm('Да изтрия ли този отзив завинаги? (Ако само не искате да се вижда, натиснете „Скрий“.)')) guard(D.remove('reviews', ds.rvdel)).then(() => { S.reviews = S.reviews.filter(r => r.id !== ds.rvdel); render(); toast('Отзивът е изтрит'); }); }
    else if (ds.rvlink) revLinks(ds.rvlink, t);
    else if ('rvcopy' in ds) { (navigator.clipboard ? navigator.clipboard.writeText(S.revText || '') : Promise.reject()).then(() => markShared(S.revOrder, 'copy', 'Съобщението е копирано — отбелязах го в поръчката'), () => toast('Копирането не успя — маркирайте линка ръчно')); }
    else if (ds.rvsent) markShared(S.revOrder, ds.rvsent);   // връзката към Viber / SMS се отваря нормално
    else if (ds.cf) { S.codeFilter = ds.cf; render(); }
    else if ('cgen' in ds) genCodes(t);
    else if (ds.ccopy) copyText(ds.ccopy, 'Кодът ' + ds.ccopy + ' е копиран');
    else if ('ccopyall' in ds) copyText(S.codeFresh.join('\n'), S.codeFresh.length === 1 ? 'Кодът е копиран' : 'Копирани са ' + S.codeFresh.length + ' кода');
    else if (ds.ctoggle) {
      const c = S.codes.find(x => x.id === ds.ctoggle); if (!c) return;
      const patch = { active: !c.active };
      guard(D.update('discount_codes', c.id, patch)).then(() => { patchLocal(S.codes, c.id, patch); render(); toast(patch.active ? 'Кодът ' + c.code + ' е пуснат отново' : 'Кодът ' + c.code + ' е спрян — вече не може да се използва'); });
    }
    else if (ds.cedit) codeDrawer(ds.cedit);
    else if (ds.csave) saveCode(ds.csave);
    else if (ds.cdel) { const c = S.codes.find(x => x.id === ds.cdel); if (c && confirm('Да изтрия ли кода ' + c.code + ' завинаги?')) guard(D.remove('discount_codes', c.id)).then(() => { S.codes = S.codes.filter(x => x.id !== c.id); closeDrawer(); render(); toast('Кодът е изтрит'); }); }
    else if ('cxlsx' in ds) codesXlsx();
    else if ('rvsetsave' in ds) saveRvSet();
    else if ('xmsave' in ds) saveXmas();
    else if ('nysave' in ds) saveNewYear();
    else if (ds.mtab) { S.mailTab = ds.mtab; render(); }
    else if (ds.mswitch) switchMail(ds.mswitch);
    else if (ds.mprev) mailPreview(ds.mprev);
    else if (ds.mlog) { S.mailTab = 'log'; S.mailKind = ds.mlog; S.mailSearch = ''; S.mailMax = 100; render(); window.scrollTo(0, 0); }
    else if (ds.mkind) { S.mailKind = ds.mkind; S.mailMax = 100; render(); }
    else if ('mmore' in ds) { S.mailMax += 200; const y = window.scrollY; render(); window.scrollTo(0, y); }
    else if ('mthanks' in ds) saveThanks();
    else if (ds.mesave) saveEdit(ds.mesave);
    else if (ds.meprev) previewEdit(ds.meprev, t);
    else if (ds.mereset) resetEdit(ds.mereset);
    else if (ds.moptdel) { const x = S.optouts.find(v => v.id === ds.moptdel); if (x && confirm('Да махна ли ' + x.email + ' от отписаните? Клиентът пак ще може да получава покани и отстъпки.')) guard(D.remove('email_optouts', x.id)).then(() => { S.optouts = S.optouts.filter(v => v.id !== x.id); render(); loadMail(true); toast('Адресът е махнат от отписаните'); }); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && oeLeave()) closeDrawer();
    if (e.key === 'Enter' && e.target.matches && e.target.matches('tr.rowlink')) e.target.click();
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'codeSrc') { S.codeSrc = e.target.value; render(); return; }
    if (e.target.id !== 'osFrom' && e.target.id !== 'osTo') return;
    if (!$('#osFrom').value || !$('#osTo').value) return;
    S.ostat = { preset: 'custom', from: $('#osFrom').value, to: $('#osTo').value };
    render();
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'codeSearch') {
      S.codeSearch = e.target.value; const pos = e.target.selectionStart; render();
      const n = $('#codeSearch'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return;
    }
    if (e.target.id === 'mailSearch') {
      S.mailSearch = e.target.value; S.mailMax = 100; const pos = e.target.selectionStart; render();
      const n = $('#mailSearch'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return;
    }
    if (e.target.id !== 'orderSearch') return;
    S.orderSearch = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const n = $('#orderSearch'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
  });
  /* --- смяна на парола --- */
  $('#pwBtn').addEventListener('click', () => {
    openDrawer(`<div class="drawer__head"><div><h2>Смяна на парола</h2><span class="note">за входа в админ панела</span></div><button class="drawer__close" data-close-drawer aria-label="Затвори">✕</button></div>
      <form id="pwForm" style="display:flex;flex-direction:column;gap:1rem">
        <label class="field">Нова парола<input type="password" name="p1" autocomplete="new-password" minlength="8" required /></label>
        <label class="field">Повторете новата парола<input type="password" name="p2" autocomplete="new-password" minlength="8" required /></label>
        <p class="note">Поне 8 знака. След смяната оставате влезли на това устройство.</p>
        <p class="login__error" id="pwError" role="alert" hidden></p>
        <div class="actions"><button type="submit" class="btn btn--primary btn--sm">Запази новата парола</button></div>
      </form>`);
  });
  document.addEventListener('input', e => {
    const box = e.target.closest && e.target.closest('[data-edit]'); if (!box) return;
    if (e.target.dataset.ef === 'holiday') return changeHoliday();
    S.mailDraft[box.dataset.edit] = readEdit(box.dataset.edit); box.querySelector('[data-dirty]').hidden = false;
  });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'optForm') return;
    e.preventDefault();
    const email = e.target.email.value.trim().toLowerCase();
    if (S.optouts.some(x => x.email === email)) return toast('Този адрес вече е отписан');
    guard(D.adminInsert('email_optouts', { email, source: 'admin' })).then(() => D.select('email_optouts')).then(list => { S.optouts = list; render(); loadMail(true); toast('Адресът е отписан'); }).catch(() => {});
  });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'pwForm') return;
    e.preventDefault();
    const f = e.target, err = $('#pwError'), btn = f.querySelector('button[type="submit"]');
    const show = m => { err.textContent = m; err.hidden = false; };
    err.hidden = true;
    if (f.p1.value !== f.p2.value) return show('Двете пароли не съвпадат.');
    btn.disabled = true;
    D.updatePassword(f.p1.value).then(() => { closeDrawer(); toast('Паролата е сменена'); })
      .catch(er => { if (er && er.auth) showLogin(er.message); else show(er && er.message || 'Паролата не беше сменена.'); })
      .finally(() => { btn.disabled = false; });
  });

  $('#refreshBtn').addEventListener('click', () => loadAll().then(() => toast('Данните са обновени')));

  /* менюто на компютър: светлата плочка се плъзга до избрания таб; ако табовете не се побират по височина, краят избледнява */
  function sidePaint(follow) {
    const nav = $('#nav'), pill = $('.side__pill', nav), act = $('button.active', nav);
    if (!pill || !act || !act.offsetHeight || getComputedStyle(pill).display === 'none') return;
    const extra = nav.classList.contains('can-scroll') ? 26 : 0;
    nav.classList.toggle('can-scroll', nav.scrollHeight - extra > nav.clientHeight + 2);
    pill.style.height = act.offsetHeight + 'px'; pill.style.transform = 'translateY(' + act.offsetTop + 'px)';
    if (follow && nav.scrollHeight > nav.clientHeight + 2 && (act.offsetTop < nav.scrollTop || act.offsetTop + act.offsetHeight > nav.scrollTop + nav.clientHeight - 30))
      nav.scrollTop = act.offsetTop - nav.clientHeight / 2;
    if (!nav.classList.contains('has-pill')) requestAnimationFrame(() => nav.classList.add('has-pill'));
  }
  if ('ResizeObserver' in window) new ResizeObserver(() => sidePaint()).observe($('#nav'));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => sidePaint());

  /* ====================================================================== рисуване */
  function render() {
    const views = { home: viewHome, orders: viewOrders, ships: viewShips, subs: viewSubs, calendar: viewCalendar, messages: viewMessages, reviews: viewReviews, waits: viewWaits, codes: viewCodes, emails: viewEmails, xmas: viewXmas, stats: viewStats, carts: viewCarts, products: viewProducts, plans: viewPlans };
    $('#viewTitle').textContent = TITLES[S.view];
    $('#range').hidden = !(S.view === 'home' || S.view === 'stats' || S.view === 'carts');
    $$('#nav button').forEach(b => b.classList.toggle('active', b.dataset.view === S.view));
    const navEl = document.getElementById('nav'), act = navEl && navEl.querySelector('button.active');      /* на телефон: избраният таб да се вижда в лентата */
    if (act && navEl.scrollWidth > navEl.clientWidth) navEl.scrollTo({ left: Math.max(0, act.offsetLeft - navEl.offsetLeft - 44), behavior: 'smooth' });
    sidePaint(true);
    const badges = { orders: S.orders.filter(o => o.status === 'new').length + giftDue().filter(o => o.status !== 'new').length, subs: S.subs.filter(s => s.status === 'new').length,
                     messages: S.msgs.filter(m => m.status === 'new').length, reviews: S.reviews.filter(r => r.status === 'pending').length, waits: waitCalls().length, calendar: reminders().filter(x => x.late || x.today).length,
                     ships: S.shipments.filter(s => s.final && !s.delivered_at && !s.cancelled_at && s.env !== 'demo').length + officeWaits().length + stuckShips().length };
    $$('[data-badge]').forEach(i => { const n = badges[i.dataset.badge] || 0; i.textContent = n; i.classList.toggle('on', n > 0); });
    $('#view').innerHTML = views[S.view]();
    if (S.view === 'ships') autoTrack(S.shipments);
  }

  /* ====================================================================== примерни данни (само в демо режим) */
  $('#seedBtn').addEventListener('click', () => {
    if (D.mode !== 'demo') return;
    let seed = 20261116; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const pick = (arr, w) => { if (!w) return arr[Math.floor(rnd() * arr.length)]; let r = rnd() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; } return arr[0]; };
    const names = ['Иван Петров', 'Мария Георгиева', 'Георги Димитров', 'Елена Николова', 'Стефан Тодоров', 'Десислава Иванова', 'Николай Стоянов', 'Виктория Маринова', 'Петър Колев', 'Анна Христова'];
    const towns = ['гр. Плевен, ул. Примерна 12', 'гр. Ловеч, ж.к. Здравец, бл. 3', 'гр. София, ул. Тестова 45, ап. 8', 'гр. Троян, ул. Образцова 7', 'гр. Велико Търново, ул. Демо 21'];
    const catalog = [['Ябълки Фуджи', '5 кг', 10], ['Ябълки Пинова', '10 кг', 20], ['Свежи ябълки (микс)', '5 кг', 10], ['Натурален ябълков сок', '10 € / бр.', 10], ['Ябълки Златна превъзходна', '10 кг', 20], ['Ябълки Флорина', '5 кг', 10]];
    const clickPool = ['Меню › Магазин', 'Начален екран › Към магазина', 'Магазин › Поръчай', 'Магазин › Сок и други', 'Галерия › Снимка', 'Меню › Галерия', 'В медиите › Пусни видеото „От търговец до овощар“',
      'Абонамент › Абонирай се', 'Обекти › Виж в Google Maps', 'Плаващ бутон › Viber', 'Меню › Контакти', 'Блог › Статия: Кой сорт ябълка да изберете?', 'Кошница › Завърши поръчката', 'Начален екран › Нашата история'];
    const events = [], orders = [], now = Date.now();
    const vids = [];
    for (let d = 89; d >= 0; d--) {
      const day = new Date(now - d * 86400000); const wk = day.getDay();
      const n = Math.round((7 + rnd() * 9) * (wk === 0 || wk === 6 ? 1.35 : 1) * (1 + (89 - d) / 220));
      for (let k = 0; k < n; k++) {
        const t = new Date(day); t.setHours(pick([8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22], [2, 3, 5, 5, 4, 3, 3, 3, 4, 6, 8, 9, 7, 3]), Math.floor(rnd() * 60), Math.floor(rnd() * 60));
        if (t.getTime() > now) continue;
        const sid = 's' + d + '_' + k, ret = vids.length > 5 && rnd() < .22;
        const vid = ret ? pick(vids) : 'v' + d + '_' + k; if (!ret) vids.push(vid);
        const device = pick(['mobile', 'desktop', 'tablet'], [62, 30, 8]);
        const ref = pick(['direct', 'google.com', 'facebook.com', 'instagram.com', 'agri.bg'], [40, 25, 20, 10, 5]);
        const base = { session_id: sid, visitor_id: vid, device, referrer: ref, path: 'index.html' };
        const ev = (off, type, name, data) => events.push(Object.assign({ id: D.uid(), created_at: new Date(t.getTime() + off * 1000).toISOString(), type, name: name || null, data: data || null }, base));
        ev(0, 'visit', null, { ret, w: device === 'mobile' ? 390 : 1440 });
        const bounce = rnd() < .24;
        const dwell = { hero: bounce ? 3 + Math.floor(rnd() * 5) : 5 + Math.floor(rnd() * 12) }, clicks = {};
        if (!bounce) {
          [['story', .72, 55], ['values', .55, 18], ['shop', .6, 80], ['subscribe', .36, 30], ['gallery', .33, 45], ['media', .2, 40], ['blog', .16, 25], ['locations', .2, 22], ['contact', .13, 20]]
            .forEach(s => { if (rnd() < s[1]) dwell[s[0]] = 3 + Math.floor(rnd() * s[2]); });
          const nc = Math.floor(rnd() * 5);
          for (let c = 0; c < nc; c++) { const l = pick(clickPool, [9, 8, 9, 4, 6, 4, 3, 4, 3, 3, 2, 2, 3, 3]); clicks[l] = (clicks[l] || 0) + 1; }
        }
        const dur = Object.keys(dwell).reduce((a, x) => a + dwell[x], 0);
        ev(dur, 'beat', null, { dur, dwell, clicks, scroll: bounce ? Math.floor(rnd() * 12) : 20 + Math.floor(rnd() * 80) });
        if (!bounce && dwell.shop && rnd() < .3) {
          const it = pick(catalog), qty = 1 + Math.floor(rnd() * 2);
          const cart = [{ n: it[0] + ' · ' + it[1].split(' · ')[0], q: qty, p: it[2] }];
          if (rnd() < .3) { const it2 = pick(catalog); cart.push({ n: it2[0] + ' · ' + it2[1], q: 1, p: it2[2] }); }
          const total = cart.reduce((a, c) => a + c.q * c.p, 0);
          ev(dur + 5, 'cart', 'add', { item: it[0], qty, cart, total });
          if (rnd() < .55) {
            ev(dur + 20, 'checkout_open', null, { cart, total });
            if (rnd() < .6) {
              const code = 'UY-' + Math.floor(rnd() * 1e9).toString(36).toUpperCase().slice(0, 5).padStart(5, '7');
              ev(dur + 70, 'order', code, { total, items: cart.length });
              const pickup = rnd() < .25, age = d;
              orders.push({ id: D.uid(), created_at: new Date(t.getTime() + (dur + 70) * 1000).toISOString(), code, customer_name: pick(names), phone: '0888 ' + (100 + Math.floor(rnd() * 899)) + ' ' + (100 + Math.floor(rnd() * 899)),
                email: rnd() < .5 ? 'klient' + Math.floor(rnd() * 99) + '@example.com' : null, delivery: pickup ? 'pickup' : 'address', address: pickup ? null : pick(towns),
                pickup_place: pickup ? pick(['с. Умаревци (обект 1)', 'с. Брестовец, Плевен (обект 2)', 'с. Калейца, на пътя за Троян (обект 3)']) : null,
                note: rnd() < .2 ? 'Моля, обадете се преди доставка.' : null, items: cart.map(c => ({ name: c.n.split(' · ')[0], meta: c.n.split(' · ')[1] || '', qty: c.q, price: c.p })), total,
                status: age === 0 ? 'new' : age < 2 ? pick(['new', 'confirmed']) : age < 5 ? pick(['confirmed', 'shipped']) : pick(['done', 'done', 'done', 'cancelled'], [5, 5, 5, 2]), admin_note: null, session_id: sid });
            }
          }
        }
      }
    }
    const iso = off => { const x = today0(); x.setDate(x.getDate() + off); return dayKey(x); };
    const tday = today0().getDate();
    const dayIn = off => { const x = today0(); x.setDate(x.getDate() + off); return Math.min(28, x.getDate()); };
    const subs = [
      { plan: 'Семеен — 10 кг / месец', price: 18, kg: 10, customer_name: 'Мария Георгиева', phone: '0888 111 222', email: 'maria@example.com', address: 'гр. Плевен, ул. Примерна 12', status: 'active', delivery_day: dayIn(0), started_on: iso(-70) },
      { plan: 'Стандарт — 5 кг / месец', price: 10, kg: 5, customer_name: 'Георги Димитров', phone: '0888 333 444', email: null, address: 'гр. Ловеч, ж.к. Здравец, бл. 3', status: 'active', delivery_day: dayIn(3), started_on: iso(-40) },
      { plan: 'Бизнес — 30 кг / месец', price: 48, kg: 30, customer_name: 'Ресторант „Демо“', phone: '0888 555 666', email: 'office@example.com', address: 'гр. Троян, ул. Образцова 7', status: 'active', delivery_day: dayIn(-4), started_on: iso(-100) },
      { plan: 'Семеен — 10 кг / месец', price: 18, kg: 10, customer_name: 'Елена Николова', phone: '0888 777 888', email: null, address: 'гр. София, ул. Тестова 45', status: 'new', delivery_day: null, started_on: null, start_pref: 'Следващия месец' },
      { plan: 'Стандарт — 5 кг / месец', price: 10, kg: 5, customer_name: 'Петър Колев', phone: '0888 999 000', email: null, address: 'гр. Велико Търново, ул. Демо 21', status: 'paused', delivery_day: 15, started_on: iso(-120) }
    ].map((s, i) => Object.assign({ id: D.uid(), created_at: new Date(now - (20 - i * 3) * 86400000).toISOString(), admin_note: null, start_pref: null }, s));
    const msgs = [
      { customer_name: 'Николай Стоянов', phone: '0888 121 212', email: null, message: 'Здравейте, предлагате ли доставка на 50 кг за заведение всяка седмица?', status: 'new' },
      { customer_name: 'Анна Христова', phone: null, email: 'anna@example.com', message: 'Имате ли още от сорта Флорина и до кога?', status: 'new' },
      { customer_name: 'Стефан Тодоров', phone: '0888 343 434', email: null, message: 'Много вкусен сок, благодаря! Кога ще има нова партида?', status: 'read' }
    ].map((m, i) => Object.assign({ id: D.uid(), created_at: new Date(now - (i * 2 + 1) * 43200000).toISOString() }, m));
    /* по-старите абонаментни доставки вече са „изпратени“; последните остават за напомняне */
    const sent = [], lim = today0(); lim.setDate(lim.getDate() - 6);
    subs.filter(s => s.status === 'active').forEach(s => {
      const first = parseDay(s.started_on);
      for (let i = 0; i < 5; i++) {
        const dd = clampDay(today0().getFullYear(), today0().getMonth() - i, s.delivery_day);
        if (dd >= first && dd < lim) sent.push({ id: D.uid(), created_at: dd.toISOString(), subscription_id: s.id, due_date: dayKey(dd), note: null });
      }
    });
    orders.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 3).forEach(o => { o.status = 'new'; });
    D.demoReplace('events', events); D.demoReplace('orders', orders); D.demoReplace('subscriptions', subs);
    D.demoReplace('messages', msgs); D.demoReplace('sub_deliveries', sent);
    S.calMonth = null;
    loadAll().then(() => toast('Заредени са примерни данни'));
  });

  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TITLES[h] && !appEl.hidden) { S.view = h; loadAll(); } });

  start();
})();
