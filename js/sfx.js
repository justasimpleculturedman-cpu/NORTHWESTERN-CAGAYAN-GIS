/* Sound and vibration, kept deliberately small.
   Two sounds only: a soft click for taps, and a slightly lower one when something is picked on the map.
   Each comes with a very short vibration on phones that support it. One header button turns both off. */
(function () {
  'use strict';
  let ac = null, on = true, last = 0;
  try { on = localStorage.getItem('ncg.sfx') !== '0'; } catch (e) { }

  function ctx() {
    if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { ac = new C(); } catch (e) { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function blip(freq, ms, gain, buzz) {
    if (!on) return;
    const t = performance.now(); if (t - last < 40) return; last = t;
    if (buzz && navigator.vibrate) { try { navigator.vibrate(buzz); } catch (e) { } }
    const a = ctx(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), n = a.currentTime;
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(gain, n + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, n + ms / 1000);
    o.connect(g); g.connect(a.destination); o.start(n); o.stop(n + ms / 1000 + 0.02);
  }

  const SFX = window.SFX = {
    tap() { blip(1100, 45, 0.05, 8); },
    pick() { blip(780, 70, 0.07, 14); },
    isOn() { return on; },
    setOn(v) { on = !!v; try { localStorage.setItem('ncg.sfx', on ? '1' : '0'); } catch (e) { } paint(); if (on) SFX.tap(); }
  };

  const btn = document.getElementById('btnSound');
  function paint() {
    if (!btn) return;
    const label = on ? 'Turn sound and vibration off' : 'Turn sound and vibration on';
    btn.setAttribute('aria-pressed', String(on)); btn.setAttribute('aria-label', label); btn.title = label;
    btn.querySelector('use').setAttribute('href', on ? '#i-vol' : '#i-mute');
  }
  if (btn) btn.addEventListener('click', e => { e.stopPropagation(); SFX.setOn(!on); });
  paint();

  /* every button, tab, option and list row gets the same click */
  document.addEventListener('click', e => {
    const el = e.target.closest('button, [role="tab"], [role="radio"], [role="option"], .qc');
    if (!el || el.id === 'btnSound' || el.disabled || el.closest('[data-sfx="none"]')) return;
    SFX.tap();
  }, true);
})();
