/* ===== Уголемяване на снимка в самата страница =====
   Всеки линк <a data-zoom href="голямата снимка"><img></a> се отваря върху страницата, а не в нов раздел
   (снимките в отзивите — на сайта и в админ панела). Затваря се с ×, с докосване където и да е или с Esc.
   Без JavaScript или с Ctrl/Cmd + клик линкът си отваря снимката както обикновено. */
(function () {
  'use strict';
  if (!window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;   /* стар браузър → обикновен линк */

  var css = document.createElement('style');
  css.textContent = 'a[data-zoom]{cursor:zoom-in}'
    + 'html.zoom-open{overflow:hidden}'
    + '.zoom{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:rgba(14,10,8,.94);color:#fff;overflow:hidden;cursor:zoom-out}'
    + '.zoom[open]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.9rem}'
    + '.zoom::backdrop{background:transparent}'
    + '.zoom img{--ar:.75;display:block;width:min(94vw,calc(80vh*var(--ar)));height:auto;aspect-ratio:var(--ar);object-fit:contain;border-radius:16px;box-shadow:0 44px 90px -30px #000}'
    + '.zoom p{margin:0;max-width:90vw;font-size:1rem;line-height:1.35;text-align:center;color:#fff}'
    + '.zoom button{position:absolute;top:max(.8rem,env(safe-area-inset-top));right:.8rem;width:48px;height:48px;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.28);background:rgba(30,22,17,.72);color:#fff;display:grid;place-items:center;cursor:pointer}'
    + '.zoom button:hover{background:#fff;color:#1b1410}'
    + '.zoom button:focus-visible{outline:3px solid #e9b949;outline-offset:2px}'
    + '.zoom svg{width:22px;height:22px}';
  document.head.appendChild(css);

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var box, pic, cap, closing = false;

  function build() {
    box = document.createElement('dialog');
    box.className = 'zoom';
    box.innerHTML = '<img alt=""><p></p><button type="button" aria-label="Затвори"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    pic = box.querySelector('img'); cap = box.querySelector('p');
    pic.addEventListener('load', ratio);
    box.addEventListener('click', shut);
    box.addEventListener('close', function () { document.documentElement.classList.remove('zoom-open'); });
    document.body.appendChild(box);
  }
  function ratio() { if (pic.naturalWidth && pic.naturalHeight) pic.style.setProperty('--ar', (pic.naturalWidth / pic.naturalHeight).toFixed(4)); }

  function open(link) {
    if (!box) build();
    var thumb = link.querySelector('img'), a = thumb && thumb.getBoundingClientRect();
    if (thumb && thumb.naturalWidth) pic.style.setProperty('--ar', (thumb.naturalWidth / thumb.naturalHeight).toFixed(4));
    pic.src = link.href;
    pic.alt = cap.textContent = (thumb && thumb.alt) || 'Снимка';
    box.setAttribute('aria-label', pic.alt);
    box.showModal();
    document.documentElement.classList.add('zoom-open');
    if (calm.matches || !pic.animate) return;
    box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    var b = pic.getBoundingClientRect();
    if (a && a.width && b.width && b.height) {   /* снимката „израства“ от малката — като в галерията */
      pic.animate([{ transform: 'translate(' + (a.left + a.width / 2 - b.left - b.width / 2) + 'px,' + (a.top + a.height / 2 - b.top - b.height / 2) + 'px) scale(' + Math.max(a.width / b.width, a.height / b.height) + ')' },
        { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
  }
  function shut() {
    if (closing || !box.open) return;
    if (calm.matches || !box.animate) return box.close();
    closing = true;
    var end = function () { if (!closing) return; closing = false; box.close(); };
    box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'none' }).finished.then(end, end);
    setTimeout(end, 260);   /* скрит раздел не движи анимациите — прозорецът пак трябва да се затвори */
  }

  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[data-zoom]');
    if (!link || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    open(link);
  });
})();
