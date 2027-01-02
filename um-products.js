/* ===== Страници на продуктите =====
   Всеки продукт от магазина има собствена страница produkt-<име>.html, за да го намират търсачките.
   Страниците се правят от tools/build-products.js (от продуктите в базата) — същият изглед се ползва и тук,
   затова файлът работи и в браузъра, и в генератора.

   В браузъра прави три неща:
     1) в началната страница — картите в магазина водят към страницата на продукта;
     2) в страницата на продукт — избор на грамаж / брой, „Поръчай“ и актуална цена от базата;
     3) produkt.html?id=… — резервна страница за продукт, добавен в панела след последното генериране. */
(function () {
  'use strict';

  var SITE = 'https://umarevska-yabalka.com/';
  var BRAND = 'Умаревска Ябълка';
  var ICONS = ['drop', 'shield', 'box', 'leaf', 'apple', 'sprout', 'clock', 'home'];
  var CATS = { variety: 'Сортове ябълки', 'mix-juice': 'Сок и други' };
  var TR = { 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
    'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sht',
    'ъ': 'a', 'ь': 'y', 'ю': 'yu', 'я': 'ya' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return (Math.round((+n || 0) * 100) / 100).toString().replace('.', ','); }   /* килограми, проценти, литри */
  function fmtPrice(n) { return (Math.round((+n || 0) * 100) / 100).toFixed(2).replace('.', ',').replace(/,00$/, ''); }   /* пари: 5,50 и 22 */
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').replace(/\.\.+/g, '. ').replace(/\s+/g, ' ').trim(); }
  function color(c) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#c1272d'; }
  function today() { return new Date().toISOString().slice(0, 10); }
  function promoOf(p) { return (+p.promo_percent > 0 && (!p.promo_until || p.promo_until >= today())) ? +p.promo_percent : 0; }
  /* размери на плода (напр. Едър 8,5+ см / Среден 7,5–8,5 см) — всеки със собствена цена за килограм */
  function sizesOf(p) {
    if (p.sale_type !== 'kg' || !Array.isArray(p.sizes)) return [];
    return p.sizes.filter(function (s) { return s && s.name && +s.price > 0; })
      .map(function (s) { return { name: String(s.name), range: String(s.range || ''), price: +s.price }; });
  }
  function sizeLabel(s) { return s.name + (s.range ? ' (' + s.range + ')' : ''); }
  /* цена без намаление / с намаление — за избрания размер (si), а без размери: цената на продукта */
  function baseOf(p, si) { var s = sizesOf(p); return s.length ? s[Math.min(si || 0, s.length - 1)].price : +p.price; }
  function priceOf(p, si) { return Math.round(baseOf(p, si) * (100 - promoOf(p))) / 100; }
  function minPriceOf(p) { var s = sizesOf(p); return s.length ? Math.min.apply(null, s.map(function (x, i) { return priceOf(p, i); })) : priceOf(p); }
  function fromOf(p) { return (sizesOf(p).length > 1 ? 'от ' : '') + fmtPrice(minPriceOf(p)); }
  function sizesHtml(p, si) {
    var s = sizesOf(p);
    if (!s.length) return '';
    return '<div class="variety__sizes" role="group" aria-label="Размер на плода">' + s.map(function (x, i) {
      return '<button class="vs' + (i === (si || 0) ? ' active' : '') + '" data-si="' + i + '"><b>' + esc(x.name) + '</b><small>' + esc(x.range) + '</small><small class="vs__p">'
        + fmtPrice(priceOf(p, i)) + ' €/кг</small></button>';
    }).join('') + '</div>';
  }
  function weightsOf(p) { var w = (Array.isArray(p.weights) ? p.weights : []).map(Number).filter(function (x) { return x > 0; }); return w.length ? w : [1]; }
  function nameOf(p) { return p.category === 'variety' ? 'Ябълки ' + p.name : p.name; }
  function descOf(p) { return clean(p.lead || p.description || ''); }
  function unitOf(p) { return p.sale_type === 'kg' ? 'кг' : (p.unit_label || 'бр.'); }
  /* Снимките от панела стоят в хранилището на базата, но сайтът зарежда копието им от img/p/
     (tools/build-images.py) — иначе всяко посещение харчи от месечния трафик на базата.
     Снимка, качена след последното генериране, още няма копие: тогава <img data-fb> я взима от базата (script.js). */
  var MIRROR = /\/storage\/v1\/object\/public\/[\w-]+\/([\w.-]+)\.(?:jpe?g|png|webp)$/i;
  var hasFile = null;   /* генераторът проверява дали копието наистина е на диска */
  function localImg(u, ext) { var m = MIRROR.exec(u || ''); return m ? 'img/p/' + m[1] + '.' + (ext || 'webp') : ''; }
  function imgOf(p) { return localImg(p.image_url) || p.image_url || 'img/apples.jpg'; }
  /* снимка, която се показва цяла, без изрязване (напр. готова рекламна картичка с надпис): името на файла завършва на „-full“ */
  var WHOLE = /-full\.(?:jpe?g|png|webp)$/i;
  function whole(p) { return WHOLE.test(p.image_url || ''); }
  /* продукти, чиято снимка се показва цяла само в собствената им страница (в магазина остава изрязана като другите) */
  var WHOLE_PAGE = ['49e11d52-2c62-4b8e-a60b-c040ab48ca24'];
  function wholePage(p) { return whole(p) || WHOLE_PAGE.indexOf(String(p.id)) >= 0; }
  /* продукти, които се продават само през собствената си страница (напр. коледната кутия от банера):
     не се показват в магазина и в „още продукти“ */
  var HIDDEN = ['1771b64c-ecb6-4f8e-80bd-c0f5f8c4a76d'];
  function hidden(p) { return HIDDEN.indexOf(String(p.id)) >= 0; }
  function fbAttr(p) { return localImg(p.image_url) ? ' data-fb="' + esc(p.image_url) + '"' : ''; }
  /* снимката за споделяне и за търсачките — JPEG копието, с пълен адрес */
  function shareImg(p) { var l = localImg(p.image_url, 'jpg'); return l && (!hasFile || hasFile(l)) ? SITE + l : absUrl(p.image_url); }
  /* задължителна информация за храната — трябва да се вижда преди поръчката:
     произход, клас и сортове (ябълки); нетно количество, цена за литър, съхранение и хранителна стойност (сок, оцет) */
  function volOf(p) { var v = +p.volume_l; return p.sale_type !== 'kg' && v > 0 ? v : 0; }
  function volLabel(v) { return v < 1 ? fmt(v * 1000) + ' мл' : fmt(v) + ' л'; }
  function perLitre(p) { var v = volOf(p); return v ? fmtPrice(priceOf(p) / v) + ' €/л' : ''; }
  function nutritionOf(p) { return (Array.isArray(p.nutrition) ? p.nutrition : []).filter(function (r) { return r && r.label && r.value; }); }
  function specsHtml(p) {
    var r = [];
    if (p.origin) r.push(['Произход', p.origin]);
    if (p.sale_type === 'kg' && p.quality_class) r.push(['Клас на качество', p.quality_class]);
    if (p.varieties) r.push(['Сортове в микса', p.varieties]);
    if (volOf(p)) r.push(['Нетно количество', volLabel(volOf(p))]);
    if (!r.length) return '';
    return '<dl class="product__specs">' + r.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>';
  }
  function keepHtml(p) {
    var n = nutritionOf(p), per = volOf(p) ? '100 мл' : '100 г';
    if (!p.storage && !n.length) return '';
    return '<div class="product__keep" id="info">'
      + (p.storage ? '<h2>Съхранение</h2><p>' + esc(p.storage) + '</p>' : '')
      + (n.length ? '<table class="product__nutri"><caption>Хранителна стойност на ' + per + ' <small>средни стойности</small></caption><tbody>' + n.map(function (x) {
        return '<tr' + (/^от които/i.test(x.label) ? ' class="sub"' : '') + '><th scope="row">' + esc(x.label) + '</th><td>' + esc(x.value) + '</td></tr>';
      }).join('') + '</tbody></table>' : '')
      + '</div>';
  }
  function absUrl(u) { return /^https?:/i.test(u || '') ? u : SITE + String(u || 'img/apples.jpg').replace(/^\//, ''); }
  function slugify(s) {
    return String(s || '').toLowerCase().split('').map(function (ch) { return TR[ch] != null ? TR[ch] : ch; }).join('')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  /* изчерпан: вижда се, но вместо поръчка има бутон за уведомяване (прозорецът е в script.js) */
  function outHtml(p) {
    return '<p class="product__unit"><strong>' + fromOf(p) + ' €</strong> / ' + esc(unitOf(p)) + (volOf(p) ? ' · ' + volLabel(volOf(p)) + ' · ' + perLitre(p) : '') + '</p>'
      + '<p class="product__out"><b>В момента е изчерпан.</b> Оставете имейл или телефон и ще ви уведомим, когато пак може да се поръча.</p>'
      + '<button type="button" class="btn btn--primary" data-notify="' + esc(p.id) + '" data-name="' + esc(nameOf(p)) + '">Уведоми ме при наличност</button>';
  }
  /* блокът за поръчка: грамаж или брой, цена, бутон */
  function orderHtml(p, si, mult) {
    if (p.sold_out) return outHtml(p);
    si = si || 0;
    var promo = promoOf(p), unit = priceOf(p, si), base = baseOf(p, si), sizes = sizesOf(p);
    var first = mult || (p.sale_type === 'kg' ? weightsOf(p)[0] : 1);
    var controls = p.sale_type === 'kg'
      ? '<div class="variety__weights">' + weightsOf(p).map(function (kg) { return '<button class="vw' + (kg === first ? ' active' : '') + '" data-kg="' + kg + '">' + fmt(kg) + ' кг</button>'; }).join('') + '</div>'
      : '<div class="qty-select" data-qty><button data-act="dec" aria-label="По-малко">−</button><span><span class="qv">' + first + '</span> ' + esc(p.unit_label || 'бр.') + '</span><button data-act="inc" aria-label="Повече">+</button></div>';
    return '<p class="product__unit">' + (promo ? '<s>' + fmtPrice(base) + ' €</s> ' : '') + '<strong>' + fmtPrice(unit) + ' €</strong> / ' + esc(unitOf(p))
      + (sizes.length ? ' · размер ' + esc(sizeLabel(sizes[Math.min(si, sizes.length - 1)])) : '')
      + (volOf(p) ? ' · ' + volLabel(volOf(p)) + ' · ' + perLitre(p) : '')
      + (promo ? ' <span class="product__promo">' + esc(p.promo_label || '−' + fmt(promo) + '%') + '</span>' : '') + '</p>'
      + (sizes.length ? '<span class="product__pick">Размер на плода</span>' + sizesHtml(p, si) + '<span class="product__pick">Количество</span>' : '')
      + controls
      + '<div class="variety__buy"><span class="variety__price">' + (promo ? '<s class="variety__old">' + fmtPrice(first * base) + ' €</s>' : '')
      + '<span class="vp">' + fmtPrice(first * unit) + '</span> €</span><button class="btn btn--primary vadd">Поръчай <svg class="ico"><use href="#i-arrow"/></svg></button></div>';
  }

  /* съдържанието на <main> за един продукт */
  function mainHtml(p) {
    var name = nameOf(p), desc = descOf(p), bullets = Array.isArray(p.bullets) ? p.bullets : [];
    var extra = p.lead && p.description && clean(p.description) !== desc ? clean(p.description) : '';
    return '<nav class="product__crumbs" aria-label="Път до страницата"><a href="./">Начало</a><span aria-hidden="true">›</span><a href="./#shop">Магазин</a><span aria-hidden="true">›</span><span>' + esc(name) + '</span></nav>'
      + '<div class="product__grid" style="--c:' + color(p.color) + '">'
      + '<div class="product__media' + (wholePage(p) ? ' product__media--full' : '') + (p.sold_out ? ' is-out' : '') + '"><img src="' + esc(imgOf(p)) + '"' + fbAttr(p) + ' alt="' + esc(name) + ' — ' + BRAND + '" fetchpriority="high" />'
      + (p.note && !whole(p) ? '<span class="product__note" aria-hidden="true">' + esc(p.note) + '</span>' : '') + '</div>'
      + '<div class="product__info">'
      + '<span class="post__cat">' + esc(p.badge || CATS[p.category] || 'Магазин') + '</span>'
      + '<h1 class="product__title">' + esc(name) + '</h1>'
      + (p.tag ? '<span class="product__tag">' + esc(p.tag) + '</span>' : '')
      + (desc ? '<p class="product__desc">' + esc(desc) + '</p>' : '')
      + (extra ? '<p class="product__desc">' + esc(extra) + '</p>' : '')
      + (bullets.length ? '<div class="variety__bullets">' + bullets.map(function (b, i) {
        return '<div class="bullet-item"><span class="bullet-icon"><svg class="ico"><use href="#i-' + (ICONS.indexOf(b.icon) >= 0 ? b.icon : ICONS[i % 3]) + '"/></svg></span><div class="bullet-text"><strong>' + esc(b.title) + '</strong><p>' + esc(b.text) + '</p></div></div>';
      }).join('') + '</div>' : '')
      + specsHtml(p)
      + '<div class="product__order" id="productOrder">' + orderHtml(p) + '</div>'
      + keepHtml(p)
      + '<ul class="product__facts">'
      + '<li><svg class="ico"><use href="#i-sprout"/></svg><span>Директно от производител — семейно стопанство в с. Умаревци, Ловешко.</span></li>'
      + '<li><svg class="ico"><use href="#i-box"/></svg><span>Доставка с Еконт, Спиди или Pigeon Express — до офис, автомат или адрес в цяла България.</span></li>'
      + '<li><svg class="ico"><use href="#i-shield"/></svg><span>Плащане с наложен платеж при получаване. <a href="obshti-usloviya.html#dostavka">Доставка и плащане</a></span></li>'
      + '<li><svg class="ico"><use href="#i-pin"/></svg><span>Или вземете поръчката от <a href="./#locations">нашите обекти</a> — без разходи за доставка.</span></li>'
      + '</ul></div></div>';
  }

  /* карта „друг продукт“ под основния */
  function moreCard(p, url) {
    var d = descOf(p);
    return '<a class="post" href="' + esc(url) + '"><div class="post__cover' + (whole(p) ? ' post__cover--whole' : '') + '"><img src="' + esc(imgOf(p)) + '"' + fbAttr(p) + ' alt="' + esc(nameOf(p)) + '" loading="lazy" decoding="async"></div>'
      + '<div class="post__body"><span class="post__cat">' + fromOf(p) + ' € / ' + esc(unitOf(p)) + (p.sold_out ? ' · изчерпан' : '') + '</span><h3 class="post__title">' + esc(nameOf(p)) + '</h3>'
      + '<p class="post__excerpt">' + esc(d.length > 130 ? d.slice(0, 127).replace(/\s+\S*$/, '') + '…' : d) + '</p>'
      + '<span class="post__more">Към продукта <svg class="ico"><use href="#i-arrow"/></svg></span></div></a>';
  }

  /* опаковките, които може да се поръчат (размер × грамаж). Всяка има свой адрес, който я избира в страницата:
     produkt-….html?razmer=edar&kg=10 — Google „Пазаруване“ иска точната цена на опаковката, не цената за килограм */
  function variantsOf(p) {
    if (p.sale_type !== 'kg') return [];
    var sizes = sizesOf(p), out = [];
    (sizes.length ? sizes : [null]).forEach(function (s, si) {
      weightsOf(p).forEach(function (kg) {
        var slug = s ? slugify(s.name) : '';
        out.push({ si: si, kg: kg, label: (s ? sizeLabel(s) + ', ' : '') + fmt(kg) + ' кг', price: Math.round(kg * priceOf(p, si) * 100) / 100,
          query: '?' + (slug ? 'razmer=' + slug + '&' : '') + 'kg=' + kg, key: (slug ? slug.slice(0, 8) + '-' : '') + kg });
      });
    });
    return out;
  }
  /* опаковката от адреса (или null, ако няма такава) */
  function variantFrom(p, search) {
    var q = new URLSearchParams(search || ''), kg = +q.get('kg'), size = q.get('razmer') || '';
    if (!kg && !size) return null;
    return variantsOf(p).filter(function (v) {
      var s = sizesOf(p)[v.si];
      return (!size || (s && slugify(s.name) === size)) && (!kg || v.kg === kg);
    })[0] || null;
  }
  /* цената, с която страницата се отваря: първият размер и най-първата опаковка (или 1 брой) */
  function startPriceOf(p) { var v = variantsOf(p)[0]; return v ? v.price : priceOf(p); }

  /* връщане — както е в общите условия, т. 6: пресните ябълки (и кутиите с тях) не подлежат на връщане;
     сок и оцет в ненарушена опаковка — 14 дни, връщането е за сметка на клиента */
  function returnPolicy(p) {
    var fresh = p.sale_type === 'kg' || !!p.varieties;
    var r = { '@type': 'MerchantReturnPolicy', applicableCountry: 'BG', merchantReturnLink: SITE + 'obshti-usloviya.html',
      returnPolicyCategory: 'https://schema.org/' + (fresh ? 'MerchantReturnNotPermitted' : 'MerchantReturnFiniteReturnWindow') };
    if (!fresh) { r.merchantReturnDays = 14; r.returnMethod = 'https://schema.org/ReturnByMail'; r.returnFees = 'https://schema.org/ReturnFeesCustomerResponsibility'; }
    return r;
  }

  /* структурирани данни за търсачките */
  function schema(p, url) {
    var name = nameOf(p), desc = descOf(p), vars = variantsOf(p), group = vars.length > 1;
    var offer = function (price, link) {
      return { '@type': 'Offer', url: link, priceCurrency: 'EUR', price: price.toFixed(2), availability: 'https://schema.org/' + (p.sold_out ? 'OutOfStock' : 'InStock'),
        itemCondition: 'https://schema.org/NewCondition', seller: { '@type': 'Organization', '@id': SITE + '#organization', name: BRAND, url: SITE },
        hasMerchantReturnPolicy: returnPolicy(p) };
    };
    var node = function (type, title) {
      var o = { '@type': type, name: title, image: [shareImg(p)], category: CATS[p.category] || 'Магазин', brand: { '@type': 'Brand', name: BRAND } };
      if (desc) o.description = desc;
      if (p.origin) o.countryOfOrigin = { '@type': 'Country', name: p.origin };
      return o;
    };
    var product = node(group ? 'ProductGroup' : 'Product', group || !vars.length ? name : name + ' — ' + vars[0].label);
    product['@id'] = url + '#product';
    if (group) {   /* по един продукт с точна цена за всяка опаковка */
      product.url = url;
      product.productGroupID = String(p.id);
      product.variesBy = ['https://schema.org/size'];
      product.hasVariant = vars.map(function (v) {
        var x = node('Product', name + ' — ' + v.label);
        x.sku = p.id + '-' + v.key;
        x.inProductGroupWithID = String(p.id);
        x.size = v.label;
        x.offers = offer(v.price, url + v.query);
        return x;
      });
    } else {
      product.sku = String(p.id);
      product.offers = offer(startPriceOf(p), url);
    }
    return { '@context': 'https://schema.org', '@graph': [product,
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Начало', item: SITE },
        { '@type': 'ListItem', position: 2, name: 'Магазин', item: SITE + '#shop' },
        { '@type': 'ListItem', position: 3, name: name, item: url } ] }] };
  }

  var API = { SITE: SITE, BRAND: BRAND, esc: esc, fmt: fmt, slugify: slugify, nameOf: nameOf, descOf: descOf, unitOf: unitOf, priceOf: priceOf,
    promoOf: promoOf, absUrl: absUrl, shareImg: shareImg, setFileCheck: function (f) { hasFile = f; }, mainHtml: mainHtml, moreCard: moreCard, hidden: hidden, schema: schema,
    sizesOf: sizesOf, sizeLabel: sizeLabel, baseOf: baseOf, minPriceOf: minPriceOf, fromOf: fromOf, sizesHtml: sizesHtml, startPriceOf: startPriceOf };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }   /* генераторът спира тук */

  /* ============================ в браузъра ============================ */
  var PAGES = Array.isArray(window.UM_PRODUCT_PAGES) ? window.UM_PRODUCT_PAGES : [];
  function fileById(id) { for (var i = 0; i < PAGES.length; i++) if (String(PAGES[i].id) === String(id)) return PAGES[i].file; return ''; }
  function fileByName(n) { for (var i = 0; i < PAGES.length; i++) if (PAGES[i].name === n) return PAGES[i].file; return ''; }
  /* адресът на страницата на продукт (готовата, а ако още няма такава — резервната) */
  function pageOf(p) { return fileById(p.id) || 'produkt.html?id=' + encodeURIComponent(p.id); }
  window.umProductUrl = function (p) { var f = fileById(p.id); return f ? SITE + f : ''; };

  /* ---------- 1) началната страница: картите водят към страницата на продукта ---------- */
  var grid = document.querySelector('.varieties__grid');
  if (grid) {
    var st = document.createElement('style');
    st.textContent = '.variety[data-href]{cursor:pointer}.variety[data-href] .variety__order{cursor:auto}';
    document.head.appendChild(st);
    var link = function () {
      grid.querySelectorAll('.variety').forEach(function (card) {
        var h = card.querySelector('h3'); if (!h) return;
        var pid = card.dataset.pid;
        var url = (pid && fileById(pid)) || fileByName(h.textContent.trim()) || (pid ? 'produkt.html?id=' + encodeURIComponent(pid) : '');
        if (!url) return;
        card.dataset.href = url;
        var a = h.querySelector('a');
        if (!a) { a = document.createElement('a'); while (h.firstChild) a.appendChild(h.firstChild); h.appendChild(a); }
        a.href = url;
        card.querySelectorAll('a[data-plink]').forEach(function (l) { l.href = url + '#info'; });
        card.querySelectorAll('a[data-rlink]').forEach(function (l) { l.href = url + '#otzivi'; });
      });
    };
    link();
    new MutationObserver(link).observe(grid, { childList: true });   /* магазинът се прерисува, щом базата отговори */
    grid.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button) return;
      if (e.target.closest('.variety__order, a, button, input, select, label')) return;   /* грамаж, брой и „Поръчай“ работят както досега */
      var card = e.target.closest('.variety[data-href]');
      if (!card) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey) window.open(card.dataset.href, '_blank');
      else location.href = card.dataset.href;
    });
    return;
  }

  /* ---------- 2) и 3) страница на продукт ---------- */
  var root = document.getElementById('productRoot');
  if (!root) return;
  var D = window.UMData;
  var more = document.getElementById('moreProducts');
  var current = null;

  function bind(p) {
    current = p;
    root.dataset.pid = p.id;
    try { document.dispatchEvent(new CustomEvent('um:product', { detail: { id: p.id, name: nameOf(p) } })); } catch (e) {}   /* за отзивите (um-reviews.js) */
  }
  root.addEventListener('click', function (e) {
    var p = current, box = e.target.closest('#productOrder');
    if (!p || p.sold_out || !box) return;
    var sizes = sizesOf(p), sAct = box.querySelector('.vs.active'), si = sAct ? +sAct.dataset.si : 0;
    var unit = priceOf(p, si), promo = promoOf(p);
    var setPrice = function (mult) {
      box.querySelector('.vp').textContent = fmtPrice(mult * unit);
      var old = box.querySelector('.variety__old'); if (old) old.textContent = fmtPrice(mult * baseOf(p, si)) + ' €';
    };
    var sz = e.target.closest('.vs');
    if (sz) {   /* друг размер → друга цена за килограм; избраният грамаж се запазва */
      var wAct = box.querySelector('.vw.active');
      box.innerHTML = orderHtml(p, +sz.dataset.si, wAct ? +wAct.dataset.kg : 0);
      return;
    }
    var w = e.target.closest('.vw');
    if (w) {
      box.querySelectorAll('.vw').forEach(function (b) { b.classList.toggle('active', b === w); });
      return setPrice(+w.dataset.kg);
    }
    var q = e.target.closest('[data-qty] button');
    if (q) {
      var qv = box.querySelector('.qv');
      var n = Math.max(1, (+qv.textContent || 1) + (q.dataset.act === 'inc' ? 1 : -1));
      qv.textContent = n;
      return setPrice(n);
    }
    if (!e.target.closest('.vadd') || typeof addToCart !== 'function') return;
    /* същите записи в кошницата, каквито прави и магазинът в началната страница */
    if (p.sale_type === 'kg') {
      var act = box.querySelector('.vw.active'), kg = act ? +act.dataset.kg : (Array.isArray(p.weights) && +p.weights[0]) || 1;
      var size = sizes[si];
      addToCart({ id: 'p-' + p.id + '-' + kg + (size ? '-s' + si : ''), type: 'apples', name: nameOf(p),
        meta: fmt(kg) + ' кг' + (size ? ', ' + sizeLabel(size) : '') + ' · ' + fmtPrice(unit) + ' €/кг' + (promo ? ' (−' + fmt(promo) + '%)' : ''), icon: '🍎', img: p.image_url || '',
        unitPrice: Math.round(kg * unit * 100) / 100, qty: 1, kg: kg });
    } else {
      var cnt = Math.max(1, +box.querySelector('.qv').textContent || 1);
      addToCart({ id: 'p-' + p.id, type: 'unit', name: p.name, meta: fmtPrice(unit) + ' € / ' + (p.unit_label || 'бр.') + (promo ? ' (−' + fmt(promo) + '%)' : ''),
        icon: '🧃', img: p.image_url || '', unitPrice: unit, qty: cnt, kg: +p.unit_kg || 1 });
    }
    openCart();
  });

  function setSchema(p, url) {
    var el = document.getElementById('ldProduct');
    if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; el.id = 'ldProduct'; document.head.appendChild(el); }
    var o = schema(p, url);
    if (typeof window.umReviewSchema === 'function') o = window.umReviewSchema(o);   /* средна оценка и отзиви */
    el.textContent = JSON.stringify(o);
  }
  function notFound() {
    root.innerHTML = '<div class="article__notfound"><h1>Продуктът не е намерен</h1><p>Възможно е връзката да е остаряла или продуктът вече да не се предлага.</p>'
      + '<a href="./#shop" class="btn btn--primary">Към магазина</a></div>';
    var sec = more && more.closest('.more'); if (sec) sec.hidden = true;
  }
  function load() {
    if (!D || !D.publicSelect || D.mode === 'off') return Promise.reject(new Error('no-db'));
    return D.publicSelect('products', { filters: [['active', 'eq', 'true']], order: 'sort.asc' });
  }

  var data = document.getElementById('productData');
  if (data) {
    /* готова страница: работи веднага с вградените данни, после взима актуалната цена от базата */
    var built; try { built = JSON.parse(data.textContent); } catch (e) { built = null; }
    if (!built) return;
    bind(built);
    var pick = variantFrom(built, location.search);   /* адрес за точна опаковка (напр. от Google „Пазаруване“) */
    if (pick && document.getElementById('productOrder')) document.getElementById('productOrder').innerHTML = orderHtml(built, pick.si, pick.kg);
    load().then(function (list) {
      var live = (list || []).filter(function (x) { return String(x.id) === String(built.id); })[0];
      var box = document.getElementById('productOrder');
      if (!live) {   /* спрян от панела */
        current = null;
        if (box) box.innerHTML = '<p class="product__unit"><strong>В момента не се предлага.</strong></p><a href="./#shop" class="btn btn--primary">Към магазина <svg class="ico"><use href="#i-arrow"/></svg></a>';
        return;
      }
      bind(live);
      var media = root.querySelector('.product__media'); if (media) media.classList.toggle('is-out', !!live.sold_out);
      if (box) {   /* изборът, направен преди базата да отговори, се запазва */
        var sNow = box.querySelector('.vs.active'), wNow = box.querySelector('.vw.active'), qNow = box.querySelector('.qv');
        box.innerHTML = orderHtml(live, sNow ? Math.min(+sNow.dataset.si, Math.max(0, sizesOf(live).length - 1)) : 0,
          wNow ? (weightsOf(live).indexOf(+wNow.dataset.kg) >= 0 ? +wNow.dataset.kg : 0) : (qNow ? +qNow.textContent || 0 : 0));
      }
      setSchema(live, SITE + (fileById(live.id) || location.pathname.split('/').pop()));
    }).catch(function () {});   /* базата не отговаря → остават вградените данни */
    return;
  }

  /* резервна страница produkt.html?id=… */
  var id = new URLSearchParams(location.search).get('id');
  if (!id) return notFound();
  var ready = fileById(id);
  if (ready) { location.replace(ready); return; }
  load().then(function (list) {
    var p = (list || []).filter(function (x) { return String(x.id) === String(id); })[0];
    if (!p) return notFound();
    document.title = nameOf(p) + ' — от производител | ' + BRAND;
    root.innerHTML = mainHtml(p);
    bind(p);
    if (more) more.innerHTML = list.filter(function (x) { return x !== p && !hidden(x); }).slice(0, 3).map(function (x) { return moreCard(x, pageOf(x)); }).join('');
  }).catch(notFound);
})();
