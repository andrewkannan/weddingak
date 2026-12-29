// Runs synchronously in <head>: enables JS-only styling and decides whether to show the envelope intro.
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  try {
    var deepLink = location.hash && location.hash !== '#home';
    if (deepLink || sessionStorage.getItem('ak_opened') === '1') {
      root.classList.add('skip-intro');
    }
  } catch (e) {
    /* sessionStorage unavailable (private mode) – show intro */
  }
})();
