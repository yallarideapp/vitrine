// The shop on the phone's home screen: starts the helper that opens it without a connection,
// and offers to install it. It stands beside the shop's own script and changes nothing in it.
(function () {
  'use strict';
  var root = document.documentElement;
  var framed = window.top !== window.self;
  var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) root.classList.add('is-app');

  if ('serviceWorker' in navigator && window.isSecureContext && !framed) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).catch(function () { /* the shop works without it */ });
      navigator.serviceWorker.ready.then(function (ready) {
        setTimeout(function () {
          var photos = Array.prototype.map.call(document.images, function (img) { return img.currentSrc; }).filter(Boolean);
          if (ready.active) ready.active.postMessage({ type: 'keep', photos: photos });
        }, 1500);
      });
    });
  }
  if (standalone || framed) return;

  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  // Inside Instagram or Facebook there is no way to install: the page has to be opened in the phone's browser first.
  var inside = /Instagram|FBAN|FBAV|FB_IAB/.test(ua);

  var WORDS = {
    ar: {
      title: 'ڤاترين على شاشة هاتفك', wide: 'ڤاترين على حاسوبك', text: 'أيقونة تفتح المتجر مباشرة.', install: 'تثبيت', how: 'الطريقة', close: 'إغلاق', link: 'ثبّت التطبيق',
      ios: ['اضغط زر المشاركة {share} في المتصفح. إن لم تجده، فاضغط النقاط الثلاث {dots} أولاً.', 'انزل في القائمة واختر «إضافة إلى الشاشة الرئيسية».', 'اضغط «إضافة». تظهر أيقونة ڤاترين بين تطبيقاتك.'],
      android: ['افتح قائمة المتصفح من النقاط الثلاث {dots}.', 'اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».', 'وافق على التثبيت. تظهر أيقونة ڤاترين بين تطبيقاتك.'],
      desktop: ['في Chrome أو Edge: اضغط أيقونة التثبيت في آخر شريط العنوان.', 'في Safari على Mac: افتح قائمة «ملف» واختر «إضافة إلى Dock».'],
      inside: ['لا يسمح هذا التطبيق بالتثبيت. انسخ الرابط من الزر أدناه.', 'افتح Safari أو Chrome والصق الرابط.', 'اضغط «ثبّت التطبيق» في أسفل الصفحة.'],
      copy: 'انسخ الرابط', copied: 'نُسخ الرابط'
    },
    en: {
      title: 'Vitrine as an app', wide: 'Vitrine on your computer', text: 'It opens from its own icon.', install: 'Install', how: 'How', close: 'Close', link: 'Install the app',
      ios: ['Press the browser’s Share button {share}. If you cannot see it, press the three dots {dots} first.', 'Scroll down the menu and choose “Add to Home Screen”.', 'Press “Add”. The Vitrine icon appears among your apps.'],
      android: ['Open the browser’s menu from the three dots {dots}.', 'Choose “Install app” or “Add to Home screen”.', 'Confirm. The Vitrine icon appears among your apps.'],
      desktop: ['In Chrome or Edge: press the install icon at the end of the address bar.', 'In Safari on a Mac: open the File menu and choose “Add to Dock”.'],
      inside: ['This app does not allow installing. Copy the link with the button below.', 'Open Safari or Chrome and paste the link.', 'Press “Install the app” at the bottom of the page.'],
      copy: 'Copy the link', copied: 'Link copied'
    }
  };
  var ICONS = {
    share: '<svg viewBox="0 0 24 24" role="img" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4M7.500 10.500H5.500v10h13v-10h-2"/></svg>',
    dots: '<svg viewBox="0 0 24 24" role="img" aria-hidden="true"><path class="is-dot" d="M5.500 10.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Zm6.500 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Zm6.500 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Z"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 5.500l13 13M18.500 5.500l-13 13"/></svg>'
  };
  var words = function () { return WORDS[root.lang === 'en' ? 'en' : 'ar']; };

  // The visitor's answer is kept for two months; without storage it holds until the page closes.
  var KEY = 'vitrine:app-bar';
  var answered = false;
  try { answered = Date.now() - Number(localStorage.getItem(KEY) || 0) < 60 * 864e5; } catch (e) { /* storage blocked */ }
  function answer() { answered = true; hideBar(); try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { /* storage blocked */ } }

  var prompt = null;
  var installed = false;
  window.addEventListener('beforeinstallprompt', function (event) { event.preventDefault(); prompt = event; look(); });
  window.addEventListener('appinstalled', function () { installed = true; prompt = null; answer(); if (sheet && sheet.open) sheet.close(); links(); });

  function install() {
    if (!prompt) { openSheet(); return; }
    var asked = prompt;
    prompt = null; // a browser's own question can be asked once
    asked.prompt();
    asked.userChoice.then(answer, function () {});
  }

  /* the bar above the phone's menu: only while looking round the shop, and only after the first screen */
  var bar = null;
  function wanted() {
    var place = location.hash.replace(/^#/, '').split('?')[0];
    return !answered && !installed && window.innerWidth < 900 && !inside && (ios || prompt) &&
      (/^(\/(en)?)?$/.test(place) || /^\/(shop|offers|branches)(\/|$)/.test(place)) &&
      window.scrollY > window.innerHeight * .9 &&
      !document.querySelector('.consent, .leaf.is-open') && !(sheet && sheet.open);
  }
  function hideBar() { if (bar) { bar.remove(); bar = null; root.classList.remove('has-app-bar'); } }
  function look() {
    var want = wanted();
    if (!want) { hideBar(); return; }
    if (bar && bar.lang === root.lang) return;
    hideBar();
    var w = words();
    bar = document.createElement('aside');
    bar.className = 'app-bar';
    bar.lang = root.lang;
    bar.setAttribute('aria-label', w.title);
    bar.innerHTML = '<div class="app-bar-in"><img src="assets/brand/app-192.png" alt="" width="46" height="46"><p><b>' + w.title + '</b><span>' + w.text + '</span></p>' +
      '<button class="btn btn-red btn-sm" type="button" data-app="install"><span>' + (prompt ? w.install : w.how) + '</span></button>' +
      '<button class="tool" type="button" data-app="dismiss" aria-label="' + w.close + '">' + ICONS.close + '</button></div>';
    document.body.appendChild(bar);
    root.classList.add('has-app-bar');
  }
  var waiting = false;
  function lookSoon() { if (!waiting) { waiting = true; requestAnimationFrame(function () { waiting = false; look(); }); } }
  window.addEventListener('scroll', lookSoon, { passive: true });
  window.addEventListener('resize', lookSoon);
  window.addEventListener('hashchange', lookSoon);

  /* the steps, for browsers that have no install button of their own */
  var sheet = null;
  function openSheet() {
    var w = words();
    var steps = inside && (ios || android) ? w.inside : ios ? w.ios : android ? w.android : w.desktop;
    var ordered = steps !== w.desktop;
    if (sheet) sheet.remove();
    sheet = document.createElement('dialog');
    sheet.className = 'app-sheet';
    sheet.setAttribute('aria-labelledby', 'app-sheet-title');
    sheet.innerHTML = '<div class="app-sheet-in"><div class="app-sheet-head"><img src="assets/brand/app-192.png" alt="" width="60" height="60"><h2 id="app-sheet-title" tabindex="-1" autofocus>' + (ordered ? w.title : w.wide) + '</h2>' +
      '<button class="tool" type="button" data-app="close" aria-label="' + w.close + '">' + ICONS.close + '</button></div>' +
      '<' + (ordered ? 'ol' : 'ul') + '>' + steps.map(function (step) {
        return '<li><span>' + step.replace(/\{(share|dots)\}/g, function (all, name) { return '<i class="app-key">' + ICONS[name] + '</i>'; }) + '</span></li>';
      }).join('') + '</' + (ordered ? 'ol' : 'ul') + '>' +
      (steps === w.inside ? '<button class="btn btn-red" type="button" data-app="copy"><span>' + w.copy + '</span></button>' : '') + '</div>';
    document.body.appendChild(sheet);
    hideBar();
    if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', '');
    sheet.addEventListener('click', function (event) { if (event.target === sheet) sheet.close(); });
    sheet.addEventListener('close', lookSoon);
  }
  function copy(button) {
    var done = function () { button.firstElementChild.textContent = words().copied; };
    var address = location.href.split('#')[0];
    var byHand = function () {
      var field = document.createElement('textarea');
      field.value = address; field.readOnly = true; field.className = 'app-copy';
      sheet.appendChild(field); field.select();
      if (document.execCommand('copy')) done();
      field.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(address).then(done, byHand); else byHand();
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('[data-app]');
    if (!button) return;
    event.preventDefault();
    var act = button.dataset.app;
    if (act === 'install') install();
    else if (act === 'dismiss') answer();
    else if (act === 'close') { answer(); sheet.close(); }
    else if (act === 'copy') copy(button);
  });

  /* a lasting way in: the end of the phone's menu and the page's footer. The shop draws both again on every page. */
  function links() {
    var app = document.getElementById('app');
    var lists = app.querySelectorAll('.foot-in > div:last-child ul');
    var ends = app.querySelectorAll('.leaf-end');
    var w = words();
    if (installed) { app.querySelectorAll('.app-link').forEach(function (old) { old.remove(); }); return; }
    if (lists[0] && !lists[0].querySelector('.app-link')) {
      var item = document.createElement('li');
      item.className = 'app-link';
      item.innerHTML = '<button class="foot-link" type="button" data-app="install">' + w.link + '</button>';
      lists[0].appendChild(item);
    }
    if (ends[0] && !ends[0].querySelector('.app-link')) {
      var line = document.createElement('button');
      line.type = 'button'; line.className = 'btn app-link'; line.dataset.app = 'install';
      line.innerHTML = '<span>' + w.link + '</span>';
      ends[0].appendChild(line);
    }
  }
  function start() {
    var app = document.getElementById('app');
    links();
    new MutationObserver(function () { links(); lookSoon(); }).observe(app, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
}());
