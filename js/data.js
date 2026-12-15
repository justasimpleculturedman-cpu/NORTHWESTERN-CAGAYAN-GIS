(function () {
  'use strict';
  const ABG = window.ABG = window.ABG || {};

  const subs = {};
  ABG.on = (ev, fn) => { (subs[ev] = subs[ev] || []).push(fn); };
  ABG.emit = (ev, a, b) => { (subs[ev] || []).forEach(fn => { try { fn(a, b); } catch (e) { console.error(ev, e); } }); };
  ABG.esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const SMALL = new Set(['of', 'and', 'or', 'the', 'to', 'in', 'on', 'at', 'for', 'by', 'a', 'an', 'as', 'with']);
  const titleCase = s => s.toLowerCase().split(' ').map((w, i) => (i > 0 && SMALL.has(w)) ? w : w.replace(/(^|[(\/-])([a-z])/g, (m, a, b) => a + b.toUpperCase())).join(' ');
  const NAME_CACHE = new Map();
  function crimeName(off) {
    const raw = String(off || '');
    if (NAME_CACHE.has(raw)) return NAME_CACHE.get(raw);
    let s = raw.replace(/\s+/g, ' ').trim(), out;
    const U = s.toUpperCase(), dd = U.match(/DANGEROUS DRUGS ACT OF 2002\s*-\s*(.+?)\s*-\s*(RA|R\.A\.)\s*9165/);
    if (!s) out = 'Unspecified offense';
    else if (/ILLEGAL NUMBERS GAMES/.test(U)) out = 'Illegal Numbers Games';
    else if (dd) out = titleCase(dd[1]);
    else if (/ANTI-CARNAPPING/.test(U)) out = 'New Anti-Carnapping Act of 2016 (MV)';
    else {
      s = s.replace(/\s*-\s*(RPC|RA|PD|BP|BATAS)\b.*$/i, '').replace(/\.+$/, '').replace(/^(PENALIZING|THE)\s+/i, '').replace(/HARRASSMENT/i, 'HARASSMENT').trim();
      out = titleCase(s);
    }
    out = out.replace(/Deflamation/, 'Defamation').replace(/Slander\(/, 'Slander (').replace(/Swindling\(\s*/, 'Swindling (').replace(/Possesion/, 'Possession').replace(/Tresspass/, 'Trespass')
      .replace(/^Chainsaw Act/, 'Chain Saw Act').replace(/Damage the Property/, 'Damage to Property').replace(/Anti- Child/, 'Anti-Child').replace(/^Grave Threat$/, 'Grave Threats')
      .replace(/Multiple Physical Injury$/, 'Multiple Physical Injuries').replace(/^Illegal Fishing\/The Philippines Fisheries of Code 1998$/, 'Illegal Fishing / the Philippine Fisheries Code of 1998')
      .replace(/^Estafa$/, 'Swindling (Estafa)').replace(/^Carnapping$/, 'New Anti-Carnapping Act of 2016 (MV)')
      .replace(/^An Act Defining and Penalizing Certain Prohibited Acts Inimical.*$/, 'Prohibited Acts Inimical to the Public Interests and National Security Involving Petroleum and/or Petroleum Products');
    NAME_CACHE.set(raw, out); return out;
  }
  const stageKey = v => { const t = String(v || '').toUpperCase(); if (/ATTEMPT/.test(t)) return 'A'; if (/FRUSTRAT/.test(t)) return 'F'; if (/CONSUMMAT/.test(t)) return 'C'; return 'U'; };
  const norm = s => String(s == null ? '' : s).toLowerCase().replace(/\([^)]*\)/g, '').replace(/\u00f1/g, 'n').replace(/[^a-z0-9]/g, '');
  const brgyKey = (m, s) => norm(m) + ':' + norm(s);
  const STAGE_NAMES = { A: 'Attempted', F: 'Frustrated', C: 'Consummated', U: 'Stage not stated' };

  const PALETTE = ['#e5484d', '#2d9cdb', '#f5b82e', '#46b86a', '#9b6bff', '#f07c2a', '#14b8a6', '#e255a1', '#4361ee', '#a3c93a', '#8a99ad', '#a8693a', '#d28cf0', '#6f8cff', '#ff9d8a', '#1f8a4c', '#c2255c', '#5b6b7c', '#d9a441', '#17a2b8'];

  const D = ABG.data = {
    YEARS: [], LABELS: [], SETS: [], RAW: [], REF: [], R: [], cf: null, cfLabel: '', CRIMES: [], CIDX: new Map(), MONTHS: [], YEAR_REF: 1,
    crimeName, stageKey, brgyKey, norm, only: null, STAGE_NAMES, titleCase,
    color(n) { const i = D.CIDX.has(n) ? D.CIDX.get(n) : 0; return i < PALETTE.length ? PALETTE[i] : 'hsl(' + ((i * 137.508 + 8) % 360).toFixed(0) + ',70%,58%)'; },
    isAll: i => i === D.YEARS.length,
    label: i => D.LABELS[i] || ''
  };

  const newStat = () => ({ total: 0, cats: new Map(), stages: { A: 0, F: 0, C: 0, U: 0 }, cs: new Map() });
  function add(b, r) {
    b.total++; b.cats.set(r.c, (b.cats.get(r.c) || 0) + 1); b.stages[r.s]++;
    if (!b.cs.has(r.c)) b.cs.set(r.c, { A: 0, F: 0, C: 0, U: 0 });
    b.cs.get(r.c)[r.s]++;
  }

  D.build = function () {
    const raw = window.ABULUG_CRIME_DATA || {};
    const ys = Object.keys(raw).filter(y => raw[y] && raw[y].length).map(Number).sort((a, b) => a - b);
    D.YEARS = ys; D.LABELS = ys.map(String).concat(ys.length > 1 ? ['All'] : []);
    D.R = []; D.TXT = new Map(); const tally = new Map();
    for (const y of ys) for (const r of raw[y]) {
      const c = crimeName(r.offense), m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(r.dateCommitted || '')), t = /^(\d{1,2}):(\d{2})/.exec(String(r.timeCommitted || ''));
      const rec = { y, mu: norm(r.municipal || 'Abulug'), k: brgyKey(r.municipal || 'Abulug', r.barangay), c, s: stageKey(r.stageoffelony), mo: m && +m[1] === y ? +m[2] - 1 : -1, h: t && +t[1] < 24 ? +t[1] : -1, d: m && +m[1] === y ? +m[3] : -1, w: m && +m[1] === y ? new Date(Date.UTC(y, +m[2] - 1, +m[3])).getUTCDay() : -1 };
      D.R.push(rec); tally.set(c, (tally.get(c) || 0) + 1);
      const lt = String(r.offense || '').replace(/\s+/g, ' ').trim().toLowerCase(); if (!(D.TXT.get(c) || '').includes(lt)) D.TXT.set(c, (D.TXT.get(c) || '') + ' | ' + lt);
    }
    D.CRIMES = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(e => e[0]);
    D.CIDX = new Map(D.CRIMES.map((n, i) => [n, i]));
    const sets = [], all = new Map();
    for (const y of ys) {
      const m = new Map();
      for (const r of D.R) if (r.y === y) { if (!m.has(r.k)) m.set(r.k, newStat()); add(m.get(r.k), r); if (!all.has(r.k)) all.set(r.k, newStat()); add(all.get(r.k), r); }
      sets.push(m);
    }
    if (ys.length > 1) sets.push(all);
    D.RAW = sets; D.cf = null; D.cfLabel = '';
    D.applyFilter(true);
  };
  function filterStat(st, cf) {
    const o = newStat();
    for (const [c, n] of st.cats) if (cf.has(c)) { o.total += n; o.cats.set(c, n); const v = st.cs.get(c); o.cs.set(c, Object.assign({}, v)); for (const q in v) o.stages[q] += v[q]; }
    return o;
  }
  D.applyFilter = function (quiet) {
    const ys = D.YEARS, cf = D.cf;
    D.SETS = cf ? D.RAW.map(m => { const o = new Map(); for (const [k, st] of m) { const f = filterStat(st, cf); if (f.total) o.set(k, f); } return o; }) : D.RAW;
    SC_CACHE.clear();
    const mx = m => Math.max(0, ...[...m.values()].map(v => v.total));
    D.YEAR_REF = Math.max(1, ...D.SETS.slice(0, ys.length).map(mx));
    D.REF = D.SETS.map((m, i) => i < ys.length ? D.YEAR_REF : Math.max(1, mx(m)));
    D.buildMonths(); if (!quiet) ABG.emit('crimefilter', cf ? [...cf] : null);
  };
  D.setCrimeFilter = function (names, label) {
    const set = new Set((names || []).filter(n => D.CIDX.has(n)));
    D.cf = set.size ? set : null; D.cfLabel = D.cf ? (label || (set.size === 1 ? [...set][0] : set.size + ' crime types')) : '';
    D.applyFilter();
  };
  D.rawCounts = i => { const m = new Map(); for (const r of D.R) if ((D.isAll(i) || r.y === D.YEARS[i]) && (!D.only || r.mu === D.only)) m.set(r.c, (m.get(r.c) || 0) + 1); return m; };
  D.buildMonths = function () {
    const ys = D.YEARS; D.MONTHS.length = 0;
    if (ys.length) {
      const y0 = ys[0], n = (ys[ys.length - 1] - y0 + 1) * 12;
      for (let i = 0; i < n; i++) D.MONTHS.push({ y: y0 + Math.floor(i / 12), m: i % 12, n: 0, cats: new Map() });
      for (const r of D.R) if (r.mo >= 0 && (!D.only || r.mu === D.only) && (!D.cf || D.cf.has(r.c))) { const o = D.MONTHS[(r.y - y0) * 12 + r.mo]; o.n++; o.cats.set(r.c, (o.cats.get(r.c) || 0) + 1); }
    }
  };

  D.recs = i => D.R.filter(r => (D.isAll(i) || r.y === D.YEARS[i]) && (!D.only || r.mu === D.only) && (!D.cf || D.cf.has(r.c)));
  const SC_CACHE = new Map();
  D.statsFor = (i, name) => {
    const set = D.SETS[i] || new Map(); if (!name) return set; const pre = norm(name) + ':', ck = i + '|' + pre;
    if (!SC_CACHE.has(ck)) SC_CACHE.set(ck, new Map([...set].filter(([k]) => k.startsWith(pre))));
    return SC_CACHE.get(ck);
  };
  D.stats = i => D.only ? D.statsFor(i, D.only) : (D.SETS[i] || new Map());
  D.rawStats = i => D.RAW[i] || new Map();
  D.setOnly = name => { D.only = name ? norm(name) : null; D.buildMonths(); ABG.emit('scope', D.only); };
  D.total = (i, name) => { let t = 0; for (const v of (name ? D.statsFor(i, name) : D.stats(i)).values()) t += v.total; return t; };
  D.topOf = (m) => { let best = null; for (const [c, n] of m) if (!best || n > best[1]) best = [c, n]; return best; };
  D.scope = i => D.isAll(i) ? (D.YEARS.length > 1 ? D.YEARS[0] + ' to ' + D.YEARS[D.YEARS.length - 1] : String(D.YEARS[0])) : String(D.YEARS[i]);
  D.hourLabel = h => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
  D.hourRange = h => (h % 12 || 12) + ':00 ' + (h < 12 ? 'AM' : 'PM') + ' to ' + (h % 12 || 12) + ':59 ' + (h < 12 ? 'AM' : 'PM');
  D.MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  D.MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  D.build();
})();
