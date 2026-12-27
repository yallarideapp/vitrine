// Runs before the page is drawn. The opening shows once per visit and on the home page only:
// a product link opened from WhatsApp goes straight to the product.
(function () {
  var root = document.documentElement;
  // The demo runs from any folder or address, so only what follows '#' names its page.
  var home = 'demo' === 'demo' || /^\/(en\/?)?$/.test(location.pathname);
  if (location.hash.length > 2) home = false;
  var seen = false;
  try { seen = sessionStorage.getItem('vitrine:opening') === '1'; } catch (e) { /* storage blocked: it shows and leaves by itself */ }
  if (!home || seen) root.classList.add('no-opening');
  if (/^\/en(\/|$)/.test(location.pathname)) { root.lang = 'en'; root.dir = 'ltr'; }
}());
