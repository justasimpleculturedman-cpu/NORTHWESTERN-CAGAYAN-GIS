/* Motion helpers shared by the whole interface.
   - run():   one shared requestAnimationFrame loop, tweens are keyed by owner so a new one replaces the old (interruptible)
   - count(): writes the number into the element
   - morph(): patch the DOM in place so CSS transitions can glide bars and cells to new values
   Everything respects prefers-reduced-motion. */
(function () {
  'use strict';
  const ABG = window.ABG = window.ABG || {};
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduce = () => !!(mq && mq.matches);
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const lerp = (a, b, t) => a + (b - a) * t;

  const runs = new Map(); let raf = 0;
  function loop(now) {
    raf = 0;
    for (const [owner, r] of runs) {
      const k = Math.max(0, Math.min(1, (now - r.t0) / r.ms));
      try { r.f(r.ease(k), k); } catch (e) { console.error(e); runs.delete(owner); continue; }
      if (k >= 1) { runs.delete(owner); if (r.done) r.done(); }
    }
    if (runs.size) raf = requestAnimationFrame(loop);
  }
  function run(owner, ms, frame, opt) {
    opt = opt || {}; runs.delete(owner);
    if (!ms || reduce()) { frame(1, 1); if (opt.done) opt.done(); return; }
    runs.set(owner, { t0: performance.now() + (opt.delay || 0), ms, f: frame, ease: opt.ease || easeOut, done: opt.done });
    if (!raf) raf = requestAnimationFrame(loop);
  }
  const stop = owner => { runs.delete(owner); };

  const fmtInt = v => Math.round(v).toLocaleString('en-US');
  function count(root) {
    root.querySelectorAll('[data-n]').forEach(el => {
      const to = +el.dataset.n; if (isNaN(to)) return;
      const dec = +(el.dataset.dec || 0); el._cv = to;
      el.textContent = (el.dataset.pre || '') + (dec ? to.toFixed(dec) : fmtInt(to)) + (el.dataset.suf || '');
    });
  }

  function syncAttrs(a, b) {
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of b.attributes) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  }
  function patch(a, b) {
    const A = a.childNodes, B = b.childNodes;
    for (let i = 0; i < B.length; i++) {
      const nb = B[i], na = A[i];
      if (!na) { a.appendChild(nb.cloneNode(true)); continue; }
      if (na.nodeType !== nb.nodeType || na.nodeName !== nb.nodeName) { a.replaceChild(nb.cloneNode(true), na); continue; }
      if (nb.nodeType !== 1) { if (na.nodeValue !== nb.nodeValue) na.nodeValue = nb.nodeValue; continue; }
      syncAttrs(na, nb); patch(na, nb);
    }
    while (A.length > B.length) a.removeChild(a.lastChild);
  }
  function morph(root, html) { const t = document.createElement('template'); t.innerHTML = html; patch(root, t.content); }

  /* kept so callers do not break: content now simply appears, with no staggered reveal */
  function enter() { }

  /* patch one element (attributes + children) to match an HTML string, keeping the node so transitions can run */
  function morphEl(el, html) {
    const t = document.createElement('template'); t.innerHTML = html.trim(); const n = t.content.firstElementChild; if (!n) return el;
    syncAttrs(el, n); patch(el, n); return el;
  }

  /* keyed list: rows keep their DOM node between updates, new order is animated with FLIP, new rows fade in */
  function list(host, keyAttr) {
    keyAttr = keyAttr || 'data-k';
    return function set(items) {
      const have = new Map(); for (const c of [...host.children]) have.set(c.getAttribute(keyAttr), c);
      const first = new Map(); for (const [k, c] of have) first.set(k, c.getBoundingClientRect().top);
      const keep = new Set(), made = [];
      items.forEach((it, i) => {
        let el = have.get(it.key);
        if (el) morphEl(el, it.html); else { const t = document.createElement('template'); t.innerHTML = it.html.trim(); el = t.content.firstElementChild; made.push(el); }
        keep.add(it.key);
        if (host.children[i] !== el) host.insertBefore(el, host.children[i] || null);
      });
      for (const [k, c] of have) if (!keep.has(k)) c.remove();
      if (reduce() || !host.animate) return;
      for (const el of host.children) {
        const k = el.getAttribute(keyAttr), f = first.get(k);
        if (f == null) continue;
        const d = f - el.getBoundingClientRect().top;
        if (Math.abs(d) > 1) el.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], { duration: 480, easing: EASE });
      }
    };
  }

  /* sliding highlight behind the selected item of a segmented control or tab strip */
  function thumb(root, thumbSel, itemSel, attr) {
    const th = root.querySelector(thumbSel); if (!th) return { update() { } };
    let first = true;
    function update() {
      const it = root.querySelector(itemSel + '[' + attr + '="true"]'); if (!it || !it.offsetWidth) return;
      th.style.setProperty('--x', it.offsetLeft + 'px'); th.style.setProperty('--w', it.offsetWidth + 'px');
      if (first) { first = false; root.classList.add('thumb-ready'); requestAnimationFrame(() => requestAnimationFrame(() => th.classList.add('ready'))); }
    }
    if (window.ResizeObserver) new ResizeObserver(update).observe(root);
    new MutationObserver(update).observe(root, { attributes: true, subtree: true, attributeFilter: [attr] });
    update(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);
    return { update };
  }

  ABG.fx = { reduce, EASE, easeOut, easeInOut, lerp, run, stop, count, morph, morphEl, enter, list, thumb, fmtInt };
})();
