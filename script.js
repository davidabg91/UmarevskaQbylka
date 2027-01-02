/* ===================== УМАРЕВСКА ЯБЪЛКА ===================== */

/* ---------- FX SETUP ---------- */
const root = document.documentElement;
const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FX = !RM;
if (FX) root.classList.add('fx');
/* Коледа: шапка на надписа в hero, снеговалеж и сняг по бутоните. Собственикът ги управлява от панела (таб „Коледа“):
   site_settings 'xmas' = { mode: 'auto' | 'on' | 'off', hat, snow, buttons, panel } — всяко се изключва поотделно;
   'auto' = от 1 декември до 7 януари.
   Изключено → сайтът е точно какъвто беше без украсата. Последната настройка се помни в браузъра, за да не проблясне
   спряна украса; актуалната идва от базата преди края на входната анимация (виж umBootWait по-долу). */
const XMAS_KEY = 'um_xmas';
const XMAS = { hat: false, snow: false, buttons: false, panel: false };
function xmasApply(cfg) {
  cfg = cfg || {};
  const d = new Date(), m = d.getMonth(), season = m === 11 || (m === 0 && d.getDate() <= 7);
  const on = cfg.mode === 'on' || (cfg.mode !== 'off' && season);
  XMAS.hat = on && cfg.hat !== false; XMAS.snow = on && cfg.snow !== false;
  XMAS.buttons = on && cfg.buttons !== false; XMAS.panel = on && cfg.panel !== false;
  root.classList.toggle('xmas', XMAS.hat);
}
xmasApply((() => { try { return JSON.parse(localStorage.getItem(XMAS_KEY)); } catch (e) { return null; } })());
const clamp01 = v => Math.min(1, Math.max(0, v));

/* Заглавия: разделяне на думи (маска + изплуване) и на букви за hero */
(function splitText() {
  let i = 0;
  function walk(node) {
    Array.from(node.childNodes).forEach(child => {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span');
          w.className = 'w';
          const inner = document.createElement('span');
          inner.className = 'w__i';
          inner.style.setProperty('--i', i++);
          inner.textContent = part;
          w.appendChild(inner);
          frag.appendChild(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1) {
        walk(child);
      }
    });
  }
  document.querySelectorAll('[data-split]').forEach(el => { i = 0; walk(el); });

  document.querySelectorAll('.hero__line').forEach((line, li) => {
    line.querySelectorAll('[data-chars]').forEach(word => {
      const keep = word.querySelector('.hero__hat');
      if (keep) keep.remove();
      const chars = Array.from(word.textContent.trim());
      word.textContent = '';
      word.style.setProperty('--n', chars.length);
      chars.forEach((c, ci) => {
        const s = document.createElement('span');
        s.className = 'ch';
        s.setAttribute('aria-hidden', 'true');
        s.style.setProperty('--ci', ci);
        s.style.setProperty('--li', li);
        s.textContent = c;
        word.appendChild(s);
      });
      if (keep) word.appendChild(keep);
    });
  });
})();

/* ---------- ЯБЪЛКАТА (входната анимация) ----------
   Кремава завеса с „дупка“ във форма на ябълка и два канта — червен и златен. Рисува се върху едно платно:
   с CSS маски телефонът прерисуваше три слоя на цял екран на всеки кадър и анимацията насичаше.
   Връща null, ако браузърът не може — тогава завесата просто избледнява. */
function appleIris(box) {
  const EXTRA = 160;                                     /* запас под долния ръб, вж. .preloader в styles.css */
  const MS = 2050;
  let c, x, bg, apple, W = 0, H = 0, VW = 0, D = 1, red, gold, size = 0, raf = 0;
  const cs = getComputedStyle(root), col = (n, d) => cs.getPropertyValue(n).trim() || d;
  const RED = col('--red', '#c1272d'), GOLD = col('--gold', '#e9b949'), CREAM = col('--cream', '#faf6ef'), CREAM2 = col('--cream-2', '#f3eadb');

  /* същото като linear-gradient(150deg, …) върху целия екран */
  function slant(stops) {
    const a = 150 * Math.PI / 180, L = (Math.abs(W * Math.sin(a)) + Math.abs(H * Math.cos(a))) / 2, dx = Math.sin(a) * L, dy = -Math.cos(a) * L;
    const g = x.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
    stops.forEach(s => g.addColorStop(s[0], s[1]));
    return g;
  }
  function setup() {
    W = box.offsetWidth; H = box.offsetHeight; VW = window.innerWidth;   /* VW е с лентата за превъртане, като vmin/vmax */
    const full = H + EXTRA;
    D = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4e6 / (W * full)));
    c.width = Math.round(W * D); c.height = Math.round(full * D);
    c.style.width = W + 'px'; c.style.height = full + 'px';
    /* фонът на завесата се смята веднъж и после само се копира */
    bg.width = c.width; bg.height = c.height;
    const b = bg.getContext('2d');
    b.setTransform(D, 0, 0, D, 0, 0);
    b.fillStyle = CREAM2; b.fillRect(0, 0, W, full);
    b.translate(W / 2, H * .45); b.scale(W * .6, H * .55);
    const g = b.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, '#fffaf0'); g.addColorStop(.6, CREAM); g.addColorStop(1, CREAM2);
    b.fillStyle = g; b.beginPath(); b.arc(0, 0, 1, 0, 6.2832); b.fill();
    red = slant([[0, '#d6383e'], [.55, RED], [1, '#a92026']]);
    gold = slant([[0, '#f6d77a'], [1, GOLD]]);
  }
  /* ябълката е в координати 0–100, а ширината ѝ (w) обхваща 120 единици, центърът е 50,50 */
  function within(w) {
    const s = w / 120, p = new Path2D();
    p.addPath(apple, new DOMMatrix([s, 0, 0, s, W / 2 - 50 * s, H / 2 - 50 * s]));
    x.clip(p);
  }
  function draw(w) {
    size = w;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'copy'; x.drawImage(bg, 0, 0);
    if (w < 1) return;
    /* всяка следваща ябълка е само вътре в предишната: червено → злато → прозрачно */
    x.save();
    x.setTransform(D, 0, 0, D, 0, 0);
    x.globalCompositeOperation = 'source-over';
    within(w); x.fillStyle = red; x.fillRect(0, 0, W, H + EXTRA);
    within(w * .9); x.fillStyle = gold; x.fillRect(0, 0, W, H + EXTRA);
    within(w * .82); x.clearRect(0, 0, W, H + EXTRA);
    x.restore();
  }

  /* cubic-bezier като в CSS */
  const bez = (a, b, c1, d) => t => {
    let lo = 0, hi = 1, u = t;
    for (let i = 0; i < 20; i++) { u = (lo + hi) / 2; if (3 * (1 - u) * (1 - u) * u * a + 3 * (1 - u) * u * u * c1 + u * u * u < t) lo = u; else hi = u; }
    return 3 * (1 - u) * (1 - u) * u * b + 3 * (1 - u) * u * u * d + u * u * u;
  };
  const soft = bez(.42, 0, .58, 1);
  /* [момент, ширина на ябълката, плавност до следващия]: изскача, свива се леко, „вдишва“ и полита към зрителя */
  const keys = () => {
    const lo = Math.min(VW, H) / 100, hi = Math.max(VW, H) / 100;
    return [[.13, 0, bez(.2, .9, .25, 1)], [.36, 52 * lo, soft], [.45, 45 * lo, soft], [.55, 47 * lo, bez(.72, 0, .86, .14)], [1, 350 * hi]];
  };

  try {
    c = document.createElement('canvas'); c.className = 'preloader__iris'; c.setAttribute('aria-hidden', 'true');
    x = c.getContext('2d'); bg = document.createElement('canvas');
    apple = new Path2D('M50 23C44 15 30 13 21 21C10 31 10 51 18 67C24 79 34 87 43 85C47 84 49 82 50 82C51 82 53 84 57 85C66 87 76 79 82 67C90 51 90 31 79 21C70 13 56 15 50 23Z');
    apple.addPath(new Path2D('M52 18C65 18 73 10 73 -1C60 -1 52 7 52 18Z'));
    setup(); draw(0);
    box.insertBefore(c, box.firstChild);
    box.classList.add('preloader--cv');
  } catch (e) { return null; }

  /* смяна на височината (лентите на браузъра) не мести нищо — платното има запас; при завъртане се прави наново */
  const onResize = () => { if (box.offsetWidth !== W || box.offsetHeight > H + EXTRA || (!raf && box.offsetHeight !== H)) { setup(); draw(size); } };
  window.addEventListener('resize', onResize, { passive: true });
  return {
    play() {
      const t0 = performance.now();
      const step = () => {
        const q = Math.min(1, (performance.now() - t0) / MS), K = keys();
        let i = 0;
        while (i < K.length - 2 && q >= K[i + 1][0]) i++;
        const a = K[i], z = K[i + 1];
        draw(q <= a[0] ? a[1] : a[1] + (z[1] - a[1]) * a[2]((q - a[0]) / (z[0] - a[0])));
        if (q < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    },
    remove() { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); c.remove(); c.width = bg.width = 0; }
  };
}

/* ---------- PRELOADER ----------
   Входната анимация (ябълката, после hero) тръгва чак когато всичко нужно за нея е готово: шрифтовете, логото,
   видеото (заредено достатъчно, за да върви без спиране, и вече показва кадри), самата страница и магазинът
   от базата — и браузърът е „спокоен“ (няколко поредни гладки кадъра). Иначе зареждането се вклинява
   в анимацията и тя насича. Таван (CAP, от отварянето на страницата): при много бавна връзка сайтът
   все пак се отваря. Друг код добавя свое чакане с window.umBootWait(promise), а тежка работа, дошла
   по време на анимацията, отлага с umAfterIntro(fn). */
const bootWaits = [];
window.umBootWait = p => { bootWaits.push(Promise.resolve(p).catch(() => {})); };
/* коледната настройка от базата (при грешка остава запомнената) */
if (window.UMData && UMData.mode !== 'off') window.umBootWait(
  UMData.publicSelect('site_settings', { filters: [['key', 'eq', 'xmas']], order: 'key.asc' }).then(rows => {
    const cfg = (rows && rows[0] && rows[0].value) || {};
    try { localStorage.setItem(XMAS_KEY, JSON.stringify(cfg)); } catch (e) {}
    xmasApply(cfg);
    document.dispatchEvent(new Event('xmaschange'));
  }));
let introBusyUntil = 0;
const umAfterIntro = fn => { const w = introBusyUntil - performance.now(); if (w > 0) setTimeout(fn, w); else fn(); };
(function() {
  const preloader = document.getElementById('preloader');
  const heroVideo = document.querySelector('.hero__video');
  let loaded = false;
  /* идваме от друга страница на сайта (класът се слага в <head>) → вместо ябълката се вдига завесата с логото */
  const INNER = root.classList.contains('inner');
  const CAP = heroVideo ? (INNER ? 4000 : 9000) : 3500;
  const iris = FX && !INNER && preloader ? appleIris(preloader) : null;

  function removePreloader() {
    if (loaded) return;
    loaded = true;
    /* ябълката (2,05 с) + входът на hero; през това време не се рисува нищо тежко */
    const introMs = FX ? (INNER ? 1600 : 3900) : 0;
    introBusyUntil = performance.now() + introMs;
    document.dispatchEvent(new Event('preloaderDone'));
    /* край на входа: чак тогава излиза лентата за бисквитките (um-track.js) */
    setTimeout(() => { window.umIntroDone = true; root.classList.add('intro-done'); document.dispatchEvent(new Event('introDone')); }, Math.max(introMs, 500));
    if (preloader) {
      preloader.classList.add('fade-out');
      if (iris) iris.play();
      document.body.classList.remove('loading');
      setTimeout(() => {
        preloader.style.display = 'none';
        if (iris) iris.remove();
      }, FX ? (INNER ? 1200 : 2150) : 500);
    }
    /* входната анимация на hero тръгва, когато ябълката започне да „полита“ към зрителя (или докато завесата се вдига) */
    setTimeout(() => root.classList.add('ready'), FX ? (INNER ? 380 : 1050) : 100);
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const once = (el, evs) => new Promise(r => evs.forEach(ev => el.addEventListener(ev, r, { once: true })));
  const pageLoaded = () => document.readyState === 'complete' ? Promise.resolve() : once(window, ['load']);
  function fontsReady() {
    const f = document.fonts; if (!f) return Promise.resolve();
    return Promise.all([f.load('800 1em "Playfair Display"', 'УМАРЕВСКА ЯБЪЛКА'), f.load('600 1em "Manrope"', 'Традиция')]
      .map(p => p.catch(() => {}))).then(() => f.ready);
  }
  function imgReady(img) {
    if (!img) return Promise.resolve();
    return (img.complete ? Promise.resolve() : once(img, ['load', 'error'])).then(() => img.decode && img.decode().catch(() => {}));
  }
  function videoReady(v) {
    if (!v) return Promise.resolve();
    return (v.readyState >= 4 ? Promise.resolve() : once(v, ['canplaythrough', 'error'])).then(() => new Promise(r => {
      if (v.error) return r();
      if (v.paused) { const pp = v.play(); if (pp && pp.catch) pp.catch(() => {}); }
      if (v.requestVideoFrameCallback) { let n = 0; const f = () => (++n >= 3 ? r() : v.requestVideoFrameCallback(f)); v.requestVideoFrameCallback(f); }
      else if (!v.paused && v.currentTime > 0) r(); else once(v, ['playing', 'timeupdate']).then(r);
      setTimeout(r, 1500);   /* напр. режим за пестене на батерия спира автоматичното пускане */
    }));
  }
  /* поредица гладки кадъра = браузърът не е зает с нищо друго; в скрит раздел чака, докато се покаже */
  function calm() {
    return new Promise(r => {
      let last = 0, good = 0, start = 0;
      const tick = now => {
        if (!start) start = now; else good = now - last < 24 ? good + 1 : 0;
        last = now;
        if (good >= 6 || now - start > 1500) r(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  function go() {
    const ready = Promise.all([fontsReady(), imgReady(preloader && preloader.querySelector('img')), videoReady(heroVideo), pageLoaded()].concat(bootWaits));
    Promise.race([ready, wait(Math.max(0, CAP - performance.now()))]).then(calm).then(removePreloader);
  }
  /* при DOMContentLoaded всички скриптове на страницата вече са добавили своите чакания */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else setTimeout(go, 0);
})();

/* ---------- NAV ---------- */
const nav = document.getElementById('nav');
const burger = document.getElementById('burger');
const navLinks = document.getElementById('navLinks');

if (burger && navLinks) {
  const setMenu = open => {
    burger.classList.toggle('open', open);
    navLinks.classList.toggle('open', open);
    root.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  burger.addEventListener('click', () => setMenu(!navLinks.classList.contains('open')));
  navLinks.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
}

/* логото води в самото начало. Началният екран е „залепен“ (position:sticky), затова връзката #hero
   не мести нищо — браузърът смята, че той вече е на екрана. Затова страницата се връща горе изрично. */
document.querySelectorAll('a.brand[href="#hero"]').forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: root.classList.contains('fx') ? 'smooth' : 'auto' });
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}));

/* Връщане „назад“ от друга страница (Chrome на телефон пази страницата замразена): бутонът, от който е тръгнато,
   понякога остава без фон и надпис — рисува се само снегът върху него. Слагаме бутоните-връзки наново на мястото им,
   за да ги нарисува браузърът отначало. */
window.addEventListener('pageshow', e => {
  if (!e.persisted) return;
  document.querySelectorAll('a.btn').forEach(b => {
    const p = b.parentNode; if (!p) return;
    const next = b.nextSibling;
    b.blur();
    p.removeChild(b);
    p.insertBefore(b, next);
  });
});

/* ---------- REVEAL ON SCROLL ---------- */
const io = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
}, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });

function observeReveal(scope) {
  (scope || document).querySelectorAll('.reveal, [data-split], .reveal-media').forEach(el => {
    if (el.classList.contains('reveal') && el.parentElement) {
      const sibs = Array.from(el.parentElement.children).filter(c => c.classList.contains('reveal'));
      el.style.setProperty('--ri', sibs.indexOf(el) % 4);
    }
    io.observe(el);
  });
}
observeReveal();

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

/* ===================== SHOP ===================== */
const APPLE_PRICE_PER_KG = 2; // €
const JUICE_PRICE = 5;        // €

/* --- Apples --- */
let appleKg = 5;
const appleWeights = document.getElementById('appleWeights');
const appleTotalEl = document.getElementById('appleTotal');

if (appleWeights) {
  appleWeights.addEventListener('click', e => {
    const btn = e.target.closest('.weight');
    if (!btn) return;
    appleWeights.querySelectorAll('.weight').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    appleKg = +btn.dataset.kg;
    appleTotalEl.textContent = appleKg * APPLE_PRICE_PER_KG;
  });

  document.getElementById('addApples').addEventListener('click', () => {
    addToCart({
      id: 'apples-' + appleKg,
      type: 'apples',
      name: 'Свежи ябълки (микс)',
      meta: appleKg + ' кг · 2 €/кг',
      icon: '🍎',
      img: 'img/mix.jpg',
      unitPrice: appleKg * APPLE_PRICE_PER_KG,
      qty: 1
    });
    openCart();
  });
}

/* --- Juice --- */
let juiceCount = 1;
const juiceCountEl = document.getElementById('juiceCount');
const juiceTotalEl = document.getElementById('juiceTotal');
const juiceQty = document.getElementById('juiceQty');

if (juiceQty) {
  juiceQty.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    juiceCount = Math.max(1, juiceCount + (btn.dataset.act === 'inc' ? 1 : -1));
    juiceCountEl.textContent = juiceCount;
    juiceTotalEl.textContent = juiceCount * JUICE_PRICE;
  });

  document.getElementById('addJuice').addEventListener('click', () => {
    addToCart({
      id: 'juice',
      type: 'juice',
      name: 'Натурален ябълков сок',
      meta: '10 € / бр.',
      icon: '🧃',
      img: 'img/juice-box.webp',
      unitPrice: JUICE_PRICE,
      qty: juiceCount
    });
    openCart();
  });
}

/* --- Category Filters --- */
const filterBtns = document.querySelectorAll('.filter-btn');
const shopCardsNow = () => document.querySelectorAll('.varieties__grid .variety');

if (filterBtns.length && shopCardsNow().length) {
  shopCardsNow().forEach((card, i) => { card.style.viewTransitionName = 'shop-card-' + i; });

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.classList.contains('active')) return;
      const filterValue = btn.dataset.filter;

      const apply = () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        shopCardsNow().forEach(card => {
          const category = card.dataset.category;
          const show = filterValue === 'all' || category === filterValue;
          card.classList.toggle('hidden', !show);
          if (show) card.classList.add('in');
        });
      };

      /* View Transitions API — картите се пренареждат плавно */
      if (FX && document.startViewTransition) document.startViewTransition(apply);
      else apply();
    });
  });
}

/* --- Per-variety ordering (мин. 5 кг) --- */
document.querySelectorAll('.variety__order').forEach(function(block){
  var vaddBtn = block.querySelector('.vadd');
  var priceEl = block.querySelector('.vp');
  if (!vaddBtn || !priceEl) return; // Skip non-variety cards (Mix & Juice)

  var card = block.closest('.variety');
  var name = card.querySelector('h3').textContent.trim();
  var imgEl = card.querySelector('.variety__top img');
  var img = imgEl ? imgEl.getAttribute('src') : '';
  var kg = 5;
  block.querySelectorAll('.vw').forEach(function(b){
    b.addEventListener('click', function(){
      block.querySelectorAll('.vw').forEach(function(x){ x.classList.remove('active'); });
      b.classList.add('active');
      kg = +b.dataset.kg;
      priceEl.textContent = kg * APPLE_PRICE_PER_KG;
    });
  });
  vaddBtn.addEventListener('click', function(){
    addToCart({
      id: 'variety-' + name + '-' + kg,
      type: 'apples',
      name: 'Ябълки ' + name,
      meta: kg + ' кг · 2 €/кг',
      icon: '🍎',
      img: img,
      unitPrice: kg * APPLE_PRICE_PER_KG,
      qty: 1
    });
    openCart();
  });
});

/* ===================== КАТАЛОГ ОТ БАЗАТА =====================
   Продуктите, абонаментните планове и промоциите се управляват от админ панела.
   Страницата тръгва с вградените в HTML продукти; щом базата отговори, те се заменят с актуалните.
   Ако базата не отговори, остава вграденото съдържание и магазинът продължава да работи. */
const fmtNum = n => (Math.round((+n || 0) * 100) / 100).toString().replace('.', ',');   /* килограми, проценти, литри */
const fmtPrice = n => (Math.round((+n || 0) * 100) / 100).toFixed(2).replace('.', ',').replace(/,00$/, '');   /* пари: 5,50 и 22 */

/* Снимките от панела стоят в хранилището на базата, но сайтът зарежда копието им от img/p/
   (tools/build-images.py) — иначе всяко посещение харчи от месечния трафик на базата.
   Снимка, качена след последното генериране, още няма копие: тогава се взима оригиналът от базата. */
const IMG_MIRROR = /\/storage\/v1\/object\/public\/[\w-]+\/([\w.-]+)\.(?:jpe?g|png|webp)$/i;
const localImg = (u, ext) => { const m = IMG_MIRROR.exec(u || ''); return m ? 'img/p/' + m[1] + '.' + (ext || 'webp') : ''; };
const imgSrc = u => localImg(u) || u || 'img/apples.jpg';
const imgFb = u => localImg(u) ? ' data-fb="' + String(u).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"' : '';
(function () {
  const swap = el => { const u = el.dataset.fb; el.removeAttribute('data-fb'); el.src = u; };
  document.addEventListener('error', e => { const el = e.target; if (el && el.tagName === 'IMG' && el.dataset.fb) swap(el); }, true);
  document.querySelectorAll('img[data-fb]').forEach(el => { if (el.complete && !el.naturalWidth) swap(el); });   /* грешка отпреди скрипта */
})();

(function () {
  const D = window.UMData;
  if (!D || !D.publicSelect || D.mode === 'off') return;
  const grid = document.querySelector('.varieties__grid');
  const subGrid = document.querySelector('.sub__grid');
  if (!grid && !subGrid) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = new Date().toISOString().slice(0, 10);
  const ICONS = ['drop', 'shield', 'box', 'leaf', 'apple', 'sprout', 'clock', 'home'];
  const color = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#c1272d';
  const promoOf = p => (+p.promo_percent > 0 && (!p.promo_until || p.promo_until >= today)) ? +p.promo_percent : 0;
  /* размери на плода (Едър / Среден …) — всеки със собствена цена за килограм */
  const sizesOf = p => (p.sale_type === 'kg' && Array.isArray(p.sizes) ? p.sizes : []).filter(s => s && s.name && +s.price > 0)
    .map(s => ({ name: String(s.name), range: String(s.range || ''), price: +s.price }));
  const sizeLabel = s => s.name + (s.range ? ' (' + s.range + ')' : '');
  const baseOf = (p, si) => { const s = sizesOf(p); return s.length ? s[Math.min(si || 0, s.length - 1)].price : +p.price; };
  const priceOf = (p, si) => Math.round(baseOf(p, si) * (100 - promoOf(p))) / 100;
  const weightsOf = p => { const w = (Array.isArray(p.weights) ? p.weights : []).map(Number).filter(x => x > 0); return w.length ? w : [1]; };
  const byId = new Map();

  function controls(p) {
    const sizes = sizesOf(p);
    const sizeBtns = sizes.length ? `<div class="variety__sizes" role="group" aria-label="Размер на плода">${sizes.map((s, i) => `<button class="vs${i ? '' : ' active'}" data-si="${i}"><b>${esc(s.name)}</b><small>${esc(s.range)}</small><small class="vs__p">${fmtPrice(priceOf(p, i))} €/кг</small></button>`).join('')}</div>` : '';
    if (p.sale_type === 'kg') return sizeBtns + `<div class="variety__weights">${weightsOf(p).map((kg, i) => `<button class="vw${i ? '' : ' active'}" data-kg="${kg}">${fmtNum(kg)} кг</button>`).join('')}</div>`;
    return `<div class="qty-select" data-qty><button data-act="dec" aria-label="По-малко">−</button><span><span class="qv">1</span> ${esc(p.unit_label || 'бр.')}</span><button data-act="inc" aria-label="Повече">+</button></div>`;
  }
  function priceHtml(p) {
    const first = p.sale_type === 'kg' ? weightsOf(p)[0] : 1, promo = promoOf(p);
    return `<span class="variety__price">${promo ? `<s class="variety__old">${fmtPrice(first * baseOf(p))} €</s>` : ''}<span class="vp">${fmtPrice(first * priceOf(p))}</span> €</span>`;
  }
  /* задължителната информация за храната — вижда се още в картата, преди поръчката */
  const volOf = p => { const v = +p.volume_l; return p.sale_type !== 'kg' && v > 0 ? v : 0; };
  const volLabel = v => v < 1 ? fmtNum(v * 1000) + ' мл' : fmtNum(v) + ' л';
  function legal(p) {
    const a = [];
    if (volOf(p)) a.push(volLabel(volOf(p)) + ' · ' + fmtPrice(priceOf(p) / volOf(p)) + ' €/л');
    if (p.origin) a.push('Произход: ' + p.origin);
    if (p.sale_type === 'kg' && p.quality_class) a.push('Клас: ' + p.quality_class);
    if (p.varieties) a.push('Сортове: ' + p.varieties);
    const more = p.storage || (Array.isArray(p.nutrition) && p.nutrition.length)
      ? `<a data-plink href="produkt.html?id=${encodeURIComponent(p.id)}#info">${Array.isArray(p.nutrition) && p.nutrition.length ? 'Съхранение и хранителна стойност' : 'Съхранение'}</a>` : '';
    return a.length || more ? `<p class="variety__legal">${a.map(esc).join(' · ')}${a.length && more ? ' · ' : ''}${more}</p>` : '';
  }
  const promoBadge = p => p.sold_out ? '<span class="variety__promo variety__promo--out">Изчерпан</span>' : promoOf(p) ? `<span class="variety__promo">${esc(p.promo_label || '−' + fmtNum(promoOf(p)) + '%')}</span>` : '';
  /* средната оценка от одобрените отзиви — като в големите магазини; без отзиви не се показва нищо.
     Линкът води към отзивите на продукта (um-products.js го насочва към готовата страница). */
  const rates = new Map();
  function ratingHtml(p) {
    const r = rates.get(String(p.id)); if (!r || !r.n) return '';
    const avg = r.sum / r.n, one = (Math.round(avg * 10) / 10).toFixed(1).replace('.', ',');
    return `<a class="variety__rating" data-rlink href="produkt.html?id=${encodeURIComponent(p.id)}#otzivi" aria-label="Оценка ${one} от 5 — ${r.n === 1 ? '1 отзив' : r.n + ' отзива'}">`
      + `<span class="vr-stars" style="--v:${Math.round(avg * 10) / 10}" aria-hidden="true"></span><b>${one}</b><span>(${r.n === 1 ? '1 отзив' : r.n + ' отзива'})</span></a>`;
  }

  /* изчерпан продукт: вместо грамажи и „Поръчай“ — цена за ориентир и бутон за уведомяване (UMStock) */
  const outHtml = (p, sm) => `<p class="variety__out">Изчерпан е. Оставете имейл или телефон и ще ви уведомим, когато пак го има.</p>
    <div class="variety__buy"><span class="variety__price">${sizesOf(p).length > 1 ? '<small>от</small> ' : ''}${fmtPrice(Math.min(...(sizesOf(p).length ? sizesOf(p).map((s, i) => priceOf(p, i)) : [priceOf(p)])))} € <small>/ ${esc(p.sale_type === 'kg' ? 'кг' : p.unit_label || 'бр.')}</small></span><button type="button" class="btn btn--dark${sm ? ' btn--sm' : ''}" data-notify="${esc(p.id)}" data-name="${esc(p.category === 'variety' ? 'Ябълки ' + p.name : p.name)}">Уведоми ме</button></div>`;

  function card(p) {
    if (p.featured) {
      const bullets = Array.isArray(p.bullets) ? p.bullets : [];
      return `<article class="variety variety--featured${p.sold_out ? ' variety--out' : ''} reveal" style="--c:${color(p.color)}" data-category="${esc(p.category)}" data-pid="${esc(p.id)}">
        <div class="variety__top variety__top--juice">
          <span class="juice__blob" aria-hidden="true"></span>
          <figure class="juice__photo"><img src="${esc(imgSrc(p.image_url))}"${imgFb(p.image_url)} alt="${esc(p.name)}" loading="lazy" /></figure>
          ${p.note ? `<span class="juice__note" aria-hidden="true">${esc(p.note)}</span>` : ''}
          ${promoBadge(p)}
        </div>
        <div class="variety__content">
          <div class="variety__header-group">${p.badge ? `<span class="variety__badge">${esc(p.badge)}</span>` : ''}<h3>${esc(p.name)}</h3>${ratingHtml(p)}</div>
          <p class="variety__lead">${esc(p.lead || p.description || '')}</p>
          <div class="variety__bullets">${bullets.map((b, i) => `<div class="bullet-item"><span class="bullet-icon"><svg class="ico"><use href="#i-${ICONS.includes(b.icon) ? b.icon : ICONS[i % 3]}"/></svg></span><div class="bullet-text"><strong>${esc(b.title)}</strong><p>${esc(b.text)}</p></div></div>`).join('')}</div>
          ${legal(p)}
          <div class="variety__footer-featured">
            ${p.tag ? `<span class="variety__tag variety__tag--green">${esc(p.tag)}</span>` : ''}
            <div class="variety__order">${p.sold_out ? outHtml(p) : `${controls(p)}<div class="variety__buy">${priceHtml(p)}<button class="btn btn--primary vadd">Поръчай</button></div>`}</div>
          </div>
        </div>
      </article>`;
    }
    return `<article class="variety${p.sold_out ? ' variety--out' : ''} reveal" style="--c:${color(p.color)}" data-category="${esc(p.category)}" data-pid="${esc(p.id)}" data-tilt>
      <div class="variety__top${/-full\.(?:jpe?g|png|webp)$/i.test(p.image_url || '') ? ' variety__top--whole' : ''}"><img src="${esc(imgSrc(p.image_url))}"${imgFb(p.image_url)} alt="${esc(p.name)}" loading="lazy" /></div>
      ${promoBadge(p)}
      <h3>${esc(p.name)}</h3>
      ${ratingHtml(p)}
      <p>${esc(p.description || '')}</p>
      ${legal(p)}
      ${p.tag ? `<span class="variety__tag">${esc(p.tag)}</span>` : ''}
      ${p.sold_out ? `<div class="variety__order">${outHtml(p, true)}</div>` : `<div class="variety__order${sizesOf(p).length ? ' variety__order--sized' : ''}">${sizesOf(p).length ? '<span class="variety__cap" aria-hidden="true">Размери</span>' : ''}${controls(p)}<div class="variety__buy">${priceHtml(p)}<button class="btn btn--primary btn--sm vadd">Поръчай</button></div></div>`}
    </article>`;
  }
  function planCard(pl) {
    const perks = Array.isArray(pl.perks) ? pl.perks : [];
    return `<article class="sub__card${pl.hot ? ' sub__card--hot' : ''} reveal" data-spot>
      ${pl.badge ? `<div class="sub__badge">${esc(pl.badge)}</div>` : ''}
      <div class="sub__card-top"><span class="sub__tier${pl.hot ? ' sub__tier--hot' : ''}">${esc(pl.tier)}</span><div class="sub__icon"><img src="${esc(imgSrc(pl.image_url))}"${imgFb(pl.image_url)} alt="" loading="lazy"></div></div>
      <h3>${esc(pl.title)}</h3>
      <p>${esc(pl.description || '')}</p>
      <ul class="sub__perks">${perks.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="sub__price"><strong>${fmtPrice(pl.price)} €</strong><span>/ месец</span></div>
      ${pl.save_note ? `<p class="sub__save">${esc(pl.save_note)}</p>` : ''}
      <button class="btn sub__btn" data-plan="${esc(pl.tier + ' — ' + pl.title)}" data-price="${esc(pl.price)}" data-kg="${esc(pl.kg)}">Абонирай се <svg class="ico"><use href="#i-arrow"/></svg></button>
    </article>`;
  }
  /* структурирани данни за търсачките: списък с адресите на продуктите. Цените са само в страницата на всеки продукт —
     там са за цяла опаковка, а тук щяха да са за килограм и да си противоречат. */
  function productSchema(products) {
    const pages = products.map(p => ({ p, url: window.umProductUrl && window.umProductUrl(p) })).filter(x => x.url);
    if (!pages.length) return;
    const data = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Ябълки и ябълков сок от Умаревска Ябълка',
      itemListElement: pages.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.p.category === 'variety' ? 'Ябълки ' + x.p.name : x.p.name, url: x.url })) };
    let el = document.getElementById('ldProducts');
    if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; el.id = 'ldProducts'; document.head.appendChild(el); }
    el.textContent = JSON.stringify(data);
  }
  function refresh(scope) {
    scope.querySelectorAll('.reveal').forEach((el, i) => el.style.setProperty('--ri', i % 4));
    observeReveal(scope);
    if (window.umBindTilt) window.umBindTilt(scope);
  }

  /* --- избор на грамаж / брой и добавяне в кошницата (за продуктите от базата) --- */
  if (grid) grid.addEventListener('click', e => {
    const cardEl = e.target.closest('.variety[data-pid]');
    if (!cardEl) return;
    const p = byId.get(cardEl.dataset.pid); if (!p || p.sold_out) return;
    const sz = e.target.closest('.vs');
    if (sz) cardEl.querySelectorAll('.vs').forEach(b => b.classList.toggle('active', b === sz));
    const sAct = cardEl.querySelector('.vs.active'), si = sAct ? +sAct.dataset.si : 0, size = sizesOf(p)[si];
    const unit = priceOf(p, si), promo = promoOf(p);
    const setPrice = mult => {
      cardEl.querySelector('.vp').textContent = fmtPrice(mult * unit);
      const old = cardEl.querySelector('.variety__old'); if (old) old.textContent = fmtPrice(mult * baseOf(p, si)) + ' €';
    };
    if (sz) {   /* друг размер → друга цена за килограм; избраният грамаж остава */
      const wAct = cardEl.querySelector('.vw.active');
      return setPrice(wAct ? +wAct.dataset.kg : weightsOf(p)[0]);
    }
    const w = e.target.closest('.vw');
    if (w) {
      cardEl.querySelectorAll('.vw').forEach(b => b.classList.toggle('active', b === w));
      return setPrice(+w.dataset.kg);
    }
    const q = e.target.closest('[data-qty] button');
    if (q) {
      const qv = cardEl.querySelector('.qv');
      const n = Math.max(1, (+qv.textContent || 1) + (q.dataset.act === 'inc' ? 1 : -1));
      qv.textContent = n;
      return setPrice(n);
    }
    if (!e.target.closest('.vadd')) return;
    if (p.sale_type === 'kg') {
      const act = cardEl.querySelector('.vw.active'), kg = act ? +act.dataset.kg : weightsOf(p)[0];
      addToCart({ id: 'p-' + p.id + '-' + kg + (size ? '-s' + si : ''), type: 'apples', name: p.category === 'variety' ? 'Ябълки ' + p.name : p.name,
        meta: fmtNum(kg) + ' кг' + (size ? ', ' + sizeLabel(size) : '') + ' · ' + fmtPrice(unit) + ' €/кг' + (promo ? ' (−' + fmtNum(promo) + '%)' : ''), icon: '🍎', img: p.image_url || '',
        unitPrice: Math.round(kg * unit * 100) / 100, qty: 1, kg: kg });
    } else {
      const n = Math.max(1, +cardEl.querySelector('.qv').textContent || 1);
      addToCart({ id: 'p-' + p.id, type: 'unit', name: p.name, meta: fmtPrice(unit) + ' € / ' + (p.unit_label || 'бр.') + (promo ? ' (−' + fmtNum(promo) + '%)' : ''),
        icon: '🧃', img: p.image_url || '', unitPrice: unit, qty: n, kg: +p.unit_kg || 1 });
    }
    openCart();
  });

  /* --- коледният банер „Подари Коледен подарък“ ---
     Показва се само докато подаръчната кутия е включен продукт в базата. Кутията не стои в магазина:
     купува се от собствената си страница, към която води банерът. С data-off в index.html банерът е спрян (извън сезона),
     а кутията пак остава извън магазина. ?gift=preview показва банера и докато е спрян. */
  const giftEl = document.getElementById('gift'), giftId = giftEl ? giftEl.dataset.pid : '';
  function giftSetup() {
    const el = giftEl; if (!el || el.dataset.on) return;
    const p = byId.get(giftId);
    if ((!p || p.sold_out || 'off' in el.dataset) && !/[?&]gift=preview\b/.test(location.search)) return;
    if (p) {
      el.querySelector('#giftPrice').textContent = fmtPrice(priceOf(p));
      if (p.image_url) el.querySelector('.gift__frame img').src = imgSrc(p.image_url);
      const url = window.umProductUrl && window.umProductUrl(p);
      if (url) el.querySelectorAll('a[data-gift]').forEach(a => { a.href = url; });
    }
    el.dataset.on = '1';
    el.hidden = false;
    refresh(el);
  }

  /* началният екран чака магазина (до тавана си), за да не се прерисува по време на входната анимация;
     ако базата закъснее повече, картите се сменят чак след анимацията */
  window.umBootWait(Promise.all([
    grid ? D.publicSelect('products', { filters: [['active', 'eq', 'true']], order: 'sort.asc' }) : Promise.resolve(null),
    subGrid ? D.publicSelect('plans', { filters: [['active', 'eq', 'true']], order: 'sort.asc' }) : Promise.resolve(null),
    grid ? D.publicSelect('site_settings', { filters: [['key', 'eq', 'promo_banner']], order: 'key.asc' }).catch(() => []) : Promise.resolve([]),
    /* в базата правилата показват само одобрените отзиви; в демо режима филтърът е тук */
    grid ? D.publicSelect('reviews', { columns: 'product_id,rating', filters: D.mode === 'demo' ? [['status', 'eq', 'approved']] : [], order: 'created_at.desc', all: true }).catch(() => []) : Promise.resolve([])
  ]).then(r => new Promise(done => umAfterIntro(() => { try { render(r); } finally { done(); } }))).catch(() => {}));   /* базата не отговаря → остава вграденото съдържание */
  function render(r) {
    const products = r[0], plans = r[1], banner = r[2] && r[2][0] && r[2][0].value;
    rates.clear();
    (r[3] || []).forEach(x => {
      const k = String(x.product_id), v = +x.rating; if (!(v >= 1 && v <= 5)) return;
      const a = rates.get(k) || { n: 0, sum: 0 }; a.n++; a.sum += v; rates.set(k, a);
    });
    if (grid && products && products.length) {
      byId.clear(); products.forEach(p => byId.set(String(p.id), p));
      const shop = products.filter(p => String(p.id) !== giftId);   /* подаръчната кутия не стои в магазина */
      grid.innerHTML = shop.map(card).join('');
      productSchema(shop);
      grid.querySelectorAll('.variety').forEach((c, i) => { c.style.viewTransitionName = 'shop-card-' + i; });
      refresh(grid);
    }
    if (subGrid && plans && plans.length) { subGrid.innerHTML = plans.map(planCard).join(''); refresh(subGrid); }
    giftSetup();
    const filters = document.querySelector('.shop__filters');
    if (filters && banner && banner.active && banner.text && (!banner.until || banner.until >= today)) {
      const b = document.createElement('p');
      b.className = 'shop__promo';
      b.textContent = banner.text;
      filters.parentNode.insertBefore(b, filters);
    }
  }
})();

/* ===================== CART ===================== */
const CART_KEY = 'umarevska_cart';
let cart = loadCart();

const cartEl = document.getElementById('cart');
const cartBackdrop = document.getElementById('cartBackdrop');
const cartItemsEl = document.getElementById('cartItems');
const cartEmptyEl = document.getElementById('cartEmpty');
const cartTotalEl = document.getElementById('cartTotal');
const cartCountEl = document.getElementById('cartCount');
const checkoutBtn = document.getElementById('checkout');

function loadCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; }
  catch { return []; }
}
function saveCart() { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }

function cartSnapshot() {
  return {
    cart: cart.map(i => ({ n: i.name + (i.meta ? ' · ' + i.meta.split(' · ')[0] : ''), q: i.qty, p: i.unitPrice })),
    total: Math.round(cart.reduce((s, i) => s + i.qty * i.unitPrice, 0) * 100) / 100
  };
}
function trackCart(action, item) {
  if (!window.UMTrack) return;
  const s = cartSnapshot();
  if (item) { s.item = item.name; s.qty = item.qty; s.price = item.unitPrice; }
  UMTrack.event('cart', action, s);
}

function addToCart(item) {
  const existing = cart.find(i => i.id === item.id);
  if (existing) existing.qty += item.qty;
  else cart.push(item);
  saveCart(); renderCart();
  trackCart('add', item);
}
function removeFromCart(id) {
  const gone = cart.find(i => i.id === id);
  cart = cart.filter(i => i.id !== id);
  saveCart(); renderCart();
  if (gone) trackCart('remove', gone);
}
function changeQty(id, delta) {
  const it = cart.find(i => i.id === id);
  if (!it) return;
  it.qty += delta;
  if (it.qty <= 0) removeFromCart(id);
  else { saveCart(); renderCart(); trackCart('qty', it); }
}

function renderCart() {
  const count = cart.reduce((s, i) => s + i.qty, 0);
  const total = cart.reduce((s, i) => s + i.qty * i.unitPrice, 0);

  cartCountEl.textContent = count;
  cartCountEl.classList.toggle('show', count > 0);
  cartTotalEl.textContent = fmtPrice(total);
  checkoutBtn.disabled = cart.length === 0;

  cartEmptyEl.style.display = cart.length ? 'none' : 'flex';
  cartItemsEl.style.display = cart.length ? 'flex' : 'none';

  cartItemsEl.innerHTML = cart.map(i => `
    <div class="cart-item">
      <div class="cart-item__ico">${i.img ? `<img src="${imgSrc(i.img)}"${imgFb(i.img)} alt="">` : i.icon}</div>
      <div class="cart-item__main">
        <div class="cart-item__name">${i.name}</div>
        <div class="cart-item__meta">${i.meta}</div>
        <div class="cart-item__row">
          <div class="qty">
            <button onclick="changeQty('${i.id}',-1)" aria-label="По-малко">−</button>
            <span>${i.qty}</span>
            <button onclick="changeQty('${i.id}',1)" aria-label="Повече">+</button>
          </div>
          <span class="cart-item__price">${fmtPrice(i.qty * i.unitPrice)} €</span>
        </div>
        <button class="cart-item__del" onclick="removeFromCart('${i.id}')">Премахни</button>
      </div>
    </div>
  `).join('');
}

function openCart() {
  cartEl.classList.add('open');
  cartBackdrop.classList.add('open');
  cartEl.setAttribute('aria-hidden', 'false');
}
function closeCart() {
  cartEl.classList.remove('open');
  cartBackdrop.classList.remove('open');
  cartEl.setAttribute('aria-hidden', 'true');
}

document.getElementById('cartToggle').addEventListener('click', openCart);
document.getElementById('cartClose').addEventListener('click', closeCart);
cartBackdrop.addEventListener('click', closeCart);
document.getElementById('cartShopLink').addEventListener('click', closeCart);

/* checkout — истинска поръчка: данни за връзка + запис в базата */
const orderModal = document.getElementById('orderModal');
const orderPanel = orderModal.querySelector('.modal__panel');
const UM_DATA = window.UMData || { mode: 'off', insert: () => Promise.resolve({ ok: false }) };
const UM_PHONE = '089 679 9117';
const PICKUPS = ['с. Умаревци (обект 1)', 'с. Брестовец, Плевен (обект 2)', 'с. Калейца, на пътя за Троян (обект 3)'];
const escHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* кратко съобщение долу на екрана */
function umToast(icon, html) {
  const n = document.createElement('div');
  n.className = 'promo-toast'; n.setAttribute('role', 'status');
  n.innerHTML = '<span>' + icon + '</span><p>' + html + '</p><button type="button" aria-label="Затвори">✕</button>';
  n.querySelector('button').addEventListener('click', () => n.remove());
  document.body.appendChild(n);
  setTimeout(() => n.classList.add('is-on'), 60);
  setTimeout(() => { n.classList.remove('is-on'); setTimeout(() => n.remove(), 500); }, 9000);
}
/* код за отстъпка от линк (?kod=…): пази се, докато не се използва, и се прилага сам във формата за поръчка */
const PROMO_KEY = 'um_promo_code';
(function () {
  try {
    const q = new URLSearchParams(location.search), k = q.get('kod');
    if (!k) return;
    const code = String(k).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);
    q.delete('kod');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    if (!code) return;
    localStorage.setItem(PROMO_KEY, code);
    umToast('🎁', '<b>Кодът ' + escHtml(code) + ' е запазен.</b> Ще се приложи сам, когато завършите поръчката.');
  } catch (e) {}
})();
const orderCode = () => 'UY-' + Math.random().toString(36).slice(2, 7).toUpperCase();

/* --- куриери ---
   Еконт: офисите и населените места идват на живо от официалния им публичен интерфейс (без ключ).
   Спиди и Pigeon Express: офисите и автоматите се четат от таблица courier_offices, която всеки ден се
   обновява от публичните им страници с офиси.
   Цената на доставката смята самият куриер през функцията „courier“ (courierPrice) — с договора на стопанството
   и с таксата за наложен платеж, точно както после се прави товарителницата. Само ако тя не отговори, се показва
   ориентир: публичният калкулатор на Еконт или публичната тарифа на Спиди / Pigeon (SHIP_TARIFF). */
const COURIERS = { econt: 'Еконт', speedy: 'Спиди', pigeon: 'Pigeon Express' };
const COURIER_LOGOS = { econt: ['img/couriers/econt.svg', 86, 18], speedy: ['img/couriers/speedy.png', 72, 32], pigeon: ['img/couriers/pigeon.svg', 85, 29] };
const ECONT = { base: 'https://ee.econt.com/services/', sender: (window.UM_CONFIG && UM_CONFIG.econtSenderOffice) || '5506', officesP: null, citiesP: null };
function econtCall(path, body) {
  return fetch(ECONT.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(r => { if (!r.ok) throw new Error('econt ' + r.status); return r.json(); });
}
function econtOffices() {
  if (!ECONT.officesP) ECONT.officesP = econtCall('Nomenclatures/NomenclaturesService.getOffices.json', { countryCode: 'BGR' })
    .then(d => (d.offices || []).filter(o => !o.isMPS && o.address && o.address.city && o.address.city.name)
      .map(o => ({ code: String(o.code), name: o.name, aps: !!o.isAPS, city: o.address.city.name, addr: String(o.address.fullAddress || '').trim() })))
    .catch(e => { ECONT.officesP = null; throw e; });
  return ECONT.officesP;
}
function econtCities() {
  if (!ECONT.citiesP) ECONT.citiesP = econtCall('Nomenclatures/NomenclaturesService.getCities.json', { countryCode: 'BGR' })
    .then(d => (d.cities || []).filter(c => c.name && c.postCode).map(c => ({ name: c.name, post: String(c.postCode), region: c.regionName || '' })))
    .catch(e => { ECONT.citiesP = null; throw e; });
  return ECONT.citiesP;
}
/* офиси и автомати на куриер като { code, name, aps, city, addr } */
const COURIER_OFFICES = {};
function courierOffices(courier) {
  if (courier === 'econt') return econtOffices();
  if (!COURIER_OFFICES[courier]) COURIER_OFFICES[courier] = (UM_DATA.publicSelect
      ? UM_DATA.publicSelect('courier_offices', { columns: 'code,name,city,address,kind', filters: [['courier', 'eq', courier]], order: 'code.asc', all: true })
      : Promise.reject(new Error('no data layer')))
    .then(rows => {
      if (!rows || !rows.length) throw new Error('no offices');
      return rows.map(r => ({ code: String(r.code), name: r.name, aps: r.kind === 'automat', city: r.city,
        addr: String(r.address || '').replace(/^обл\.[^,]*,[^,]*,\s*/i, '') }));       /* без „обл. …, гр. …,“ — градът вече е избран */
    })
    .catch(e => { COURIER_OFFICES[courier] = null; throw e; });
  return COURIER_OFFICES[courier];
}
function officeLabel(courier, o) {
  return (o.aps ? (courier === 'econt' ? 'Еконтомат: ' : 'Автомат: ') : '') + o.name + (o.addr ? ' — ' + o.addr : '') + (courier === 'econt' ? '' : ' (№ ' + o.code + ')');
}
function econtQuote(weight, receiver) {
  return econtCall('Shipments/LabelService.createLabel.json', { mode: 'calculate',
    label: Object.assign({ senderOfficeCode: ECONT.sender, packCount: 1, shipmentType: 'PACK', weight: weight, shipmentDescription: 'Ябълки' }, receiver) })
    .then(d => (d.label && typeof d.label.totalPrice === 'number' && d.label.currency === 'EUR') ? d.label.totalPrice : null);
}
/* точната цена от куриера: { courier, to: 'office'|'address', office, officeName, city, postCode, weight, cod } → евро */
const SHIP_FN = window.UM_CONFIG && UM_CONFIG.supabaseUrl ? UM_CONFIG.supabaseUrl.replace(/\/+$/, '') + '/functions/v1/courier' : '';
const SHIP_PRICES = new Map();
function courierPrice(req) {
  if (!SHIP_FN) return Promise.reject(new Error('no backend'));
  const k = JSON.stringify(req);
  if (!SHIP_PRICES.has(k)) SHIP_PRICES.set(k, fetch(SHIP_FN, { method: 'POST', headers: { apikey: UM_CONFIG.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: 'price' }, req)) })
    .then(r => r.json())
    .then(d => {
      if (!d || !d.ok || !d.quote || typeof d.quote.price !== 'number' || d.quote.currency !== 'EUR') throw new Error((d && d.error) || 'no price');
      return d.quote.price;
    })
    .catch(e => { SHIP_PRICES.delete(k); throw e; }));
  return SHIP_PRICES.get(k);
}
/* Резервен ориентир, ако точната цена не дойде: публичните тарифи на Спиди и Pigeon Express
   (в евро, с ДДС, без таксата за наложен платеж; проверени на 17.11.2026): [до кг, до офис, до адрес]. */
const SHIP_TARIFF = {
  speedy: [[3, 2.69, 5.28], [6, 3.74, 8.01], [10, 4.62, 8.89], [20, 8.23, 14.22]],
  pigeon: [[3, 2.21, 2.97], [6, 3.01, 5.13], [10, 3.74, 5.82], [15, 6.54, 11.32], [20, 7.04, 11.32], [25, 8.25, 14.83], [30, 9.5, 16.33], [35, 10.75, 17.83], [40, 12.25, 19.33]]
};
function tariffQuote(courier, weight, toAddress) {
  const row = (SHIP_TARIFF[courier] || []).find(r => weight <= r[0]);
  if (row) return row[toAddress ? 2 : 1];
  const extra = Math.ceil(weight) - (courier === 'speedy' ? 20 : 40);
  if (courier === 'speedy' && weight <= 31.5) return 8.23 + 0.36 * extra + (toAddress ? 8.52 : 0);
  if (courier === 'pigeon' && weight <= 50) return (toAddress ? 19.63 : 12.25) + 0.3 * extra;
  return null;                                   /* по-тежка пратка — цената се уточнява */
}
/* тегло на пратката: килограмите ябълки + ~3,3 кг за всяка кутия сок */
function cartWeight() {
  const kg = cart.reduce((s, i) => {
    if (typeof i.kg === 'number' && i.kg > 0) return s + i.kg * i.qty;
    if (i.type === 'juice') return s + 3.3 * i.qty;
    const m = /(\d+(?:[.,]\d+)?)\s*кг/.exec(i.meta || '');
    return s + (m ? parseFloat(m[1].replace(',', '.')) : 1) * i.qty;
  }, 0);
  return Math.max(1, Math.round(kg * 10) / 10);
}
const normCity = s => String(s || '').trim().toLowerCase().replace(/^(гр\.|с\.|град|село)\s*/, '');
const fmtEur = n => fmtPrice(n) + ' €';

/* Падащо меню под текстово поле: пишеш → излизат съвпадения → избираш (мишка, пръст или стрелки + Enter).
   items() връща [{ key, name, sub }], popular() — какво да се покаже, преди да е написано нещо. */
function bindCombo(input, list, items, popular, onPick) {
  let shown = [], active = -1;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
  const mark = () => Array.from(list.children).forEach((li, n) => {
    li.classList.toggle('is-active', n === active);
    li.setAttribute('aria-selected', n === active ? 'true' : 'false');
    if (n === active) li.scrollIntoView({ block: 'nearest' });
  });
  function open() {
    const q = normCity(input.value), all = items();
    if (!all.length) return close();
    if (!q) shown = popular();
    else {
      const starts = [], has = [];
      for (const it of all) {
        if (it.key.startsWith(q)) starts.push(it);
        else if (has.length < 30 && it.key.includes(q)) has.push(it);
      }
      starts.sort((a, b) => (b.w || 0) - (a.w || 0));          /* при офисите: по-големите населени места първи */
      shown = starts.concat(has).slice(0, 50);
    }
    if (!q && !shown.length) return close();
    active = q && shown.length ? 0 : -1;
    list.innerHTML = shown.length
      ? shown.map((it, n) => `<li role="option" data-n="${n}"><span>${escHtml(it.name)}</span>${it.sub ? `<small>${escHtml(it.sub)}</small>` : ''}</li>`).join('')
      : '<li class="combo__empty">Няма такова населено място в списъка</li>';
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
    mark();
    list.scrollIntoView({ block: 'nearest' });              /* менюто да се вижда цялото в прозореца на поръчката */
  }
  function pick(n) {
    const it = shown[n];
    if (!it) return;
    input.value = it.name;
    close();
    onPick(it);
  }
  input.addEventListener('input', open);
  input.addEventListener('focus', open);
  input.addEventListener('click', () => { if (list.hidden) open(); });
  input.addEventListener('blur', () => setTimeout(close, 160));
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (list.hidden) return open();
      e.preventDefault();
      if (!shown.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
      mark();
    } else if (e.key === 'Enter' && !list.hidden) {
      e.preventDefault();                                   /* Enter избира от менюто, не изпраща формата */
      if (active >= 0) pick(active); else close();
    } else if (e.key === 'Escape' && !list.hidden) {
      e.stopPropagation();
      close();
    }
  });
  list.addEventListener('mousedown', e => e.preventDefault());   /* полето да не губи фокуса при избор */
  list.addEventListener('click', e => { const li = e.target.closest('li[data-n]'); if (li) pick(+li.dataset.n); });
  return { open, close };
}

function renderOrderForm() {
  const snap = cartSnapshot();
  const weight = cartWeight();
  orderPanel.classList.add('modal__panel--form');
  orderPanel.innerHTML = `
    <button class="modal__close" type="button" data-order-close aria-label="Затвори">✕</button>
    <form class="sub-modal__form order-form" id="orderForm" novalidate>
      <h3>Завършване на поръчката</h3>
      <p>Оставете данни за връзка — ще ви се обадим за потвърждение.</p>
      <ul class="order-form__items">
        ${cart.map(i => `<li><span>${escHtml(i.name)} <small>${escHtml(i.meta.split(' · ')[0])} × ${i.qty}</small></span><b>${fmtPrice(i.qty * i.unitPrice)} €</b></li>`).join('')}
        <li class="order-form__sum" data-sub><span>Стоки</span><b>${fmtPrice(snap.total)} €</b></li>
        <li class="order-form__disc" data-disc hidden><span>Отстъпка <small data-disc-code></small></span><b data-disc-amt></b></li>
        <li class="order-form__sum" data-after hidden><span>Стоки с отстъпката</span><b data-after-amt></b></li>
      </ul>
      <div class="promo" data-promo>
        <button type="button" class="promo__open" data-promo-open aria-expanded="false"><span class="promo__ico" aria-hidden="true">%</span>Имате код за отстъпка?</button>
        <div class="promo__row" data-promo-row hidden>
          <input type="text" name="promo" placeholder="Въведете кода, напр. OTZIV-7KQ2MXP" aria-label="Код за отстъпка" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" />
          <button type="button" class="btn btn--dark btn--sm" data-promo-apply>Приложи</button>
        </div>
        <div class="promo__ok" data-promo-ok hidden><span>✓</span><p><b data-promo-code></b><small data-promo-text></small></p><button type="button" class="promo__x" data-promo-remove>Махни</button></div>
        <p class="promo__msg" data-promo-msg role="status" aria-live="polite"></p>
      </div>
      <div class="sub-modal__row">
        <input type="text" name="name" placeholder="Име и фамилия" aria-label="Име и фамилия" autocomplete="name" minlength="2" maxlength="120" required />
        <input type="tel" name="phone" placeholder="Телефон" aria-label="Телефон" autocomplete="tel" minlength="5" maxlength="40" required />
      </div>
      <input type="email" name="email" placeholder="Имейл — за поръчката и пратката (по желание)" aria-label="Имейл" autocomplete="email" maxlength="160" />

      <span class="order-form__label">Как да получите поръчката</span>
      <div class="order-form__switch order-form__switch--3" role="radiogroup" aria-label="Начин на получаване">
        <label><input type="radio" name="delivery" value="office" checked /><span>До офис на куриер</span></label>
        <label><input type="radio" name="delivery" value="address" /><span>До адрес</span></label>
        <label><input type="radio" name="delivery" value="pickup" /><span>От наш обект</span></label>
      </div>

      <div data-block="couriers">
        <span class="order-form__label">Куриер</span>
        <div class="order-form__switch order-form__switch--3 order-form__switch--logos" role="radiogroup" aria-label="Куриер">
          ${Object.keys(COURIERS).map((k, n) => `<label><input type="radio" name="courier" value="${k}"${n ? '' : ' checked'} aria-label="${escHtml(COURIERS[k])}" /><span><img src="${COURIER_LOGOS[k][0]}" alt="${escHtml(COURIERS[k])}" width="${COURIER_LOGOS[k][1]}" height="${COURIER_LOGOS[k][2]}" decoding="async" /></span></label>`).join('')}
        </div>
      </div>

      <div data-block="office" class="order-form__group">
        <div class="combo">
          <input type="text" name="ocity" placeholder="Населено място — започнете да пишете" aria-label="Населено място" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="120" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="orderCityList" />
          <ul class="combo__list" id="orderCityList" role="listbox" aria-label="Населени места" hidden></ul>
        </div>
        <select name="ooffice" aria-label="Офис или автомат"><option value="">Първо изберете населено място</option></select>
      </div>
      <div data-block="free-office" class="order-form__group">
        <input type="text" name="fcity" placeholder="Населено място" aria-label="Населено място" autocomplete="address-level2" maxlength="120" />
        <input type="text" name="foffice" placeholder="Офис — име или адрес на офиса" aria-label="Офис" maxlength="280" />
      </div>
      <div data-block="address" class="order-form__group">
        <div class="combo">
          <input type="text" name="acity" placeholder="Населено място — започнете да пишете" aria-label="Населено място" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="120" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="orderAddrList" />
          <ul class="combo__list" id="orderAddrList" role="listbox" aria-label="Населени места" hidden></ul>
        </div>
        <textarea name="address" rows="2" placeholder="Улица, №, блок, вход, етаж, апартамент" aria-label="Адрес за доставка" autocomplete="street-address" maxlength="380"></textarea>
      </div>
      <select name="pickup" data-block="pickup" aria-label="Обект за вземане">
        ${PICKUPS.map(p => `<option>${escHtml(p)}</option>`).join('')}
      </select>

      <p class="order-form__ship" role="status" aria-live="polite"></p>
      <textarea name="note" rows="2" placeholder="Бележка към поръчката (по желание)" aria-label="Бележка" maxlength="1000"></textarea>
      <input type="text" name="website" class="order-form__hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
      <p class="order-form__error" role="alert" hidden></p>
      <label class="form-consent"><input type="checkbox" name="agree" required /><span>Съгласен/на съм с <a href="obshti-usloviya.html" target="_blank" rel="noopener">Общите условия</a> и <a href="poveritelnost.html" target="_blank" rel="noopener">Политиката за поверителност</a>.</span></label>
      <div class="sub-modal__pay-row">
        <div class="sub-modal__total"><span data-total-label>Общо за продуктите</span>: <strong data-total>${fmtPrice(snap.total)} €</strong></div>
        <button type="submit" class="btn btn--primary sub-modal__pay-btn">Поръчка със задължение за плащане</button>
      </div>
    </form>`;
  const form = orderPanel.querySelector('#orderForm');
  const err = form.querySelector('.order-form__error');
  const shipEl = form.querySelector('.order-form__ship');
  const submitBtn = form.querySelector('button[type="submit"]');
  const block = n => form.querySelector('[data-block="' + n + '"]');
  const st = { token: 0, data: {}, cityMap: new Map(), addrCities: [], addrPick: null, addrAsked: false };

  /* --- непопълнени полета: съобщение под самото поле и над бутона (балончето на браузъра лесно се пропуска на телефон) --- */
  const FIELD_MSG = {
    name: ['име', 'Напишете име и фамилия.'],
    phone: ['телефон', 'Напишете телефон, на който да ви се обадим за потвърждение.'],
    email: ['имейл (не е правилен)','Имейлът не изглежда правилен — поправете го или оставете полето празно.'],
    ocity: ['населено място', 'Напишете населеното място и го изберете от списъка.'],
    ooffice: ['офис', 'Изберете офис или автомат на куриера.'],
    fcity: ['населено място', 'Напишете населеното място.'],
    foffice: ['офис', 'Напишете офиса на куриера — име или адрес.'],
    acity: ['населено място', 'Напишете населеното място за доставката.'],
    address: ['адрес', 'Напишете адреса — улица, номер, блок, етаж.'],
    agree: ['отметката за Общите условия', 'Сложете отметка, че сте съгласни с Общите условия и Политиката за поверителност.']
  };
  const fieldAnchor = el => el.closest('.sub-modal__row, .combo, .form-consent') || el;
  function clearInvalid(el) {
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-describedby');
    const c = el.closest('.form-consent'); if (c) c.classList.remove('is-invalid');
    const m = form.querySelector('.field-err[data-for="' + el.name + '"]'); if (m) m.remove();
  }
  /* обобщението над бутона — по полетата, които още са червени */
  function paintMissing() {
    const bad = Array.from(form.querySelectorAll('[aria-invalid]'));
    if (!bad.length) { err.hidden = true; return; }
    const names = bad.map(el => (FIELD_MSG[el.name] || ['поле'])[0]).filter((n, i, a) => a.indexOf(n) === i);
    err.textContent = bad.length === 1 ? (FIELD_MSG[bad[0].name] || [, 'Попълнете отбелязаното поле.'])[1]
      : 'Не са попълнени: ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' и ' + names[names.length - 1] : names[0]) + '. Отбелязахме ги в червено.';
    err.hidden = false;
  }
  function checkForm() {
    form.querySelectorAll('[aria-invalid]').forEach(clearInvalid);
    const bad = Array.from(form.elements).filter(el => el.name && el.name !== 'website' && el.willValidate && !el.closest('[hidden]') && !el.checkValidity());
    if (!bad.length) return true;
    bad.forEach(el => {
      const txt = (FIELD_MSG[el.name] || [])[1] || 'Попълнете това поле.';
      el.setAttribute('aria-invalid', 'true');
      const c = el.closest('.form-consent'); if (c) c.classList.add('is-invalid');
      const m = document.createElement('p');
      m.className = 'field-err'; m.id = 'orderErr-' + el.name; m.dataset.for = el.name; m.textContent = txt;
      let at = fieldAnchor(el);                       /* няколко съобщения след едно и също място — едно под друго */
      while (at.nextElementSibling && at.nextElementSibling.classList.contains('field-err')) at = at.nextElementSibling;
      at.after(m);
      el.setAttribute('aria-describedby', m.id);
    });
    paintMissing();
    fieldAnchor(bad[0]).scrollIntoView({ block: 'center', behavior: 'smooth' });
    try { bad[0].focus({ preventScroll: true }); } catch (e) { bad[0].focus(); }
    return false;
  }
  /* поправеното поле губи червеното веднага */
  const recheck = e => {
    const el = e.target;
    if (el.getAttribute && el.getAttribute('aria-invalid') && el.checkValidity()) {
      clearInvalid(el);
      paintMissing();
    }
  };
  form.addEventListener('input', recheck);
  form.addEventListener('change', recheck);

  /* --- код за отстъпка: проверка в базата, отстъпката е от цената на продуктите (без доставката) --- */
  const promo = { code: '', percent: 0, busy: false };
  const pq = sel => form.querySelector(sel);
  const discOf = () => promo.code ? Math.round(snap.total * promo.percent) / 100 : 0;
  function paintPromo(msg, bad) {
    const d = discOf(), on = !!promo.code;
    pq('[data-disc]').hidden = pq('[data-after]').hidden = !on;
    pq('[data-sub]').classList.toggle('is-struck', on);
    if (on) {
      pq('[data-disc-code]').textContent = promo.percent + '% · код ' + promo.code;
      pq('[data-disc-amt]').textContent = '−' + fmtPrice(d) + ' €';
      pq('[data-after-amt]').textContent = fmtPrice(snap.total - d) + ' €';
      pq('[data-promo-code]').textContent = promo.code;
      pq('[data-promo-text]').textContent = promo.percent + '% отстъпка — спестявате ' + fmtPrice(d) + ' €';
    }
    pq('[data-total]').textContent = fmtPrice(snap.total - d) + ' €';
    pq('[data-promo-ok]').hidden = !on;
    pq('[data-promo-open]').hidden = on || !pq('[data-promo-row]').hidden;
    if (on) pq('[data-promo-row]').hidden = true;
    const m = pq('[data-promo-msg]');
    m.textContent = msg || ''; m.classList.toggle('is-bad', !!bad);
  }
  const PROMO_WHY = { used: 'Този код вече е използван — всеки код важи за една поръчка.', expired: 'Срокът на този код е изтекъл.', invalid: 'Няма такъв код. Проверете дали е написан правилно.' };
  function applyPromo(raw, quiet) {
    const code = window.UMData && UMData.normCode ? UMData.normCode(raw) : String(raw || '').toUpperCase().replace(/\s+/g, '');
    if (!code) { if (!quiet) { paintPromo('Въведете кода за отстъпка.', true); pq('input[name="promo"]').focus(); } return; }
    if (!window.UMData || !UMData.rpc || UMData.mode === 'off') { if (!quiet) paintPromo('Кодовете в момента не могат да се проверят. Напишете го в бележката — ще го приложим при потвърждението.', true); return; }
    promo.busy = true; const btn = pq('[data-promo-apply]'); btn.disabled = true; btn.textContent = 'Проверка…';
    UMData.rpc('um_check_discount', { p_code: code }).then(r => {
      if (r && r.ok) {
        promo.code = r.code; promo.percent = +r.percent;
        try { localStorage.setItem(PROMO_KEY, r.code); } catch (e) {}
        paintPromo('Кодът е приложен.');
        if (st.ready) quote();
      } else {
        promo.code = ''; promo.percent = 0;
        if (quiet) { try { localStorage.removeItem(PROMO_KEY); } catch (e) {} paintPromo(); return; }
        pq('[data-promo-row]').hidden = false; pq('[data-promo-open]').hidden = true;
        paintPromo(PROMO_WHY[r && r.reason] || PROMO_WHY.invalid, true);
      }
    }).catch(() => { if (!quiet) paintPromo('Не успяхме да проверим кода. Опитайте пак след малко.', true); })
      .finally(() => { promo.busy = false; btn.disabled = false; btn.textContent = 'Приложи'; });
  }
  pq('[data-promo-open]').addEventListener('click', e => {
    e.currentTarget.hidden = true; pq('[data-promo-row]').hidden = false; pq('input[name="promo"]').focus();
  });
  pq('[data-promo-apply]').addEventListener('click', () => { if (!promo.busy) applyPromo(pq('input[name="promo"]').value); });
  pq('input[name="promo"]').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!promo.busy) applyPromo(e.target.value); } });
  pq('[data-promo-remove]').addEventListener('click', () => {
    promo.code = ''; promo.percent = 0; try { localStorage.removeItem(PROMO_KEY); } catch (e) {}
    pq('input[name="promo"]').value = ''; paintPromo();
    if (st.ready) quote();
  });
  /* код от линк в имейл (?kod=…) или въведен преди — прилага се сам */
  try { const saved = localStorage.getItem(PROMO_KEY); if (saved) { pq('input[name="promo"]').value = saved; applyPromo(saved, true); } } catch (e) {}
  const kgText = String(weight).replace('.', ',') + ' кг';
  const SHIP_TERMS = 'Доставката се плаща от вас на куриера при получаване и не е включена в сумата по-долу. Срок: до 24 часа след потвърждаване на поръчката.';

  /* цената на доставката е само за информация — не се добавя към сумата на поръчката */
  function paint(text, terms) {
    shipEl.textContent = text;
    if (terms) { const s = document.createElement('small'); s.textContent = SHIP_TERMS; shipEl.appendChild(s); }
  }
  /* населеното място за доставка до адрес: избраното от менюто, иначе първото със същото име */
  function addrCity() {
    const k = normCity(form.acity.value);
    return (st.addrPick && st.addrPick.key === k) ? st.addrPick : (st.cityMap.get(k) || null);
  }
  function quote() {
    const my = ++st.token, delivery = form.delivery.value, courier = form.courier.value;
    if (delivery === 'pickup') return paint('Вземате поръчката от наш обект — без разходи за доставка.');
    const how = (courier === 'speedy' ? 'със ' : 'с ') + COURIERS[courier] + (delivery === 'office' ? ' до офис' : ' до адрес') + ' за ' + kgText;
    const later = () => paint('Цената на доставката ' + how + ' ще уточним при потвърждението.', true);
    const rough = p => p == null ? later() : paint('Доставка ' + how + ': около ' + fmtEur(p) + ' (ориентировъчно — точната цена ще ви кажем при потвърждението).', true);
    /* наложеният платеж е сумата на поръчката — от нея зависи таксата на куриера */
    const req = { courier: courier, to: delivery, weight: weight, cod: Math.round((snap.total - discOf()) * 100) / 100 };
    let receiver = null;                              /* за резервното изчисление при Еконт */
    if (delivery === 'office') {
      const d = st.data[courier];
      if (!d || d.down) return courier === 'econt' ? later() : rough(tariffQuote(courier, weight, false));
      const o = form.ooffice.value ? d.list.find(x => x.code === form.ooffice.value) : null;
      if (!o) return paint('Изберете населено място и офис, за да видите цената на доставката.', true);
      req.office = o.code; req.officeName = officeLabel(courier, o).slice(0, 290); req.city = o.city;
      receiver = { receiverOfficeCode: o.code };
    } else {
      const c = addrCity();
      if (c) {
        req.city = c.name; req.postCode = c.post;
        receiver = { receiverAddress: { city: { country: { code3: 'BGR' }, name: c.name, postCode: c.post } } };
      } else {
        const typed = form.acity.value.trim(), k = normCity(typed);
        if (!typed) return paint('Въведете населено място, за да видите цената на доставката.', true);
        if (st.addrCities.some(x => x.key.indexOf(k) === 0)) return paint('Изберете населеното място от списъка, за да видите цената на доставката.', true);
        /* по-малко село, което го няма в списъка: Спиди и Pigeon Express го намират по име */
        if (courier === 'econt' || k.length < 3) return later();
        req.city = typed.slice(0, 100);
      }
    }
    paint('Изчисляваме доставката…', true);
    courierPrice(req).then(p => {
      if (my !== st.token) return;
      paint('Доставка ' + how + ': ' + fmtEur(p) + ' — цената на ' + COURIERS[courier] + ' за тази пратка, с таксата за наложен платеж.', true);
    }).catch(() => {
      if (my !== st.token) return;
      if (courier !== 'econt') return rough(tariffQuote(courier, weight, delivery === 'address'));
      econtQuote(weight, receiver).then(p => { if (my === st.token) rough(p); }).catch(() => { if (my === st.token) later(); });
    });
  }
  /* офисите на куриера се зареждат при първо избиране; ако не дойдат — офисът се описва с думи */
  function loadOffices(courier) {
    if (st.data[courier]) return;
    const d = st.data[courier] = { list: [], cities: [], popular: [], ready: false, down: false };
    courierOffices(courier).then(list => {
      const m = new Map();
      list.forEach(o => {
        const k = normCity(o.city);
        const c = m.get(k) || { key: k, name: o.city, offices: 0, automats: 0 };
        if (o.aps) c.automats++; else c.offices++;
        m.set(k, c);
      });
      d.cities = Array.from(m.values()).sort((a, b) => a.name.localeCompare(b.name, 'bg'));
      d.cities.forEach(c => {
        c.sub = [c.offices ? c.offices + (c.offices === 1 ? ' офис' : ' офиса') : '', c.automats ? c.automats + (c.automats === 1 ? ' автомат' : ' автомата') : ''].filter(Boolean).join(' · ');
      });
      d.cities.forEach(c => { c.w = c.offices + c.automats; });
      d.popular = d.cities.slice().sort((a, b) => b.w - a.w).slice(0, 8);
      d.list = list;
      d.ready = true;
    }).catch(() => { d.down = true; }).then(() => { if (form.isConnected && form.courier.value === courier) sync(); });
  }
  function fillOffices() {
    const courier = form.courier.value, d = st.data[courier], key = normCity(form.ocity.value);
    const list = d && d.ready && key ? d.list.filter(o => normCity(o.city) === key).sort((a, b) => (a.aps - b.aps) || a.name.localeCompare(b.name, 'bg')) : [];
    form.ooffice.innerHTML = list.length
      ? '<option value="">Изберете ' + (courier === 'econt' ? 'офис или еконтомат' : 'офис или автомат') + ' (' + list.length + ')</option>'
        + list.map(o => `<option value="${escHtml(o.code)}">${escHtml(officeLabel(courier, o))}</option>`).join('')
      : '<option value="">' + (!d || !d.ready ? 'Зареждаме офисите…' : key ? 'Няма офис на ' + COURIERS[courier] + ' в това населено място' : 'Първо изберете населено място') + '</option>';
    if (list.length === 1) form.ooffice.value = list[0].code;
  }
  function sync() {
    const delivery = form.delivery.value, courier = form.courier.value, ship = delivery !== 'pickup';
    const toOffice = ship && delivery === 'office';
    if (toOffice) loadOffices(courier);
    const d = st.data[courier];
    const pick = toOffice && !(d && d.down);      /* меню с град и офис */
    const free = toOffice && !pick;                /* списъкът с офиси не е достъпен */
    const addr = delivery === 'address';
    block('couriers').hidden = !ship;
    block('office').hidden = !pick;
    block('free-office').hidden = !free;
    block('address').hidden = !addr;
    block('pickup').hidden = ship;
    form.ocity.required = form.ooffice.required = pick;
    form.fcity.required = form.foffice.required = free;
    form.acity.required = form.address.required = addr;
    if (pick) {
      form.ocity.placeholder = d && d.ready ? 'Населено място — започнете да пишете' : 'Зареждаме офисите на ' + COURIERS[courier] + '…';
      fillOffices();
    }
    if (free && !form.fcity.value) form.fcity.value = form.ocity.value;
    if (addr && !st.addrAsked) {                    /* предложения за населено място (номенклатурата на Еконт) */
      st.addrAsked = true;
      econtCities().then(list => {
        st.addrCities = list.map(c => ({ key: normCity(c.name), name: c.name, post: c.post, sub: (c.region ? 'обл. ' + c.region + ' · ' : '') + 'п.к. ' + c.post }))
          .sort((a, b) => a.name.localeCompare(b.name, 'bg'));
        st.addrCities.forEach(c => { if (!st.cityMap.has(c.key)) st.cityMap.set(c.key, c); });
        if (form.isConnected) quote();
      }).catch(() => { st.addrAsked = false; });
    }
    quote();
  }
  form.querySelectorAll('input[name="delivery"],input[name="courier"]').forEach(r => r.addEventListener('change', sync));
  bindCombo(form.ocity, form.querySelector('#orderCityList'),
    () => { const d = st.data[form.courier.value]; return d && d.ready ? d.cities : []; },
    () => { const d = st.data[form.courier.value]; return d && d.ready ? d.popular : []; },
    () => { fillOffices(); quote(); form.ooffice.focus(); });
  form.ocity.addEventListener('input', () => { fillOffices(); quote(); });
  form.ooffice.addEventListener('change', quote);
  let cityT;
  bindCombo(form.acity, form.querySelector('#orderAddrList'), () => st.addrCities, () => [],
    it => { st.addrPick = it; clearTimeout(cityT); quote(); form.address.focus(); });
  form.acity.addEventListener('input', () => { st.addrPick = null; clearTimeout(cityT); cityT = setTimeout(quote, 350); });
  orderPanel.querySelector('[data-order-close]').addEventListener('click', () => closeModal(orderModal));
  sync();
  st.ready = true;

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (form.website.value) { renderOrderDone(''); return; }      /* капан за ботове */
    if (!checkForm()) return;
    const delivery = form.delivery.value, courier = delivery === 'pickup' ? null : form.courier.value;
    const picked = delivery === 'office' && !block('office').hidden;      /* офисът е избран от меню */
    const office = picked && st.data[courier] ? st.data[courier].list.find(o => o.code === form.ooffice.value) : null;
    const code = orderCode();
    const row = {
      code: code,
      customer_name: form.elements.name.value.trim(),
      phone: form.phone.value.trim(),
      email: form.email.value.trim() || null,
      delivery: delivery,
      courier: courier,
      city: delivery === 'pickup' ? null : (picked ? (office ? office.city : form.ocity.value.trim()) : delivery === 'office' ? form.fcity.value.trim() : form.acity.value.trim()) || null,
      office_code: office ? office.code : null,
      office_name: delivery !== 'office' ? null : office ? officeLabel(courier, office).slice(0, 290) : form.foffice.value.trim().slice(0, 290),
      address: delivery === 'address' ? form.address.value.trim() : null,
      pickup_place: delivery === 'pickup' ? form.pickup.value : null,
      delivery_price: delivery === 'pickup' ? 0 : null,
      weight_kg: weight,
      note: form.note.value.trim() || null,
      items: cart.map(i => ({ id: i.id, name: i.name, meta: i.meta, qty: i.qty, price: i.unitPrice })),
      total: Math.round((snap.total - discOf()) * 100) / 100,
      discount_code: promo.code || null,
      session_id: window.UMTrack && UMTrack.sid || null
    };
    err.hidden = true;
    submitBtn.disabled = true;
    const label = submitBtn.innerHTML;
    submitBtn.textContent = 'Изпращане…';
    UM_DATA.insert('orders', row).then(res => {
      if (!res.ok) {
        submitBtn.disabled = false; submitBtn.innerHTML = label;
        if (/UM_DISCOUNT_INVALID/.test(res.message || '')) {      /* кодът е използван междувременно */
          promo.code = ''; promo.percent = 0; try { localStorage.removeItem(PROMO_KEY); } catch (e) {}
          paintPromo();
          err.textContent = 'Кодът за отстъпка вече е използван или не е валиден, затова го махнахме. Натиснете отново бутона, за да поръчате без него.';
        } else if (/UM_SOLD_OUT/.test(res.message || '')) {      /* свършил е, докато клиентът е попълвал формата */
          err.textContent = 'Междувременно се изчерпа: ' + res.message.replace(/^.*UM_SOLD_OUT:\s*/, '') + '. Затворете прозореца и отворете поръчката отново от кошницата, за да продължите без него.';
        } else err.textContent = 'Не успяхме да изпратим поръчката. Опитайте отново или се обадете на ' + UM_PHONE + '.';
        err.hidden = false;
        return;
      }
      if (window.UMTrack) UMTrack.event('order', code, { total: row.total, items: row.items.length, delivery: row.delivery, courier: row.courier, ship: row.delivery_price, discount: row.discount_code ? promo.percent : 0 },
        { email: row.email, phone: row.phone });      /* само към Meta Pixel и само със съгласие (um-track.js) */
      const saved = discOf();
      if (row.discount_code) { try { localStorage.removeItem(PROMO_KEY); } catch (e) {} }
      cart = []; saveCart(); renderCart();
      renderOrderDone(code, row.discount_code ? { code: row.discount_code, saved } : null);
    });
  });
}
function renderOrderDone(code, disc) {
  orderPanel.classList.remove('modal__panel--form');
  orderPanel.innerHTML = `
    <div class="order-done">
      <span class="order-done__check">✓</span>
      <h3>Благодарим за поръчката!</h3>
      <p>Получихме вашата заявка. Ще се свържем с вас за потвърждение и доставка.</p>
      ${code ? `<p class="order-done__code">Номер на поръчката: <strong>${escHtml(code)}</strong></p>` : ''}
      ${disc ? `<p class="order-done__disc">Използвахте код <strong>${escHtml(disc.code)}</strong> — спестихте ${fmtPrice(disc.saved)} €.</p>` : ''}
      <button class="btn btn--primary" id="orderOk">Продължи</button>
    </div>`;
  orderPanel.querySelector('#orderOk').addEventListener('click', () => closeModal(orderModal));
}
/* продукт, който се е изчерпал, след като е влязъл в кошницата, се маха преди поръчката */
function dropSoldOut() {
  if (!UM_DATA.publicSelect) return Promise.resolve([]);
  const wait = new Promise(done => setTimeout(() => done([]), 2500));      /* бавна връзка не спира поръчката: базата проверява пак при записа */
  return Promise.race([UM_DATA.publicSelect('products', { columns: 'id,name,category', filters: [['sold_out', 'eq', 'true'], ['active', 'eq', 'true']], order: 'id.asc' }), wait]).then(out => {
    const isOut = i => out.some(p => String(i.id).startsWith('p-' + p.id) || (!/^p-/.test(i.id) && (i.name === p.name || i.name === 'Ябълки ' + p.name)));
    const gone = cart.filter(isOut);
    if (gone.length) { cart = cart.filter(i => !isOut(i)); saveCart(); renderCart(); }
    return Array.from(new Set(gone.map(i => i.name)));
  }).catch(() => []);
}
let checkoutBusy = false;
checkoutBtn.addEventListener('click', async () => {
  if (!cart.length || checkoutBusy) return;
  checkoutBusy = true;
  const gone = await dropSoldOut();
  checkoutBusy = false;
  if (gone.length) umToast('🍎', (gone.length > 1 ? 'Изчерпани продукти: ' : 'Изчерпан продукт: ') + '<b>' + escHtml(gone.join(', ')) + '</b>. ' + (gone.length > 1 ? 'Махнахме ги' : 'Махнахме го') + ' от кошницата.');
  if (!cart.length) return;
  closeCart();
  renderOrderForm();
  openModal(orderModal);
  if (window.UMTrack) UMTrack.event('checkout_open', null, cartSnapshot());
});
document.getElementById('orderBackdrop').addEventListener('click', () => closeModal(orderModal));

/* ===================== BLOG ===================== */
const articles = window.ARTICLES || [];

const blogGrid = document.getElementById('blogGrid');
if (blogGrid) {
  blogGrid.innerHTML = articles.map((a, i) => `
    <a class="post reveal" href="${a.slug ? 'blog-' + a.slug + '.html' : 'article.html?id=' + i}">
      <div class="post__cover"><img src="${a.img}" alt="${a.title}" width="${(a.imgSize || [1200, 800])[0]}" height="${(a.imgSize || [1200, 800])[1]}" loading="lazy" decoding="async" onerror="this.parentNode.style.background='${a.bg}';this.parentNode.style.display='grid';this.parentNode.style.placeItems='center';this.parentNode.style.fontSize='3.4rem';this.outerHTML='${a.icon}'"></div>
      <div class="post__body">
        <span class="post__cat">${a.cat}</span>
        <h3 class="post__title">${a.title}</h3>
        <p class="post__excerpt">${a.excerpt}</p>
        <span class="post__more">Прочети <svg class="ico"><use href="#i-arrow"/></svg></span>
      </div>
    </a>
  `).join('');
  observeReveal(blogGrid);
}

/* ===== ВИДЕО В „МЕДИИ“ — YouTube се зарежда чак при клик (по-лека страница) ===== */
document.querySelectorAll('[data-yt]').forEach(frame => {
  const link = frame.querySelector('.mvideo__play');
  if (!link) return;
  link.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; /* нов таб → отваря YouTube */
    e.preventDefault();
    const f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + frame.dataset.yt + '?autoplay=1&rel=0&start=' + (parseInt(frame.dataset.start, 10) || 0);
    f.title = link.getAttribute('aria-label') || 'Видео';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.replaceChildren(f);
  });
});

/* ---------- MODAL HELPERS ---------- */
function openModal(m) { m.classList.add('open'); document.body.style.overflow = 'hidden'; }
function closeModal(m) { m.classList.remove('open'); document.body.style.overflow = ''; }

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeCart();
    if (orderModal.classList.contains('open')) closeModal(orderModal);
  }
});

/* ---------- ИЗЧЕРПАН ПРОДУКТ — „Уведоми ме“ ----------
   Бутоните с data-notify (в магазина и в страницата на продукта) отварят малък прозорец: имейл или телефон.
   Записва се през um_stock_subscribe; на имейлите базата пише сама, а телефоните излизат в панела („Чакат наличност“). */
(function () {
  let dlg = null;
  function open(pid, name) {
    if (dlg) dlg.remove();
    dlg = document.createElement('dialog');
    dlg.className = 'stock-dlg';
    dlg.setAttribute('aria-labelledby', 'stockTitle');
    dlg.innerHTML = `<button class="modal__close" type="button" data-x aria-label="Затвори">✕</button>
      <form class="sub-modal__form order-form" novalidate>
        <h3 id="stockTitle">Да ви уведомим ли, когато пак го има?</h3>
        <p>Изчерпан продукт: <b>${escHtml(name)}</b>. Изберете как да ви кажем, че вече може да се поръча.</p>
        <div class="order-form__switch" role="radiogroup" aria-label="Как да ви уведомим">
          <label><input type="radio" name="by" value="email" checked /><span>С имейл</span></label>
          <label><input type="radio" name="by" value="phone" /><span>По телефона</span></label>
        </div>
        <input type="email" name="email" placeholder="Вашият имейл" aria-label="Вашият имейл" autocomplete="email" maxlength="160" />
        <input type="tel" name="phone" placeholder="Вашият телефон" aria-label="Вашият телефон" autocomplete="tel" maxlength="30" hidden />
        <input type="text" name="website" class="order-form__hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
        <p class="order-form__error" role="alert" hidden></p>
        <button type="submit" class="btn btn--primary">Уведомете ме</button>
        <p class="stock-dlg__fine">Ползваме го само за това уведомяване, не за реклама. <a href="poveritelnost.html" target="_blank" rel="noopener">Поверителност</a></p>
      </form>`;
    document.body.appendChild(dlg);
    const f = dlg.querySelector('form'), err = f.querySelector('.order-form__error'), btn = f.querySelector('[type="submit"]');
    const say = m => { err.textContent = m; err.hidden = !m; };
    const field = () => f.elements[f.by.value];
    const done = (title, text) => {
      dlg.innerHTML = `<div class="order-done" role="status"><span class="order-done__check">✓</span><h3 id="stockTitle">${title}</h3><p>${text}</p><button type="button" class="btn btn--primary" data-x>Добре</button></div>`;
      dlg.querySelector('[data-x]').focus();
    };
    f.addEventListener('change', e => {
      if (e.target.name !== 'by') return;
      f.email.hidden = f.by.value !== 'email'; f.phone.hidden = f.by.value !== 'phone';
      say(''); field().focus();
    });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const by = f.by.value, v = field().value.trim(), shown = escHtml(v);
      const ok = by === 'email' ? /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(v) : /^\+?[\d ()/.-]+$/.test(v) && v.replace(/\D/g, '').length >= 9;
      const wrong = by === 'email' ? 'Проверете имейла, изглежда непълен.' : 'Проверете телефона, изглежда непълен.';
      if (!ok) { say(wrong); field().focus(); return; }
      const saved = () => done('Записахме ви', by === 'email' ? `Щом „${escHtml(name)}“ е отново наличен, ще получите писмо на <b>${shown}</b>.` : `Щом „${escHtml(name)}“ е отново наличен, ще се свържем с вас на <b>${shown}</b>.`);
      if (f.website.value) return saved();      /* капан за ботове */
      say(''); btn.disabled = true;
      (UM_DATA.rpc ? UM_DATA.rpc('um_stock_subscribe', { p_product: pid, p_contact: v }) : Promise.reject(new Error('off'))).then(r => {
        if (r === 'ok') return saved();
        if (r === 'available') return done('Вече е наличен', `Докато гледахте, „${escHtml(name)}“ се върна в магазина. Обновете страницата, за да го поръчате.`);
        btn.disabled = false;
        say(r === 'invalid' ? wrong : r === 'gone' ? 'Този продукт вече не се предлага.' : 'Не успяхме да ви запишем. Опитайте след малко или се обадете на ' + UM_PHONE + '.');
      }).catch(() => { btn.disabled = false; say('Не успяхме да ви запишем. Опитайте след малко или се обадете на ' + UM_PHONE + '.'); });
    });
    const d = dlg;
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); });
    d.addEventListener('close', () => { d.remove(); document.body.style.overflow = ''; });
    d.showModal();
    document.body.style.overflow = 'hidden';
    f.email.focus();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-notify]');
    if (b) open(b.dataset.notify, b.dataset.name);
  });
})();

/* ---------- CONTACT — запитването се записва в базата ---------- */
function umFakeSubmit(e) {
  e.preventDefault();
  var f = e.target;
  var status = f.querySelector('.contact__form-status');
  if (!status) { status = document.createElement('p'); status.className = 'contact__form-status'; status.setAttribute('role', 'status'); f.appendChild(status); }
  var name = (f.querySelector('input[type="text"]') || {}).value || '';
  var phone = (f.querySelector('input[type="tel"]') || {}).value || '';
  var email = (f.querySelector('input[type="email"]') || {}).value || '';
  var message = (f.querySelector('textarea') || {}).value || '';
  if (!phone.trim() && !email.trim()) { status.textContent = 'Оставете телефон или имейл, за да ви върнем отговор.'; return false; }
  var btn = f.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  status.textContent = 'Изпращане…';
  UM_DATA.insert('messages', {
    customer_name: name.trim().slice(0, 120), phone: phone.trim().slice(0, 40) || null, email: email.trim().slice(0, 160) || null,
    message: message.trim().slice(0, 3000), session_id: window.UMTrack && UMTrack.sid || null
  }).then(function (res) {
    if (btn) btn.disabled = false;
    if (res.ok) { f.reset(); status.textContent = 'Благодарим! Получихме съобщението и ще се свържем с вас.'; if (window.UMTrack) UMTrack.event('contact_msg'); }
    else status.textContent = 'Не успяхме да изпратим съобщението. Обадете се на ' + UM_PHONE + '.';
  });
  return false;
}

/* expose for inline handlers */
window.changeQty = changeQty;
window.removeFromCart = removeFromCart;
window.umFakeSubmit = umFakeSubmit;

/* init */
renderCart();

/* ---------- COUNTER ANIMATION ---------- */
(function(){
  var statsEl = document.querySelector('.story__stats');
  if (!statsEl) return;
  var done = false;
  new IntersectionObserver(function(entries){
    if (!entries[0].isIntersecting || done) return;
    done = true;
    statsEl.querySelectorAll('strong:not([data-static])').forEach(function(el){
      var parts = el.textContent.trim().match(/^(\D*)(\d+)(.*)$/); /* „~20“, „110+“, „5“ */
      if (!parts) return;
      var prefix = parts[1], num = parseInt(parts[2], 10), suffix = parts[3];
      if (!num) return;
      var t0 = null, dur = 1400;
      (function tick(ts){
        if (!t0) t0 = ts;
        var p = Math.min((ts - t0) / dur, 1);
        var e = 1 - Math.pow(1 - p, 3);
        el.textContent = prefix + Math.round(e * num) + suffix;
        if (p < 1) requestAnimationFrame(tick);
      })(performance.now());
    });
  }, {threshold: 0.6}).observe(statsEl);
})();

/* ---------- SUBSCRIBE MODAL ---------- */
(function(){
  var modal = document.getElementById('subModal');
  if (!modal) return;
  var backdrop = document.getElementById('subModalBackdrop');
  var closeBtn = document.getElementById('subModalClose');
  var form = document.getElementById('subForm');
  var success = document.getElementById('subSuccess');
  var planName = document.getElementById('subModalPlanName');
  var planPrice = document.getElementById('subModalPrice');
  var planTotal = document.getElementById('subModalTotalPrice');
  var planInput = document.getElementById('subPlanInput');
  var successOk = document.getElementById('subSuccessOk');

  var current = { plan: '', price: 0, kg: null };
  function openModal(plan, price, kg) {
    current = { plan: plan, price: parseFloat(price) || 0, kg: parseFloat(kg) || null };
    if (window.UMTrack) UMTrack.event('sub_open', plan, { price: current.price });
    if (planName) planName.textContent = plan;
    if (planPrice) planPrice.textContent = price;
    if (planTotal) planTotal.textContent = price;
    if (planInput) planInput.value = plan;
    form.style.display = '';
    success.style.display = 'none';
    form.reset();
    /* сортовете са тези, които в момента се продават в магазина */
    var sel = document.getElementById('subVariety');
    if (sel) {
      var names = [];
      document.querySelectorAll('.varieties__grid .variety[data-category="variety"]:not(.variety--out) h3').forEach(function (h) {
        var n = h.textContent.trim(); if (n && names.indexOf(n) < 0) names.push(n);
      });
      names.push('Микс от сортове');
      sel.length = 1;
      names.forEach(function (n) { sel.add(new Option(n, n)); });
    }
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  document.addEventListener('click', function(e) {
    var btn = e.target.closest ? e.target.closest('.sub__btn') : null;
    if (btn) openModal(btn.dataset.plan, btn.dataset.price, btn.dataset.kg);
  });

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (backdrop) backdrop.addEventListener('click', closeModal);
  if (successOk) successOk.addEventListener('click', closeModal);
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });

  if (form) {
    form.addEventListener('submit', function(e) {
      e.preventDefault();
      var fd = new FormData(form);
      var err = form.querySelector('.order-form__error');
      if (!err) { err = document.createElement('p'); err.className = 'order-form__error'; err.setAttribute('role', 'alert'); form.insertBefore(err, form.querySelector('.sub-modal__pay-row')); }
      err.hidden = true;
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      UM_DATA.insert('subscriptions', {
        plan: current.plan, price: current.price, kg: current.kg,
        customer_name: String(fd.get('name') || '').trim(), phone: String(fd.get('phone') || '').trim(),
        email: String(fd.get('email') || '').trim() || null, address: String(fd.get('address') || '').trim() || null,
        variety: String(fd.get('variety') || '').slice(0, 120) || null, note: String(fd.get('note') || '').trim() || null, session_id: window.UMTrack && UMTrack.sid || null
      }).then(function (res) {
        btn.disabled = false;
        if (!res.ok) {
          err.textContent = 'Не успяхме да запишем заявката. Опитайте отново или се обадете на ' + UM_PHONE + '.';
          err.hidden = false;
          return;
        }
        if (window.UMTrack) UMTrack.event('sub_order', current.plan, { price: current.price });
        form.style.display = 'none';
        success.style.display = 'flex';
      });
    });
  }
})();

/* ===================== GALLERY ===================== */
(function(){
  const grid = document.getElementById('galGrid');
  if (!grid) return;
  const items = Array.from(grid.querySelectorAll('.gal__item'));
  const tabs = document.getElementById('galTabs');
  const more = document.getElementById('galMore');
  let filter = 'all', expanded = false;
  const visibleSet = () => items.filter(el => filter === 'all' || el.dataset.cat === filter);

  /* --- табове --- */
  function apply(next){
    filter = next;
    grid.classList.toggle('is-collapsed', filter === 'all' && !expanded);
    let k = 0;
    items.forEach(el => {
      const show = filter === 'all' || el.dataset.cat === filter;
      el.classList.toggle('hidden', !show);
      if (show) { el.style.setProperty('--ri', k++ % 4); el.classList.remove('in'); }
    });
    void grid.offsetWidth; /* рестартира входната анимация на показаните плочки */
    items.forEach(el => { if (!el.classList.contains('hidden')) el.classList.add('in'); });
  }
  if (tabs) tabs.addEventListener('click', e => {
    const btn = e.target.closest('.gal__tab');
    if (!btn || btn.classList.contains('active')) return;
    tabs.querySelectorAll('.gal__tab').forEach(b => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
    });
    apply(btn.dataset.gal);
  });
  if (more) more.addEventListener('click', () => {
    expanded = true;
    grid.classList.remove('is-collapsed');
    items.forEach(el => el.classList.add('in'));
  });

  /* --- преглед на цял екран --- */
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-label', 'Галерия');
  lb.innerHTML =
    '<div class="lightbox__backdrop"></div>' +
    '<figure class="lightbox__fig"><img class="lightbox__img" alt="" />' +
    '<figcaption class="lightbox__bar"><span class="lightbox__count"></span><span class="lightbox__cap"></span></figcaption></figure>' +
    '<button class="lightbox__btn lightbox__btn--close" aria-label="Затвори"><svg class="ico"><use href="#i-x"/></svg></button>' +
    '<button class="lightbox__btn lightbox__btn--prev" aria-label="Предишна снимка"><svg class="ico"><use href="#i-chev-l"/></svg></button>' +
    '<button class="lightbox__btn lightbox__btn--next" aria-label="Следваща снимка"><svg class="ico"><use href="#i-chev-r"/></svg></button>';
  document.body.appendChild(lb);
  const lbImg = lb.querySelector('.lightbox__img');
  const lbCap = lb.querySelector('.lightbox__cap');
  const lbCount = lb.querySelector('.lightbox__count');
  const closeBtn = lb.querySelector('.lightbox__btn--close');
  let list = [], idx = 0, token = 0, opener = null;
  let settled = Promise.resolve();   /* кога е свършила анимацията на отварянето */

  function show(i){
    idx = (i + list.length) % list.length;
    const el = list[idx], thumb = el.querySelector('img'), my = ++token;
    lbImg.style.setProperty('--ar', (el.dataset.w / el.dataset.h).toFixed(4));
    lbImg.src = thumb.currentSrc || thumb.src;   /* миниатюрата веднага, голямата — щом се зареди */
    lbImg.alt = thumb.alt;
    lbCap.textContent = thumb.alt;
    lbCount.textContent = (idx + 1) + ' / ' + list.length;
    /* голямата снимка се подменя чак когато е и изтеглена, и разкодирана, и анимацията на отварянето е свършила —
       иначе разкодирането ѝ по средата на анимацията спира картината за миг */
    const full = new Image();
    full.src = el.href;
    const ready = full.decode ? full.decode() : new Promise((ok, no) => { full.onload = ok; full.onerror = no; });
    ready.then(() => settled).then(() => { if (my === token) lbImg.src = full.src; }).catch(() => {});
  }
  function open(el){
    list = visibleSet();
    opener = el;
    const thumb = el.querySelector('img');
    settled = Promise.resolve();
    if (FX && lbImg.animate) {
      /* снимката „израства“ от плочката до цял екран. Само transform → рисува я графичният процесор и върви гладко.
         (Преди беше с View Transition: той първо заснема цялата страница и на телефон картината замръзваше за ~0,3 с.) */
      const a = thumb.getBoundingClientRect();
      show(list.indexOf(el));
      const b = lbImg.getBoundingClientRect();
      if (a.width && b.width && b.height) {
        const s = Math.max(a.width / b.width, a.height / b.height);
        const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
        const grow = lbImg.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')' }, { transform: 'none' }],
          { duration: 460, easing: 'cubic-bezier(.22,1,.36,1)' });
        settled = grow.finished.catch(() => {});
      }
    } else show(list.indexOf(el));
    lb.classList.add('open');
    root.classList.add('lb-open');
    closeBtn.focus({ preventScroll: true });
  }
  function close(){
    token++;
    lb.classList.remove('open');
    root.classList.remove('lb-open');
    if (opener) opener.focus({ preventScroll: true });
  }

  grid.addEventListener('click', e => {
    const el = e.target.closest('.gal__item');
    if (!el || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    open(el);
  });
  lb.addEventListener('click', e => {
    if (e.target.closest('.lightbox__btn--prev')) show(idx - 1);
    else if (e.target.closest('.lightbox__btn--next') || e.target === lbImg) show(idx + 1);
    else close();
  });
  document.addEventListener('keydown', e => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(idx - 1);
    else if (e.key === 'ArrowRight') show(idx + 1);
  });
  let sx = 0, sy = 0;
  lb.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  lb.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) show(idx + (dx < 0 ? 1 : -1));
  }, { passive: true });
})();

/* ===================== MOTION ENGINE ===================== */
(function(){
  var hero = document.querySelector('.hero');
  var heroVideo = document.querySelector('.hero__video');
  var footer = document.querySelector('.footer');
  var isHome = !!hero;
  var vh = window.innerHeight;
  var footerH = 0;
  var heroOff = false;
  var vel = 0, lastY = window.scrollY;
  var ticking = false;

  /* ВАЖНО за плавността: стойностите се записват само върху елементите, които ги
     ползват (не върху <html> или цялата секция) и само когато са се променили.
     CSS променлива върху родител кара браузъра да преизчисли стила на всичките му деца. */
  var progressEl = document.querySelector('.progress');
  var heroParts = hero ? Array.prototype.slice.call(hero.querySelectorAll('.hero__media,.hero__overlay,.hero__meta,.hero__scroll')) : [];
  var heroContent = hero ? hero.querySelector('.hero__content') : null; /* има много деца → директен стил, без променлива */
  var footWord = footer ? footer.querySelector('.footer__word') : null;
  var lastProgress = '', lastHp = '';

  function setVar(el, name, val){
    var cache = el._fxv || (el._fxv = {});
    if (cache[name] === val) return;
    cache[name] = val;
    el.style.setProperty(name, val);
  }
  function setTransform(el, val){
    if (el._fxt === val) return;
    el._fxt = val;
    el.style.transform = val;
  }

  var fxEls = Array.prototype.map.call(document.querySelectorAll('[data-fx]'), function(el){
    return {
      el: el,
      curve: el.querySelector(':scope > .curve path'),
      lastD: '',
      /* елементи с паралакс по --p */
      targets: Array.prototype.slice.call(el.querySelectorAll('.ghost,.story__slides,.values__deco,.sub__deco')),
      /* панели, които „порастват“ при влизане */
      grow: el.classList.contains('values') ? { el: el, from: 0.9 } :
            el.classList.contains('media') ? { el: el, from: 0.92 } :
            el.querySelector('.contact__card') ? { el: el.querySelector('.contact__card'), from: 0.88 } : null
    };
  });
  if (FX && isHome) root.classList.add('at-top');

  /* --- footer reveal: подвалът стои неподвижно под листа --- */
  function measureFooter(){
    vh = window.innerHeight;
    if (!footer || !FX) return;
    root.classList.remove('fx-foot');
    footerH = footer.offsetHeight;
    if (footerH < vh * 0.92) {
      root.style.setProperty('--footer-h', footerH + 'px');
      root.classList.add('fx-foot');
    } else {
      footerH = 0;
    }
  }

  function frame(){
    ticking = false;
    var y = window.scrollY;
    var max = document.documentElement.scrollHeight - vh;
    vel += (y - lastY - vel) * 0.5;
    lastY = y;

    if (nav && !nav.classList.contains('nav--solid')) nav.classList.toggle('scrolled', y > 40);
    if (!FX) return;

    if (progressEl) {
      var pr = 'scaleX(' + (max > 0 ? clamp01(y / max).toFixed(4) : 0) + ')';
      if (pr !== lastProgress) { lastProgress = pr; progressEl.style.transform = pr; }
    }

    if (isHome) {
      var off = y > vh * 1.15;
      if (off !== heroOff) {
        heroOff = off;
        hero.style.visibility = off ? 'hidden' : '';
        if (heroVideo) { if (off) heroVideo.pause(); else heroVideo.play().catch(function(){}); }
        root.classList.toggle('at-top', !off);
      }
      var hp = clamp01(y / vh).toFixed(3);
      if (hp !== lastHp) {
        lastHp = hp;
        for (var h = 0; h < heroParts.length; h++) heroParts[h].style.setProperty('--hp', hp);
        if (heroContent) {
          heroContent.style.transform = 'translate3d(0,' + (hp * -110).toFixed(1) + 'px,0) scale(' + (1 - hp * 0.1).toFixed(4) + ')';
          heroContent.style.opacity = Math.max(0, 1 - hp * 1.6).toFixed(3);
        }
      }
    }

    /* всички четения на размери наведнъж, после всички записи (без layout thrashing) */
    var rects = [];
    for (var i = 0; i < fxEls.length; i++) rects.push(fxEls[i].el.getBoundingClientRect());
    for (var j = 0; j < fxEls.length; j++) {
      var o = fxEls[j], r = rects[j];
      var p = clamp01((vh - r.top) / (vh + r.height)).toFixed(3);
      var e = clamp01((vh - r.top) / (vh * 0.8));
      for (var t = 0; t < o.targets.length; t++) setVar(o.targets[t], '--p', p);
      if (o.grow) setTransform(o.grow.el, 'scale(' + (o.grow.from + (1 - o.grow.from) * e).toFixed(4) + ')');
      if (o.curve) {
        var d = 'M0 100 Q50 ' + (100 - 200 * (1 - e)).toFixed(1) + ' 100 100Z';
        if (d !== o.lastD) { o.lastD = d; o.curve.setAttribute('d', d); }
      }
    }

    if (footWord && footerH) setVar(footWord, '--fp', clamp01(1 - (max - y) / footerH).toFixed(3));
  }
  function onScroll(){ if (!ticking) { ticking = true; requestAnimationFrame(frame); } }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function(){ measureFooter(); onScroll(); });
  if (footer && FX && 'ResizeObserver' in window) new ResizeObserver(function(){
    if (Math.abs(footer.offsetHeight - footerH) > 2) { measureFooter(); onScroll(); }
  }).observe(footer);
  measureFooter();
  frame();
  window.addEventListener('load', function(){ measureFooter(); frame(); });

  /* --- фотоалбум в „Нашата история": нова снимка на всеки 2 секунди, само докато се вижда --- */
  (function(){
    var box = document.getElementById('storySlides');
    if (!box) return;
    var slides = Array.prototype.slice.call(box.querySelectorAll('.story__slide'));
    if (slides.length < 2 || !FX || !('IntersectionObserver' in window)) return;
    var STEP = 2000, cur = 0, timer = null, visible = false;
    var bars = document.querySelector('.story__bars'), segs = [];
    if (bars) {
      bars.style.setProperty('--step', STEP + 'ms');
      slides.forEach(function(){ segs.push(bars.appendChild(document.createElement('i'))); });
    }
    function load(el){ if (el.dataset.src) { el.src = el.dataset.src; el.removeAttribute('data-src'); } }
    function mark(){
      segs.forEach(function(s, k){ s.className = k < cur ? 'done' : ''; });
      if (segs[cur] && visible) { void segs[cur].offsetWidth; segs[cur].className = 'now'; }
    }
    function schedule(ms){ clearTimeout(timer); if (visible && !document.hidden) timer = setTimeout(next, ms); }
    function next(){
      var n = (cur + 1) % slides.length, el = slides[n];
      load(el);
      if (!el.complete || !el.naturalWidth) return schedule(250); /* изчаква снимката да се зареди */
      var prev = slides[cur];
      prev.classList.remove('is-on'); prev.classList.add('is-out');
      setTimeout(function(){ prev.classList.remove('is-out'); }, 1300);
      el.classList.remove('is-out'); el.classList.add('is-on');
      cur = n;
      load(slides[(cur + 1) % slides.length]);
      mark();
      schedule(STEP);
    }
    new IntersectionObserver(function(en){
      visible = en[0].isIntersecting;
      if (visible) { load(slides[(cur + 1) % slides.length]); mark(); schedule(STEP); }
      else clearTimeout(timer);
    }, { threshold: 0.25 }).observe(box);
    document.addEventListener('visibilitychange', function(){ if (!document.hidden) { mark(); schedule(STEP); } else clearTimeout(timer); });
  })();

  /* --- активен линк в навигацията --- */
  if (navLinks && isHome && 'IntersectionObserver' in window) {
    var links = {};
    navLinks.querySelectorAll('a[href^="#"]').forEach(function(a){ links[a.getAttribute('href').slice(1)] = a; });
    var spy = new IntersectionObserver(function(en){
      en.forEach(function(x){
        var a = links[x.target.id];
        if (a) a.classList.toggle('is-active', x.isIntersecting);
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(links).forEach(function(id){ var s = document.getElementById(id); if (s) spy.observe(s); });
  }

  if (!FX) return;

  /* --- бягащи ленти: постоянна скорост + инерция от скрола --- */
  var rows = Array.prototype.map.call(document.querySelectorAll('[data-marquee]'), function(row){
    var track = row.querySelector('.strip__track');
    return { track: track, dir: +row.dataset.marquee || 1, html: track.innerHTML, w: 0, x: 0 };
  });
  function buildMarquee(){
    rows.forEach(function(m){
      m.track.innerHTML = m.html;
      m.w = m.track.scrollWidth;
      if (!m.w) return;
      var n = Math.ceil((window.innerWidth * 2) / m.w) + 1;
      m.track.innerHTML = new Array(n + 1).join(m.html);
    });
  }
  if (rows.length) {
    buildMarquee();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildMarquee);
    var rT;
    window.addEventListener('resize', function(){ clearTimeout(rT); rT = setTimeout(buildMarquee, 200); });
    var visible = false, last = 0;
    var loop = function(t){
      if (!visible) return;
      var dt = Math.min(48, t - (last || t)); last = t;
      vel *= 0.93;
      rows.forEach(function(m){
        if (!m.w) return;
        m.x = (m.x + (0.045 + Math.abs(vel) * 0.012) * dt) % m.w;
        var tx = m.dir > 0 ? -m.x : m.x - m.w;
        m.track.style.transform = 'translate3d(' + tx.toFixed(2) + 'px,0,0)';
      });
      requestAnimationFrame(loop);
    };
    new IntersectionObserver(function(en){
      var was = visible;
      visible = en[0].isIntersecting;
      if (visible && !was) { last = 0; requestAnimationFrame(loop); }
    }).observe(document.querySelector('.strip'));
  }

  /* --- 3D наклон и „прожектор“ под курсора --- */
  if (window.matchMedia('(hover:hover) and (pointer:fine)').matches) {
    var bindTilt = function(el){
      if (el._tilt) return; el._tilt = true;
      var tilt = el.hasAttribute('data-tilt');
      el.addEventListener('pointermove', function(ev){
        var r = el.getBoundingClientRect();
        var x = ev.clientX - r.left, y = ev.clientY - r.top;
        el.style.setProperty('--mx', x.toFixed(0) + 'px');
        el.style.setProperty('--my', y.toFixed(0) + 'px');
        if (tilt) {
          el.style.setProperty('--ry', ((x / r.width - 0.5) * 9).toFixed(2) + 'deg');
          el.style.setProperty('--rx', ((0.5 - y / r.height) * 7).toFixed(2) + 'deg');
        }
      });
      el.addEventListener('pointerleave', function(){
        if (tilt) { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); }
      });
    };
    document.querySelectorAll('[data-tilt],[data-spot]').forEach(bindTilt);
    window.umBindTilt = function(scope){ scope.querySelectorAll('[data-tilt],[data-spot]').forEach(bindTilt); };
  }
})();

/* ---------- ЧЕСТИТА НОВА ГОДИНА ----------
   Секцията #newyear (index.html) се показва от data-from до data-to — и ако страницата е отворена точно в полунощ.
   Собственикът я спира от панела (таб „Коледа“): site_settings 'newyear' = { enabled }; липсващ ред = включена.
   Когато не ѝ е времето, не прави нищо (и заявка към базата няма). ?newyear=preview я показва винаги.
   Фойерверките се рисуват само докато секцията е на екрана; при „намалено движение“ ги няма. */
(function newYear() {
  const el = document.getElementById('newyear'); if (!el) return;
  const KEY = 'um_newyear', from = Date.parse(el.dataset.from), to = Date.parse(el.dataset.to);
  const preview = /[?&]newyear=preview\b/.test(location.search);
  const at = (t, fn) => { const w = t - Date.now(); if (w > 0 && w < 2e9) setTimeout(fn, w); };
  let show = null, hide = null;

  function open() {
    if (!preview) {
      if (Date.now() >= to) return;
      at(to, () => { el.hidden = true; if (hide) hide(); });
    }
    el.hidden = false;
    if (show) show();
  }
  function load() {
    if (!window.UMData || UMData.mode === 'off') { open(); return Promise.resolve(); }
    return UMData.publicSelect('site_settings', { filters: [['key', 'eq', 'newyear']], order: 'key.asc' })
      .then(rows => {
        const on = !(rows && rows[0] && rows[0].value && rows[0].value.enabled === false);
        try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
        return on;
      }, () => { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } })
      .then(on => { if (on) umAfterIntro(open); });
  }
  if (preview) open();
  else if (Date.now() < from) at(from, load);
  else if (Date.now() < to) window.umBootWait(load());
  else return;

  if (!FX) return;
  const cv = el.querySelector('.ny__sky'), x = cv.getContext('2d');
  const COL = ['255,214,120', '255,240,200', '255,104,92', '140,226,160', '255,184,84'];
  const R = (a, b) => a + Math.random() * (b - a);
  let W = 0, H = 0, raf = 0, last = 0, next = 0, seen = false, rockets = [], bursts = [];
  function size() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || (w === W && h === H)) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    W = w; H = h; cv.width = Math.round(w * d); cv.height = Math.round(h * d); x.setTransform(d, 0, 0, d, 0, 0);
  }
  /* на широк екран гърмят най-вече отстрани на надписа, на телефон — в горната част */
  function launch(px, py) {
    const wide = W > 760, side = Math.random();
    const tx = px !== undefined ? px : wide ? (side < .46 ? R(.05, .25) : side < .92 ? R(.75, .95) : R(.4, .6)) : R(.1, .9);
    const ty = py !== undefined ? py : wide ? (side < .92 ? R(.14, .5) : R(.08, .14)) : R(.06, .3);
    rockets.push({ x: tx * W + R(-30, 30), y: H * .86, tx: tx * W, ty: ty * H, sx: 0, sy: H * .86, t: 0, d: R(.75, 1.05), c: COL[Math.random() * COL.length | 0] });
    const r = rockets[rockets.length - 1]; r.sx = r.x;
  }
  function burst(px, py, c) {
    const wide = W > 760, n = wide ? 110 : 64, v = (wide ? R(300, 450) : R(170, 250)), kind = Math.random(), p = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + R(-.05, .05), s = v * (kind < .3 ? R(.92, 1) : Math.sqrt(R(.06, 1)));   /* пръстен или кълбо */
      p.push({ x: px, y: py, vx: Math.cos(a) * s, vy: Math.sin(a) * s, k: Math.random() });
    }
    const c2 = COL[Math.random() * COL.length | 0];
    bursts.push({ x: px, y: py, p, t: 0, life: kind > .72 ? 2.9 : 2.1, g: kind > .72 ? 62 : 40, c, c2, v });
  }
  function frame(t) {
    raf = 0; if (!seen) return;
    const dt = Math.min(.04, (t - (last || t)) / 1000); last = t;
    x.clearRect(0, 0, W, H); x.lineCap = 'round'; x.globalCompositeOperation = 'lighter';
    if (t > next) { launch(); if (Math.random() < .3) launch(); next = t + R(850, 1900); }
    rockets = rockets.filter(r => {
      r.t += dt; const q = Math.min(1, r.t / r.d), e = 1 - Math.pow(1 - q, 2.2), e0 = 1 - Math.pow(1 - Math.max(0, q - .13), 2.2);
      const px = r.sx + (r.tx - r.sx) * e, py = r.sy + (r.ty - r.sy) * e, qx = r.sx + (r.tx - r.sx) * e0, qy = r.sy + (r.ty - r.sy) * e0;
      const g = x.createLinearGradient(px, py, qx, qy || .01); g.addColorStop(0, 'rgba(255,236,190,.95)'); g.addColorStop(1, 'rgba(255,200,110,0)');
      x.strokeStyle = g; x.lineWidth = 2; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke();
      if (q < 1) return true;
      burst(r.tx, r.ty, r.c); return false;
    });
    bursts = bursts.filter(b => {
      b.t += dt; const q = b.t / b.life; if (q >= 1) return false;
      if (b.t < .4) {                                                                   /* проблясък при гърмежа */
        const s = b.v * .55, f = 1 - b.t / .4, g = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, s);
        g.addColorStop(0, 'rgba(' + b.c + ',' + .42 * f + ')'); g.addColorStop(1, 'rgba(' + b.c + ',0)');
        x.fillStyle = g; x.fillRect(b.x - s, b.y - s, s * 2, s * 2);
      }
      const drag = Math.exp(-1.9 * dt), al = Math.pow(1 - q, 1.3);
      b.p.forEach(p => { p.vx *= drag; p.vy = p.vy * drag + b.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; });
      [b.c, b.c2].forEach((c, half) => {
        x.strokeStyle = 'rgba(' + c + ',' + (al * .95).toFixed(3) + ')'; x.lineWidth = 1.1 + 1.5 * al; x.beginPath();
        b.p.forEach((p, i) => {
          if ((i % 3 === 0) !== !!half) return;
          if (q > .5 && Math.random() < .35 + p.k * .3) return;                          /* накрая искрите примигват */
          x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * .11 + .01, p.y - p.vy * .11);
        });
        x.stroke();
      });
      return true;
    });
    raf = requestAnimationFrame(frame);
  }
  const run = () => { if (seen && !raf && !el.hidden) { size(); last = 0; raf = requestAnimationFrame(frame); } };
  hide = () => { seen = false; cancelAnimationFrame(raf); raf = 0; };
  let greeted = false;
  function greet() {                       /* първа поява: надписът се вдига, ябълката пада — и точно тогава гръмва залп */
    if (greeted) return; greeted = true;
    el.classList.add('is-on'); next = performance.now() + 2600;
    setTimeout(() => { if (!seen) return; size(); burst(W * (W > 760 ? .2 : .2), H * .26, COL[0]); burst(W * .8, H * .24, COL[2]); }, 1130);
    setTimeout(() => { if (seen) { launch(W > 760 ? .1 : .3, .2); launch(W > 760 ? .9 : .72, .3); } }, 1500);
  }
  new IntersectionObserver(en => { seen = en[en.length - 1].isIntersecting; if (seen) run(); else hide(); }).observe(el);
  const io2 = new IntersectionObserver(en => { if (en[en.length - 1].isIntersecting) { io2.disconnect(); umAfterIntro(greet); } }, { threshold: .35 });
  io2.observe(el);
  document.addEventListener('visibilitychange', () => { last = 0; });
  if (window.ResizeObserver) new ResizeObserver(size).observe(el); else window.addEventListener('resize', size);
  show = run;
})();

/* ---------- СНЕГОВАЛЕЖ (коледно настроение) ----------
   Три вида снежинки в canvas над страницата, за усещане за дълбочина (без да пречат на кликовете):
   1. Точки — основната маса. Всяка има дълбочина z (повечето са далечни: z = random^1.7). От z зависят
      размерът (0,9–3,5 px), скоростта (20–90 px/s), прозрачността (0,3–0,85) и колко я носи вятърът;
      далечните са меки, близките — отчетливи.
   2. Боке — няколко големи (7–16 px), много прозрачни (0,1–0,2), бързи, размазани снежинки „пред обектива“.
   3. Кристалчета — няколко шестораменни снежинки (6–12 px) с леко сияние, които бавно се въртят.
   Всички форми се рисуват веднъж в малки спрайтове, а на всеки кадър само се копират — леко е и за телефон.
   Тънкият сивосин ръб по краищата прави снега видим и на светлия фон.
   Тръгва след входната анимация; при „намалено движение“ няма сняг. Спира се от панела (XMAS.snow). */
(function snow() {
  if (!FX) return;
  let c = null, run = 0, resize = null, introOver = false;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sprite = (size, draw) => { const s = document.createElement('canvas'); s.width = s.height = size; draw(s.getContext('2d'), size); return s; };
  /* кръгла снежинка; hard = докъде е плътна (меко ↔ отчетливо). Под нея — мека сивосиня сянка, леко надолу:
     на тъмен фон не се забелязва, а на светлия прави бялото зрънце видимо (без „кух“ ръб) */
  const dotSprite = hard => sprite(64, (g, S) => {
    const c = S / 2, R = S * .36;
    let gr = g.createRadialGradient(c, c + S * .05, R * .55, c, c + S * .05, R * 1.35);
    gr.addColorStop(0, 'rgba(70,92,120,.3)'); gr.addColorStop(1, 'rgba(70,92,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    gr = g.createRadialGradient(c, c, 0, c, c, R);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(hard, 'rgba(255,255,255,.97)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, R, 0, 6.2832); g.fill();
  });
  const bokehSprite = () => sprite(96, (g, S) => {
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,.95)');
    gr.addColorStop(.55, 'rgba(255,255,255,.75)');
    gr.addColorStop(.82, 'rgba(236,243,250,.5)');      /* лекият по-светъл ръб на истинското боке */
    gr.addColorStop(1, 'rgba(220,230,242,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  });
  /* шестораменна снежинка: рамо с две двойки клончета; v сменя пропорциите */
  const crystalSprite = v => sprite(96, (g, S) => {
    const L = S * .36, arm = (w, col) => {
      g.strokeStyle = col; g.lineWidth = w;
      for (let i = 0; i < 6; i++) {
        g.save(); g.rotate(i * Math.PI / 3);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L);
        [[.42 + v * .06, .3], [.68 + v * .04, .22]].forEach(([p, len]) => {
          const y = -L * p, d = L * len;
          g.moveTo(0, y); g.lineTo(-d * .87, y - d * .5);
          g.moveTo(0, y); g.lineTo(d * .87, y - d * .5);
        });
        g.stroke(); g.restore();
      }
    };
    g.translate(S / 2, S / 2); g.lineCap = 'round'; g.lineJoin = 'round';
    arm(S * .052, 'rgba(110,138,170,.45)');            /* ръб — за светлия фон */
    g.shadowColor = 'rgba(255,255,255,.95)'; g.shadowBlur = S * .09;   /* сиянието */
    arm(S * .03, 'rgba(255,255,255,1)');
    g.shadowBlur = 0;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, S * .035, 0, 6.2832); g.fill();
  });

  function start() {
    c = document.createElement('canvas');
    c.className = 'snow';
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    const ctx = c.getContext('2d'), my = ++run;
    const SOFT = dotSprite(.1), SHARP = dotSprite(.62), BOKEH = bokehSprite(), CRYSTALS = [crystalSprite(0), crystalSprite(1)];
    let W = 0, H = 0, dots = [], bokeh = [], crystals = [], last = 0, time = 0;

    const newDot = anyY => {
      const z = Math.pow(Math.random(), 1.7);                     /* 0 = далеч, 1 = близо */
      const r = .9 + z * 2.6;
      return { x: Math.random() * W, y: anyY ? Math.random() * H : -r * 3, z, r,
               vy: (20 + z * 70) * rnd(.85, 1.15), a: .3 + z * .55, wind: .25 + z * .75,
               ph: Math.random() * 6.28, sw: rnd(.4, 1.2) * (4 + z * 10), sp: rnd(.6, 1.4) };
    };
    const newBokeh = anyY => {
      const r = rnd(7, 16);
      return { x: Math.random() * W, y: anyY ? Math.random() * H : -r * 2, r, vy: rnd(130, 190), a: rnd(.1, .2),
               wind: 1.3, ph: Math.random() * 6.28, sw: rnd(10, 22), sp: rnd(.4, .8) };
    };
    const newCrystal = anyY => {
      const r = rnd(6, 12);
      return { x: Math.random() * W, y: anyY ? Math.random() * H : -r * 2, r, vy: rnd(26, 48), a: rnd(.75, .95),
               wind: .9, ph: Math.random() * 6.28, sw: rnd(8, 16), sp: rnd(.3, .6),
               rot: Math.random() * 6.28, spin: rnd(.25, .7) * (Math.random() < .5 ? -1 : 1), img: CRYSTALS[Math.floor(Math.random() * CRYSTALS.length)] };
    };
    const fill = (arr, n, make) => { while (arr.length < n) arr.push(make(true)); arr.length = n; };

    resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = innerWidth; H = innerHeight;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const small = W < 700;
      fill(dots, Math.round(Math.min(80, Math.max(30, W * H / 20000))), newDot);
      fill(bokeh, small ? 2 : 4, newBokeh);
      fill(crystals, small ? 3 : 5, newCrystal);
    };

    /* общ вятър: бавни пориви наляво-надясно, px/s */
    const windAt = t => (Math.sin(t * .13) * .65 + Math.sin(t * .047 + 1.3) * .35) * 26;
    const move = (f, dt, wind, make) => {
      f.ph += f.sp * dt;
      f.y += f.vy * dt;
      f.x += (wind * f.wind + Math.cos(f.ph) * f.sw) * dt;
      const m = f.r * 3;
      if (f.y > H + m) Object.assign(f, make(false));
      else if (f.x < -m) f.x += W + 2 * m;
      else if (f.x > W + m) f.x -= W + 2 * m;
    };

    function frame(t) {
      if (my !== run) return;                                    /* снегът е спрян от панела */
      const dt = Math.min(.05, (t - last) / 1000); last = t; time += dt;
      const wind = windAt(time);
      ctx.clearRect(0, 0, W, H);
      /* отзад напред: далечните точки, близките, кристалчетата и най-отпред бокето */
      for (const f of dots) {
        move(f, dt, wind, newDot);
        const img = f.z < .45 ? SOFT : SHARP, d = f.r * (f.z < .45 ? 3.3 : 2.9);   /* снежинката е .36 от спрайта */
        ctx.globalAlpha = f.a;
        ctx.drawImage(img, f.x - d / 2, f.y - d / 2, d, d);
      }
      for (const f of crystals) {
        move(f, dt, wind, newCrystal);
        f.rot += f.spin * dt;
        const d = f.r * 2 / .72;                                 /* рамото е .36 от спрайта */
        ctx.globalAlpha = f.a;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot);
        ctx.drawImage(f.img, -d / 2, -d / 2, d, d);
        ctx.restore();
      }
      for (const f of bokeh) {
        move(f, dt, wind, newBokeh);
        const d = f.r * 2;
        ctx.globalAlpha = f.a;
        ctx.drawImage(BOKEH, f.x - f.r, f.y - f.r, d, d);
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }
    resize();
    addEventListener('resize', resize, { passive: true });
    requestAnimationFrame(t => { last = t; if (c) c.classList.add('on'); frame(t); });
  }
  function stop() {
    run++;
    if (resize) removeEventListener('resize', resize);
    if (c) c.remove();
    c = null; resize = null;
  }
  const sync = () => { if (XMAS.snow && !c) start(); else if (!XMAS.snow && c) stop(); };
  const go = () => umAfterIntro(() => { introOver = true; sync(); });
  if (introBusyUntil) go(); else document.addEventListener('preloaderDone', go, { once: true });
  document.addEventListener('xmaschange', () => { if (introOver) sync(); });
})();

/* ---------- НАТРУПАН СНЯГ ВЪРХУ БУТОНИТЕ (Коледа) ----------
   За всеки бутон се рисува SVG пряспа по истинската му форма (точки през ~1.2px, горна и долна линия в един path).
   Случайността е „посята“ от текста на бутона — формата е неравна, но е една и съща при всяко презареждане.
   Горе: дебелина ~7.6px + 4 синусоиди + гаусови преспи; долу: ~1.7px под ръба със заоблени „свлечени“ езичета;
   краищата са заоблени (четвърт кръг), снегът следва дъгата на ъгъла най-много 6.5px и надвисва до 2px.
   Обем: градиент бяло → синкаво, синкава сянка по долния ръб, светлина по горния, сянка отдясно на преспите,
   едва доловима зърнистост, тъмна размазана сянка върху бутона и 2–3 проблясващи искрици. */
(function buttonSnow() {
  let active = false;
  const NS = 'http://www.w3.org/2000/svg';
  let uid = 0;
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /* панелът „от с. Умаревци“ и бутоните се включват поотделно от панела */
  const wants = el => el.classList.contains('hero__eyebrow') ? XMAS.panel : XMAS.buttons;
  function build(btn) {
    if (!wants(btn)) return;
    const W = btn.offsetWidth, H = btn.offsetHeight;
    if (W < 40 || H < 24) return;
    /* бутоните в hero на телефон са един под друг: долният е „под стряха“ на горния и сняг върху него няма */
    const sheltered = btn.parentElement && btn.parentElement.classList.contains('hero__cta')
      && Array.from(btn.parentElement.children).some(s => s !== btn && s.classList.contains('btn') && s.offsetTop + s.offsetHeight <= btn.offsetTop + 1);
    if (sheltered) { if (btn._snow) btn._snow.style.display = 'none'; btn._snowSize = ''; return; }
    if (btn._snowSize === W + 'x' + H) return;
    btn._snowSize = W + 'x' + H;
    const cs = getComputedStyle(btn);
    const b = parseFloat(cs.borderTopWidth) || 0;
    const R = Math.min(H / 2, W / 2, parseFloat(cs.borderTopLeftRadius) || 0);
    const light = btn.classList.contains('hero__eyebrow');   /* панелът „от с. Умаревци“ — само тънък слой */
    /* мащаб на всички вертикални размери: панелът е тънък, малките бутони — малко по-тънки */
    const k = light ? .42 : Math.min(1, Math.max(.78, H / 54));
    const rand = rng(hash((btn.textContent || '').trim() + '|' + Math.round(W / 8)));
    const r = (a, z) => a + rand() * (z - a);

    /* ---- горният ръб на бутона: следва дъгата на ъгъла, но снегът се спуска по нея най-много 6.5px ---- */
    const MAXDROP = 6.5 * (light ? .7 : 1);
    const drop = x => { const dx = x < R ? R - x : x > W - R ? x - (W - R) : 0; return R - Math.sqrt(Math.max(0, R * R - dx * dx)); };
    const xcap = R > MAXDROP ? R - Math.sqrt(R * R - (R - MAXDROP) ** 2) : 0;   /* докъдето дъгата е спаднала с MAXDROP */
    const xa = Math.max(-2, xcap - 2), xb = W - xa;                              /* надвисва най-много 2px извън бутона */
    const edgeY = x => Math.min(MAXDROP, drop(Math.min(W, Math.max(0, x))));

    /* ---- горна линия: основа ~7.6px + 4 синусоиди (период 16–86px) + преспи (гаусови, 2.4–6px, по една на ~75px) ---- */
    const waves = [86, 47, 27, 16].map((p, i) => ({ k: 2 * Math.PI / (p * r(.85, 1.15)), ph: r(0, 6.28), a: [.75, .5, .35, .22][i] * k }));
    const nDrifts = Math.max(1, Math.round((xb - xa) / 75));
    const drifts = Array.from({ length: nDrifts }, (_, i) => {
      const seg = (xb - xa) / nDrifts;
      return { x: xa + seg * (i + r(.25, .75)), h: r(2.4, 6) * k, w: r(9, 20) };
    });
    const BASE = 7.6 * k, MINT = 4.5 * k;
    const thick = x => Math.max(MINT, BASE + waves.reduce((s, w) => s + Math.sin(x * w.k + w.ph) * w.a, 0)
      + drifts.reduce((s, d) => s + d.h * Math.exp(-((x - d.x) ** 2) / (2 * d.w * d.w)), 0));

    /* ---- долна линия: ~1.7px под ръба + заоблени „свлечени“ езичета (по едно на ~24px, 2–10px, профил (1−t²)^0.62) ---- */
    const nTongues = Math.max(1, Math.round((xb - xa) / 24));
    const tongues = Array.from({ length: nTongues }, (_, i) => {
      const seg = (xb - xa) / nTongues;
      return { x: xa + seg * (i + r(.2, .8)), d: (2 + 8 * Math.pow(rand(), 2.3)) * (light ? .45 : k), hw: r(5, 12) };
    });
    const LIP = 1.7 * k;
    const hang = x => tongues.reduce((m, t) => { const u = (x - t.x) / t.hw; return Math.abs(u) < 1 ? Math.max(m, t.d * Math.pow(1 - u * u, .62)) : m; }, 0);

    /* ---- краищата: четвърт кръг (≈10px отгоре, ≈7px отдолу), а не изтънен връх ---- */
    const RT = 10 * k, RB = 7 * k;
    const circ = (rad, u) => u >= rad ? 0 : rad - Math.sqrt(Math.max(0, rad * rad - (rad - u) ** 2));
    const top = [], bot = [];
    const xs = []; for (let x = xa; x < xb; x += 1.2) xs.push(x); xs.push(xb);
    xs.forEach(x => {
      const u = Math.min(x - xa, xb - x), e = edgeY(x);
      let yt = e - thick(x), yb = e + LIP + hang(x);
      const mid = e - thick(x) * .35;
      yt = Math.min(yt + circ(RT, u), mid); yb = Math.max(yb - circ(RB, u), mid);
      top.push([x - b, yt - b]); bot.push([x - b, yb - b]);
    });
    const line = pts => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('');
    const shape = line(top) + line(bot.slice().reverse()).replace(/^M/, 'L') + 'Z';

    /* ---- оцветяване за обем ---- */
    const id = 'bsn' + (++uid);
    const minY = Math.min(...top.map(p => p[1])), maxY = Math.max(...bot.map(p => p[1]));
    const P = 7, vx = xa - b - P, vy = minY - P, vw = xb - xa + 2 * P, vh = maxY - minY + 3 + 2 * P;
    const svg = btn._snow || document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'btn-snow');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('viewBox', vx.toFixed(2) + ' ' + vy.toFixed(2) + ' ' + vw.toFixed(2) + ' ' + vh.toFixed(2));
    svg.style.cssText = 'left:' + vx.toFixed(2) + 'px;top:' + vy.toFixed(2) + 'px;width:' + vw.toFixed(2) + 'px;height:' + vh.toFixed(2) + 'px';
    /* мека синкава сянка отдясно на всяка преспа */
    const driftShade = drifts.map(d => {
      const cx = d.x + d.w * .55, cy = edgeY(d.x) - thick(d.x) * .45;
      return '<ellipse cx="' + (cx - b).toFixed(1) + '" cy="' + (cy - b).toFixed(1) + '" rx="' + (d.w * .75).toFixed(1) + '" ry="' + (d.h * .75 + 1.5 * k).toFixed(1) + '" fill="#8aa3c8" opacity=".38"/>';
    }).join('');
    /* 2–3 четирилъчни искрици по горната част, проблясват на различни интервали */
    let sparks = '';
    const nSparks = light ? 1 : 2 + (rand() < .5 ? 1 : 0);
    for (let i = 0; i < nSparks; i++) {
      const x = xa + RT + rand() * Math.max(1, xb - xa - 2 * RT), y = edgeY(x) - thick(x) + r(1.2, 2.6) * k, s = r(2.2, 3.6) * (light ? .7 : 1), q = s * .2;
      sparks += '<path class="bs-spark" style="animation-delay:' + (-rand() * 4.6).toFixed(2) + 's;animation-duration:' + r(4.1, 5.1).toFixed(2) + 's" d="M' + (x - b).toFixed(2) + ' ' + (y - b - s).toFixed(2)
        + 'l' + q.toFixed(2) + ' ' + (s - q).toFixed(2) + 'l' + (s - q).toFixed(2) + ' ' + q.toFixed(2) + 'l' + (q - s).toFixed(2) + ' ' + q.toFixed(2)
        + 'l' + (-q).toFixed(2) + ' ' + (s - q).toFixed(2) + 'l' + (-q).toFixed(2) + ' ' + (q - s).toFixed(2) + 'l' + (q - s).toFixed(2) + ' ' + (-q).toFixed(2)
        + 'l' + (s - q).toFixed(2) + ' ' + (-q).toFixed(2) + 'Z" fill="#fff"/>';
    }
    svg.innerHTML =
      '<defs>'
      + '<clipPath id="' + id + 'b"><rect x="' + (-b) + '" y="' + (-b) + '" width="' + W + '" height="' + H + '" rx="' + R + '"/></clipPath>'
      + '<clipPath id="' + id + 'c"><path d="' + shape + '"/></clipPath>'
      + '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".38" stop-color="#fbfdff"/><stop offset=".74" stop-color="#e3ecf8"/><stop offset="1" stop-color="#b4c6e0"/></linearGradient>'
      + '<filter id="' + id + 'f" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation=".4"/></filter>'
      + '<filter id="' + id + 'l" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="1.5"/></filter>'
      + '<filter id="' + id + 'e" x="-20%" y="-100%" width="140%" height="300%"><feGaussianBlur stdDeviation="2.2"/></filter>'
      + '<filter id="' + id + 's" x="-10%" y="-60%" width="120%" height="260%"><feGaussianBlur stdDeviation="1.8"/></filter>'
      + '<filter id="' + id + 'n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="' + Math.floor(rand() * 99) + '"/>'
      +   '<feColorMatrix type="matrix" values="0 0 0 0 .42  0 0 0 0 .52  0 0 0 0 .68  0 0 0 1.6 -.55"/></filter>'
      + '</defs>'
      /* сянката върху бутона: тъмно размазано копие, 3px надолу */
      + '<g clip-path="url(#' + id + 'b)"><path d="' + shape + '" fill="#0b1420" opacity=".5" filter="url(#' + id + 's)" transform="translate(0 3)"/></g>'
      /* основата */
      + '<path d="' + shape + '" fill="url(#' + id + 'g)" filter="url(#' + id + 'f)"/>'
      /* обем — само вътре във формата */
      + '<g clip-path="url(#' + id + 'c)">'
      +   driftShade.replace(/<ellipse /g, '<ellipse filter="url(#' + id + 'e)" ')
      +   '<path d="' + line(bot) + '" fill="none" stroke="#6f8cba" stroke-width="5.5" opacity=".7" filter="url(#' + id + 'l)"/>'
      +   '<path d="' + line(top) + '" fill="none" stroke="#fff" stroke-width="5" filter="url(#' + id + 'l)"/>'
      +   '<rect x="' + vx.toFixed(2) + '" y="' + vy.toFixed(2) + '" width="' + vw.toFixed(2) + '" height="' + vh.toFixed(2) + '" filter="url(#' + id + 'n)" opacity=".2"/>'
      + '</g>'
      + sparks;
    if (!btn._snow) { btn._snow = svg; btn.classList.add('btn--snow'); btn.appendChild(svg); }
  }

  const ro = 'ResizeObserver' in window ? new ResizeObserver(es => es.forEach(e => build(e.target))) : null;
  const scan = () => document.querySelectorAll('.btn, .hero__eyebrow').forEach(btn => {
    if (btn._snowSeen || btn.closest('.consent') || !wants(btn)) return;
    btn._snowSeen = true;
    if (ro) ro.observe(btn); else build(btn);
  });
  let queued = false;
  const mo = new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (active) scan(); }); });
  function sync() {
    /* спрян от панела: елементът става точно какъвто беше без снега */
    document.querySelectorAll('.btn, .hero__eyebrow').forEach(btn => {
      if (!btn._snowSeen || wants(btn)) return;
      if (ro) ro.unobserve(btn);
      if (btn._snow) btn._snow.remove();
      btn._snow = null; btn._snowSize = ''; btn._snowSeen = false;
      btn.classList.remove('btn--snow');
    });
    active = XMAS.buttons || XMAS.panel;
    if (active) { scan(); mo.observe(document.body, { childList: true, subtree: true }); } else mo.disconnect();
  }
  sync();
  document.addEventListener('xmaschange', sync);
  if (document.fonts) document.fonts.ready.then(() => document.querySelectorAll('.btn--snow').forEach(build));
})();
