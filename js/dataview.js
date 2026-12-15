/* DATA view: the second half of the app. Everything here reads the crime records (ABG.data.R) and never touches the map,
   except to jump to a barangay. Charts are small SVG / canvas components that tween between datasets (transform and
   attribute changes only) so filter changes glide instead of redrawing from zero. */
(function () {
  'use strict';
  const ABG = window.ABG, D = ABG && ABG.data, MAP = ABG && ABG.map, FX = ABG && ABG.fx;
  if (!ABG || !D || !MAP || !FX || !D.YEARS.length) return;
  const $ = id => document.getElementById(id), $$ = (s, r) => [...(r || document).querySelectorAll(s)], esc = ABG.esc;
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const nf = v => Math.round(v).toLocaleString('en-US');
  const plural = (n, a, b) => nf(n) + ' ' + (n === 1 ? a : b);
  const lerp = FX.lerp, argmax = a => { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i; return b; };
  const sum = a => a.reduce((t, v) => t + v, 0);

  /* ---------- constants ---------- */
  const YEARS = D.YEARS, NY = YEARS.length, Y0 = YEARS[0], Y1 = YEARS[NY - 1];
  const TOWNS = ['Abulug', 'Ballesteros', 'Claveria', 'Pamplona', 'Sanchez Mira', 'Santa Praxedes'];
  const TKEY = TOWNS.map(D.norm), TIDX = new Map(TKEY.map((k, i) => [k, i]));
  const TCOL = ['#1B5FD1', '#D96A25', '#0F9482', '#8A5CD6', '#D9467A', '#A87F12'];
  const YC = ['#86A0CC', '#5A86D2', '#2D62C2', '#0B2E73'], ycol = i => YC[Math.round(i * (YC.length - 1) / Math.max(1, NY - 1))];
  const YDASH = ['2 5', '8 5', '14 5', 'none'], ydash = i => YDASH[Math.round(i * (YDASH.length - 1) / Math.max(1, NY - 1))];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DAYSF = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = D.MON, MONF = D.MONTH_FULL;
  const STAGES = [['C', 'Consummated', '#1B5FD1'], ['A', 'Attempted', '#D96A25'], ['F', 'Frustrated', '#8A5CD6'], ['U', 'Stage not stated', '#9AA8C0']];
  const PARTS = [['Overnight', '12 to 6 AM', 0, 5], ['Morning', '6 AM to 12 PM', 6, 11], ['Afternoon', '12 to 6 PM', 12, 17], ['Evening', '6 PM to 12 AM', 18, 23]];
  const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const RAMP = ['#EAF0FA', '#BFD3F2', '#82AAE8', '#3F77D6', '#123A8F'].map(hex);
  const rampAt = t => { t = Math.max(0, Math.min(1, t)) * (RAMP.length - 1); const i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i; return RAMP[i].map((c, k) => Math.round(lerp(c, RAMP[i + 1][k], f))); };
  const LVL = ['#ECF1F8', '#C3D6F3', '#8DB1EA', '#4B7FD9', '#163F96'].map(hex), lvlOf = v => v <= 0 ? 0 : v === 1 ? 1 : v === 2 ? 2 : v <= 4 ? 3 : 4;
  const hourFmt = h => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
  const hourSpan = h => { const a = h % 12 || 12, b = (h + 1) % 12 || 12, pa = h < 12 ? 'AM' : 'PM', pb = (h + 1) % 24 < 12 ? 'AM' : 'PM'; return pa === pb ? a + ' to ' + b + ' ' + pa : a + ' ' + pa + ' to ' + b + ' ' + pb; };
  const niceTop = max => { if (max <= 4) return 4; for (const s of [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500]) if (s * 4 >= max) return s * 4; return Math.ceil(max / 400) * 400; };
  const pctChange = (a, b) => b ? Math.round((a - b) / b * 100) : null;

  /* ---------- state + filtered aggregates ---------- */
  const S = { tab: 'overview', lens: 'year', year: null, town: '', crime: '', hidden: new Set(), more: { brgy: 10, crimes: 12 } };
  const memo = new Map(); let sigTick = 0;
  const ok = (r, sp) => (!sp.includes('y') || S.year == null || r.y === S.year) && (!sp.includes('t') || !S.town || r.mu === D.norm(S.town)) && (!sp.includes('c') || !S.crime || r.c === S.crime);
  function mkAgg(list) {
    const A = { n: list.length, yr: Array(NY).fill(0), mon: Array(NY * 12).fill(0), ym: Array.from({ length: NY }, () => Array(12).fill(0)), tw: Array(6).fill(0), twy: Array.from({ length: 6 }, () => Array(NY).fill(0)), twm: Array.from({ length: 6 }, () => Array(12).fill(0)), dow: Array(7).fill(0), hr: Array(24).fill(0), cats: new Map(), stage: { A: 0, F: 0, C: 0, U: 0 }, brgy: new Map(), days: Array.from({ length: NY }, () => new Map()), undated: 0 };
    for (const r of list) {
      const yi = r.y - Y0, ti = TIDX.has(r.mu) ? TIDX.get(r.mu) : -1;
      A.yr[yi]++; if (ti >= 0) { A.tw[ti]++; A.twy[ti][yi]++; }
      if (r.mo >= 0) { A.mon[yi * 12 + r.mo]++; A.ym[yi][r.mo]++; if (ti >= 0) A.twm[ti][r.mo]++; A.dow[r.w]++; const doy = Math.round((Date.UTC(r.y, r.mo, r.d) - Date.UTC(r.y, 0, 1)) / 864e5); A.days[yi].set(doy, (A.days[yi].get(doy) || 0) + 1); } else A.undated++;
      if (r.h >= 0) A.hr[r.h]++;
      let c = A.cats.get(r.c); if (!c) A.cats.set(r.c, c = { n: 0, yr: Array(NY).fill(0), tw: Array(6).fill(0) }); c.n++; c.yr[yi]++; if (ti >= 0) c.tw[ti]++;
      A.stage[r.s]++;
      if (!/:$/.test(r.k)) { let b = A.brgy.get(r.k); if (!b) A.brgy.set(r.k, b = { n: 0, yr: Array(NY).fill(0), ti }); b.n++; b.yr[yi]++; }
    }
    return A;
  }
  const G = sp => { const k = sp + '|' + S.year + '|' + S.town + '|' + S.crime; if (!memo.has(k)) memo.set(k, mkAgg(D.R.filter(r => ok(r, sp)))); return memo.get(k); };
  const recsOn = (y, mo, d) => D.R.filter(r => r.y === y && r.mo === mo && (d == null || r.d === d) && ok(r, 'tc'));
  const topCrimes = (list, k) => { const m = new Map(); for (const r of list) m.set(r.c, (m.get(r.c) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, k || 3); };

  /* ---------- shared tooltip ---------- */
  const TIP = $('dvTip'), DVIEW = $('dataView');
  function showTip(html, x, y) {
    TIP.innerHTML = html; TIP.hidden = false;
    const hr = DVIEW.getBoundingClientRect(), tw = TIP.offsetWidth, th = TIP.offsetHeight;
    let tx = x + 14, ty = y - th - 14; if (tx + tw > hr.right - 8) tx = x - tw - 14; if (tx < hr.left + 8) tx = hr.left + 8; if (ty < hr.top + 8) ty = y + 20;
    TIP.style.transform = 'translate(' + Math.round(tx - hr.left) + 'px,' + Math.round(ty - hr.top) + 'px)';
  }
  const hideTip = () => { TIP.hidden = true; };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.dv-chart,.cal-wrap')) hideTip(); });
  const tipHtml = (title, big, lines) => '<b class="tt">' + title + '</b><span class="tv">' + big + '</span>' + (lines || []).map(l => '<span class="tl">' + l + '</span>').join('');

  /* ---------- shared pointer plumbing for charts ---------- */
  function bindPlot(el, o) { // o: {indexAt(x,y), hover(i,ev), leave(), pick(i), key(e)}
    let down = null;
    const pos = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointermove', e => { const [x, y] = pos(e); o.hover(o.indexAt(x, y), e); });
    el.addEventListener('pointerdown', e => { const [x, y] = pos(e); down = { x: e.clientX, y: e.clientY }; o.hover(o.indexAt(x, y), e); });
    el.addEventListener('pointerup', e => { if (down && Math.abs(e.clientX - down.x) < 8 && Math.abs(e.clientY - down.y) < 8 && o.pick) { const [x, y] = pos(e); const i = o.indexAt(x, y); if (i >= 0) o.pick(i); } down = null; });
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') o.leave(); });
    el.addEventListener('pointercancel', () => { down = null; });
  }

  /* ---------- Columns: vertical (optionally stacked) columns ---------- */
  function Columns(host, o) {
    o = Object.assign({ h: 220, padL: 34, padR: 6, padT: 16, padB: 26, stacked: false, every: 1, values: false, bands: null, maxBar: 54, tip: null, pick: null }, o);
    host.classList.add('dv-chart');
    const svg = svgEl('svg', { class: 'dv-svg', role: 'img', tabindex: 0 }, host);
    const gB = svgEl('g', null, svg), gG = svgEl('g', { class: 'grid' }, svg), gC = svgEl('g', null, svg), gL = svgEl('g', { class: 'xl' }, svg), gV = svgEl('g', { class: 'vals' }, svg), hit = svgEl('rect', { fill: 'transparent' }, svg);
    let W = 0, n = 0, m = 0, last = null, dirty = false, shown = null, topNow = 4, hover = -1, built = false;
    const colG = [], rects = [], vTxt = [], xTxt = [], gLines = [], gTxt = [], bandR = [], bandT = [], owner = {};
    function measure() { const w = Math.round(host.clientWidth); if (w < 40) return false; if (w !== W) { W = w; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + o.h); svg.setAttribute('width', W); svg.setAttribute('height', o.h); hit.setAttribute('x', o.padL); hit.setAttribute('y', 0); hit.setAttribute('width', Math.max(1, W - o.padL - o.padR)); hit.setAttribute('height', o.h); return true; } return true; }
    function build() {
      [gB, gG, gC, gL, gV].forEach(g => { while (g.firstChild) g.removeChild(g.firstChild); }); colG.length = rects.length = vTxt.length = xTxt.length = gLines.length = gTxt.length = bandR.length = bandT.length = 0;
      for (let k = 0; k < 5; k++) { gLines.push(svgEl('line', {}, gG)); gTxt.push(svgEl('text', { 'text-anchor': 'end', 'dominant-baseline': 'middle' }, gG)); }
      if (o.bands) for (const b of o.bands) { bandR.push(svgEl('rect', { class: 'band' }, gB)); bandT.push(svgEl('text', { class: 'bandt', 'text-anchor': 'middle' }, gB)); }
      for (let i = 0; i < n; i++) { const g = svgEl('g', { class: 'col' }, gC); colG.push(g); rects.push(Array.from({ length: m }, () => svgEl('rect', { rx: o.stacked ? 0 : 3 }, g))); vTxt.push(o.values ? svgEl('text', { 'text-anchor': 'middle' }, gV) : null); xTxt.push(svgEl('text', { 'text-anchor': 'middle' }, gL)); }
      built = true;
    }
    function place() {
      const pw = W - o.padL - o.padR, ph = o.h - o.padT - o.padB, bw = pw / n;
      for (let k = 0; k < 5; k++) { const y = Math.round(o.padT + ph * (1 - k / 4)) + .5; gLines[k].setAttribute('x1', o.padL); gLines[k].setAttribute('x2', W - o.padR); gLines[k].setAttribute('y1', y); gLines[k].setAttribute('y2', y); gTxt[k].setAttribute('x', o.padL - 7); gTxt[k].setAttribute('y', y); }
      const every = Math.max(o.every, Math.ceil(26 / bw));
      for (let i = 0; i < n; i++) { const t = xTxt[i]; t.setAttribute('x', o.padL + bw * (i + .5)); t.setAttribute('y', o.h - 8); t.textContent = i % every === 0 && last ? last.labels[i] : ''; }
      if (o.bands) o.bands.forEach((b, k) => { const x0 = o.padL + bw * b.from, x1 = o.padL + bw * (b.to + 1); bandR[k].setAttribute('x', x0); bandR[k].setAttribute('width', x1 - x0); bandR[k].setAttribute('y', o.padT - 16); bandR[k].setAttribute('height', ph + 16); bandR[k].setAttribute('class', 'band' + (k % 2 ? ' alt' : '')); bandT[k].setAttribute('x', (x0 + x1) / 2); bandT[k].setAttribute('y', o.padT - 7); bandT[k].textContent = bw * (b.to - b.from + 1) > 70 ? b.label : ''; });
    }
    function paint() {
      if (!W || !shown) return;
      const pw = W - o.padL - o.padR, ph = o.h - o.padT - o.padB, bw = pw / n, barW = Math.max(2, Math.min(bw * .68, o.maxBar)), Y = v => o.padT + ph - v / topNow * ph;
      for (let k = 0; k < 5; k++) gTxt[k].textContent = nf(topNow * k / 4);
      for (let i = 0; i < n; i++) {
        const x = o.padL + bw * i + (bw - barW) / 2; let acc = 0;
        for (let s = 0; s < m; s++) { const v = shown[s][i], y1 = Y(acc + v), y0 = Y(acc), r = rects[i][s]; r.setAttribute('x', x.toFixed(2)); r.setAttribute('width', barW.toFixed(2)); r.setAttribute('y', y1.toFixed(2)); r.setAttribute('height', Math.max(0, y0 - y1).toFixed(2)); acc += v; }
        if (vTxt[i]) { vTxt[i].setAttribute('x', (x + barW / 2).toFixed(2)); vTxt[i].setAttribute('y', (Y(acc) - 5).toFixed(2)); vTxt[i].textContent = acc >= .5 ? nf(acc) : ''; }
      }
    }
    function setHover(i, ev, fromKey) {
      if (i === hover && !fromKey) return; if (hover >= 0 && colG[hover]) colG[hover].classList.remove('on'); hover = i;
      svg.classList.toggle('hv', i >= 0); if (i < 0 || !last) { hideTip(); return; }
      colG[i].classList.add('on'); if (!o.tip) return;
      let x, y; if (ev && ev.clientX != null && !fromKey) { x = ev.clientX; y = ev.clientY; } else { const r = rects[i][m - 1].getBoundingClientRect(); x = r.left + r.width / 2; y = r.top; }
      showTip(o.tip(i, last), x, y);
    }
    function set(d, opt) {
      last = d; opt = opt || {}; if (!measure()) { dirty = true; return; }
      const nn = d.labels.length, mm = d.series.length;
      if (!built || nn !== n || mm !== m) { n = nn; m = mm; build(); shown = d.series.map(() => Array(n).fill(0)); topNow = 4; hover = -1; opt.animate = true; }
      place();
      const tot = d.labels.map((_, i) => sum(d.series.map(s => s.values[i]))), topTo = niceTop(Math.max(1, ...tot)), from = shown.map(a => a.slice()), topFrom = topNow, pk = (m === 1 && d.peak !== false && sum(tot) > 0) ? argmax(tot) : -1;
      d.series.forEach((s, k) => { for (let i = 0; i < n; i++) { const r = rects[i][k]; r.setAttribute('fill', s.color); r.classList.toggle('fade', !!s.fade); } });
      for (let i = 0; i < n; i++) { colG[i].classList.toggle('peak', i === pk); colG[i].classList.toggle('dim', !!(d.dim && d.dim[i])); colG[i].classList.toggle('pick', !!o.pick); }
      svg.setAttribute('aria-label', d.aria || '');
      FX.run(owner, opt.animate === false ? 0 : 720, e => { shown = from.map((a, s) => a.map((v, i) => lerp(v, d.series[s].values[i], e))); topNow = lerp(topFrom, topTo, e); paint(); });
    }
    bindPlot(hit, { indexAt: x => { const j = Math.floor(x / ((W - o.padL - o.padR) / n)); return j >= 0 && j < n ? j : -1; }, hover: (i, e) => setHover(i, e), leave: () => setHover(-1), pick: i => o.pick && o.pick(i) });
    svg.addEventListener('keydown', e => {
      if (!n) return; let i = hover;
      if (e.key === 'ArrowRight') i = Math.min(n - 1, i + 1); else if (e.key === 'ArrowLeft') i = Math.max(0, i < 0 ? 0 : i - 1); else if (e.key === 'Enter' && i >= 0 && o.pick) { o.pick(i); e.preventDefault(); return; } else if (e.key === 'Escape') { setHover(-1); return; } else return;
      e.preventDefault(); setHover(i, null, true);
    });
    svg.addEventListener('blur', () => setHover(-1));
    new ResizeObserver(() => { const w = Math.round(host.clientWidth); if (w < 40) return; if (dirty && last) { dirty = false; set(last); } else if (w !== W && last) { measure(); place(); paint(); } }).observe(host);
    return { set, el: svg };
  }

  /* ---------- Trend: line / area chart with year bands, hover guide, peak marker ---------- */
  let gradId = 0;
  function Trend(host, o) {
    o = Object.assign({ h: 250, padL: 34, padR: 14, padT: 20, padB: 34, tip: null, endLabels: false }, o);
    host.classList.add('dv-chart');
    const svg = svgEl('svg', { class: 'dv-svg', role: 'img', tabindex: 0 }, host), gid = 'tg' + (++gradId);
    const defs = svgEl('defs', null, svg), lg = svgEl('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs); svgEl('stop', { offset: '0%', 'stop-color': '#1B5FD1', 'stop-opacity': .26 }, lg); svgEl('stop', { offset: '100%', 'stop-color': '#1B5FD1', 'stop-opacity': 0 }, lg);
    const gB = svgEl('g', null, svg), gG = svgEl('g', { class: 'grid' }, svg), area = svgEl('path', { class: 'area', fill: 'url(#' + gid + ')' }, svg), gS = svgEl('g', null, svg), gE = svgEl('g', { class: 'endl' }, svg), gM = svgEl('g', null, svg), gX = svgEl('g', { class: 'xl' }, svg), gH = svgEl('g', { class: 'hov' }, svg), hit = svgEl('rect', { fill: 'transparent' }, svg);
    const guide = svgEl('line', { class: 'guide' }, gH), mark = svgEl('circle', { class: 'peakdot', r: 5.5 }, gM), markT = svgEl('text', { class: 'peakt', 'text-anchor': 'middle' }, gM);
    let W = 0, n = 0, last = null, dirty = false, shown = null, topNow = 4, hover = -1, paths = [], dots = [], endT = [], gLines = [], gTxt = [], xTxt = [], bandR = [], bandT = [], built = false; const owner = {};
    function measure() { const w = Math.round(host.clientWidth); if (w < 40) return false; if (w !== W) { W = w; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + o.h); svg.setAttribute('width', W); svg.setAttribute('height', o.h); hit.setAttribute('x', o.padL - 8); hit.setAttribute('y', 0); hit.setAttribute('width', Math.max(1, W - o.padL - o.padR + 16)); hit.setAttribute('height', o.h); } return true; }
    const X = i => o.padL + (n > 1 ? i * (W - o.padL - o.padR) / (n - 1) : (W - o.padL - o.padR) / 2);
    function build(d) {
      [gB, gG, gS, gE, gX, gH].forEach(g => { while (g.firstChild) g.removeChild(g.firstChild); }); gH.appendChild(guide); gLines = []; gTxt = []; paths = []; dots = []; endT = []; xTxt = []; bandR = []; bandT = [];
      for (let k = 0; k < 5; k++) { gLines.push(svgEl('line', {}, gG)); gTxt.push(svgEl('text', { 'text-anchor': 'end', 'dominant-baseline': 'middle' }, gG)); }
      (d.bands || []).forEach(() => { bandR.push(svgEl('rect', { class: 'band' }, gB)); bandT.push(svgEl('text', { class: 'bandt', 'text-anchor': 'middle' }, gX)); });
      d.series.forEach((s, k) => { const p = svgEl('path', { class: 'dv-line', pathLength: 1, fill: 'none', stroke: s.color, 'stroke-width': s.w || 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, gS); if (s.dash && s.dash !== 'none') p.style.setProperty('stroke-dasharray', s.dash); paths.push(p); dots.push(svgEl('circle', { class: 'hdot', r: 4.5, stroke: s.color }, gH)); if (o.endLabels) endT.push(svgEl('text', { 'dominant-baseline': 'middle', fill: s.color }, gE)); });
      for (let i = 0; i < n; i++) xTxt.push(svgEl('text', { 'text-anchor': 'middle' }, gX));
      built = true;
    }
    function layoutStatic(d) {
      const pw = W - o.padL - o.padR, ph = o.h - o.padT - o.padB, step = n > 1 ? pw / (n - 1) : pw;
      for (let k = 0; k < 5; k++) { const y = Math.round(o.padT + ph * (1 - k / 4)) + .5; gLines[k].setAttribute('x1', o.padL); gLines[k].setAttribute('x2', W - o.padR); gLines[k].setAttribute('y1', y); gLines[k].setAttribute('y2', y); gTxt[k].setAttribute('x', o.padL - 7); gTxt[k].setAttribute('y', y); }
      (d.bands || []).forEach((b, k) => { const x0 = Math.max(o.padL, X(b.from) - step / 2), x1 = Math.min(W - o.padR, X(b.to) + step / 2); bandR[k].setAttribute('x', x0); bandR[k].setAttribute('width', Math.max(0, x1 - x0)); bandR[k].setAttribute('y', o.padT - 6); bandR[k].setAttribute('height', ph + 6); bandR[k].setAttribute('class', 'band' + (b.active ? ' act' : b.alt ? ' alt' : '')); bandT[k].setAttribute('x', (x0 + x1) / 2); bandT[k].setAttribute('y', o.h - 6); bandT[k].textContent = x1 - x0 > 38 ? b.label : ''; bandT[k].setAttribute('class', 'bandt' + (b.active ? ' act' : '')); });
      const showM = step >= 12 || d.alwaysLabels; for (let i = 0; i < n; i++) { const t = xTxt[i]; t.setAttribute('x', X(i)); t.setAttribute('y', o.h - (d.bands ? 22 : 8)); t.textContent = showM ? (d.xl[i] || '') : ''; }
    }
    function paint() {
      if (!W || !shown || !last) return; const d = last, ph = o.h - o.padT - o.padB, Y = v => o.padT + ph - v / topNow * ph, base = o.padT + ph;
      for (let k = 0; k < 5; k++) gTxt[k].textContent = nf(topNow * k / 4);
      d.series.forEach((s, k) => { let p = ''; for (let i = 0; i < n; i++) p += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(shown[k][i]).toFixed(1); paths[k].setAttribute('d', p); paths[k].style.opacity = s.hidden ? 0 : s.fade ? .32 : 1; if (d.area && k === 0) area.setAttribute('d', p + 'L' + X(n - 1).toFixed(1) + ' ' + base + 'L' + X(0).toFixed(1) + ' ' + base + 'Z'); });
      area.style.opacity = d.area ? 1 : 0;
      if (o.endLabels) { const ys = d.series.map((s, k) => ({ k, y: Y(shown[k][n - 1]) })).filter(a => !d.series[a.k].hidden).sort((a, b) => a.y - b.y); for (let j = 1; j < ys.length; j++) if (ys[j].y - ys[j - 1].y < 13) ys[j].y = ys[j - 1].y + 13; d.series.forEach((s, k) => { endT[k].textContent = s.hidden ? '' : s.name; }); for (const a of ys) { endT[a.k].setAttribute('x', W - o.padR + 7); endT[a.k].setAttribute('y', a.y.toFixed(1)); } }
      if (d.mark && d.series.length) { const s = d.series[0], pi = argmax(s.values); mark.setAttribute('cx', X(pi).toFixed(1)); mark.setAttribute('cy', Y(shown[0][pi]).toFixed(1)); const tx = Math.max(o.padL + 36, Math.min(W - o.padR - 36, X(pi))); markT.setAttribute('x', tx.toFixed(1)); markT.setAttribute('y', (Y(shown[0][pi]) - 11).toFixed(1)); markT.textContent = d.xl2 ? d.xl2(pi) + ': ' + nf(s.values[pi]) : nf(s.values[pi]); gM.style.opacity = s.values[pi] > 0 ? 1 : 0; } else gM.style.opacity = 0;
      if (hover >= 0) moveHover();
    }
    function moveHover() {
      const d = last, ph = o.h - o.padT - o.padB, Y = v => o.padT + ph - v / topNow * ph, x = X(hover);
      guide.setAttribute('x1', x); guide.setAttribute('x2', x); guide.setAttribute('y1', o.padT - 4); guide.setAttribute('y2', o.padT + ph);
      d.series.forEach((s, k) => { dots[k].setAttribute('cx', x); dots[k].setAttribute('cy', Y(shown[k][hover]).toFixed(1)); dots[k].style.opacity = s.hidden ? 0 : 1; });
    }
    function setHover(i, ev, fromKey) {
      if (i === hover && !fromKey) return; hover = i; gH.style.opacity = i >= 0 ? 1 : 0; if (i < 0 || !last) { hideTip(); return; }
      moveHover(); if (!o.tip) return;
      let x, y; if (ev && ev.clientX != null && !fromKey) { x = ev.clientX; y = ev.clientY; } else { const r = svg.getBoundingClientRect(); x = r.left + X(i); y = r.top + o.padT + 20; }
      showTip(o.tip(i, last), x, y);
    }
    function set(d, opt) {
      opt = opt || {}; last = d; if (!measure()) { dirty = true; return; }
      const nn = d.series[0].values.length, same = built && nn === n && shown && shown.length === d.series.length;
      if (!same) { n = nn; build(d); shown = d.series.map(s => s.values.slice()); topNow = niceTop(Math.max(1, ...d.series.filter(x => !x.hidden).map(x => Math.max(...x.values)))); hover = -1; opt.draw = true; }
      layoutStatic(d);
      const vis = d.series.filter(s => !s.hidden), topTo = niceTop(Math.max(1, ...vis.map(s => Math.max(...s.values)))), from = shown.map(a => a.slice()), topFrom = topNow;
      svg.setAttribute('aria-label', d.aria || ''); gH.style.opacity = 0; hover = -1;
      FX.run(owner, opt.animate === false ? 0 : 760, e => { shown = from.map((a, s) => a.map((v, i) => lerp(v, d.series[s].values[i], e))); topNow = lerp(topFrom, topTo, e); paint(); });
    }
    bindPlot(hit, { indexAt: x => { if (!n) return -1; const pw = W - o.padL - o.padR, i = Math.round((x - 8) / (pw / Math.max(1, n - 1))); return i >= 0 && i < n ? i : -1; }, hover: (i, e) => setHover(i, e), leave: () => setHover(-1) });
    svg.addEventListener('keydown', e => { if (!n) return; let i = hover; if (e.key === 'ArrowRight') i = Math.min(n - 1, i + 1); else if (e.key === 'ArrowLeft') i = Math.max(0, i < 0 ? 0 : i - 1); else if (e.key === 'Escape') { setHover(-1); return; } else return; e.preventDefault(); setHover(i, null, true); });
    svg.addEventListener('blur', () => setHover(-1));
    new ResizeObserver(() => { const w = Math.round(host.clientWidth); if (w < 40) return; if (dirty && last) { dirty = false; set(last); } else if (w !== W && last) { measure(); layoutStatic(last); paint(); } }).observe(host);
    return { set };
  }

  /* ---------- Calendar: one square per day, drawn on a canvas ---------- */
  function Calendar(host, o) {
    const wrap = document.createElement('div'); wrap.className = 'cal-wrap'; host.appendChild(wrap);
    const cv = document.createElement('canvas'); cv.tabIndex = 0; cv.className = 'cal-cv'; wrap.appendChild(cv); const ctx = cv.getContext('2d');
    let data = null, W = 0, H = 0, cell = 12, gap = 2, G0 = 40, TP = 20, RH = 0, K = 1, sel = null, hov = null, dpr = 1, t = 1, fromC = null, toC = null; const owner = {};
    const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
    const geo = () => { K = window.NCG_K ? window.NCG_K() : 1; G0 = 40 * K; TP = 20 * K; gap = 2 * K; const hw = Math.max(280, host.clientWidth); cell = Math.max(11 * K, Math.min(17 * K, Math.floor((hw - G0 - 6) / 53) - gap)); RH = TP + 7 * (cell + gap) + 12 * K; W = Math.max(hw, G0 + 53 * (cell + gap) + 4); H = RH * (data ? data.rows.length : 1); };
    function size() { geo(); dpr = Math.min(window.devicePixelRatio || 1, 2.5); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
    const colOf = (row, doy) => Math.floor((doy + row.w0) / 7), rowOf = (row, doy) => (doy + row.w0) % 7;
    function cellXY(ri, doy) { const row = data.rows[ri]; return [G0 + colOf(row, doy) * (cell + gap), ri * RH + TP + rowOf(row, doy) * (cell + gap)]; }
    function colors(rows) { return rows.map(r => { const a = new Uint8Array(r.n * 3); for (let d = 0; d < r.n; d++) { const c = LVL[lvlOf(r.vals[d])]; a[d * 3] = c[0]; a[d * 3 + 1] = c[1]; a[d * 3 + 2] = c[2]; } return a; }); }
    function draw(sweep) {
      if (!data) return; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const dim = css('--tx-dim'), tx = css('--tx');
      data.rows.forEach((row, ri) => {
        const y0 = ri * RH; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = tx; ctx.font = '650 ' + 13 * K + 'px Bitter,Georgia,serif'; ctx.fillText(String(row.y), 0, y0 + 13 * K);
        ctx.fillStyle = dim; ctx.font = '500 ' + 11 * K + 'px "Fira Sans",system-ui,sans-serif';
        for (let m = 0; m < 12; m++) { const doy = Math.round((Date.UTC(row.y, m, 1) - Date.UTC(row.y, 0, 1)) / 864e5), x = G0 + colOf(row, doy) * (cell + gap); if (cell >= 9) ctx.fillText(MON[m], x, y0 + 13 * K); }
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; [1, 3, 5].forEach(k => ctx.fillText(DAYS[k][0] + DAYS[k][1], G0 - 6 * K, y0 + TP + k * (cell + gap) + cell / 2));
        for (let d = 0; d < row.n; d++) {
          const col = colOf(row, d), x = G0 + col * (cell + gap), y = y0 + TP + rowOf(row, d) * (cell + gap);
          const k = sweep < 1 ? Math.max(0, Math.min(1, sweep * 1.7 - col / 53 * 0.7)) : 1; if (k <= 0) continue;
          const a = fromC && fromC[ri] ? fromC[ri] : null, b = toC[ri];
          const r = a ? lerp(a[d * 3], b[d * 3], t) : b[d * 3], g = a ? lerp(a[d * 3 + 1], b[d * 3 + 1], t) : b[d * 3 + 1], bl = a ? lerp(a[d * 3 + 2], b[d * 3 + 2], t) : b[d * 3 + 2];
          ctx.fillStyle = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (bl | 0) + ')'; const s = cell * (.55 + .45 * k); ctx.globalAlpha = k; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x + (cell - s) / 2, y + (cell - s) / 2, s, s, 2.5); else ctx.rect(x, y, cell, cell); ctx.fill();
        }
        ctx.globalAlpha = 1;
      });
      for (const c of [sel, hov]) if (c) { const [x, y] = cellXY(c.ri, c.doy); ctx.lineWidth = 2; ctx.strokeStyle = c === sel ? tx : '#E5A400'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - 1.5, y - 1.5, cell + 3, cell + 3, 3.5); else ctx.rect(x - 1, y - 1, cell + 2, cell + 2); ctx.stroke(); }
    }
    function set(d, opt) { // d: {rows:[{y, w0, n, vals}], max}
      opt = opt || {}; const sameShape = data && data.rows.length === d.rows.length && data.rows.every((r, i) => r.y === d.rows[i].y);
      fromC = sameShape && toC ? toC : null; data = d; toC = colors(d.rows); size();
      if (sel && !(data.rows[sel.ri] && data.rows[sel.ri].y === sel.y)) sel = null;
      cv.setAttribute('aria-label', d.aria || 'Calendar of crimes per day'); cv.setAttribute('role', 'img');
      if (!sameShape || opt.sweep) { t = 1; FX.run(owner, FX.reduce() ? 0 : 1300, e => { draw(e); }, { ease: FX.easeInOut }); }
      else { t = 0; FX.run(owner, 520, e => { t = e; draw(1); }); }
    }
    function at(x, y) { if (!data) return null; const ri = Math.floor(y / RH); if (ri < 0 || ri >= data.rows.length) return null; const row = data.rows[ri], col = Math.floor((x - G0) / (cell + gap)), rr = Math.floor((y - ri * RH - TP) / (cell + gap)); if (col < 0 || rr < 0 || rr > 6) return null; const doy = col * 7 + rr - row.w0; if (doy < 0 || doy >= row.n) return null; return { ri, y: row.y, doy }; }
    const info = c => { const row = data.rows[c.ri], dt = new Date(Date.UTC(row.y, 0, 1 + c.doy)); return { y: row.y, mo: dt.getUTCMonth(), d: dt.getUTCDate(), w: dt.getUTCDay(), n: row.vals[c.doy] }; };
    const same = (a, b) => a && b && a.ri === b.ri && a.doy === b.doy;
    cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(), c = at(e.clientX - r.left, e.clientY - r.top); if (same(c, hov)) { if (c) showDayTip(c, e); return; } hov = c; if (t >= 1 || FX.reduce()) draw(1); if (c) showDayTip(c, e); else hideTip(); cv.style.cursor = c ? 'pointer' : 'default'; });
    cv.addEventListener('pointerleave', () => { hov = null; hideTip(); draw(1); });
    cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(), c = at(e.clientX - r.left, e.clientY - r.top); if (c) select(c); });
    function showDayTip(c, e) { const i = info(c); showTip(tipHtml(DAYSF[i.w] + ', ' + MONF[i.mo] + ' ' + i.d + ', ' + i.y, plural(i.n, 'crime', 'crimes')), e.clientX, e.clientY); }
    function select(c) { sel = c; draw(1); if (o.onSelect) o.onSelect(info(c)); }
    cv.addEventListener('keydown', e => {
      const mv = { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (mv == null || !data) return; e.preventDefault();
      let c = sel || { ri: 0, doy: 0 }, doy = c.doy + (sel ? mv : 0), row = data.rows[c.ri]; if (doy < 0 || doy >= row.n) return; select({ ri: c.ri, y: row.y, doy });
    });
    new ResizeObserver(() => { if (!data || !host.clientWidth) return; const w0 = W, h0 = H; geo(); if (w0 !== W || h0 !== H) { size(); draw(1); } }).observe(host);
    return { set, select: (ri, doy) => select({ ri, y: data.rows[ri].y, doy }), cellInfo: info };
  }

  /* ---------- small HTML builders (bars, tables, mini columns) ---------- */
  const miniCols = (vals, max, color) => '<span class="mc" aria-hidden="true">' + vals.map((v, i) => '<i style="height:' + Math.max(v ? 14 : 4, Math.round(v / Math.max(1, max) * 100)) + '%;background:' + (typeof color === 'function' ? color(i) : color) + '"></i>').join('') + '</span>';
  function rowHtml(r) {
    const fill = r.segs ? '<i class="stk" style="width:' + r.pct.toFixed(1) + '%">' + r.segs.map(s => '<u style="flex-grow:' + s.v + ';background:' + s.c + (s.fade ? ';opacity:.3' : '') + '"></u>').join('') + '</i>' : '<i style="width:' + r.pct.toFixed(1) + '%;background:' + r.color + '"></i>';
    return '<' + (r.tag || 'button') + ' type="button" class="dv-row' + (r.on ? ' on' : '') + (r.dim ? ' dim' : '') + '" data-k="' + esc(r.key) + '"' + (r.tag === 'div' ? '' : ' aria-pressed="' + !!r.on + '"') + '>' +
      (r.rank != null ? '<span class="rk num">' + r.rank + '</span>' : '') + (r.dot ? '<i class="dot" style="background:' + r.dot + '"></i>' : '') +
      '<span class="nm">' + esc(r.label) + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</span>' + (r.mini || '') + '<span class="bar">' + fill + '</span><b class="num">' + nf(r.n) + '</b>' + (r.share != null ? '<span class="sh num">' + r.share + '%</span>' : '') + (r.extra || '') + '</' + (r.tag || 'button') + '>';
  }
  function heatHtml(o) { // {cols, rows:[{label, sub, vals, hl}], total:true, caption, hlCol}
    const all = o.rows.flatMap(r => r.vals), max = Math.max(1, ...all), cell = v => { const t = v / max, c = v ? rampAt(.08 + Math.pow(t, .75) * .92) : [245, 248, 252]; return '<td class="c' + (v ? '' : ' z') + '" style="background:rgb(' + c.join(',') + ');color:' + (v && t > .5 ? '#fff' : 'var(--tx)') + '">' + nf(v) + '</td>'; };
    const cs = o.cols.map((c, i) => sum(o.rows.map(r => r.vals[i]))), grand = o.grand != null ? o.grand : sum(cs);
    return '<div class="ht-wrap"><table class="ht"><caption class="sr-only">' + esc(o.caption || '') + '</caption><thead><tr><th scope="col"></th>' + o.cols.map((c, i) => '<th scope="col"' + (o.hlCol === i ? ' class="hl"' : '') + '>' + esc(c) + '</th>').join('') + (o.total === false ? '' : '<th scope="col" class="tot">Total</th>') + '</tr></thead><tbody>' +
      o.rows.map(r => '<tr' + (r.hl ? ' class="hl"' : '') + '><th scope="row">' + esc(r.label) + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</th>' + r.vals.map(cell).join('') + (o.total === false ? '' : '<td class="tot num">' + nf(r.total != null ? r.total : sum(r.vals)) + '</td>') + '</tr>').join('') +
      (o.total === false || o.rows.length < 2 ? '' : '<tr class="tr-tot"><th scope="row">' + esc(o.totalLabel || 'All') + '</th>' + cs.map(v => '<td class="tot num">' + nf(v) + '</td>').join('') + '<td class="tot num">' + nf(grand) + '</td></tr>') + '</tbody></table></div>';
  }
  const deltaHtml = (cur, prev, label) => { if (prev == null) return ''; const d = cur - prev, p = pctChange(cur, prev); return '<span class="delta ' + (d > 0 ? 'up' : d < 0 ? 'down' : '') + '">' + (d === 0 ? 'Same as ' + label : nf(Math.abs(d)) + (d > 0 ? ' more than ' : ' fewer than ') + label + (p != null ? ' (' + Math.abs(p) + '%)' : '')) + '</span>'; };
  const legendHtml = items => '<div class="dv-legend">' + items.map(i => '<button type="button" class="lg' + (i.on ? ' on' : '') + (i.off ? ' off' : '') + '" data-k="' + esc(i.key) + '" aria-pressed="' + !!i.on + '">' + (i.line ? '<svg viewBox="0 0 26 8" width="26" height="8" aria-hidden="true"><line x1="1" y1="4" x2="25" y2="4" stroke="' + i.color + '" stroke-width="2.6" stroke-linecap="round"' + (i.dash && i.dash !== 'none' ? ' stroke-dasharray="' + i.dash + '"' : '') + '/></svg>' : '<i style="background:' + i.color + '"></i>') + esc(i.label) + '</button>').join('') + '</div>';
  /* ====================================================================== tabs */
  const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const sec = (h, p, inner, o) => { o = o || {}; return '<section class="dv-sec' + (o.cls ? ' ' + o.cls : '') + '"><header class="dv-sh"><div><h3>' + h + '</h3>' + (p ? '<p>' + p + '</p>' : '') + '</div>' + (o.act || '') + '</header>' + inner + '</section>'; };
  const T = {};
  const toggleTown = k => setFilter({ town: S.town === k ? '' : k });
  const toggleCrime = k => setFilter({ crime: S.crime === k ? '' : k });
  const toggleYear = y => setFilter({ year: S.year === y ? null : y });
  const monthIdxLabel = i => MON[i % 12] + ' ' + (Y0 + Math.floor(i / 12));
  const delta1 = (a, b) => { const d = a - b; return '<span class="delta ' + (d > 0 ? 'up' : d < 0 ? 'down' : '') + '">' + (d > 0 ? '+' : d < 0 ? '\u2212' : '') + nf(Math.abs(d)) + '</span>'; };
  const scopeLine = () => (S.town || 'All six towns') + (S.year ? ', ' + S.year : ', ' + Y0 + ' to ' + Y1) + (S.crime ? ', ' + S.crime + ' only' : '');
  const dowChart = (host, d) => host.set({ labels: DAYS, series: [{ name: 'Crimes', color: '#1B5FD1', values: d.dow }], aria: 'Crimes by day of the week. ' + (sum(d.dow) ? DAYSF[argmax(d.dow)] + ' has the most, with ' + d.dow[argmax(d.dow)] + '.' : 'None recorded.') });
  const dowTip = (i, d) => { const t = sum(d.series[0].values), v = d.series[0].values[i]; return tipHtml(DAYSF[i], plural(v, 'crime', 'crimes'), [t ? Math.round(v / t * 100) + '% of the week' : '']); };
  const hrLabels = Array.from({ length: 24 }, (_, h) => (h % 12 || 12) + (h < 12 ? 'a' : 'p'));
  const hrBands = [{ from: 0, to: 5, label: 'Overnight' }, { from: 6, to: 11, label: 'Morning' }, { from: 12, to: 17, label: 'Afternoon' }, { from: 18, to: 23, label: 'Evening' }];
  const hrChart = (host, d) => host.set({ labels: hrLabels, series: [{ name: 'Crimes', color: '#1B5FD1', values: d.hr }], aria: 'Crimes by hour of the day. ' + (sum(d.hr) ? 'Most often ' + hourSpan(argmax(d.hr)) + '.' : 'None recorded.') });
  const hrTip = (i, d) => { const t = sum(d.series[0].values), v = d.series[0].values[i]; return tipHtml(hourSpan(i), plural(v, 'crime', 'crimes'), [t ? Math.round(v / t * 100) + '% of crimes with a time' : '']); };
  const stackTip = (title, vals, names, cols) => { const t = sum(vals); return tipHtml(title, plural(t, 'crime', 'crimes'), vals.map((v, i) => ({ v, i })).filter(a => a.v).sort((a, b) => b.v - a.v).map(a => '<i class="tdot" style="background:' + cols[a.i] + '"></i>' + esc(names[a.i]) + ' <b>' + nf(a.v) + '</b>')); };

  /* ---- Overview ---- */
  T.overview = (function () {
    const root = el('<div class="dv-tab">' +
      '<section class="dv-sec dv-hero"><h2 class="dv-headline" data-r="h"></h2><div class="dv-kpis" data-r="k"></div></section>' +
      sec('Month by month', '<span data-r="ts"></span>', '<div data-r="trend"></div>') +
      '<div class="dv-grid">' + sec('By town', 'Tap a town to filter every chart.', '<div class="dv-rows" data-r="towns"></div>') +
      sec('Most recorded crimes', 'Tap a crime to filter every chart.', '<div class="dv-rows" data-r="crimes"></div><button type="button" class="dv-link" data-r="allc"></button>') + '</div>' +
      '<div class="dv-grid">' + sec('Day of the week', '<span data-r="ds"></span>', '<div data-r="dow"></div>') + sec('Time of day', '<span data-r="hs"></span>', '<div data-r="hr"></div>') + '</div></div>');
    const q = r => root.querySelector('[data-r="' + r + '"]');
    const trend = Trend(q('trend'), { tip: (i, d) => { const yi = Math.floor(i / 12), mo = i % 12, tc = topCrimes(recsOn(Y0 + yi, mo), 1); return tipHtml(MONF[mo] + ' ' + (Y0 + yi), plural(d.series[0].values[i], 'crime', 'crimes'), [tc.length ? 'Most: ' + esc(tc[0][0]) : 'None recorded']); } });
    const dow = Columns(q('dow'), { h: 200, values: true, tip: dowTip }), hr = Columns(q('hr'), { h: 214, padT: 30, every: 3, bands: hrBands, tip: hrTip });
    const towns = FX.list(q('towns')), crimes = FX.list(q('crimes'));
    root.addEventListener('click', e => { const r = e.target.closest('.dv-row[data-k]'); if (!r) return; if (q('towns').contains(r)) toggleTown(r.dataset.k); else if (q('crimes').contains(r)) toggleCrime(r.dataset.k); else return; });
    q('allc').addEventListener('click', () => setTab('crimes'));
    function update() {
      const cur = G('ytc'), base = G('tc'), n = cur.n, yi = S.year == null ? -1 : S.year - Y0;
      let s1 = '<span data-n="' + n + '">0</span> ' + (S.crime ? (n === 1 ? 'case' : 'cases') + ' of ' + esc(S.crime) + (n === 1 ? ' was' : ' were') : (n === 1 ? 'crime was' : 'crimes were')) + ' recorded in ' + esc(S.town || 'the six towns') + ' ' + (S.year ? 'in ' + S.year : 'from ' + Y0 + ' to ' + Y1) + '.', s2 = '';
      if (n) { if (S.year == null && NY > 1) { const k = argmax(cur.yr), prev = k > 0 ? cur.yr[k - 1] : null, p = prev ? pctChange(cur.yr[k], prev) : null; s2 = ' ' + YEARS[k] + ' was the busiest year with ' + nf(cur.yr[k]) + (p != null ? ', ' + Math.abs(p) + '% ' + (p >= 0 ? 'more' : 'fewer') + ' than ' + YEARS[k - 1] : '') + '.'; } else { const mi = argmax(cur.mon); if (cur.mon[mi] > 1) s2 = ' ' + MONF[mi % 12] + ' was the busiest month, with ' + nf(cur.mon[mi]) + '.'; } }
      q('h').innerHTML = s1 + s2;
      const mi = argmax(cur.mon), wi = argmax(cur.dow), hi = argmax(cur.hr);
      const sub1 = S.year == null ? (NY > 1 ? '<span class="ks">' + nf(n / NY) + ' a year on average</span>' : '') : (yi > 0 ? deltaHtml(n, base.yr[yi - 1], YEARS[yi - 1]) : '<span class="ks">First year in the records</span>');
      const kpi = (l, v, s) => '<div class="dv-kpi"><span class="kl">' + l + '</span><b class="kv">' + v + '</b>' + s + '</div>';
      FX.morph(q('k'), kpi('Crimes recorded', '<span data-n="' + n + '">0</span>', sub1) + (n ? kpi('Busiest month', monthIdxLabel(mi), '<span class="ks"><span data-n="' + cur.mon[mi] + '">0</span> crimes</span>') + kpi('Busiest day of the week', DAYSF[wi] + 's', '<span class="ks"><span data-n="' + cur.dow[wi] + '">0</span> crimes</span>') + kpi('Busiest hour', hourSpan(hi), '<span class="ks"><span data-n="' + cur.hr[hi] + '">0</span> crimes</span>') : ''));
      FX.count(q('k')); FX.count(q('h'));
      const bm = argmax(base.mon);
      q('ts').textContent = base.mon[bm] ? 'Each point is one month. The gold dot is the busiest: ' + monthIdxLabel(bm) + ' (' + base.mon[bm] + ').' : 'No crimes match these filters.';
      trend.set({ series: [{ name: 'Crimes', color: '#1B5FD1', values: base.mon }], bands: YEARS.map((y, k) => ({ from: k * 12, to: k * 12 + 11, label: String(y), active: S.year === y, alt: k % 2 === 1 })), xl: base.mon.map((_, i) => MON[i % 12][0]), xl2: monthIdxLabel, area: true, mark: true, aria: 'Crimes per month from ' + Y0 + ' to ' + Y1 + '. ' + (base.mon[bm] ? 'The busiest month was ' + monthIdxLabel(bm) + ' with ' + base.mon[bm] + '.' : '') });
      const wt = G('yc'), wtot = sum(wt.tw), tmax = Math.max(1, ...wt.tw);
      towns(TOWNS.map((t, i) => ({ t, i, n: wt.tw[i] })).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t)).map(x => ({ key: x.t, html: rowHtml({ key: x.t, label: x.t, n: x.n, pct: x.n / tmax * 100, color: TCOL[x.i], share: wtot ? Math.round(x.n / wtot * 100) : 0, on: S.town === x.t, dim: !!S.town && S.town !== x.t }) })));
      const ct = G('yt'), cl = [...ct.cats].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])), top = cl.slice(0, 6); if (S.crime && !top.some(c => c[0] === S.crime) && ct.cats.has(S.crime)) top.push([S.crime, ct.cats.get(S.crime)]);
      const cmax = Math.max(1, ...top.map(c => c[1].n)), ctot = sum(cl.map(c => c[1].n));
      crimes(top.map(([c, v]) => ({ key: c, html: rowHtml({ key: c, label: c, n: v.n, pct: v.n / cmax * 100, color: D.color(c), dot: D.color(c), share: ctot ? Math.round(v.n / ctot * 100) : 0, on: S.crime === c, dim: !!S.crime && S.crime !== c }) })));
      q('allc').textContent = cl.length > top.length ? 'See all ' + cl.length + ' crime types' : ''; q('allc').hidden = cl.length <= top.length;
      q('ds').textContent = n ? DAYSF[wi] + 's have the most.' : ''; q('hs').textContent = n ? 'Most often ' + hourSpan(hi) + '.' : '';
      dowChart(dow, cur); hrChart(hr, cur);
    }
    return { root, update };
  })();

  /* ---- Time ---- */
  T.time = (function () {
    const lensBtn = (k, l) => '<button type="button" role="radio" data-l="' + k + '" aria-checked="' + (S.lens === k) + '">' + l + '</button>';
    const root = el('<div class="dv-tab"><div class="dv-lens"><div class="seg" data-r="lens" role="radiogroup" aria-label="Time view"><i class="seg-thumb" aria-hidden="true"></i>' + lensBtn('year', 'By year') + lensBtn('month', 'By month') + lensBtn('day', 'By day') + lensBtn('hour', 'By hour') + '</div></div><div class="dv-lensbody">' +
      '<div class="dv-lp" data-l="year">' + sec('Crimes per year', 'Each column is split by town. Tap a year to filter the page.', '<div data-r="yCol"></div><div data-r="yLeg"></div>') + sec('Change by town', '<span data-r="yS"></span>', '<div class="dv-rows" data-r="yRows"></div>') + '</div>' +
      '<div class="dv-lp" data-l="month">' + sec('Compare the years', 'Each line is one year, January to December. Use the buttons to show or hide a year.', '<div data-r="mLeg"></div><div data-r="mLine"></div>') + sec('Month and year, side by side', 'Darker squares mean more crimes. The number is the count.', '<div data-r="mHeat"></div><p class="dv-note" data-r="mNote"></p>') + '</div>' +
      '<div class="dv-lp" data-l="day">' + sec('Every day', 'Each square is one day. Darker means more crimes. Tap a day to see what was recorded.<span class="swipe"> Swipe sideways to see the whole year.</span>', '<div data-r="dCal"></div><div class="dv-legend key" data-r="dKey"></div><div class="dv-read" data-r="dRead" aria-live="polite"></div>') + '<div class="dv-grid">' + sec('Day of the week', '<span data-r="dwS"></span>', '<div data-r="dDow"></div>') + sec('Busiest days', 'Tap a day to see it on the calendar.', '<div class="dv-rows" data-r="dTop"></div>') + '</div></div>' +
      '<div class="dv-lp" data-l="hour">' + sec('Time of day', 'The hour each crime is recorded as having happened. Times are often rounded to the half hour.', '<div data-r="hCol"></div>') + sec('Parts of the day', '<span data-r="hS"></span>', '<div class="sbar" data-r="hStk" aria-hidden="true"></div><div class="dv-rows" data-r="hParts"></div>') + '</div></div></div>');
    const q = r => root.querySelector('[data-r="' + r + '"]'), lps = $$('.dv-lp', root), stale = {};
    FX.thumb(q('lens'), '.seg-thumb', 'button', 'aria-checked');
    const yCol = Columns(q('yCol'), { h: 250, values: true, pick: i => toggleYear(YEARS[i]), tip: (i, d) => stackTip(String(YEARS[i]), d.series.map(s => s.values[i]), TOWNS, TCOL) });
    const yRows = FX.list(q('yRows'));
    const mLine = Trend(q('mLine'), { h: 270, padR: 48, endLabels: true, tip: (i, d) => tipHtml(MONF[i], '', d.series.filter(s => !s.hidden).map(s => '<i class="tdot" style="background:' + s.color + '"></i>' + s.name + ' <b>' + nf(s.values[i]) + '</b>')) });
    const dDow = Columns(q('dDow'), { h: 200, values: true, tip: dowTip }), hCol = Columns(q('hCol'), { h: 270, padT: 30, every: 3, bands: hrBands, values: false, tip: hrTip });
    const dTop = FX.list(q('dTop')), hParts = FX.list(q('hParts'));
    const cal = Calendar(q('dCal'), { onSelect: showDay });
    let calRows = [], firstCal = true;
    q('dKey').innerHTML = '<span>Fewer</span>' + ['0', '1', '2', '3 to 4', '5 or more'].map((l, i) => '<i style="background:rgb(' + LVL[i].join(',') + ')"></i><em>' + l + '</em>').join('') + '<span>More</span>';
    function showDay(i) {
      const list = recsOn(i.y, i.mo, i.d), by = new Map(); for (const r of list) { const k = r.c; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
      const lines = [...by].sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([c, rs]) => '<li><i class="dot" style="background:' + D.color(c) + '"></i><span>' + esc(c) + (rs.length > 1 ? ' <b>\u00d7' + rs.length + '</b>' : '') + '<small>' + esc([...new Set(rs.map(r => MAP.brgyName(r.k)))].slice(0, 3).join(', ')) + '</small></span></li>').join('');
      q('dRead').innerHTML = '<b class="rd">' + DAYSF[i.w] + ', ' + MONF[i.mo] + ' ' + i.d + ', ' + i.y + '</b> <span class="rn">' + (list.length ? plural(list.length, 'crime', 'crimes') : 'No crimes recorded') + '</span>' + (lines ? '<ul>' + lines + (by.size > 6 ? '<li class="more">and ' + (by.size - 6) + ' more types</li>' : '') + '</ul>' : '');
    }
    root.addEventListener('click', e => {
      const lb = e.target.closest('[data-l][role=radio]'); if (lb) { setLens(lb.dataset.l); return; }
      const r = e.target.closest('.dv-row[data-k]'), lg = e.target.closest('.dv-legend .lg[data-k]');
      if (lg) { const host = lg.closest('[data-r]').dataset.r; if (host === 'yLeg') toggleTown(lg.dataset.k); else if (host === 'mLeg') { const y = +lg.dataset.k; S.hidden.has(y) ? S.hidden.delete(y) : S.hidden.add(y); stale.month = true; render('month', false); } return; }
      if (r && q('yRows').contains(r)) toggleTown(r.dataset.k); else if (r && q('dTop').contains(r)) { const [yi, doy] = r.dataset.k.split(':').map(Number), ri = calRows.findIndex(c => c.y === YEARS[yi]); if (ri >= 0) { cal.select(ri, doy); q('dRead').scrollIntoView({ block: 'nearest', behavior: FX.reduce() ? 'auto' : 'smooth' }); } }
    });
    q('lens').addEventListener('keydown', e => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const ks = ['year', 'month', 'day', 'hour'], i = ks.indexOf(S.lens), n = ks[(i + (e.key === 'ArrowRight' ? 1 : 3)) % 4]; setLens(n); q('lens').querySelector('[data-l="' + n + '"]').focus(); });
    function setLens(l) {
      S.lens = l; $$('[data-l][role=radio]', q('lens')).forEach(b => b.setAttribute('aria-checked', String(b.dataset.l === l)));
      lps.forEach(p => p.classList.toggle('on', p.dataset.l === l)); hideTip(); render(l, true);
      const on = lps.find(p => p.dataset.l === l); FX.enter(on, { sel: ':scope > .dv-sec, :scope > .dv-grid > .dv-sec', dy: 10 });
    }
    function render(l, force) {
      if (!force && !stale[l]) return; stale[l] = false;
      if (l === 'year') {
        const A = G('c'), yi = S.year == null ? NY - 1 : S.year - Y0;
        yCol.set({ labels: YEARS.map(String), series: TOWNS.map((t, i) => ({ name: t, color: TCOL[i], values: A.twy[i], fade: !!S.town && S.town !== t })), dim: YEARS.map(y => S.year != null && y !== S.year), aria: 'Crimes per year: ' + YEARS.map((y, i) => y + ', ' + A.yr[i]).join('; ') + '.' });
        q('yLeg').innerHTML = legendHtml(TOWNS.map((t, i) => ({ key: t, label: t, color: TCOL[i], on: S.town === t, off: !!S.town && S.town !== t })));
        const mx = Math.max(1, ...TOWNS.map((t, i) => A.twy[i][yi]));
        q('yS').textContent = yi > 0 ? 'Crimes in ' + YEARS[yi] + ', and the change from ' + YEARS[yi - 1] + '.' : 'Crimes in ' + YEARS[yi] + '. It is the first year in the records.';
        yRows(TOWNS.map((t, i) => ({ t, i, n: A.twy[i][yi] })).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t)).map(x => ({ key: x.t, html: rowHtml({ key: x.t, label: x.t, n: x.n, pct: x.n / mx * 100, color: TCOL[x.i], mini: miniCols(A.twy[x.i], Math.max(1, ...A.twy[x.i]), ycol), extra: yi > 0 ? '<span class="dl">' + delta1(x.n, A.twy[x.i][yi - 1]) + '</span>' : '', on: S.town === x.t, dim: !!S.town && S.town !== x.t }) })));
      } else if (l === 'month') {
        const A = G('tc');
        q('mLeg').innerHTML = legendHtml(YEARS.map((y, i) => ({ key: y, label: String(y), color: ycol(i), dash: ydash(i), line: true, on: !S.hidden.has(y), off: S.hidden.has(y) })));
        mLine.set({ series: YEARS.map((y, i) => ({ name: String(y), color: ycol(i), dash: ydash(i), w: i === NY - 1 ? 3 : 2.2, values: A.ym[i], hidden: S.hidden.has(y), fade: S.year != null && y !== S.year })), xl: MON, alwaysLabels: true, aria: 'Crimes per month, one line for each year.' });
        FX.morph(q('mHeat'), heatHtml({ cols: MON, rows: YEARS.map((y, i) => ({ label: String(y), vals: A.ym[i], total: A.yr[i], hl: S.year === y })), grand: A.n, caption: 'Crimes per month and year' }));
        const und = A.undated; q('mNote').textContent = und ? plural(und, 'record has', 'records have') + ' no usable date. ' + (und === 1 ? 'It counts' : 'They count') + ' in the totals but not in any month.' : '';
      } else if (l === 'day') {
        const A = G('ytc'), ys = S.year == null ? YEARS : [S.year];
        calRows = ys.map(y => { const yi = y - Y0, n = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 864e5, vals = new Uint8Array(n); for (const [d, c] of A.days[yi]) vals[d] = c; return { y, w0: new Date(Date.UTC(y, 0, 1)).getUTCDay(), n, vals }; });
        cal.set({ rows: calRows, aria: 'Calendar with one square for each day. ' + plural(A.n, 'crime', 'crimes') + ' recorded.' }, { sweep: firstCal }); firstCal = false;
        let best = null; calRows.forEach((r, ri) => { for (let d = 0; d < r.n; d++) if (r.vals[d] && (!best || r.vals[d] > best.v)) best = { ri, d, v: r.vals[d] }; }); if (best) cal.select(best.ri, best.d); else q('dRead').innerHTML = '<span class="rn">No crimes match these filters.</span>';
        q('dwS').textContent = A.n ? DAYSF[argmax(A.dow)] + 's have the most.' : ''; dowChart(dDow, A);
        const all = []; A.days.forEach((m, yi) => m.forEach((c, d) => all.push([yi, d, c]))); all.sort((a, b) => b[2] - a[2] || a[0] - b[0] || a[1] - b[1]);
        dTop(all.slice(0, 8).map(([yi, d, c]) => { const dt = new Date(Date.UTC(YEARS[yi], 0, 1 + d)), rs = recsOn(YEARS[yi], dt.getUTCMonth(), dt.getUTCDate()), tc = topCrimes(rs, 1)[0], k = yi + ':' + d; return { key: k, html: rowHtml({ key: k, label: DAYS[dt.getUTCDay()] + ', ' + MON[dt.getUTCMonth()] + ' ' + dt.getUTCDate() + ', ' + YEARS[yi], sub: tc ? tc[0] : '', n: c, pct: c / all[0][2] * 100, color: '#1B5FD1' }) }; }));
      } else {
        const A = G('ytc'), tot = sum(A.hr), PC = ['#233E7F', '#E3B84A', '#D96A25', '#8A5CD6'];
        hrChart(hCol, A); const parts = PARTS.map(([nm, rg, a, b]) => ({ nm, rg, n: sum(A.hr.slice(a, b + 1)) }));
        q('hS').textContent = tot ? 'Out of ' + plural(tot, 'crime', 'crimes') + ' with a time.' : '';
        FX.morph(q('hStk'), parts.map((p, i) => '<u style="flex-grow:' + p.n + ';background:' + PC[i] + '"></u>').join(''));
        hParts(parts.map((p, i) => ({ key: p.nm, html: rowHtml({ tag: 'div', key: p.nm, label: p.nm, sub: p.rg, n: p.n, pct: tot ? p.n / tot * 100 : 0, color: PC[i], share: tot ? Math.round(p.n / tot * 100) : 0 }) })));
      }
    }
    function update() { stale.year = stale.month = stale.day = stale.hour = true; lps.forEach(p => p.classList.toggle('on', p.dataset.l === S.lens)); render(S.lens, true); }
    return { root, update, render, setLens };
  })();

  /* ---- Places ---- */
  T.places = (function () {
    const root = el('<div class="dv-tab">' + sec('Towns compared', '<span data-r="tS"></span>', '<div class="dv-rows" data-r="towns"></div><div data-r="leg"></div>') + sec('Town and month', 'Darker squares mean more crimes in that month.', '<div data-r="heat"></div>') +
      sec('Barangays with the most crimes', '<span data-r="bS"></span>', '<div class="dv-rows" data-r="brgy"></div><button type="button" class="dv-link" data-r="more"></button>') + '</div>');
    const q = r => root.querySelector('[data-r="' + r + '"]'), towns = FX.list(q('towns')), brgy = FX.list(q('brgy'));
    root.addEventListener('click', e => {
      const lg = e.target.closest('.lg[data-k]'); if (lg) { toggleYear(+lg.dataset.k); return; }
      const go = e.target.closest('.rowgo'); if (go) { showOnMap(go.dataset.map); return; }
      const r = e.target.closest('.dv-row[data-k]'); if (r && q('towns').contains(r)) toggleTown(r.dataset.k);
    });
    q('more').addEventListener('click', () => { S.more.brgy += 10; update(); });
    function update() {
      const A = G('c'), Y = G('yc'), tot = sum(Y.tw), mx = Math.max(1, ...Y.tw);
      q('tS').textContent = tot ? 'Crimes recorded in each town' + (S.year ? ' in ' + S.year : ', split by year') + '. Tap a town to filter.' : 'No crimes match these filters.';
      towns(TOWNS.map((t, i) => ({ t, i, n: Y.tw[i] })).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t)).map(x => ({ key: x.t, html: rowHtml({ key: x.t, label: x.t, n: x.n, pct: x.n / mx * 100, segs: S.year == null ? YEARS.map((y, k) => ({ v: A.twy[x.i][k], c: ycol(k) })) : [{ v: x.n, c: ycol(S.year - Y0) }], share: tot ? Math.round(x.n / tot * 100) : 0, on: S.town === x.t, dim: !!S.town && S.town !== x.t }) })));
      q('leg').innerHTML = legendHtml(YEARS.map((y, k) => ({ key: y, label: String(y), color: ycol(k), on: S.year === y, off: S.year != null && S.year !== y })));
      FX.morph(q('heat'), heatHtml({ cols: MON, rows: TOWNS.map((t, i) => ({ label: t, vals: Y.twm[i], total: Y.tw[i], hl: S.town === t })), grand: Y.n, caption: 'Crimes per town and month' }));
      const cur = G('ytc'), base = G('tc'), ent = [...cur.brgy].sort((a, b) => b[1].n - a[1].n || MAP.brgyName(a[0]).localeCompare(MAP.brgyName(b[0]))), shown = ent.slice(0, S.more.brgy), bmax = Math.max(1, ...ent.map(e => e[1].n));
      q('bS').textContent = ent.length ? (S.town ? 'All barangays of ' + S.town + ' with crimes' : 'Top ' + Math.min(shown.length, ent.length) + ' of ' + ent.length + ' barangays with crimes') + '. The small columns show ' + Y0 + ' to ' + Y1 + '.' : 'No crimes match these filters.';
      brgy(shown.map(([k, b], i) => ({ key: k, html: rowHtml({ tag: 'div', key: k, rank: i + 1, label: MAP.brgyName(k), sub: S.town ? '' : TOWNS[b.ti], n: b.n, pct: b.n / bmax * 100, color: TCOL[b.ti] || '#1B5FD1', mini: miniCols((base.brgy.get(k) || b).yr, Math.max(1, ...(base.brgy.get(k) || b).yr), ycol), extra: '<button type="button" class="rowgo" data-map="' + esc(k) + '" aria-label="Show ' + esc(MAP.brgyName(k)) + ' on the map" title="Show on the map"><svg class="ic"><use href="#i-pin"/></svg></button>' }) })));
      q('more').hidden = ent.length <= shown.length; q('more').textContent = 'Show ' + Math.min(10, ent.length - shown.length) + ' more';
    }
    return { root, update };
  })();

  /* ---- Crime types ---- */
  T.crimes = (function () {
    const root = el('<div class="dv-tab">' + sec('Most recorded crimes', '<span data-r="cS"></span>', '<div class="dv-rows" data-r="list"></div><button type="button" class="dv-link" data-r="more"></button>') +
      sec('How far the crime went', '<span data-r="sS"></span>', '<div class="sbar tall" data-r="stk" aria-hidden="true"></div><div class="dv-legend vert" data-r="stL"></div>') + sec('Top crimes by town', 'Darker squares mean more cases. Counts follow the year filter.', '<div data-r="heat"></div>') + '</div>');
    const q = r => root.querySelector('[data-r="' + r + '"]'), list = FX.list(q('list')); let expanded = false;
    root.addEventListener('click', e => { const r = e.target.closest('.dv-row[data-k]'); if (r) toggleCrime(r.dataset.k); });
    q('more').addEventListener('click', () => { expanded = !expanded; update(); });
    function update() {
      const Y = G('yt'), B = G('t'), cl = [...Y.cats].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])), tot = sum(cl.map(c => c[1].n)), lim = expanded ? cl.length : S.more.crimes, shown = cl.slice(0, lim), mx = Math.max(1, ...cl.map(c => c[1].n));
      q('cS').textContent = tot ? plural(cl.length, 'type', 'types') + ' recorded. Tap one to filter the page. The small columns show ' + Y0 + ' to ' + Y1 + '.' : 'No crimes match these filters.';
      list(shown.map(([c, v], i) => ({ key: c, html: rowHtml({ key: c, rank: i + 1, label: c, dot: D.color(c), n: v.n, pct: v.n / mx * 100, color: D.color(c), mini: miniCols((B.cats.get(c) || v).yr, Math.max(1, ...(B.cats.get(c) || v).yr), ycol), share: tot ? Math.round(v.n / tot * 100) : 0, on: S.crime === c, dim: !!S.crime && S.crime !== c }) })));
      q('more').hidden = cl.length <= S.more.crimes; q('more').textContent = expanded ? 'Show fewer' : 'Show all ' + cl.length + ' types';
      const C = G('ytc'), st = C.stage, st0 = sum(Object.values(st));
      q('sS').textContent = st0 ? 'Stage of the felony as written in the record. Many records do not state it.' : 'No crimes match these filters.';
      FX.morph(q('stk'), STAGES.map(([k, nm, c]) => '<u style="flex-grow:' + st[k] + ';background:' + c + '"></u>').join(''));
      q('stL').innerHTML = STAGES.filter(([k]) => st[k]).map(([k, nm, c]) => '<span><i style="background:' + c + '"></i>' + nm + ' <b class="num">' + nf(st[k]) + '</b> <small>' + Math.round(st[k] / st0 * 100) + '%</small></span>').join('');
      const H = G('y'), hc = [...H.cats].sort((a, b) => b[1].n - a[1].n).slice(0, 8);
      FX.morph(q('heat'), heatHtml({ cols: TOWNS, rows: hc.map(([c, v]) => ({ label: c, vals: v.tw, total: v.n, hl: S.crime === c })), caption: 'Top crimes by town', total: true, totalLabel: 'These ' + hc.length }));
    }
    return { root, update };
  })();

  /* ---- Tables ---- */
  T.tables = (function () {
    const root = el('<div class="dv-tab"><p class="dv-note lead">These tables follow the summary report. The crime type filter applies to them. A highlighted row or column shows the town or year you picked.</p>' +
      sec('Crimes per town, per year', '', '<div data-r="t1"></div>') + sec('Crimes per month, per year', '<span data-r="s8"></span>', '<div data-r="t8"></div>') + sec('Crimes per month, by town', 'All years combined.', '<div data-r="t9"></div>') + '</div>');
    const q = r => root.querySelector('[data-r="' + r + '"]');
    function update() {
      const A = G('c'), B = G('tc'), yh = S.year == null ? -1 : S.year - Y0;
      FX.morph(q('t1'), heatHtml({ cols: YEARS.map(String), hlCol: yh, rows: TOWNS.map((t, i) => ({ label: t, vals: A.twy[i], hl: S.town === t })), caption: 'Crimes per town per year' }));
      const und = YEARS.map((y, i) => B.yr[i] - sum(B.ym[i]));
      q('s8').textContent = sum(und) ? 'The last row counts records with no usable date.' : '';
      FX.morph(q('t8'), heatHtml({ cols: YEARS.map(String), hlCol: yh, rows: MONF.map((m, mo) => ({ label: m, vals: YEARS.map((y, i) => B.ym[i][mo]) })).concat(sum(und) ? [{ label: 'No usable date', vals: und }] : []), caption: 'Crimes per month per year' }));
      const und9 = TOWNS.map((t, i) => sum(A.twy[i]) - sum(A.twm[i]));
      FX.morph(q('t9'), heatHtml({ cols: TOWNS, rows: MONF.map((m, mo) => ({ label: m, vals: TOWNS.map((t, i) => A.twm[i][mo]) })).concat(sum(und9) ? [{ label: 'No usable date', vals: und9 }] : []), caption: 'Crimes per month per town' }));
    }
    return { root, update };
  })();

  /* ====================================================================== controller */
  const body = $('dvBody'), scroller = $('dvScroll'), empty = el('<div class="dv-empty" hidden><b>No crimes match these filters.</b><span>Try another year, town or crime type.</span><button type="button" class="btn">Reset filters</button></div>');
  body.appendChild(empty); empty.querySelector('button').addEventListener('click', resetFilters);
  let current = null, viewIs = 'map';
  const stale = {};
  function renderTab(t, anim) { if (!stale[t] && !anim) return; stale[t] = false; T[t].update(); }
  function updateAll() {
    const n = G('ytc').n; empty.hidden = n > 0; body.classList.toggle('is-empty', n === 0); syncFilters();
    Object.keys(T).forEach(k => { stale[k] = true; }); renderTab(S.tab, true);
  }
  function setFilter(p) { Object.assign(S, p); S.more.brgy = 10; memo.clear(); hideTip(); updateAll(); }
  function resetFilters() { S.hidden.clear(); setFilter({ year: null, town: '', crime: '' }); }
  function setTab(t, opt) {
    opt = opt || {}; S.tab = t; hideTip();
    $$('#dvTabs [role=tab]').forEach(b => { const on = b.dataset.tab === t; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on) body.setAttribute('aria-labelledby', b.id); });
    if (current && current !== T[t].root) current.remove(); current = T[t].root; body.appendChild(current);
    stale[t] = true; renderTab(t, true); scroller.scrollTop = 0;
    if (!opt.silent) FX.enter(current, { sel: ':scope > .dv-sec, :scope > .dv-grid > .dv-sec, :scope > .dv-lens, :scope > .dv-lensbody > .dv-lp.on > .dv-sec, :scope > .dv-lensbody > .dv-lp.on > .dv-grid > .dv-sec, :scope > .dv-note', dy: 10, step: 55 });
    if (viewIs === 'data' && !opt.noHash) writeHash();
  }
  function syncFilters() {
    $$('#dvYear button').forEach(b => b.setAttribute('aria-checked', String((b.dataset.y === '' ? null : +b.dataset.y) === S.year)));
    $('dvTown').value = S.town; $('dvCrime').value = S.crime; $('dvReset').hidden = S.year == null && !S.town && !S.crime;
    $('dvTown').classList.toggle('set', !!S.town); $('dvCrime').classList.toggle('set', !!S.crime);
  }
  function buildFilters() {
    $('dvYear').innerHTML = '<i class="seg-thumb" aria-hidden="true"></i><button type="button" role="radio" data-y="" aria-checked="true">All years</button>' + YEARS.map(y => '<button type="button" role="radio" data-y="' + y + '" aria-checked="false">' + y + '</button>').join('');
    FX.thumb($('dvYear'), '.seg-thumb', 'button', 'aria-checked');
    $('dvYear').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setFilter({ year: b.dataset.y === '' ? null : +b.dataset.y }); });
    $('dvTown').innerHTML = '<option value="">All six towns</option>' + TOWNS.map(t => '<option value="' + esc(t) + '">' + esc(t) + '</option>').join('');
    const cc = new Map(); for (const r of D.R) cc.set(r.c, (cc.get(r.c) || 0) + 1);
    $('dvCrime').innerHTML = '<option value="">All crime types</option>' + [...cc].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c, n]) => '<option value="' + esc(c) + '">' + esc(c) + ' (' + n + ')</option>').join('');
    $('dvTown').addEventListener('change', e => setFilter({ town: e.target.value })); $('dvCrime').addEventListener('change', e => setFilter({ crime: e.target.value })); $('dvReset').addEventListener('click', resetFilters);
    FX.thumb($('dvTabs'), '.dv-ind', 'button', 'aria-selected');
    $('dvTabs').addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b && b.dataset.tab !== S.tab) setTab(b.dataset.tab); });
    $('dvTabs').addEventListener('keydown', e => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const tabs = $$('#dvTabs [role=tab]'), i = tabs.findIndex(b => b.dataset.tab === S.tab), n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); setTab(n.dataset.tab); });
    if (window.ResizeObserver) new ResizeObserver(() => DVIEW.style.setProperty('--dvf-h', $('dvFilters').getBoundingClientRect().height + 'px')).observe($('dvFilters'));
    scroller.addEventListener('scroll', () => DVIEW.classList.toggle('scrolled', scroller.scrollTop > 6), { passive: true });
  }
  function showOnMap(k) { const f = MAP.brgyByKey(k); if (!f) return; setView('map'); setTimeout(() => MAP.select({ type: 'brgy', f }, { fly: true }), 160); }

  /* ---- Map | Data switch, with deep links (#map, #data, #data/places) ---- */
  const TABS = Object.keys(T);
  function writeHash() { const h = viewIs === 'data' ? '#data' + (S.tab !== 'overview' ? '/' + S.tab : '') : '#map'; if (location.hash !== h) { try { history.replaceState(null, '', h); } catch (e) { } } }
  function setView(v, opt) {
    opt = opt || {}; if (v === viewIs) return; viewIs = v; const data = v === 'data', b = document.body;
    b.classList.toggle('view-data', data); b.classList.toggle('view-map', !data); DVIEW.inert = !data; $('stage').inert = data; hideTip();
    $$('#viewSwitch [role=tab]').forEach(t => { const on = t.dataset.view === v; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    document.title = (data ? 'Data - ' : '') + 'Northwestern Cagayan GIS';
    if (data) { if (!current) { setTab(S.tab, { silent: true, noHash: true }); FX.enter(current, { sel: ':scope > .dv-sec, :scope > .dv-grid > .dv-sec, :scope > .dv-lens, :scope > .dv-lensbody > .dv-lp.on > .dv-sec', dy: 14, step: 70, delay: 140 }); } else { Object.keys(stale).forEach(k => { if (stale[k]) renderTab(k, false); }); } }
    if (!opt.fromHash) { try { history.pushState(null, '', data ? '#data' + (S.tab !== 'overview' ? '/' + S.tab : '') : '#map'); } catch (e) { location.hash = data ? '#data' : '#map'; } }
    if (!data) MAP.redraw();
  }
  function fromHash() { const m = /^#(map|data)(?:\/(\w+))?/.exec(location.hash); if (!m) return; if (m[1] === 'data' && m[2] && T[m[2]] && m[2] !== S.tab) { if (viewIs === 'data') setTab(m[2], { noHash: true }); else S.tab = m[2]; } setView(m[1], { fromHash: true }); }
  $$('#viewSwitch [role=tab]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
  $('viewSwitch').addEventListener('keydown', e => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const n = viewIs === 'map' ? 'data' : 'map'; setView(n); $('viewSwitch').querySelector('[data-view="' + n + '"]').focus(); });
  FX.thumb($('viewSwitch'), '.vs-thumb', 'button', 'aria-selected');
  window.addEventListener('hashchange', fromHash); window.addEventListener('popstate', fromHash);
  ABG.view = { get: () => viewIs, set: setView };

  buildFilters(); syncFilters();
  if (/^#data/.test(location.hash)) fromHash();
})();
