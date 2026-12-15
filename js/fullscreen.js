/* Full screen on the first tap.
   Browsers never allow a page to go full screen by itself: it has to be a reaction to a tap or click.
   So the first tap anywhere on the page switches to full screen. If the person leaves full screen, the page does not force it back.
   - Header button (wide screens) and the About dialog button switch full screen on and off.
   - iPhone Safari has no full screen for web pages at all. There, the page shows a one-time hint to use Add to Home Screen,
     which opens it full screen (manifest.webmanifest asks for "fullscreen").
   - When the page is already opened as an installed app, nothing is needed and the buttons stay hidden. */
(function () {
  'use strict';
  var de = document.documentElement;
  var req = de.requestFullscreen || de.webkitRequestFullscreen || de.mozRequestFullScreen || de.msRequestFullscreen;
  var leave = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
  var stamp = 0, pending = false, fails = 0, auto = true;

  function current() { return document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement || null; }
  function allowed() {
    var e = document.fullscreenEnabled;
    if (e === undefined) e = document.webkitFullscreenEnabled;
    if (e === undefined) e = document.mozFullScreenEnabled;
    return !!req && e !== false;
  }
  function installed() {
    try {
      return (window.matchMedia && (matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches)) || navigator.standalone === true;
    } catch (e) { return false; }
  }
  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function enter() {
    if (!allowed() || current() || installed() || pending) return;
    var r;
    try { r = req.call(de, { navigationUI: 'hide' }); } catch (e) { fails++; return; }
    stamp = Date.now(); pending = true;
    if (r && r.then) r.then(function () { pending = false; }, function () { pending = false; fails++; });
    else pending = false;
  }
  function exit() { if (current() && leave) { try { var r = leave.call(document); if (r && r.catch) r.catch(function () { }); } catch (e) { } } }

  /* ---- first tap ---- */
  var EV = ['pointerup', 'touchend', 'click'];
  function stopAuto() { auto = false; EV.forEach(function (n) { document.removeEventListener(n, onTap, true); }); }
  function onTap(e) {
    if (!auto) return;
    if (e.type === 'pointerup' && e.pointerType === 'mouse') return;   /* a mouse click is handled by the click event */
    if (current() || !allowed() || installed()) { stopAuto(); return; }
    enter();
    if (fails >= 4) stopAuto();
  }
  if (allowed() && !installed()) EV.forEach(function (n) { document.addEventListener(n, onTap, true); });

  /* ---- buttons ---- */
  function paint() {
    var on = !!current(), show = allowed() && !installed();
    [].forEach.call(document.querySelectorAll('[data-fs-toggle]'), function (b) {
      b.hidden = !show;
      var use = b.querySelector('use'); if (use) use.setAttribute('href', on ? '#i-compress' : '#i-expand');
      var label = on ? 'Exit full screen' : 'Enter full screen';
      b.setAttribute('aria-label', label); b.title = on ? 'Exit full screen' : 'Full screen';
      var s = b.querySelector('span'); if (s) s.textContent = on ? 'Exit full screen' : 'Full screen';
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-fs-toggle]') : null; if (!b) return;
    if (Date.now() - stamp < 800) return;   /* this same tap just switched full screen on */
    if (current()) { stopAuto(); exit(); } else enter();
  });
  function changed() {
    stopAuto();   /* entered, or the person left full screen on purpose: never pull them back in */
    paint();
  }
  ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach(function (n) { document.addEventListener(n, changed); });
  paint();
  if (window.matchMedia) { try { var mq = matchMedia('(display-mode: fullscreen)'); (mq.addEventListener ? mq.addEventListener('change', paint) : mq.addListener && mq.addListener(paint)); } catch (e) { } }

  /* ---- iPhone hint ---- */
  if (ios && !allowed() && !installed()) {
    var seen = false; try { seen = localStorage.getItem('ncg.fsHint') === '1'; } catch (e) { }
    if (!seen) {
      var shown = false;
      var show = function () {
        if (shown) return; shown = true;
        ['pointerup', 'touchend', 'click'].forEach(function (n) { document.removeEventListener(n, show, true); });
        setTimeout(function () {
          var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
          t.innerHTML = '<span>For full screen on iPhone, tap the Share button, then \u201cAdd to Home Screen\u201d.</span><button type="button" aria-label="Dismiss"><svg class="ic"><use href="#i-x"/></svg></button>';
          var close = function () { try { localStorage.setItem('ncg.fsHint', '1'); } catch (e) { } if (t.parentNode) t.parentNode.removeChild(t); };
          t.querySelector('button').addEventListener('click', close);
          document.body.appendChild(t); setTimeout(close, 12000);
        }, 700);
      };
      ['pointerup', 'touchend', 'click'].forEach(function (n) { document.addEventListener(n, show, true); });
    }
  }
})();
