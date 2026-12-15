/* Styled dropdowns. The native <select> stays in the page as the value store, so the app's code is unchanged. */
(function () {
  'use strict';
  var open = null;
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function close(refocus) {
    if (!open) return;
    var o = open; open = null;
    o.pop.style.pointerEvents = 'none';
    if (o.pop.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) o.pop.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-4px)' }], { duration: 110, easing: 'ease-in', fill: 'forwards' }).onfinish = function () { o.pop.remove(); };
    else o.pop.remove();
    o.btn.setAttribute('aria-expanded', 'false');
    if (refocus) o.btn.focus({ preventScroll: true });
  }

  function place() {
    if (!open) return;
    var r = open.btn.getBoundingClientRect(), p = open.pop, vh = window.innerHeight, vw = window.innerWidth;
    if (!r.width || r.bottom < 0 || r.top > vh) return close();
    var below = vh - r.bottom - 14, above = r.top - 14, up = below < 260 && above > below;
    var w = Math.min(Math.max(r.width, 240), vw - 16);
    p.style.width = w + 'px';
    p.style.left = Math.max(8, Math.min(r.left, vw - w - 8)) + 'px';
    p.style.maxHeight = Math.max(160, Math.min(380, up ? above : below)) + 'px';
    p.style.top = up ? 'auto' : r.bottom + 6 + 'px';
    p.style.bottom = up ? vh - r.top + 6 + 'px' : 'auto';
  }

  function show(sel, btn) {
    close();
    var pop = el('div', 'dd-pop'), list = el('div', 'dd-list'), find = null;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', sel.dataset.name);
    if (sel.options.length > 12) {
      find = el('input', 'dd-find'); find.type = 'search'; find.placeholder = 'Type to search'; find.setAttribute('aria-label', 'Search the list');
      pop.appendChild(find);
    }
    Array.prototype.forEach.call(sel.options, function (op) {
      var b = el('button', 'dd-opt'), m = /^(.*) \(([\d,]+)\)$/.exec(op.text);
      b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(op.selected));
      b.appendChild(el('span', '', m ? m[1] : op.text));
      if (m) b.appendChild(el('small', '', m[2]));
      b.onclick = function (e) {
        e.preventDefault();
        var changed = sel.value !== op.value;
        sel.value = op.value; close(true);
        if (changed) sel.dispatchEvent(new Event('change', { bubbles: true }));
      };
      list.appendChild(b);
    });
    var none = el('p', 'dd-none', 'No match'); none.hidden = true;
    pop.appendChild(list); pop.appendChild(none);

    function visible() { return Array.prototype.filter.call(list.children, function (b) { return !b.hidden; }); }
    if (find) find.oninput = function () {
      var q = find.value.trim().toLowerCase();
      Array.prototype.forEach.call(list.children, function (b) { b.hidden = b.textContent.toLowerCase().indexOf(q) < 0; });
      none.hidden = visible().length > 0;
    };
    pop.addEventListener('keydown', function (e) {
      e.stopPropagation();
      var v = visible(), i = v.indexOf(document.activeElement), to = null;
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); return close(true); }
      if (e.key === 'ArrowDown') to = v[Math.min(v.length - 1, i + 1)];
      else if (e.key === 'ArrowUp') to = v[Math.max(0, i - 1)];
      else if (e.key === 'Home' && e.target !== find) to = v[0];
      else if (e.key === 'End' && e.target !== find) to = v[v.length - 1];
      else if (e.key === 'Enter' && e.target === find) { e.preventDefault(); if (v[0]) v[0].click(); return; }
      else return;
      e.preventDefault(); if (to) to.focus();
    });
    ['pointerdown', 'click'].forEach(function (t) { pop.addEventListener(t, function (e) { e.stopPropagation(); }); });

    document.body.appendChild(pop);
    open = { pop: pop, btn: btn }; btn.setAttribute('aria-expanded', 'true'); place();
    var cur = list.querySelector('[aria-selected="true"]') || list.firstChild;
    if (cur) {
      list.scrollTop = cur.offsetTop - list.clientHeight / 2 + cur.offsetHeight / 2;
      /* on touch screens do not focus the search box, so the keyboard stays down */
      (find && !window.matchMedia('(pointer: coarse)').matches ? find : cur).focus({ preventScroll: true });
    }
  }

  function enhance(sel) {
    var label = sel.closest('label'), name = label && label.querySelector('span') ? label.querySelector('span').textContent : 'Choose';
    var btn = el('button', 'dd-btn'), text = el('span');
    btn.type = 'button'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    btn.appendChild(text);
    btn.insertAdjacentHTML('beforeend', '<svg class="ic chev" aria-hidden="true"><use href="#i-down"/></svg>');
    sel.dataset.name = name; sel.classList.add('dd-src'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    sel.parentNode.insertBefore(btn, sel);

    function sync() {
      var op = sel.options[sel.selectedIndex], t = op ? op.text.replace(/ \([\d,]+\)$/, '') : '';
      text.textContent = t;
      btn.setAttribute('aria-label', name + ': ' + t);
      btn.classList.toggle('set', sel.classList.contains('set'));
    }
    /* code that sets the value directly fires no event, so watch the properties too */
    ['value', 'selectedIndex'].forEach(function (prop) {
      var d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop);
      Object.defineProperty(sel, prop, { configurable: true, get: function () { return d.get.call(sel); }, set: function (v) { d.set.call(sel, v); sync(); } });
    });
    new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true });
    sel.addEventListener('change', sync);
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (open && open.btn === btn) close(); else show(sel, btn);
    });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); show(sel, btn); }
    });
    sync();
  }

  ['dvTown', 'dvCrime'].forEach(function (id) { var s = document.getElementById(id); if (s) enhance(s); });
  document.addEventListener('pointerdown', function (e) { if (open && !open.btn.contains(e.target) && !open.pop.contains(e.target)) close(); }, true);
  window.addEventListener('scroll', function (e) { if (open && !open.pop.contains(e.target)) place(); }, true);
  window.addEventListener('resize', place);
  window.addEventListener('hashchange', function () { close(); });
})();
