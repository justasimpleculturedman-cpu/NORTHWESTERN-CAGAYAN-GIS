/* Screen scale helper.
   css/app.css sets one fluid root font size, and every length in the CSS is in rem, so the interface scales by itself.
   Canvas drawing (map labels, circles, the calendar chart) cannot use CSS units, so it asks this helper for the same factor.
   NCG_K() is 1 at the original size (1rem = 16px) and larger on big screens or when the browser text size is raised.
   The helper also re-sends a resize after a phone is rotated, because some browsers report the old size at first. */
(function () {
  'use strict';
  var cache = 0;
  function measure() {
    var r = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
    return r > 0 && isFinite(r) ? r : 1;
  }
  window.NCG_K = function () { return cache || (cache = measure()); };
  function drop() { cache = 0; }
  window.addEventListener('resize', drop);
  var t = 0;
  function settle() { drop(); clearTimeout(t); t = setTimeout(function () { drop(); window.dispatchEvent(new Event('resize')); }, 320); }
  window.addEventListener('orientationchange', settle);
  if (window.screen && screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', settle);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', drop);
})();
