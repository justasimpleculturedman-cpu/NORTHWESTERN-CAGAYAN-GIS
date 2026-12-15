(function () {
  'use strict';
  const ABG = window.ABG, D = ABG.data, MAP = ABG.map, esc = ABG.esc;
  const $ = id => document.getElementById(id), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  if (!MAP) { const e = $('empty'); e.hidden = false; e.textContent = 'The map data did not load. Open the site through a web server or the Spck preview, not by double-clicking index.html.'; return; }
  const narrowMQ = window.matchMedia('(max-width: 860px)');
  const isNarrow = () => narrowMQ.matches;
  const cur = () => MAP.M.idx;
  const nf = n => String(Math.round(n));
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
  const U = { playing: 0 };
  const CAT_ICON = { school: 'School', store: 'Business', emergency: 'Police or emergency', gov: 'Government office', health: 'Health facility', relig: 'Place of worship', transit: 'Transport', other: 'Landmark' };

  function placeModes() { const m = $('modes'), bar = $('bar'), st = $('stage'); if (isNarrow()) { if (m.parentNode !== bar) bar.appendChild(m); } else if (m.parentNode !== st) st.insertBefore(m, $('legend')); }
  function syncNarrow() { document.body.classList.toggle('narrow', isNarrow()); const si = $('searchIn'); if (si) si.placeholder = isNarrow() ? 'Search' : 'Search municipality, barangay, landmark'; placeModes(); }
  syncNarrow(); { const onNarrow = () => { syncNarrow(); MAP.resize(); }; if (narrowMQ.addEventListener) narrowMQ.addEventListener('change', onNarrow); else if (narrowMQ.addListener) narrowMQ.addListener(onNarrow); }
  if (ABG.fx) ABG.fx.thumb($('modes'), '.seg-thumb', 'button', 'aria-checked');
  if (window.ResizeObserver) new ResizeObserver(es => { $('stage').classList.toggle('tight', es[0].contentRect.width < 1120); }).observe($('stage'));
  let lastIns = '';
  function reinset() {
    const o = { l: 16, r: 16, t: 16, b: 16 }; ABG.emit('insets', o); const k = o.l + '|' + o.r;
    if (k !== lastIns) { lastIns = k; MAP.refit(380); }
  }
  ABG.on('insets', o => {
    const tl = $('timeline').getBoundingClientRect(), det = $('details');
    const k = window.NCG_K ? window.NCG_K() : 1;
    o.t = 16 * k; o.l = 16 * k; o.b = tl.height + 30 * k; o.r = 16 * k;
    if (!isNarrow() && !$('legend').hidden) o.l = $('legend').offsetWidth + 30 * k;
    if (!isNarrow()) o.t = 68 * k;
    if (isNarrow()) { if (!det.hidden) o.b = det.offsetHeight + 12 * k; }
    else if (!det.hidden) o.r = det.offsetWidth + 30 * k;
    else if (!$('quickBody').hidden) o.r = $('quick').offsetWidth + 30 * k;
  });

  { const det = $('details'), setDh = () => document.body.style.setProperty('--dh', (det.hidden ? 0 : det.offsetHeight) + 'px');
    if (window.ResizeObserver) new ResizeObserver(setDh).observe(det); ABG.on('select', () => setTimeout(setDh, 0)); }

  const chipHtml = () => D.LABELS.map((l, i) => '<button role="radio" data-i="' + i + '" data-sfx="none" aria-checked="false">' + (l === 'All' ? 'All years' : l) + '</button>').join('');
  function buildYears() {
    $('tlChips').innerHTML = '<i id="tlInd"></i>' + chipHtml();
    $$('#tlChips button').forEach(b => b.addEventListener('click', () => { stopPlay(); setYear(+b.dataset.i); }));
  }
  function setYear(i) { MAP.setTime(i, true); }
  function markYears() {
    const i = cur();
    $$('#tlChips button').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.i === i)));
    const b = $('tlChips').querySelector('button[data-i="' + i + '"]'), ind = $('tlInd');
    if (b && ind) { ind.style.width = b.offsetWidth + 'px'; ind.style.transform = 'translateX(' + b.offsetLeft + 'px)'; }
  }
  let swipe = null;
  $('tlChips').addEventListener('pointerdown', e => { swipe = { x: e.clientX, i: cur(), moved: false }; });
  window.addEventListener('pointerup', e => { if (!swipe) return; const dx = e.clientX - swipe.x; if (Math.abs(dx) > 46) { stopPlay(); setYear(cur() + (dx < 0 ? 1 : -1)); } swipe = null; });
  function stopPlay() { if (U.playing) { clearInterval(U.playing); U.playing = 0; } $('tlPlay').innerHTML = '<svg class="ic"><use href="#i-play"/></svg>'; $('tlPlay').setAttribute('aria-label', 'Play through the years'); }
  $('tlPlay').addEventListener('click', () => {
    if (U.playing) { stopPlay(); return; }
    const last = D.YEARS.length - 1; if (cur() >= last) setYear(0); else setYear(cur() + 1);
    $('tlPlay').innerHTML = '<svg class="ic"><use href="#i-pause"/></svg>'; $('tlPlay').setAttribute('aria-label', 'Pause');
    U.playing = setInterval(() => { if (cur() >= last) { stopPlay(); return; } setYear(cur() + 1); }, 2000);
  });

  $$('#modes button').forEach(b => b.addEventListener('click', () => MAP.setMode(b.dataset.mode)));
  ABG.on('mode', m => { $$('#modes button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.mode === m))); $('eyeBtn').hidden = m !== 'grad'; renderLegend(); });
  $('eyeBtn').addEventListener('click', () => { const on = $('eyeBtn').getAttribute('aria-pressed') !== 'true'; $('eyeBtn').setAttribute('aria-pressed', String(on)); $('eyeBtn').innerHTML = '<svg class="ic"><use href="#' + (on ? 'i-eye' : 'i-eyeoff') + '"/></svg>'; MAP.setGradNums(on); });

  $('zin').onclick = () => MAP.zoomBy(1); $('zout').onclick = () => MAP.zoomBy(-1); $('fit').onclick = () => MAP.fitMuni(500);
  try { if (localStorage.getItem('abg.terrain') === '0') MAP.setLayer('terrain', false); } catch (e) { }
  function openAbout(v) { $('about').hidden = !v; if (v) $('aboutX').focus(); else $('btnAbout').focus(); }
  $('btnAbout').onclick = () => openAbout(true); $('aboutX').onclick = $('aboutOk').onclick = () => openAbout(false);
  $('about').addEventListener('click', e => { if (e.target === $('about')) openAbout(false); });
  $('about').addEventListener('keydown', e => {
    if (e.key !== 'Tab') return; const f = $$('button', $('about')).filter(b => !b.disabled); if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('about').hidden) openAbout(false); });
  const subOf = k => D.only ? '' : MAP.brgyMuni(k);
  function brgyRows(i, mn) { return [...(mn ? D.statsFor(i, mn) : D.stats(i)).entries()].filter(([k]) => !/:$/.test(k)).map(([k, s]) => ({ k, name: MAP.brgyName(k), sub: mn ? '' : subOf(k), n: s.total, s })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)); }

  const QLAY = [['brgy', 'Brgy borders'], ['names', 'Brgy names'], ['poi', 'Landmarks'], ['bldg', 'Buildings'], ['roads', 'Roads'], ['minor', 'Side streets and tracks'], ['water', 'Rivers and coast'], ['terrain', 'Terrain colours']];
  const QMUNI = ['Santa Praxedes', 'Claveria', 'Sanchez Mira', 'Pamplona', 'Abulug', 'Ballesteros'];
  const qc = (attr, val, label, on, cls) => '<label class="qc' + (cls || '') + '"><input type="checkbox" ' + attr + '="' + esc(val) + '"' + (on ? ' checked' : '') + '><span class="cbx"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg></span><span>' + esc(label) + '</span></label>';
  $('quickBody').innerHTML = QLAY.map(([k, l]) => qc('data-q', k, l, MAP.LAY[k])).join('') +
    '<div class="qbox" role="group" aria-label="Show one municipality only">' + qc('data-iso', '', 'Show all', !MAP.getIso(), ' all') + '<div class="qsep"></div>' + QMUNI.map(n => qc('data-iso', n, n, MAP.getIso() === n)).join('') + '</div>';
  function syncIso() { const c = MAP.getIso(); $$('#quickBody input[data-iso]').forEach(i => { i.checked = c ? i.dataset.iso === c : i.dataset.iso === ''; }); }
  $('quickBody').addEventListener('change', e => {
    const i = e.target; if (i.dataset.q) { MAP.setLayer(i.dataset.q, i.checked); if (i.dataset.q === 'terrain') { try { localStorage.setItem('abg.terrain', i.checked ? '1' : '0'); } catch (e) { } } return; }
    if (i.dataset.iso !== undefined) { MAP.setIso(i.dataset.iso && i.checked ? i.dataset.iso : null); syncIso(); }
  });
  ABG.on('iso', n => { syncIso(); D.setOnly(n); if (D.cf) D.setCrimeFilter(null); else refresh(); });
  ABG.on('layer', (k, v) => { $$('#quickBody input[data-q="' + k + '"]').forEach(i => { i.checked = v; }); });
  $('quickHead').onclick = () => { const o = $('quickBody').hidden; $('quickBody').hidden = !o; $('quickHead').setAttribute('aria-expanded', String(o)); reinset(); };

  $('legendHead').onclick = () => { const o = $('legendBody').hidden; $('legendBody').hidden = !o; $('cf').hidden = !o || MAP.M.mode === 'none'; $('legendHead').setAttribute('aria-expanded', String(o)); };
  $('legendBody').addEventListener('click', e => { const b = e.target.closest('.lg-row[data-crime]'); if (b) cfPick([b.dataset.crime], b.dataset.crime, true); });

  const CFIN = $('cfIn'), CFL = $('cfList'); let cfItems = [], cfIdx = -1;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  function cfPick(names, label, toggle) {
    if (toggle && D.cf && D.cf.size === 1 && D.cf.has(names[0])) D.setCrimeFilter(null); else D.setCrimeFilter(names, label);
    CFIN.value = ''; cfClose();
  }
  function cfClose() { CFL.hidden = true; CFIN.setAttribute('aria-expanded', 'false'); cfIdx = -1; }
  function cfRender() {
    const q = CFIN.value.trim(), ql = q.toLowerCase(), all = [...D.rawCounts(cur()).entries()].map(([c, n]) => ({ c, n })).sort((a, b) => b.n - a.n || a.c.localeCompare(b.c));
    const list = ql ? all.filter(x => x.c.toLowerCase().includes(ql) || (D.TXT.get(x.c) || '').includes(ql)) : all; cfItems = []; let h = '';
    if (ql && list.length > 1) { const sum = list.reduce((t, x) => t + x.n, 0); cfItems.push({ names: list.map(x => x.c), label: cap(q) + ' (' + list.length + ' types)' }); h += '<li role="option" class="cf-all" data-k="0"><span>All ' + list.length + ' crimes matching “' + esc(q) + '”</span><b>' + sum + '</b></li>'; }
    for (const x of list) { cfItems.push({ names: [x.c], label: x.c }); h += '<li role="option" data-k="' + (cfItems.length - 1) + '"><i class="dot" style="background:' + D.color(x.c) + '"></i><span>' + esc(x.c) + '</span><b>' + x.n + '</b></li>'; }
    CFL.innerHTML = list.length ? h : '<li class="none">No crime matches “' + esc(q) + '”.</li>';
    CFL.hidden = false; CFIN.setAttribute('aria-expanded', 'true'); cfIdx = -1;
  }
  CFIN.addEventListener('input', cfRender); CFIN.addEventListener('focus', cfRender);
  CFIN.addEventListener('keydown', e => {
    const lis = $$('li[data-k]', CFL);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!lis.length) return; cfIdx = (cfIdx + (e.key === 'ArrowDown' ? 1 : lis.length - 1)) % lis.length; lis.forEach((li, k) => li.setAttribute('aria-selected', String(k === cfIdx))); lis[cfIdx].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); const it = cfItems[cfIdx >= 0 ? cfIdx : 0]; if (it) cfPick(it.names, it.label); }
    else if (e.key === 'Escape') { if (CFIN.value) CFIN.value = ''; cfClose(); CFIN.blur(); }
  });
  CFL.addEventListener('mousedown', e => e.preventDefault());
  CFL.addEventListener('click', e => { const li = e.target.closest('li[data-k]'); if (li) { const it = cfItems[+li.dataset.k]; if (it) cfPick(it.names, it.label); } });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#cf')) cfClose(); });
  $('cfPillX').onclick = () => D.setCrimeFilter(null);
  ABG.on('crimefilter', () => {
    const on = !!D.cf; $('cfPill').hidden = !on; $('cfPillTx').textContent = on ? 'Only ' + D.cfLabel : ''; stopPlayIfNone(); refresh();
  });
  function stopPlayIfNone() { }
  function renderLegend() {
    const L = $('legend'), m = MAP.M.mode; if (m === 'none' || !D.LABELS.length) { L.hidden = true; return; }
    L.hidden = false; L.classList.toggle('cf-only', m === 'grad'); $('cf').hidden = m !== 'grad' && $('legendBody').hidden; const i = cur();
    let h = '';
    if (m === 'heat') { $('legendTitle').textContent = 'Crime heat'; h = '<div class="heat-bar"></div><div class="heat-lab"><span>Fewer</span><span>More</span></div>'; }
    else if (m === 'theme') {
      $('legendTitle').textContent = 'Crimes per barangay'; const sc = MAP.themeScale();
      h = '<div class="theme-bar"></div><div class="theme-ticks"><span>' + (sc.max > 0 ? 1 : 0) + '</span><span>' + sc.mid + '</span><span>' + sc.max + '</span></div><div class="theme-zero"><i></i><span>No crimes recorded</span></div><p class="hint">Darker shade = more crimes in that barangay.' + (D.isAll(i) || sc.max < 1 ? '' : ' Every year uses the same scale, so years can be compared.') + '</p>';
    }
    else if (m === 'grad') { $('legendTitle').textContent = 'Crimes per barangay'; h = ''; }
    else {
      $('legendTitle').textContent = 'Crime types'; const raw = [...D.rawCounts(i).entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
      h = '<div class="lg-list">' + raw.map(e => '<button class="lg-row' + (D.cf && !D.cf.has(e[0]) ? ' off' : '') + '" data-crime="' + esc(e[0]) + '" aria-pressed="' + (!!(D.cf && D.cf.has(e[0]))) + '" title="Show only this crime on the map"><i style="background:' + D.color(e[0]) + '"></i><span>' + esc(e[0]) + '</span><b>' + e[1] + '</b></button>').join('') + '</div>';
    }
    $('legendBody').innerHTML = h;
  }

  function hideDetails() { $('details').hidden = true; document.body.classList.remove('details-open'); }
  function donut(cats, total) {
    const R = 40, C = 2 * Math.PI * R; let off = 0, s = '';
    for (const [c, n] of cats) { const len = n / total * C, gap = cats.length > 1 ? 1.6 : 0; s += '<circle r="' + R + '" cx="55" cy="55" fill="none" stroke="' + D.color(c) + '" stroke-width="16" stroke-dasharray="' + Math.max(0.1, len - gap).toFixed(2) + ' ' + (C - Math.max(0.1, len - gap)).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '"/>'; off += len; }
    return '<svg viewBox="0 0 110 110" class="donut" role="img" aria-label="Crime types"><g transform="rotate(-90 55 55)">' + s + '</g><text x="55" y="52" text-anchor="middle" class="dn">' + total + '</text><text x="55" y="68" text-anchor="middle" class="dl">' + (total === 1 ? 'crime' : 'crimes') + '</text></svg>';
  }
  function renderDetails() {
    const s = MAP.getSel(), box = $('details'); if (!s) { hideDetails(); return; }
    const i = cur(), body = $('detailsBody'); let h = '';
    if (s.type === 'brgy') {
      const f = s.f, rows = brgyRows(i, f.mname), st = D.statsFor(i, f.mname).get(f.key), n = st ? st.total : 0, tot = D.statsFor(i, f.mname) ? rows.reduce((t, r) => t + r.n, 0) : 0;
      const rank = n ? rows.findIndex(r => r.k === f.key) + 1 : 0, share = tot ? Math.round(n / tot * 100) : 0;
      h = '<div class="dhead"><div><small>Barangay in ' + esc(f.mname) + '</small><h3>' + esc(f.name) + '</h3></div><button class="iconbtn sm" id="dClose" aria-label="Close details"><svg class="ic"><use href="#i-x"/></svg></button></div>';
      h += '<div class="dnum"><b data-n="' + n + '">' + n + '</b><span>' + (n === 1 ? 'crime' : 'crimes') + ' recorded, ' + esc(D.scope(i)) + (D.cf ? ', ' + esc(D.cfLabel) + ' only' : '') + '</span></div>';
      if (n) {
        let ex = '#' + rank + ' of ' + rows.length + ' barangays with crimes in ' + f.mname + ', ' + share + '% of its crimes';
        if (!D.isAll(i) && i > 0) { const pv = D.stats(i - 1).get(f.key) || D.statsFor(i - 1, f.mname).get(f.key), p = pv ? pv.total : 0, d = n - p; ex += ', ' + (d === 0 ? 'same as ' : Math.abs(d) + (d > 0 ? ' more than ' : ' fewer than ')) + D.YEARS[i - 1]; }
        h += '<p class="dsub">' + ex + '</p>';
        const cats = [...st.cats.entries()].sort((a, b) => b[1] - a[1]);
        h += '<div class="dgrid">' + donut(cats, n) + '<div class="dleg">' + cats.map(([c, k]) => '<div><i style="background:' + D.color(c) + '"></i><span>' + esc(c) + '</span><b>' + k + '</b></div>').join('') + '</div></div>';
        h += '<p class="stages">' + ['A', 'F', 'C', 'U'].filter(q => st.stages[q]).map(q => D.STAGE_NAMES[q] + ' ' + st.stages[q]).join(', ') + '</p>';
        const hr = Array(24).fill(0); let hn = 0; for (const r of D.recs(i)) if (r.k === f.key && r.h >= 0) { hr[r.h]++; hn++; }
        if (hn >= 3) { const mx = Math.max(...hr), pk = hr.map((v, q) => [q, v]).filter(x => x[1] === mx).map(x => x[0]); h += '<p class="dpeak">Most often ' + D.hourRange(pk[0]) + (pk.length > 1 ? ' (and ' + (pk.length - 1) + ' more hour' + (pk.length > 2 ? 's' : '') + ' tied)' : '') + '</p>'; }
      } else h += '<p class="dsub">No crimes were recorded in this barangay for this period.</p>';
      const per = D.YEARS.map((y, q) => { const v = D.statsFor(q, f.mname).get(f.key); return { y, n: v ? v.total : 0, q }; }), mxy = Math.max(1, ...per.map(p => p.n));
      h += '<div class="yrs" role="group" aria-label="Crimes per year">' + per.map(p => '<button data-yi="' + p.q + '" class="' + (p.q === i ? 'on' : '') + '" aria-label="' + p.y + ': ' + plural(p.n, 'crime', 'crimes') + '"><b>' + p.n + '</b><i style="height:' + Math.max(3, Math.round(p.n / mxy * 44)) + 'px"></i><span>' + p.y + '</span></button>').join('') + '</div>';
      h += '<div class="dact"><button class="btn" id="dZoom"><svg class="ic"><use href="#i-pin"/></svg>Zoom to barangay</button></div>';
    } else if (s.type === 'muni') {
      const m = s.m, st = m.stats || {}, nf = n => Math.round(n).toLocaleString('en-US');
      const agg = (q, name) => { const o = { total: 0, cats: new Map(), stages: { A: 0, F: 0, C: 0, U: 0 } }; for (const v of D.statsFor(q, name).values()) { o.total += v.total; for (const [c, k] of v.cats) o.cats.set(c, (o.cats.get(c) || 0) + k); for (const g in v.stages) o.stages[g] = (o.stages[g] || 0) + v.stages[g]; } return o; };
      const mine = agg(i, m.name), n = mine.total, rows = brgyRows(i, m.name), ranks = MAP.S.nbr.map(o => ({ name: o.name, n: D.total(i, o.name) })).sort((x, y) => y.n - x.n || x.name.localeCompare(y.name)), allTot = ranks.reduce((t, r) => t + r.n, 0);
      h = '<div class="dhead"><div><small>Municipality in Cagayan</small><h3>' + esc(m.name) + '</h3></div><button class="iconbtn sm" id="dClose" aria-label="Close details"><svg class="ic"><use href="#i-x"/></svg></button></div>';
      h += '<div class="dnum"><b data-n="' + n + '">' + n + '</b><span>' + (n === 1 ? 'crime' : 'crimes') + ' recorded in the whole municipality, ' + esc(D.scope(i)) + (D.cf ? ', ' + esc(D.cfLabel) + ' only' : '') + '</span></div>';
      if (n) {
        let ex = '#' + (ranks.findIndex(r => r.name === m.name) + 1) + ' of ' + ranks.length + ' municipalities, ' + (allTot ? Math.round(n / allTot * 100) : 0) + '% of all crimes, ' + rows.length + ' of ' + (m.nBrgy || rows.length) + ' barangays have crimes';
        if (!D.isAll(i) && i > 0) { const p = D.total(i - 1, m.name), d = n - p; ex += ', ' + (d === 0 ? 'same as ' : Math.abs(d) + (d > 0 ? ' more than ' : ' fewer than ')) + D.YEARS[i - 1]; }
        h += '<p class="dsub">' + ex + '</p>';
        const cats = [...mine.cats.entries()].sort((a, b) => b[1] - a[1]);
        h += '<div class="dgrid">' + donut(cats, n) + '<div class="dleg">' + cats.slice(0, 8).map(([c, k]) => '<div><i style="background:' + D.color(c) + '"></i><span>' + esc(c) + '</span><b>' + k + '</b></div>').join('') + (cats.length > 6 ? '<div><i style="background:#9aa4b5"></i><span>' + (cats.length - 6) + ' more types</span><b>' + cats.slice(6).reduce((t, c) => t + c[1], 0) + '</b></div>' : '') + '</div></div>';
        h += '<p class="stages">' + ['A', 'F', 'C', 'U'].filter(q => mine.stages[q]).map(q => D.STAGE_NAMES[q] + ' ' + mine.stages[q]).join(', ') + '</p>';
        const hr = Array(24).fill(0); let hn = 0; for (const r of D.recs(i)) if (r.mu === D.norm(m.name) && r.h >= 0) { hr[r.h]++; hn++; }
        if (hn >= 3) { const mx = Math.max(...hr), pk = hr.map((v, q) => [q, v]).filter(x => x[1] === mx).map(x => x[0]); h += '<p class="dpeak">Most often ' + D.hourRange(pk[0]) + (pk.length > 1 ? ' (and ' + (pk.length - 1) + ' more hour' + (pk.length > 2 ? 's' : '') + ' tied)' : '') + '</p>'; }
        h += '<p class="dsub">Most in ' + rows.slice(0, 3).map(r => esc(r.name) + ' (' + r.n + ')').join(', ') + '. Zoom in and tap a barangay for its own numbers.</p>';
      } else h += '<p class="dsub">No crimes were recorded in this municipality for this period.</p>';
      const per = D.YEARS.map((y, q) => ({ y, n: D.total(q, m.name), q })), mxy = Math.max(1, ...per.map(p => p.n));
      h += '<div class="yrs" role="group" aria-label="Crimes per year">' + per.map(p => '<button data-yi="' + p.q + '" class="' + (p.q === i ? 'on' : '') + '" aria-label="' + p.y + ': ' + plural(p.n, 'crime', 'crimes') + '"><b>' + p.n + '</b><i style="height:' + Math.max(3, Math.round(p.n / mxy * 44)) + 'px"></i><span>' + p.y + '</span></button>').join('') + '</div>';
      h += '<p class="dsub">About ' + nf(st.areaLand || 0) + ' km² of land. Measured from the barangay boundary file.</p>';
      const PL = { school: ['school', 'schools'], store: ['business', 'businesses'], emergency: ['police or emergency post', 'police or emergency posts'], gov: ['government office', 'government offices'], health: ['health facility', 'health facilities'], relig: ['place of worship', 'places of worship'], transit: ['transport stop or bridge', 'transport stops and bridges'], other: ['other landmark', 'other landmarks'] };
      const lm = Object.entries(m.poiN || {}).sort((a, b) => b[1] - a[1]).map(([c, k]) => k + ' ' + (PL[c] || ['landmark', 'landmarks'])[k === 1 ? 0 : 1]).slice(0, 4).join(', ');
      h += '<div class="mrows">' +
        '<div><span>Barangays</span><b>' + (m.nBrgy || 0) + '</b></div>' +
        '<div><span>Buildings mapped</span><b>' + nf(st.buildings || 0) + '</b></div>' +
        '<div><span>Roads mapped</span><b>' + nf(st.roadKm || 0) + ' km</b></div>' +
        '<div><span>Named landmarks</span><b>' + nf(m.poiTotal || 0) + '</b></div></div>';
      if (lm) h += '<p class="dsub">' + esc(lm.charAt(0).toUpperCase() + lm.slice(1)) + (Object.keys(m.poiN || {}).length > 4 ? ' and more' : '') + '.</p>';
      h += '<div class="dact"><button class="btn" id="dZoom"><svg class="ic"><use href="#i-pin"/></svg>Zoom to municipality</button></div>';
    } else {
      const p = s.p, pr = p.props; const addr = [pr['addr:street'], pr['addr:city']].filter(Boolean).join(', ');
      h = '<div class="dhead"><div><small>' + (CAT_ICON[p.cat] || 'Landmark') + '</small><h3>' + esc(p.name) + '</h3></div><button class="iconbtn sm" id="dClose" aria-label="Close details"><svg class="ic"><use href="#i-x"/></svg></button></div>';
      h += (addr ? '<p class="dsub">' + esc(addr) + '</p>' : '') + (pr.operator ? '<p class="dsub">Operated by ' + esc(pr.operator) + '</p>' : '');
      const lon = (p.x * 360 - 180).toFixed(5), lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * p.y))) * 180 / Math.PI).toFixed(5);
      h += '<p class="dsub">' + lat + ', ' + lon + '</p><p class="hint">Landmark from OpenStreetMap. Crimes are counted per barangay, not per place.</p><div class="dact"><button class="btn" id="dZoom"><svg class="ic"><use href="#i-pin"/></svg>Zoom to landmark</button></div>';
    }
    body.innerHTML = h; if (ABG.fx) ABG.fx.count(body); box.hidden = false; document.body.classList.add('details-open');
    $('dClose').onclick = () => MAP.select(null);
    $('dZoom').onclick = () => { if (s.type === 'brgy') MAP.fit(s.f.bb, 14, 600); else if (s.type === 'muni') MAP.fit(s.m.bb, 14, 600); else MAP.flyTo(s.p.x, s.p.y, 16, 600); };
    $$('.yrs button', body).forEach(b => b.addEventListener('click', () => { stopPlay(); setYear(+b.dataset.yi); }));
  }
  ABG.on('select', (s, opt) => {
    if (s) { try { SFX.pick(); } catch (e) { } renderDetails(); if (!(opt && opt.fly)) { const mz = isNarrow() ? 13 : 14; if (s.type === 'brgy') setTimeout(() => MAP.fit(s.f.bb, mz, 500), 30); else if (s.type === 'muni') setTimeout(() => MAP.fit(s.m.bb, mz, 500), 30); } }
    else { hideDetails(); const si = $('searchIn'); if (si && si.value) si.value = ''; }
    $('tip').hidden = true;
  });

  ABG.on('hover', o => {
    const t = $('tip'); if (!o || !o.h) { t.hidden = true; return; }
    const i = cur(); let txt;
    if (o.h.type === 'brgy') { const v = D.statsFor(i, o.h.f.mname).get(o.h.f.key), n = v ? v.total : 0; txt = '<b>' + esc(o.h.f.name) + '</b><span>' + esc(o.h.f.mname) + ', ' + plural(n, 'crime', 'crimes') + ', ' + esc(D.scope(i)) + '</span>'; }
    else if (o.h.type === 'muni') txt = '<b>' + esc(o.h.m.name) + '</b><span>Municipality</span>';
    else txt = '<b>' + esc(o.h.p.name) + '</b><span>' + (CAT_ICON[o.h.p.cat] || 'Landmark') + '</span>';
    t.innerHTML = txt; t.hidden = false;
    const x = Math.min(o.x + 16, $('stage').clientWidth - t.offsetWidth - 8), y = Math.min(o.y + 18, $('stage').clientHeight - t.offsetHeight - 8); t.style.transform = 'translate(' + Math.max(8, x) + 'px,' + Math.max(8, y) + 'px)';
  });

  const SI = $('searchIn'), SR = $('searchRes'); let sIdx = -1, sItems = [];
  function runSearch() {
    const q = SI.value.trim().toLowerCase(); if (!q) { SR.hidden = true; return; }
    const i = cur(), out = [];
    for (const f of MAP.S.brgy) if (f.name.toLowerCase().includes(q)) { const v = D.statsFor(i, f.mname).get(f.key); out.push({ kind: 'brgy', f, label: f.name, type: 'Barangay in ' + f.mname, meta: plural(v ? v.total : 0, 'crime', 'crimes') }); }
    for (const m of MAP.S.nbr) if (m.name.toLowerCase().includes(q)) out.push({ kind: 'muni', m, label: m.name, type: 'Municipality', meta: '' });
    for (const p of MAP.S.poi) if (p.name.toLowerCase().includes(q)) out.push({ kind: 'poi', p, label: p.name, type: (CAT_ICON[p.cat] || 'Landmark') + (p.mu ? ', ' + p.mu.name : ''), meta: '' });
    out.sort((a, b) => (a.label.toLowerCase().startsWith(q) ? 0 : 1) - (b.label.toLowerCase().startsWith(q) ? 0 : 1) || (a.kind === 'muni' ? 0 : a.kind === 'brgy' ? 1 : 2) - (b.kind === 'muni' ? 0 : b.kind === 'brgy' ? 1 : 2));
    sItems = out.slice(0, 8); sIdx = sItems.length ? 0 : -1;
    SR.innerHTML = sItems.length ? sItems.map((r, k) => '<li role="option" data-k="' + k + '" aria-selected="' + (k === 0) + '"><span class="t">' + esc(r.label) + '</span><span class="m">' + esc(r.type) + (r.meta ? ', ' + r.meta : '') + '</span></li>').join('') : '<li class="none">No match. Try a municipality such as Pamplona or a barangay such as Libertad.</li>';
    SR.hidden = false;
  }
  function chooseSearch(k) { const r = sItems[k]; if (!r) return; if (ABG.view && ABG.view.get() === 'data') ABG.view.set('map'); SR.hidden = true; SI.value = r.label; SI.blur(); MAP.select(r.kind === 'brgy' ? { type: 'brgy', f: r.f } : r.kind === 'muni' ? { type: 'muni', m: r.m } : { type: 'poi', p: r.p }, { fly: true }); }
  SI.addEventListener('input', runSearch); SI.addEventListener('focus', () => { if (SI.value) runSearch(); });
  SI.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!sItems.length) return; sIdx = (sIdx + (e.key === 'ArrowDown' ? 1 : sItems.length - 1)) % sItems.length; $$('li', SR).forEach((li, k) => li.setAttribute('aria-selected', String(k === sIdx))); }
    else if (e.key === 'Enter') { e.preventDefault(); chooseSearch(Math.max(0, sIdx)); } else if (e.key === 'Escape') { SR.hidden = true; SI.blur(); }
  });
  SR.addEventListener('mousedown', e => e.preventDefault()); SR.addEventListener('click', e => { const li = e.target.closest('li[data-k]'); if (li) chooseSearch(+li.dataset.k); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#searchWrap')) SR.hidden = true; });

  function refresh() {
    markYears(); renderLegend(); if (MAP.getSel()) renderDetails();
  }
  ABG.on('symbols', o => {
    const n = $('symNote'), on = o.hidden > 0 && (MAP.M.mode === 'pie' || MAP.M.mode === 'grad');
    n.hidden = !on; if (on) n.textContent = 'Showing ' + o.shown + ' of ' + (o.shown + o.hidden) + ' barangays in view. Zoom in to see the rest.';
  });
  ABG.on('mode', () => { if (!(MAP.M.mode === 'pie' || MAP.M.mode === 'grad')) $('symNote').hidden = true; setTimeout(reinset, 0); });
  ABG.on('time', refresh); ABG.on('heat', () => { }); ABG.on('resize', markYears);
  window.addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input,select,textarea')) return; if (e.key === 'ArrowLeft' && e.altKey) setYear(cur() - 1); else if (e.key === 'ArrowRight' && e.altKey) setYear(cur() + 1); });

  { const ay = $('aboutYears'), an = $('aboutN'); if (ay && D.YEARS.length) ay.textContent = D.YEARS.length > 1 ? D.YEARS[0] + ' to ' + D.YEARS[D.YEARS.length - 1] : String(D.YEARS[0]); if (an) an.textContent = D.R.length.toLocaleString('en-US'); }
  buildYears(); MAP.setMode('none'); refresh(); markYears();
  document.fonts && document.fonts.ready && document.fonts.ready.then(markYears); setTimeout(markYears, 300);
  if (isNarrow()) { $('legendBody').hidden = true; $('cf').hidden = true; $('legendHead').setAttribute('aria-expanded', 'false'); }
})();
