(function () {
  'use strict';
  const ABG = window.ABG, D = ABG.data, esc = ABG.esc;
  const $ = id => document.getElementById(id);
  const D2R = Math.PI / 180;
  const mx = lon => (lon + 180) / 360;
  const my = lat => { const s = Math.sin(lat * D2R); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  const ilon = x => x * 360 - 180, ilat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / D2R;
  const mpu = lat => 40075016.686 * Math.cos(lat * D2R);
  const NAME_Z = 10.4;
  const MINZ = 8, MAXZ = 16, FONT = '"Fira Sans","Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif';

  const PAL = {
    light: { outside: '#D9E1EE', land: '#F6F8FC', water: '#BCD8F3', waterLine: '#6AA3DC', coast: '#4F89C6', bld: ['#DCE3F0', '#C4D0E6', '#A7B8D8'],
      road: { major: '#7B8CAE', sec: '#97A6C3', local: '#B1BCD3', path: '#C4CDDE' }, roadCase: '#FFFFFF', brgy: '#2F62C4', hover: 'rgba(47,98,196,.10)', dim: 'rgba(236,241,249,.66)', sel: '#E5A400', selFill: 'rgba(229,164,0,.16)',
      muni: '#B88A10', nland: '#EEF2F8', nsea: '#CBDDF0', nline: '#7C8CAB', bl: '#7B4BD6', ml: '#1B2550', ntext: '#5B6B88', text: '#0B1A38', halo: '#F6F8FC', poiBg: '#FFFFFF', poiFg: '#0B1A38', ring: '#FFFFFF', plain: '#FFFFFF',
      t: { base: '#EFEBDD', farm: '#E3E8C4', grass: '#D5E3AE', forest: '#A9CF9B', scrub: '#C6DBA0', wet: '#B7DCCB', sand: '#F2E6B8', urban: '#E4DCD3' } }
  };
  const theme = 'light';

  function ringOf(c) { const a = new Float64Array(c.length * 2); for (let i = 0; i < c.length; i++) { a[2 * i] = mx(c[i][0]); a[2 * i + 1] = my(c[i][1]); } return a; }
  function polysOf(g) { return g.type === 'Polygon' ? [g.coordinates.map(ringOf)] : g.type === 'MultiPolygon' ? g.coordinates.map(p => p.map(ringOf)) : []; }
  function linesOf(g) { return g.type === 'LineString' ? [ringOf(g.coordinates)] : g.type === 'MultiLineString' ? g.coordinates.map(ringOf) : []; }
  function bboxOf(rs) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const r of rs) for (let i = 0; i < r.length; i += 2) { const x = r[i], y = r[i + 1]; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; }
  function pip(x, y, r) { let inside = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; } return inside; }
  function polyHas(p, x, y) { if (!pip(x, y, p[0])) return false; for (let i = 1; i < p.length; i++) if (pip(x, y, p[i])) return false; return true; }
  function muniAt(x, y) { for (const o of S.nbr) if (featHas(o, x, y)) return o; return null; }
  function featHas(f, x, y) { const b = f.bb; if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return false; for (const p of f.polys) if (polyHas(p, x, y)) return true; return false; }
  function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); const qx = ax + t * dx - px, qy = ay + t * dy - py; return Math.sqrt(qx * qx + qy * qy); }
  function edgeDist(rings, x, y) { let m = 1e9; for (const r of rings) for (let i = 0; i < r.length - 2; i += 2) { const d = segDist(x, y, r[i], r[i + 1], r[i + 2], r[i + 3]); if (d < m) m = d; } return m; }
  function chordAt(polys, x, y) {
    const xs = [];
    for (const p of polys) for (const r of p) { const n = r.length / 2; for (let i = 0; i < n; i++) { const k = (i + 1) % n, ay = r[2 * i + 1], by = r[2 * k + 1]; if ((ay > y) === (by > y)) continue; xs.push(r[2 * i] + (y - ay) * (r[2 * k] - r[2 * i]) / (by - ay)); } }
    xs.sort((a, b) => a - b); let best = null;
    for (let i = 0; i + 1 < xs.length; i += 2) { if (x >= xs[i] && x <= xs[i + 1]) return [xs[i], xs[i + 1]]; if (!best || Math.abs((xs[i] + xs[i + 1]) / 2 - x) < Math.abs((best[0] + best[1]) / 2 - x)) best = [xs[i], xs[i + 1]]; }
    return best;
  }
  function ringArea(r) { let A = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) A += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(A / 2); }
  function labelPoint(polys) {
    let best = null; for (const p of polys) { const a = ringArea(p[0]); if (!best || a > best.a) best = { a, p }; }
    const rings = best.p, bb = bboxOf([rings[0]]); let bx = (bb[0] + bb[2]) / 2, by = (bb[1] + bb[3]) / 2, bd = -1;
    const N = 20; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = bb[0] + (bb[2] - bb[0]) * (i + .5) / N, y = bb[1] + (bb[3] - bb[1]) * (j + .5) / N; if (!polyHas(rings, x, y)) continue; const d = edgeDist(rings, x, y); if (d > bd) { bd = d; bx = x; by = y; } }
    let step = Math.max(bb[2] - bb[0], bb[3] - bb[1]) / N;
    for (let it = 0; it < 4; it++) { step /= 2; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const x = bx + i * step, y = by + j * step; if (!polyHas(rings, x, y)) continue; const d = edgeDist(rings, x, y); if (d > bd) { bd = d; bx = x; by = y; } } }
    return [bx, by, Math.max(bd, 0)];
  }

  const NAME_KEYS = ['name', 'name:en', 'official_name'];
  const nameOf = p => { for (const k of NAME_KEYS) if (p[k] != null && String(p[k]).trim() !== '') return String(p[k]); return ''; };
  const norm = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
  const AMEN_IGNORE = ['bench', 'waste_basket', 'waste_disposal', 'bicycle_parking', 'parking_space', 'vending_machine', 'recycling', 'atm', 'shelter', 'drinking_water', 'toilets', 'lighting', 'post_box', 'clock', 'parking_entrance', 'motorcycle_parking', 'telephone', 'bbq', 'give_box', 'water_point', 'fountain'];
  function poiCat(p) {
    const a = p.amenity, s = p.shop, b = p.building, nm = norm(nameOf(p));
    if (p.landuse === 'commercial' || p.landuse === 'retail' || /market|commercial center|shopping|supermarket|grocery|department store|hotel|inn\b|resort|motel|lodging/.test(nm)) return 'store';
    if (p.man_made === 'bridge' || p.bridge || /\bbridge\b/.test(nm)) return 'transit';
    if (['school', 'kindergarten', 'college', 'university', 'childcare', 'language_school', 'driving_school'].includes(a) || ['school', 'kindergarten', 'college', 'university'].includes(b)) return 'school';
    if (['hospital', 'clinic', 'doctors', 'dentist', 'health_post', 'birthing_centre'].includes(a) || p.healthcare || b === 'hospital') return 'health';
    if (['police', 'fire_station'].includes(a) || p.emergency || p.office === 'police') return 'emergency';
    if (a === 'pharmacy' || s) return 'store';
    if (['townhall', 'courthouse', 'community_centre', 'public_building', 'post_office', 'social_facility', 'prison'].includes(a) || p.office === 'government' || p.government || ['government', 'civic', 'public'].includes(b)) return 'gov';
    if (['marketplace', 'restaurant', 'cafe', 'fast_food', 'food_court', 'bar', 'pub', 'fuel', 'bank', 'ice_cream', 'bureau_de_change', 'money_transfer', 'internet_cafe'].includes(a)) return 'store';
    if (a === 'place_of_worship' || a === 'grave_yard' || p.landuse === 'cemetery' || ['memorial', 'monument'].includes(p.historic) || ['church', 'chapel', 'cathedral', 'mosque', 'temple', 'shrine'].includes(b)) return 'relig';
    if (p.highway === 'bus_stop' || ['bus_station', 'ferry_terminal', 'taxi'].includes(a) || p.public_transport || p.railway === 'station') return 'transit';
    if (p.leisure || p.tourism || p.historic || p.craft || p.office || p.man_made || p.industrial || p.sport || (a && !AMEN_IGNORE.includes(a))) return 'other';
    return null;
  }
  const POI_NAMES = { school: 'School', store: 'Business', emergency: 'Police or emergency', gov: 'Government office', health: 'Health facility', relig: 'Place of worship', transit: 'Transport', other: 'Point of interest' };
  const POI_PRI = { emergency: 1, gov: 1, health: 1, school: 1, store: 2, relig: 2, transit: 3, other: 3 };
  const SVG_PATHS = {
    school: '<path d="M3 10 12 4l9 6v10h-6v-6H9v6H3z"/><path d="M7 11h2m6 0h2"/>', store: '<path d="M4 10h16v10H4zM3 10l2-6h14l2 6M8 20v-6h4v6"/>',
    emergency: '<path d="M12 3 22 21H2z"/><path d="M12 9v5m0 3v.5"/>', health: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    gov: '<path d="M3 8h18L12 3zM5 10h2v8H5zm6 0h2v8h-2zm6 0h2v8h-2zM3 20h18"/>', relig: '<path d="M12 3v18M5 8h14M8 21V8h8v13"/>',
    transit: '<path d="M5 4h14v12H5zM8 16l-2 4m10-4 2 4M7 8h10M8 12h.1m7.8 0h.1"/>', other: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8m-4-4h8"/>'
  };
  const iconCache = {};
  function poiIcon(cat) {
    const key = cat + theme; if (iconCache[key]) return iconCache[key];
    const pal = PAL[theme], svg = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="' + pal.poiBg + '" stroke="' + pal.poiFg + '" stroke-width="1.2"/><g fill="none" stroke="' + pal.poiFg + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" transform="translate(4.8 4.8) scale(.6)">' + (SVG_PATHS[cat] || SVG_PATHS.other) + '</g></svg>';
    const img = new Image(); img.onload = () => { if (typeof CO !== 'undefined' && CO) CO.key = null; redraw(); }; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); return (iconCache[key] = img);
  }

  const S = { muni: null, abg: null, selMuni: null, nbr: [], bl: [], nd: null, iso: null, terr: null, brgy: [], water: [], waterLines: [], coast: [], roads: { major: [], sec: [], local: [], path: [] }, poi: [], grid: null, bb: null, lat0: 18.4 };
  const LAY = { brgy: true, names: true, roads: false, minor: false, water: true, bldg: false, poi: true, terrain: true };
  const V = { cx: 0.5, cy: 0.5, z: 11 };
  const act = () => S.iso ? [S.iso] : S.nbr;
  const stage = $('stage'), cv = $('map'); let ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, raf = 0, SC = 1, HW = 0, HH = 0, CX = 0, CY = 0;
  const SYM = { shown: 0, hidden: 0 };
  let userMoved = false, sel = null, selT = 0, hover = null, HITS = [], POI_HITS = [], MUNI_TOP = [], MPU = 3.8e7, LITE = false, RW = 0;
  const M = { mode: 'none', t: 0, idx: 0, fade: 1, gradNums: false, plain: 0 };
  const hooks = [];
  const scale = () => 256 * Math.pow(2, V.z);
  const clampZ = z => Math.max(MINZ, Math.min(MAXZ, z));
  const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let K = window.NCG_K ? window.NCG_K() : 1;   /* screen scale: 1 at the original size, larger on big screens (see js/scale.js) */
  const uis = () => Math.max(0.8, Math.min(1.15, Math.min(RW / (900 * K), 1.15))) * K;

  function redraw() { if (!raf) raf = requestAnimationFrame(draw); }

  function resize(opt) {
    K = window.NCG_K ? window.NCG_K() : 1;
    const r = stage.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)), d = Math.min(window.devicePixelRatio || 1, 2);
    opt = opt && opt.type === undefined ? opt : null;
    if (w === W && h === H && d === dpr && cv.width) return;
    if (opt && opt.anchorLeft && W && userMoved) { V.cx += (w - W) / (2 * scale()); }
    W = w; H = h; RW = w; dpr = d;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    if (!userMoved && S.bb) fitMuni(opt && opt.animate ? 380 : 0);
    redraw(); ABG.emit('resize');
  }

  function load() {
    const G = window.ABG_GEO; if (!G) throw new Error('data/geo-data.js did not load');
    const TR = window.ABG_TERRAIN; if (TR) { S.terr = {}; for (const k of Object.keys(TR)) { S.terr[k] = []; for (const w of TR[k]) { const polys = polysOf({ type: 'Polygon', coordinates: w }); if (polys.length) S.terr[k].push({ polys, bb: bboxOf(polys.flatMap(q => q)) }); } } }
    for (const f of G.brgy.features) {
      const polys = polysOf(f.geometry), name = f.properties.name; if (!polys.length) continue;
      const bb = bboxOf(polys.flatMap(p => p)), o = { name, mname: 'Abulug', key: '', polys, bb, area: 0 };
      for (const p of polys) o.area += ringArea(p[0]);
      o.lc = labelPoint(polys); S.brgy.push(o);
    }
    S.brgy.sort((a, b) => a.name.localeCompare(b.name));
    for (const f of (G.nbr ? G.nbr.features : [])) {
      const polys = polysOf(f.geometry); if (!polys.length) continue;
      S.nbr.push({ name: f.properties.name, self: !!f.properties.self, stats: f.properties.stats || {}, polys, bb: bboxOf(polys.flatMap(q => q)), lc: labelPoint(polys) });
    }
    for (const f of (G.nb ? G.nb.features : [])) {
      const polys = polysOf(f.geometry); if (!polys.length) continue;
      const o = { name: f.properties.name, mname: f.properties.m, km2: f.properties.a || 0, key: '', polys, bb: bboxOf(polys.flatMap(p => p)), area: 0 };
      for (const p of polys) o.area += ringArea(p[0]);
      o.lc = labelPoint(polys); S.brgy.push(o);
    }
    for (const o of S.brgy) { o.muni = S.nbr.find(n => n.name === o.mname) || null; o.key = D.brgyKey(o.mname, o.name); o.lcOut = !!o.muni && !o.muni.self && !muniAt(o.lc[0], o.lc[1]); }
    S.brgy.sort((a, b) => a.name.localeCompare(b.name));
    for (const c of (G.bl || [])) for (const q of linesOf({ type: 'LineString', coordinates: c })) S.bl.push({ l: q, bb: bboxOf([q]) });
    for (const o of S.nbr) o.nBrgy = S.brgy.filter(f => f.mname === o.name).length;
    if (G.nd) {
      const N = G.nd, nd = S.nd = { roads: { major: [], sec: [], local: [] }, wl: [], water: [], coast: [], land: [], places: [] };
      for (const k of ['major', 'sec', 'local']) for (const l of N.roads[k]) for (const q of linesOf({ type: 'LineString', coordinates: l })) nd.roads[k].push({ l: q, bb: bboxOf([q]) });
      for (const w of N.waterLines) for (const q of linesOf({ type: 'LineString', coordinates: w.l })) nd.wl.push({ l: q, bb: bboxOf([q]), r: w.r });
      for (const w of N.water) { const polys = polysOf({ type: 'MultiPolygon', coordinates: w }); if (polys.length) nd.water.push({ polys, bb: bboxOf(polys.flatMap(q => q)) }); }
      for (const q of linesOf({ type: 'LineString', coordinates: N.coast })) nd.coast.push({ l: q, bb: bboxOf([q]) });
      nd.land = polysOf({ type: 'Polygon', coordinates: N.land });
      for (const p of (N.poi || [])) S.poi.push({ x: mx(p.x), y: my(p.y), cat: p.c, name: p.n, props: { 'addr:street': p.as, 'addr:city': p.ac, operator: p.op } });
      for (const p of N.places) nd.places.push({ n: p.n, big: p.p === 'village' || p.p === 'town', x: mx(p.x), y: my(p.y) });
    }
    for (const f of G.base.features) {
      const p = f.properties, g = f.geometry, t = g.type;
      const poly = t === 'Polygon' || t === 'MultiPolygon', line = t === 'LineString' || t === 'MultiLineString';
      if (poly && p.boundary === 'administrative') { if (norm(p.name) === 'abulug' && !S.muni) { const polys = polysOf(g); S.muni = { polys, bb: bboxOf(polys.flatMap(q => q)) }; } continue; }
      if (line && p.highway) { const c = p.highway, grp = ['trunk', 'primary', 'secondary', 'motorway'].includes(c) ? 'major' : ['tertiary', 'unclassified'].includes(c) ? 'sec' : ['track', 'path', 'footway', 'cycleway', 'steps'].includes(c) ? 'path' : 'local'; for (const l of linesOf(g)) S.roads[grp].push({ l, bb: bboxOf([l]) }); continue; }
      if (line && p.waterway) { if (!['river', 'stream', 'canal'].includes(p.waterway)) continue; for (const l of linesOf(g)) S.waterLines.push({ l, bb: bboxOf([l]), r: p.waterway === 'river' ? 1 : 0 }); continue; }
      if (line && p.natural === 'coastline') { for (const l of linesOf(g)) S.coast.push({ l, bb: bboxOf([l]) }); continue; }
      if (poly && (p.natural === 'water' || p.waterway === 'riverbank' || p.landuse === 'reservoir' || p.water)) { const polys = polysOf(g); S.water.push({ polys, bb: bboxOf(polys.flatMap(q => q)) }); continue; }
      const cat = (t === 'Point' || (poly && nameOf(p))) ? poiCat(p) : null;
      if (cat && nameOf(p)) {
        let x, y; if (t === 'Point') { x = mx(g.coordinates[0]); y = my(g.coordinates[1]); } else { const polys = polysOf(g), b = bboxOf(polys.flatMap(q => q)); x = (b[0] + b[2]) / 2; y = (b[1] + b[3]) / 2; }
        S.poi.push({ x, y, cat, name: nameOf(p), props: p });
      }
    }
    const keep = new Map(), near = 90 / 3.8e7;
    S.poi = S.poi.filter(p => { const k = norm(p.name) + '|' + p.cat; let a = keep.get(k); if (!a) keep.set(k, a = []); for (const q of a) if (Math.abs(q.x - p.x) < near && Math.abs(q.y - p.y) < near) return false; a.push(p); return true; });
    S.bb = S.brgy.length ? S.brgy.reduce((b, f) => b ? [Math.min(b[0], f.bb[0]), Math.min(b[1], f.bb[1]), Math.max(b[2], f.bb[2]), Math.max(b[3], f.bb[3])] : f.bb.slice(), null) : (S.muni ? S.muni.bb : null);
    if (S.muni) for (const o of S.nbr) if (o.self) o.lc = labelPoint(S.muni.polys);
    S.abg = S.nbr.find(o => o.self) || null; S.selMuni = null;
    const hideIn = (lines, waters) => { for (const o of lines) { const n = o.l.length / 2, ids = [0, n >> 1, n - 1]; o.hid = n >= 2 && ids.filter(i => waters.some(w => featHas(w, o.l[2 * i], o.l[2 * i + 1]))).length >= 2; } };
    hideIn(S.waterLines, S.water); S.riv = S.waterLines.filter(o => o.r && !o.hid); S.str = S.waterLines.filter(o => !o.r && !o.hid);
    if (S.nd) { hideIn(S.nd.wl, S.nd.water); S.nd.riv = S.nd.wl.filter(o => o.r && !o.hid); S.nd.str = S.nd.wl.filter(o => !o.r && !o.hid); }
    if (S.nd) { const nn = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, ''), bn = new Set(S.brgy.map(f => nn(f.name))); S.nd.places = S.nd.places.filter(p => !bn.has(nn(p.n))); }
    if (S.nd) for (const p of S.nd.places) p.mu = muniAt(p.x, p.y);
    for (const o of S.nbr) { o.poiN = {}; o.poiTotal = 0; }
    for (const p of S.poi) { const o = muniAt(p.x, p.y); p.mu = o; if (o) { o.poiN[p.cat] = (o.poiN[p.cat] || 0) + 1; o.poiTotal++; } }
    S.lat0 = ilat((S.bb[1] + S.bb[3]) / 2); MPU = mpu(S.lat0);
  }

  function drawGlow(polys, bb, pal, k) {
    k = k === undefined ? 1 : k;
    const bw = (bb[2] - bb[0]) * SC, bh = (bb[3] - bb[1]) * SC, r = Math.max(6, Math.min(30, Math.min(bw, bh) * 0.14));
    ctx.save(); ctx.beginPath(); tracePolys(polys); ctx.clip('evenodd');
    ctx.globalAlpha = 0.1 * k; ctx.fillStyle = pal.sel; ctx.beginPath(); tracePolys(polys); ctx.fill('evenodd');
    ctx.lineJoin = 'round'; ctx.strokeStyle = pal.sel;
    if (!LITE && 'filter' in ctx) ctx.filter = 'blur(' + (r * 0.55).toFixed(1) + 'px)';
    ctx.globalAlpha = 0.7 * k; ctx.lineWidth = r * 1.3; ctx.beginPath(); tracePolys(polys); ctx.stroke();
    if (!LITE && 'filter' in ctx) ctx.filter = 'none';
    ctx.globalAlpha = 0.95 * k; ctx.lineWidth = 2.5; ctx.beginPath(); tracePolys(polys); ctx.stroke();
    ctx.restore();
  }
  function pathRing(r, close) {
    const n = r.length; let px = 0, py = 0;
    for (let i = 0; i < n; i += 2) {
      const x = (r[i] - CX) * SC + HW, y = (r[i + 1] - CY) * SC + HH;
      if (i === 0) { ctx.moveTo(x, y); px = x; py = y; continue; }
      if (Math.abs(x - px) + Math.abs(y - py) < 0.7 && i < n - 2) continue;
      ctx.lineTo(x, y); px = x; py = y;
    }
    if (close) ctx.closePath();
  }
  const tracePolys = polys => { for (const p of polys) for (const r of p) pathRing(r, true); };

  const BT = new Map(); let BTL = null;
  function bldTile(key) {
    let t = BT.get(key); if (t !== undefined) return t;
    const D = window.ABG_BLD, a = D.tiles[key], p = key.split('_'), ox = D.x0 + (+p[0]) * D.t, oy = D.y0 + (+p[1]) * D.t, u = D.u;
    let n = 0, vn = 0; for (let i = 0; i < a.length; i += 1 + 2 * a[i]) { vn += a[i]; n++; }
    const xy = new Float64Array(vn * 2), st = new Int32Array(n + 1), bb = new Float64Array(n * 4);
    let i = 0, q = 0;
    for (let b = 0; b < n; b++) {
      const k = a[i++]; let gx = a[i++], gy = a[i++], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; st[b] = q >> 1;
      for (let j = 0; j < k; j++) {
        if (j) { gx += a[i++]; gy += a[i++]; }
        const x = mx(ox + gx * u), y = my(oy + gy * u); xy[q++] = x; xy[q++] = y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      bb[4 * b] = x0; bb[4 * b + 1] = y0; bb[4 * b + 2] = x1; bb[4 * b + 3] = y1;
    }
    st[n] = q >> 1; t = { n, xy, st, bb }; BT.set(key, t); return t;
  }
  function drawBuildings(vx0, vy0, vx1, vy1) {
    const D = window.ABG_BLD; if (!D || !LAY.bldg || V.z < 13.2 || LITE) return;
    if (!BTL) { BTL = Object.keys(D.tiles).map(k => { const p = k.split('_'), ox = D.x0 + (+p[0]) * D.t, oy = D.y0 + (+p[1]) * D.t; const xa = mx(ox), xb = mx(ox + D.t), ya = my(oy), yb = my(oy + D.t); return { k, bb: [Math.min(xa, xb), Math.min(ya, yb), Math.max(xa, xb), Math.max(ya, yb)] }; }); }
    const pal = PAL[theme].bld, minPx = 1.3 / SC, hi = V.z >= 16;
    ctx.beginPath();
    for (const tl of BTL) {
      const b = tl.bb; if (b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1) continue;
      const t = bldTile(tl.k); if (!t) continue;
      for (let i = 0; i < t.n; i++) {
        const j = 4 * i, a0 = t.bb[j], a1 = t.bb[j + 1], a2 = t.bb[j + 2], a3 = t.bb[j + 3];
        if (a2 < vx0 || a0 > vx1 || a3 < vy0 || a1 > vy1 || (a2 - a0 < minPx && a3 - a1 < minPx)) continue;
        const e = t.st[i + 1];
        for (let k = t.st[i]; k < e; k++) { const x = (t.xy[2 * k] - CX) * SC + HW, y = (t.xy[2 * k + 1] - CY) * SC + HH; if (k === t.st[i]) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        ctx.closePath();
      }
    }
    ctx.fillStyle = pal[1]; ctx.fill();
    if (hi) { ctx.strokeStyle = pal[2]; ctx.lineWidth = 0.7; ctx.stroke(); }
  }

  function strokeLines(list, vis) { ctx.beginPath(); for (const o of list) { if (!vis(o.bb)) continue; pathRing(o.l, false); } ctx.stroke(); }

  const TERR_ORDER = ['farm', 'grass', 'scrub', 'forest', 'wet', 'sand', 'urban'];
  function drawTerrain(vis, land) {
    const T = S.terr; if (!T || !LAY.terrain) return; const t = PAL[theme].t, sc = scale();
    ctx.save(); ctx.beginPath(); tracePolys(land); ctx.clip('evenodd'); ctx.fillStyle = t.base; ctx.fillRect(0, 0, W, H);
    for (const k of TERR_ORDER) { if (LITE && V.z < 13 && (k === 'farm' || k === 'grass' || k === 'urban')) continue; ctx.fillStyle = t[k]; ctx.beginPath(); for (const o of T[k]) if (vis(o.bb) && ((o.bb[2] - o.bb[0]) * sc >= 1.5 || (o.bb[3] - o.bb[1]) * sc >= 1.5)) tracePolys(o.polys); ctx.fill('evenodd'); }
    ctx.restore();
  }
  const MAXPX = 10e6;
  const baseKey = () => [S.iso ? S.iso.name : '', M.plain >= 1 ? 'plain' : 'terrain', LAY.water, LAY.roads, LAY.minor, LAY.bldg, LAY.terrain, W, H, dpr].join('|');
  function makeCache(scene, keyFn, gap, marginFn) {
    const C = { cv: null, key: null, t: 0, moving: false, timer: 0, cx: 0, cy: 0, sc: 1, cw: 0, ch: 0 };
    function render(moving) {
      const m = Math.round(Math.max(W, H) * (moving ? 0.7 : marginFn())), cw = W + 2 * m, ch = H + 2 * m, k = Math.min(moving ? Math.min(dpr, 1.5) : dpr, Math.sqrt(MAXPX / (cw * ch)));
      if (!C.cv) C.cv = document.createElement('canvas');
      const c = C.cv, pw = Math.round(cw * k), ph = Math.round(ch * k); if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
      const sv = [ctx, W, H, HW, HH, dpr]; ctx = c.getContext('2d'); W = cw; H = ch; HW = cw / 2; HH = ch / 2; dpr = k; LITE = moving;
      try { scene(); } finally { ctx = sv[0]; W = sv[1]; H = sv[2]; HW = sv[3]; HH = sv[4]; dpr = sv[5]; LITE = false; }
      Object.assign(C, { cx: CX, cy: CY, sc: SC, cw, ch, moving: !!moving, key: keyFn(), t: performance.now() });
    }
    C.paint = function () {
      clearTimeout(C.timer); C.timer = 0;
      if (!C.cv || C.key !== keyFn()) render(false);
      let s = SC / C.sc, dx = HW + (C.cx - CX) * SC - C.cw / 2 * s, dy = HH + (C.cy - CY) * SC - C.ch / 2 * s;
      const same = () => Math.abs(s - 1) < 1e-9, covers = () => dx <= 0.5 && dy <= 0.5 && dx + C.cw * s >= W - 0.5 && dy + C.ch * s >= H - 0.5;
      const usable = covers() && s > 0.62 && s < 1.6;
      if (!(same() && covers()) && !usable && performance.now() - C.t > gap) { render(true); s = 1; dx = HW - C.cw / 2; dy = HH - C.ch / 2; }
      if (!(same() && covers()) || C.moving) C.timer = setTimeout(() => { C.timer = 0; C.key = null; redraw(); }, 140);
      if (same()) { dx = Math.round(dx * dpr) / dpr; dy = Math.round(dy * dpr) / dpr; }
      ctx.drawImage(C.cv, 0, 0, C.cv.width, C.cv.height, dx, dy, C.cw * s, C.ch * s);
    };
    C.stale = () => !!C.cv && C.key !== keyFn();
    return C;
  }
  let LV = null;
  function baseScene() {
    const pal = PAL[theme], z = V.z;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = pal.outside; ctx.fillRect(0, 0, W, H);
    const vx0 = CX - HW / SC, vx1 = CX + HW / SC, vy0 = CY - HH / SC, vy1 = CY + HH / SC;
    const vis = b => !(b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (M.plain >= 1 && S.nbr.length) {
      ctx.beginPath(); for (const o of act()) if (vis(o.bb)) tracePolys(o.polys); ctx.fillStyle = pal.plain; ctx.fill('evenodd'); return;
    }
    if (S.nbr.length) {
      ctx.save();
      ctx.beginPath(); for (const o of act()) if (vis(o.bb)) tracePolys(o.polys); ctx.clip('evenodd');
      ctx.fillStyle = S.nd ? pal.nsea : pal.nland; ctx.fillRect(0, 0, W, H);
      if (S.nd) {
        const nd = S.nd; ctx.beginPath(); tracePolys(nd.land); ctx.fillStyle = pal.nland; ctx.fill('evenodd');
        if (S.abg) { ctx.save(); ctx.beginPath(); tracePolys(S.abg.polys); ctx.clip('evenodd'); ctx.beginPath(); tracePolys(nd.land); ctx.fillStyle = pal.land; ctx.fill('evenodd'); ctx.restore(); }
        drawTerrain(vis, nd.land);
        if (LAY.water) {
          if (z >= 10) { const sc = scale(), big = o => (o.bb[2] - o.bb[0]) * sc >= 3 || (o.bb[3] - o.bb[1]) * sc >= 3; ctx.fillStyle = pal.water; ctx.beginPath(); for (const o of nd.water) if (vis(o.bb) && big(o)) tracePolys(o.polys); ctx.fill('evenodd'); }
          ctx.strokeStyle = pal.waterLine; ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(0.8, Math.min(2.6, 0.7 + (z - 10) * 0.3));
          strokeLines(nd.riv, vis); if (z >= 13.6) { ctx.lineWidth = Math.max(0.7, ctx.lineWidth * 0.6); ctx.globalAlpha = 0.6; strokeLines(nd.str, vis); } ctx.globalAlpha = 1;
        }
        drawBuildings(vx0, vy0, vx1, vy1);
        if (LAY.roads) {
          const R = [['local', 12.3, 1, 0.5], ['sec', 11.2, 1.4, 0.55], ['major', 0, 1.8, 0.7]];
          for (const [g, minZ, w0, k] of R) {
            if (z < minZ || (g !== 'major' && g !== 'sec' && !LAY.minor)) continue;
            const w = Math.max(w0, Math.min(w0 * 3.4, w0 + (z - 11) * k));
            if (g !== 'local') { ctx.strokeStyle = pal.roadCase; ctx.lineWidth = w + 2; strokeLines(nd.roads[g], vis); }
            ctx.strokeStyle = pal.road[g]; ctx.lineWidth = w; strokeLines(nd.roads[g], vis);
          }
        }
      }
      ctx.restore();
    }
    if (!S.iso || S.iso.self) {
    ctx.save();
    if (S.abg) { ctx.beginPath(); tracePolys(S.abg.polys); ctx.clip('evenodd'); } else if (S.muni) { ctx.beginPath(); tracePolys(S.muni.polys); ctx.clip('evenodd'); }
    if (!S.nd) { ctx.fillStyle = pal.land; ctx.fillRect(0, 0, W, H); }
    if (LAY.water) {
      ctx.fillStyle = pal.water; ctx.beginPath(); for (const o of S.water) if (vis(o.bb)) tracePolys(o.polys); ctx.fill('evenodd');
      ctx.strokeStyle = pal.waterLine; ctx.lineWidth = Math.max(1, Math.min(3, 0.8 + (z - 10) * 0.35)); strokeLines(S.riv, vis);
      if (z >= 13.6) { ctx.lineWidth = Math.max(0.7, ctx.lineWidth * 0.6); ctx.globalAlpha = 0.6; strokeLines(S.str, vis); ctx.globalAlpha = 1; }
    }
    if (LAY.roads) {
      const R = [['path', 14.3, 0.7, 0.35], ['local', 12.3, 1, 0.5], ['sec', 11.2, 1.4, 0.55], ['major', 0, 1.8, 0.7]];
      for (const [g, minZ, w0, k] of R) {
        if (z < minZ || (g !== 'major' && g !== 'sec' && !LAY.minor)) continue;
        const w = Math.max(w0, Math.min(w0 * 3.4, w0 + (z - 11) * k));
        if (g === 'major' || g === 'sec') { ctx.strokeStyle = pal.roadCase; ctx.lineWidth = w + 2; strokeLines(S.roads[g], vis); }
        ctx.strokeStyle = pal.road[g]; ctx.lineWidth = w; if (g === 'path') ctx.setLineDash([3, 3]); strokeLines(S.roads[g], vis); ctx.setLineDash([]);
      }
    }
    ctx.restore();
    }
  }
  const CA = makeCache(baseScene, baseKey, 100, () => 0.25);
  function overlayScene() {
    const pal = PAL[theme], z = V.z;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const vx0 = CX - HW / SC, vx1 = CX + HW / SC, vy0 = CY - HH / SC, vy1 = CY + HH / SC;
    const vis = b => !(b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (LAY.brgy && S.bl.length) {
      ctx.strokeStyle = pal.bl; ctx.globalAlpha = 0.95; ctx.lineWidth = Math.min(2.2, 1.1 + Math.max(0, z - 12) * 0.3); ctx.setLineDash([7, 4]);
      if (S.iso) { ctx.save(); ctx.beginPath(); tracePolys(S.iso.polys); ctx.clip('evenodd'); strokeLines(S.bl, vis); ctx.restore(); } else strokeLines(S.bl, vis);
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    if (S.nbr.length) {
      ctx.beginPath(); for (const o of act()) if (vis(o.bb)) tracePolys(o.polys);
      ctx.strokeStyle = pal.ml; ctx.globalAlpha = 0.9; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
    }
    const placed = []; const free = (x, y, w, h) => { for (const r of placed) if (x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + h > r[1]) return false; placed.push([x, y, w, h]); return true; };
    drawLabels(vis, free);
  }
  function selScene() {
    const pal = PAL[theme], f = sel && (sel.type === 'brgy' ? sel.f : sel.type === 'muni' ? sel.m : null);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); if (!f) return;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.rect(-10, -10, W + 20, H + 20); tracePolys(f.polys); ctx.fillStyle = pal.dim; ctx.fill('evenodd');
    if (sel.type !== 'muni') {
      if (M.plain >= 1) { ctx.beginPath(); tracePolys(f.polys); ctx.strokeStyle = pal.sel; ctx.lineWidth = 2.6; ctx.stroke(); }
      else drawGlow(f.polys, f.bb, pal, 1);
    }
  }
  const selKey = () => [M.plain >= 1 ? 'plain' : 'terrain', sel ? sel.type : '', sel ? (sel.f ? sel.f.key : sel.m ? sel.m.name : '') : '', W, H, dpr].join('|');
  const CS = makeCache(selScene, selKey, 110, () => 0.25);
  const stageKey = () => (V.z >= NAME_Z ? 1 : 0) + (V.z >= 11.2 ? 2 : 0) + (V.z >= 12.2 ? 4 : 0) + (V.z >= 13.2 ? 8 : 0) + (V.z >= 14.2 ? 16 : 0) + (V.z >= 14.6 ? 32 : 0);
  const overlayKey = () => [S.iso ? S.iso.name : '', LAY.brgy, LAY.names, LAY.poi, M.mode === 'pie' || M.mode === 'grad', stageKey(), W, H, dpr].join('|');
  const CO = makeCache(overlayScene, overlayKey, 110, () => 0.25);

  const THEME_STOPS = [[0, [253, 217, 210]], [0.2, [251, 180, 185]], [0.4, [247, 104, 161]], [0.6, [197, 27, 138]], [0.8, [139, 10, 124]], [1, [90, 4, 96]]], THEME_POW = 0.6;
  function themeColor(t) { t = Math.max(0, Math.min(1, t)); let i = 0; while (i < THEME_STOPS.length - 2 && t > THEME_STOPS[i + 1][0]) i++; const a = THEME_STOPS[i], b = THEME_STOPS[i + 1], u = (t - a[0]) / (b[0] - a[0]); return 'rgb(' + [0, 1, 2].map(k => Math.round(a[1][k] + (b[1][k] - a[1][k]) * u)).join(',') + ')'; }
  let THV = 0; const TH = { ver: -1, n: 0, max: [] };
  function themeData() {
    if (TH.ver === THV && TH.n === D.SETS.length) return TH;
    const n = D.SETS.length, ny = D.YEARS.length, mx = [];
    for (let i = 0; i < n; i++) { let m = 0; for (const [k, v] of D.SETS[i]) if (!/:$/.test(k) && v.total > m) m = v.total; mx.push(m); }
    const ym = Math.max(0, ...mx.slice(0, ny)); TH.ver = THV; TH.n = n; TH.max = mx.map((m, i) => i < ny ? ym : m); return TH;
  }
  function themeScale() { const d = themeData(), mx = Math.round(d.max[M.idx] || 0); return { max: mx, mid: mx <= 1 ? mx : Math.max(1, Math.round(mx * Math.pow(0.5, 1 / THEME_POW))) }; }
  function themeScene() {
    const d = themeData(), i = M.idx, mx = d.max[i] || 1, set = D.SETS[i] || new Map();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const vx0 = CX - HW / SC, vx1 = CX + HW / SC, vy0 = CY - HH / SC, vy1 = CY + HH / SC; ctx.lineJoin = 'round';
    for (const f of S.brgy) {
      if ((S.iso && f.muni !== S.iso) || f.bb[2] < vx0 || f.bb[0] > vx1 || f.bb[3] < vy0 || f.bb[1] > vy1) continue;
      const st = set.get(f.key), v = st ? st.total : 0; if (v <= 0) continue;
      const c = themeColor(Math.pow(Math.min(1, v / mx), THEME_POW));
      ctx.beginPath(); tracePolys(f.polys); ctx.fillStyle = c; ctx.fill('evenodd'); ctx.strokeStyle = c; ctx.lineWidth = 0.8; ctx.stroke();
    }
  }
  const themeKey = () => [M.idx, THV, D.SETS.length, S.iso ? S.iso.name : '', W, H, dpr].join('|');
  const CT = makeCache(themeScene, themeKey, 110, () => 0.25);
  function drawTheme() { ctx.save(); ctx.globalAlpha = ease(M.fade); CT.paint(); ctx.restore(); }
  function drawPlainFade(vis) {
    const k = M.plain; if (k <= 0 || k >= 1) return;
    ctx.save(); ctx.beginPath(); for (const o of act()) if (vis(o.bb)) tracePolys(o.polys); ctx.globalAlpha = ease(k); ctx.fillStyle = PAL[theme].plain; ctx.fill('evenodd'); ctx.restore();
  }

  function draw() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!W) return;
    if (!XF && cv.width && LV && LV[0] === V.cx && LV[1] === V.cy && LV[2] === V.z && CA.cv && (CA.stale() || CO.stale() || CS.stale() || (M.mode === 'theme' && CT.stale())) && !reduceMotion()) { xfade(150); XF.view = [V.cx, V.cy, V.z]; }
    const pal = PAL[theme]; SC = scale(); HW = W / 2; HH = H / 2; CX = V.cx; CY = V.cy;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = pal.outside; ctx.fillRect(0, 0, W, H);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const vx0 = CX - HW / SC, vx1 = CX + HW / SC, vy0 = CY - HH / SC, vy1 = CY + HH / SC, vis = b => !(b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1);
    CA.paint();
    drawPlainFade(vis);
    if (M.mode === 'heat') drawHeat(); else if (M.mode === 'theme') drawTheme();
    if (hover && hover.type === 'brgy' && !(sel && sel.f === hover.f)) { ctx.beginPath(); tracePolys(hover.f.polys); ctx.fillStyle = pal.hover; ctx.fill('evenodd'); }
    else if (hover && hover.type === 'muni' && !(sel && sel.m === hover.m)) { ctx.beginPath(); tracePolys(hover.m.polys); ctx.fillStyle = pal.hover; ctx.fill('evenodd'); }
    const selP = sel && sel.type === 'brgy' ? sel.f : sel && sel.type === 'muni' ? sel.m : null;
    if (selP) {
      const k = Math.min(1, (performance.now() - selT) / 260); if (k < 1) redraw();
      ctx.save(); ctx.globalAlpha = k; CS.paint(); ctx.restore();
    }
    CO.paint();
    drawSymbols(vis);
    const gm = sel && sel.type === 'muni' ? sel.m : null;
    if (gm) {
      ctx.beginPath(); tracePolys(gm.polys); ctx.strokeStyle = pal.muni; ctx.globalAlpha = 0.22; ctx.lineWidth = 6; ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.stroke();
    }
    if (sel && sel.type === 'poi') { const x = (sel.p.x - CX) * SC + HW, y = (sel.p.y - CY) * SC + HH; ctx.beginPath(); ctx.arc(x, y, 20, 0, 6.2832); ctx.strokeStyle = pal.sel; ctx.lineWidth = 3; ctx.stroke(); }
    hooks.forEach(h => h(SC, HW, HH));
    if (XF && XF.view && (XF.view[0] !== V.cx || XF.view[1] !== V.cy || XF.view[2] !== V.z)) XF = null;
    if (XF) { const k = (performance.now() - XF.t0) / XF.ms; if (k >= 1) XF = null; else { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 - ease(k); ctx.drawImage(xfCv, 0, 0); ctx.restore(); redraw(); } }
    LV = [V.cx, V.cy, V.z];
    updateHud();
  }
  let XF = null, xfCv = null;
  function xfade(ms) {
    if (reduceMotion() || !W || !cv.width) return;
    if (!xfCv) xfCv = document.createElement('canvas'); if (xfCv.width !== cv.width || xfCv.height !== cv.height) { xfCv.width = cv.width; xfCv.height = cv.height; }
    xfCv.getContext('2d').drawImage(cv, 0, 0); XF = { t0: performance.now(), ms: ms || 420 };
  }

  function text(t, x, y, size, weight, align) {
    const pal = PAL[theme]; ctx.font = weight + ' ' + size + 'px ' + FONT; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.6 * K; ctx.strokeStyle = pal.halo; ctx.globalAlpha = 0.92; ctx.strokeText(t, x, y); ctx.globalAlpha = 1; ctx.fillStyle = pal.text; ctx.fillText(t, x, y);
  }
  function drawSymbols(vis) {
    const z = V.z, pal = PAL[theme], U = uis(), crimeOn = M.mode === 'pie' || M.mode === 'grad', labelsOn = LAY.names && z >= NAME_Z;
    HITS = [];
    const symbols = [];
    if (crimeOn) {
      const fade = ease(M.fade);
      for (const f of S.brgy) { if ((S.iso && f.muni !== S.iso) || !vis(f.bb)) continue; const st = blended(f.key, M.mode === 'pie'); if (st) symbols.push({ f, st }); }
      symbols.sort((a, b) => (sel && sel.type === 'brgy' ? (b.f === sel.f) - (a.f === sel.f) : 0) || b.st.total - a.st.total);
      const ref = blendRef(), grow = 0.6 + 0.4 * fade, isPie = M.mode === 'pie';
      const rmax = isPie ? Math.max(8, Math.min(70, 14 + (z - 9) * 8.5)) * U : Math.max(20, Math.min(72, 40 * Math.pow(2, (z - 11) * 0.4))) * U, minShow = isPie ? 5.5 : 3.5, minR = isPie ? Math.max(minShow, rmax * 0.42) : minShow;
      const placed = [];
      for (const sy of symbols) {
        const t = sy.st.total, f = sy.f, fitR = Math.max(minShow, (f.lc[2] || 0) * SC * (isPie ? 0.82 : 0.7));
        const r = isPie ? Math.min(fitR, Math.max(minR, rmax * Math.sqrt(t / ref)) * grow * Math.min(1, t / 0.75))
          : (minShow + (rmax - minShow) * Math.min(1, t / Math.max(8, ref))) * grow * Math.min(1, t / 0.75);
        const rr = Math.max(minShow * 0.8, r), x = (f.lc[0] - CX) * SC + HW, y = (f.lc[1] - CY) * SC + HH + (labelsOn ? (isPie ? rr + 9 : Math.min(rr, 12) + 8) : 0);
        if (x < -rr - 4 || x > W + rr + 4 || y < -rr - 4 || y > H + rr + 4) continue;
        placed.push({ f, st: sy.st, x, y, r: rr });
      }
      placed.sort((a, b) => (sel && sel.type === 'brgy' ? (a.f === sel.f) - (b.f === sel.f) : 0) || b.r - a.r);
      if (SYM.hidden !== 0 || placed.length !== SYM.shown) { SYM.hidden = 0; SYM.shown = placed.length; ABG.emit('symbols', { shown: placed.length, hidden: 0 }); }
      ctx.save(); ctx.globalAlpha = fade;
      if (!isPie) {
        for (const { f, st, x, y, r } of placed) {
          ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 6.2832); ctx.fillStyle = 'rgba(229,72,77,.16)'; ctx.fill(); ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fillStyle = 'rgba(229,72,77,' + (0.36 + 0.36 * Math.min(1, st.total / Math.max(8, ref))).toFixed(2) + ')'; ctx.fill();
          ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.lineWidth = 1.8; ctx.strokeStyle = '#B72A30'; ctx.stroke();
          HITS.push({ f, wx: CX + (x - HW) / SC, wy: CY + (y - HH) / SC, r });
          if (M.gradNums) { const t = String(Math.round(st.total)); if (r >= 9) { ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + Math.max(9 * K, Math.min(17 * K, r * .62)) + 'px ' + FONT; ctx.fillText(t, x, y + .5); } else text(t, x + r + 4 * K, y, 11 * K, 700, 'left'); }
        }
        if (labelsOn) for (const { f, r } of placed) if (r >= 14 && f.nameFs) text(f.name, (f.lc[0] - CX) * SC + HW, (f.lc[1] - CY) * SC + HH, f.nameFs, 650);
      } else {
        for (const { f, st, x, y, r } of placed) {
          const hole = r * 0.5, tot = st.cats.reduce((s, e) => s + e[1], 0) || 1; let a0 = -Math.PI / 2;
          ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 6.2832); ctx.fillStyle = pal.ring; ctx.globalAlpha = fade * 0.95; ctx.fill(); ctx.globalAlpha = fade;
          const gap = st.cats.length > 1 ? Math.min(0.07, 0.5 / st.cats.length) : 0;
          for (const [cat, n] of st.cats) { const a1 = a0 + (n / tot) * 6.2832, g = Math.min(gap / 2, (a1 - a0) * 0.25); ctx.beginPath(); ctx.arc(x, y, r, a0 + g, a1 - g); ctx.arc(x, y, hole, a1 - g, a0 + g, true); ctx.closePath(); ctx.fillStyle = D.color(cat); ctx.fill(); a0 = a1; }
          if (hole >= 6.5) { ctx.fillStyle = pal.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + Math.max(8.5 * K, Math.min(22 * K, hole * 1.1)) + 'px ' + FONT; ctx.fillText(String(Math.round(st.total)), x, y + .5); }
          HITS.push({ f, wx: CX + (x - HW) / SC, wy: CY + (y - HH) / SC, r });
        }
      }
      ctx.restore();
      for (const t of MUNI_TOP) drawMuniName((t.wx - CX) * SC + HW, (t.wy - CY) * SC + HH, t.parts, t.fm, t.lh, t.self, pal);
    } else if (SYM.shown || SYM.hidden) { SYM.shown = SYM.hidden = 0; ABG.emit('symbols', { shown: 0, hidden: 0 }); }
  }
  function drawMuniName(x, y, parts, fm, lh, self, pal) {
    ctx.save(); ctx.font = '700 ' + fm + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '1.5px';
    parts.forEach((q, n) => { const yy = y + (n - (parts.length - 1) / 2) * lh;
      ctx.lineWidth = 3.8; ctx.lineJoin = 'round'; ctx.strokeStyle = pal.halo; ctx.globalAlpha = 0.92; ctx.strokeText(q, x, yy);
      ctx.globalAlpha = 1; ctx.fillStyle = pal.text; ctx.fillText(q, x, yy); });
    ctx.restore();
  }
  function drawLabels(vis, free) {
    const z = V.z, pal = PAL[theme], labelsOn = LAY.names && z >= NAME_Z, fs = Math.max(11, Math.min(16, 11 + (z - 10.5) * 1.2)) * K;
    POI_HITS = []; MUNI_TOP = []; const crimeOn = M.mode === 'pie' || M.mode === 'grad';
    if (labelsOn) for (const f of S.brgy) {
      f.nameFs = 0; if (!vis(f.bb) || f.lcOut || (S.iso && f.muni !== S.iso)) continue; const x = (f.lc[0] - CX) * SC + HW, y = (f.lc[1] - CY) * SC + HH, w = f.name.length * fs * 0.56 + 6;
      if (x < -w || x > W + w || y < -fs || y > H + fs) continue;
      if (free(x - w / 2, y - fs / 2, w, fs + 2) && (f.nameFs = fs)) text(f.name, x, y, fs, f.muni && f.muni.self ? 650 : 600);
    }
    if (LAY.names && S.nbr.length && z < NAME_Z) {
      const fm0 = Math.max(11.5, Math.min(17, 10.5 + (z - 8) * 1.5)) * K, LS = 1.5 * K, hasLS = ctx.letterSpacing !== undefined;
      const width = (t, fm) => { ctx.font = '700 ' + fm + 'px ' + FONT; if (hasLS) ctx.letterSpacing = LS + 'px'; const w = ctx.measureText(t).width + (hasLS ? 0 : t.length * LS); if (hasLS) ctx.letterSpacing = '0px'; return w; };
      const rects = [], hit = (x, y, w, h) => rects.some(r => x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + h > r[1]);
      const layout = (o, dyPx) => {
        const t = o.name.toUpperCase(), sp = t.indexOf(' '), wy = o.lc[1] + dyPx / SC, ch = chordAt(o.polys, o.lc[0], wy); if (!ch) return null;
        const cl = (ch[0] - CX) * SC + HW, cr = (ch[1] - CX) * SC + HW, room = (cr - cl) * 0.94; let parts = [t], fm = fm0, w = width(t, fm);
        if (w > room) {
          const two = sp > 0 ? [t.slice(0, sp), t.slice(sp + 1)] : null, w2 = two ? Math.max(width(two[0], fm), width(two[1], fm)) : 0;
          if (two && w2 <= room) { parts = two; w = w2; }
          else { fm = Math.max(10, fm * room / (two ? w2 : w)); if (two && w2 <= room * 1.35) parts = two; w = Math.max(...parts.map(q => width(q, fm))); }
        }
        const lh = fm + 2, h = parts.length * lh, y = (wy - CY) * SC + HH; let x = (o.lc[0] - CX) * SC + HW;
        x = w <= cr - cl ? Math.max(cl + w / 2, Math.min(cr - w / 2, x)) : (cl + cr) / 2;
        return { parts, fm, lh, w, h, x, y, over: Math.max(0, w - (cr - cl)) };
      };
      for (const o of act()) {
        if (!vis(o.bb)) continue;
        let best = null;
        for (const k of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
          const L = layout(o, k * (fm0 + 3)); if (!L) continue; L.clash = hit(L.x - L.w / 2, L.y - L.h / 2, L.w, L.h + 2);
          if (!best || (L.clash ? 1 : 0) + (L.over > 1 ? 0.5 : 0) < (best.clash ? 1 : 0) + (best.over > 1 ? 0.5 : 0)) best = L;
          if (!best.clash && best.over <= 1) break;
        }
        if (!best) continue;
        const { x, y, w, h, parts, fm, lh } = best;
        if (x < -w || x > W + w || y < -20 || y > H + 20) continue;
        rects.push([x - w / 2, y - h / 2, w, h + 2]); free(x - w / 2, y - h / 2, w, h + 2);
        if (crimeOn) { MUNI_TOP.push({ wx: CX + (x - HW) / SC, wy: CY + (y - HH) / SC, parts, fm, lh }); continue; }
        drawMuniName(x, y, parts, fm, lh, true, pal);
      }
    }
    if (LAY.names && S.nd && z >= 11.2) {
      const fv = Math.max(10, Math.min(13, 9.5 + (z - 11) * 0.8)) * K;
      for (const p of S.nd.places) {
        if (z < 13.2 || (S.iso && p.mu !== S.iso)) continue;
        const x = (p.x - CX) * SC + HW, y = (p.y - CY) * SC + HH, w = p.n.length * fv * 0.58 + 6;
        if (x < -w || x > W + w || y < -12 || y > H + 12 || !free(x - w / 2, y - fv / 2, w, fv + 3)) continue;
        ctx.font = (p.big ? '600 ' : '500 ') + fv + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = pal.halo; ctx.globalAlpha = 0.85; ctx.strokeText(p.n, x, y); ctx.globalAlpha = 1; ctx.fillStyle = pal.ntext; ctx.fillText(p.n, x, y);
      }
    }
    if (LAY.poi && z >= 12.2) {
      const size = Math.max(20, Math.min(30, 16 + (z - 12) * 3)) * K;
      for (const p of S.poi) {
        const pri = POI_PRI[p.cat]; if ((pri === 2 && z < 13.2) || (pri === 3 && z < 14.2) || (S.iso && p.mu !== S.iso)) continue;
        const x = (p.x - CX) * SC + HW, y = (p.y - CY) * SC + HH; if (x < -30 || y < -30 || x > W + 30 || y > H + 30) continue;
        if (!free(x - size / 2, y - size / 2, size, size)) continue;
        const img = poiIcon(p.cat); if (img.complete && img.naturalWidth) ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
        POI_HITS.push({ p, r: size / 2 + 4 });
        if (z >= 14.6) { const w = p.name.length * 6.6 * K + 6; if (free(x - w / 2, y + size / 2 + 1, w, 14 * K)) text(p.name, x, y + size / 2 + 9 * K, 11.5 * K, 600); }
      }
    }
  }

  function blendIdx() { const n = D.LABELS.length, p = Math.max(0, Math.min(n - 1, M.t)), i = Math.floor(p); return { a: i, b: Math.min(n - 1, i + 1), f: p - i }; }
  function blendRef() { const bl = blendIdx(); return D.REF[bl.a] + (D.REF[bl.b] - D.REF[bl.a]) * bl.f; }
  function blended(key, wantCats) {
    const bl = blendIdx(), A = D.SETS[bl.a] && D.SETS[bl.a].get(key), B = D.SETS[bl.b] && D.SETS[bl.b].get(key);
    const ta = A ? A.total : 0, tb = B ? B.total : 0, total = ta + (tb - ta) * bl.f; if (total <= 0.001) return null;
    const cats = []; if (wantCats) for (const c of D.CRIMES) { const ca = A && A.cats.get(c) || 0, cb = B && B.cats.get(c) || 0, v = ca + (cb - ca) * bl.f; if (v > 0.001) cats.push([c, v]); }
    return { total, cats };
  }

  const HEAT_STOPS = [[0, [36, 75, 255]], [0.22, [0, 168, 255]], [0.42, [0, 230, 92]], [0.62, [245, 245, 43]], [0.8, [255, 146, 46]], [1, [255, 41, 41]]];
  function heatColor(t) { t = Math.max(0, Math.min(1, t)); let i = 0; while (i < HEAT_STOPS.length - 2 && t > HEAT_STOPS[i + 1][0]) i++; const a = HEAT_STOPS[i], b = HEAT_STOPS[i + 1], u = (t - a[0]) / (b[0] - a[0]); return [0, 1, 2].map(k => a[1][k] + (b[1][k] - a[1][k]) * u); }
  const HCELL = 60, HSIGMA = 420;
  let HEAT = null, HG = null, HB = null;
  function rasterOwner(f, bi, owner, x0, y0, cell, gw, gh) {
    const j0 = Math.max(0, Math.floor((f.bb[1] - y0) / cell)), j1 = Math.min(gh - 1, Math.ceil((f.bb[3] - y0) / cell)); if (j1 < j0) return 0;
    const rows = []; for (let q = 0; q <= j1 - j0; q++) rows.push([]);
    for (const poly of f.polys) for (const ring of poly) {
      const n = ring.length / 2;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n, ax = ring[2 * i], ay = ring[2 * i + 1], bx = ring[2 * k], by = ring[2 * k + 1]; if (ay === by) continue;
        let ja = Math.ceil((Math.min(ay, by) - y0) / cell - 0.5), jb = Math.ceil((Math.max(ay, by) - y0) / cell - 0.5) - 1; if (ja < j0) ja = j0; if (jb > j1) jb = j1;
        for (let j = ja; j <= jb; j++) rows[j - j0].push(ax + (y0 + (j + 0.5) * cell - ay) * (bx - ax) / (by - ay));
      }
    }
    let cnt = 0;
    for (let q = 0; q < rows.length; q++) {
      const xs = rows[q]; if (xs.length < 2) continue; xs.sort((a, b) => a - b); const j = j0 + q;
      for (let t = 0; t + 1 < xs.length; t += 2) { let ia = Math.ceil((xs[t] - x0) / cell - 0.5), ib = Math.ceil((xs[t + 1] - x0) / cell - 0.5) - 1; if (ia < 0) ia = 0; if (ib >= gw) ib = gw - 1; for (let i = ia; i <= ib; i++) { const c = j * gw + i; if (owner[c] < 0) { owner[c] = bi; cnt++; } } }
    }
    return cnt;
  }
  function heatGrid() {
    if (HG) return HG;
    const bb = S.bb, cell = HCELL / MPU, pad = 2 * HSIGMA / MPU, x0 = bb[0] - pad, y0 = bb[1] - pad, gw = Math.ceil((bb[2] - bb[0] + 2 * pad) / cell), gh = Math.ceil((bb[3] - bb[1] + 2 * pad) / cell);
    const owner = new Int16Array(gw * gh).fill(-1), count = new Int32Array(S.brgy.length), lab = new Int8Array(gw * gh).fill(-1);
    S.brgy.forEach((f, bi) => { count[bi] = rasterOwner(f, bi, owner, x0, y0, cell, gw, gh); });
    const mi = S.brgy.map(f => S.nbr.indexOf(f.muni)); for (let c = 0; c < owner.length; c++) if (owner[c] >= 0) lab[c] = mi[owner[c]];
    return (HG = { x0, y0, cell, gw, gh, owner, count, lab });
  }
  function boxesFor(sigma, n) {
    const wi = Math.sqrt(12 * sigma * sigma / n + 1); let wl = Math.floor(wi); if (wl % 2 === 0) wl--; const wu = wl + 2, m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4)), out = [];
    for (let i = 0; i < n; i++) out.push(((i < m ? wl : wu) - 1) / 2); return out;
  }
  function boxH(src, dst, w, h, r) {
    const inv = 1 / (2 * r + 1);
    for (let y = 0; y < h; y++) { const o = y * w; let sum = 0; for (let x = 0; x <= Math.min(r, w - 1); x++) sum += src[o + x];
      for (let x = 0; x < w; x++) { dst[o + x] = sum * inv; const add = x + r + 1, sub = x - r; if (add < w) sum += src[o + add]; if (sub >= 0) sum -= src[o + sub]; } }
  }
  function boxV(src, dst, w, h, r) {
    const inv = 1 / (2 * r + 1), cs = new Float32Array(w);
    for (let y = 0; y <= Math.min(r, h - 1); y++) { const o = y * w; for (let x = 0; x < w; x++) cs[x] += src[o + x]; }
    for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) dst[o + x] = cs[x] * inv; const add = y + r + 1, sub = y - r;
      if (add < h) { const oa = add * w; for (let x = 0; x < w; x++) cs[x] += src[oa + x]; } if (sub >= 0) { const os = sub * w; for (let x = 0; x < w; x++) cs[x] -= src[os + x]; } }
  }
  function heatPrep() {
    if (HB || !S.brgy.length || !D.LABELS.length) return HB;
    const g = heatGrid(), n = g.gw * g.gh, radii = boxesFor(HSIGMA / HCELL, 3), a = new Float32Array(n), tmp = new Float32Array(n);
    for (let c = 0; c < n; c++) a[c] = g.owner[c] >= 0 ? 1 : 0;
    for (const r of radii) { boxH(a, tmp, g.gw, g.gh, r); boxV(tmp, a, g.gw, g.gh, r); }
    return (HB = { mask: new Float32Array(a), a, tmp, fields: [], maxes: [], next: 0, n, g, gen: D.SETS });
  }
  function heatStep() {
    const B = heatPrep(); if (!B) return true; if (B.gen !== D.SETS) { HB = null; HEAT = null; return heatStep(); }
    if (B.next >= D.SETS.length) return true;
    const g = B.g, n = B.n, a = B.a, tmp = B.tmp, mask = B.mask, set = D.SETS[B.next], radii = boxesFor(HSIGMA / HCELL, 3);
    const w = S.brgy.map((f, bi) => { const st = set.get(f.key); return st && g.count[bi] ? st.total : 0; });
    for (let c = 0; c < n; c++) { const o = g.owner[c]; a[c] = o >= 0 ? w[o] : 0; }
    for (const r of radii) { boxH(a, tmp, g.gw, g.gh, r); boxV(tmp, a, g.gw, g.gh, r); }
    const fld = new Float32Array(n); let mx = 0;
    for (let c = 0; c < n; c++) { const o = g.owner[c]; if (o < 0 || w[o] <= 0) continue; const m = mask[c], v = m > 1e-4 ? a[c] / m : w[o]; fld[c] = v; if (v > mx) mx = v; }
    B.fields.push(fld); B.maxes.push(mx); B.next++;
    return B.next >= D.SETS.length;
  }
  function ensureHeat() {
    if (HEAT) return HEAT; if (!S.brgy.length || !D.LABELS.length) return null;
    while (!heatStep()) { }
    const B = HB, g = B.g, n = B.n, ny = D.YEARS.length, fields = B.fields.map(f => new Float32Array(f)), maxes = B.maxes;
    const yMax = Math.max(1e-6, ...maxes.slice(0, ny));
    fields.forEach((fld, i) => { const k = 1 / (i < ny ? yMax : Math.max(1e-6, maxes[i])); for (let c = 0; c < n; c++) fld[c] *= k; });
    const cvh = document.createElement('canvas'); cvh.width = g.gw; cvh.height = g.gh; const c2 = cvh.getContext('2d'), img = c2.createImageData(g.gw, g.gh), lut = new Uint8ClampedArray(1024 * 4);
    for (let k = 0; k < 1024; k++) { const t = Math.pow(k / 1023, 0.75); if (k === 0) continue; const col = heatColor(t), fade = Math.min(1, 0.35 + t * 3); lut[k * 4] = col[0]; lut[k * 4 + 1] = col[1]; lut[k * 4 + 2] = col[2]; lut[k * 4 + 3] = Math.round(255 * fade * (0.62 + 0.3 * t)); }
    return (HEAT = { fields, cv: cvh, c2, img, lut, g, key: '' });
  }
  let heatIdle = 0;
  function warmHeat() {
    clearTimeout(heatIdle); if (!S.brgy.length || HEAT) return;
    heatIdle = setTimeout(() => { try { if (!heatStep()) warmHeat(); } catch (e) { } }, 60);
  }
  function heatImage(h, isoIdx) {
    const bl = blendIdx(), key = bl.a + '|' + bl.b + '|' + bl.f.toFixed(3) + '|' + isoIdx; if (h.key === key) return; h.key = key;
    const A = h.fields[bl.a], B = h.fields[bl.b], f = bl.f, lut = h.lut, d = h.img.data, own = h.g.owner, lab = h.g.lab, n = A.length;
    for (let i = 0; i < n; i++) {
      const o = i << 2; if (own[i] < 0 || (isoIdx >= 0 && lab[i] !== isoIdx)) { d[o + 3] = 0; continue; }
      let k = ((A[i] + (B[i] - A[i]) * f) * 1023) | 0; if (k > 1023) k = 1023; if (k <= 0) { d[o + 3] = 0; continue; } const l = k << 2; d[o] = lut[l]; d[o + 1] = lut[l + 1]; d[o + 2] = lut[l + 2]; d[o + 3] = lut[l + 3];
    }
    h.c2.putImageData(h.img, 0, 0);
  }
  function drawHeat() {
    const h = ensureHeat(); if (!h) return; const g = h.g;
    heatImage(h, S.iso ? S.nbr.indexOf(S.iso) : -1);
    ctx.save(); ctx.globalAlpha = ease(M.fade); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (SC * g.cell >= 3.2 && !LITE) {
      ctx.beginPath(); const vx0 = CX - HW / SC, vx1 = CX + HW / SC, vy0 = CY - HH / SC, vy1 = CY + HH / SC;
      for (const f of S.brgy) { if ((S.iso && f.muni !== S.iso) || f.bb[2] < vx0 || f.bb[0] > vx1 || f.bb[3] < vy0 || f.bb[1] > vy1) continue; tracePolys(f.polys); }
      ctx.clip('evenodd');
    }
    ctx.drawImage(h.cv, (g.x0 - CX) * SC + HW, (g.y0 - CY) * SC + HH, g.gw * g.cell * SC, g.gh * g.cell * SC); ctx.restore();
  }

  let anim = 0, inertia = 0;
  const ZA = { on: false, tz: 0, px: 0, py: 0, wx: 0, wy: 0, raf: 0, tau: 100, last: 0 };
  const stopAnim = keepZoom => { cancelAnimationFrame(anim); cancelAnimationFrame(inertia); anim = 0; inertia = 0; if (!keepZoom) { ZA.on = false; cancelAnimationFrame(ZA.raf); ZA.raf = 0; } };
  function zoomSmooth(dz, px, py, tau) {
    userMoved = true; stopAnim(true); if (reduceMotion()) { zoomAt(V.z + dz, px, py); return; }
    const s0 = scale(); ZA.tz = clampZ((ZA.on ? ZA.tz : V.z) + dz);
    if (!ZA.on || Math.hypot(px - ZA.px, py - ZA.py) > 2) { ZA.px = px; ZA.py = py; ZA.wx = V.cx + (px - W / 2) / s0; ZA.wy = V.cy + (py - H / 2) / s0; }
    ZA.tau = tau || 100; ZA.last = performance.now(); ZA.on = true; if (!ZA.raf) ZA.raf = requestAnimationFrame(zoomStep);
  }
  function zoomStep() {
    ZA.raf = 0; if (!ZA.on) return;
    const now = performance.now(), dt = Math.max(1, Math.min(48, now - ZA.last)); ZA.last = now;
    let z = V.z + (ZA.tz - V.z) * (1 - Math.exp(-dt / ZA.tau)); if (Math.abs(ZA.tz - z) < 0.003) z = ZA.tz;
    V.z = z; const s = scale(); V.cx = ZA.wx - (ZA.px - W / 2) / s; V.cy = ZA.wy - (ZA.py - H / 2) / s; clampView(); draw();
    if (z === ZA.tz) ZA.on = false; else ZA.raf = requestAnimationFrame(zoomStep);
  }
  function clampView() {
    let x0 = 0, x1 = 1, y0 = 0.01, y1 = 0.99;
    if (S.bb && W) { const s = scale(), px = Math.max(40, W * 0.35) / s, py = Math.max(40, H * 0.35) / s; x0 = Math.max(0, S.bb[0] - px); x1 = Math.min(1, S.bb[2] + px); y0 = Math.max(0.01, S.bb[1] - py); y1 = Math.min(0.99, S.bb[3] + py); }
    V.cx = Math.max(x0, Math.min(x1, V.cx)); V.cy = Math.max(y0, Math.min(y1, V.cy));
  }
  function zoomAt(z, px, py) { z = clampZ(z); const s0 = scale(), wx = V.cx + (px - W / 2) / s0, wy = V.cy + (py - H / 2) / s0; V.z = z; const s1 = scale(); V.cx = wx - (px - W / 2) / s1; V.cy = wy - (py - H / 2) / s1; clampView(); redraw(); }
  function flyTo(cx, cy, z, ms) {
    stopAnim(); z = clampZ(z);
    if (!ms || reduceMotion()) { V.cx = cx; V.cy = cy; V.z = z; clampView(); redraw(); return; }
    const s = { cx: V.cx, cy: V.cy, z: V.z }, t0 = performance.now(), dz = z - s.z, arc = Math.abs(dz) > 0.3, f1 = Math.pow(2, -dz), den = 1 - f1;
    const fx = arc ? (cx - s.cx * f1) / den : 0, fy = arc ? (cy - s.cy * f1) / den : 0;
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms), e = ease(k), zc = s.z + dz * e; V.z = zc;
      if (arc) { const f = Math.pow(2, -(zc - s.z)); V.cx = fx + (s.cx - fx) * f; V.cy = fy + (s.cy - fy) * f; } else { V.cx = s.cx + (cx - s.cx) * e; V.cy = s.cy + (cy - s.cy) * e; }
      if (k >= 1) { V.cx = cx; V.cy = cy; V.z = z; }
      clampView(); draw(); if (k < 1) anim = requestAnimationFrame(step); else anim = 0;
    };
    anim = requestAnimationFrame(step);
  }
  function insets() { const o = { l: 16, r: 16, t: 16, b: 16 }; ABG.emit('insets', o); return o; }
  function fit(b, maxZ, ms) {
    const pd = insets(), aw = Math.max(80, W - pd.l - pd.r), ah = Math.max(80, H - pd.t - pd.b), dx = Math.max(1e-9, b[2] - b[0]), dy = Math.max(1e-9, b[3] - b[1]);
    const sc = Math.min(aw / dx, ah / dy), z = Math.min(maxZ || MAXZ, clampZ(Math.log2(sc / 256)));
    const s = 256 * Math.pow(2, z), ox = (pd.l - pd.r) / 2, oy = (pd.t - pd.b) / 2;
    flyTo((b[0] + b[2]) / 2 - ox / s, (b[1] + b[3]) / 2 - oy / s, z, ms);
  }
  const fitMuni = ms => {
    if (S.iso) { fit(S.iso.bb, 14, ms); return; }
    const b = S.nbr.length ? S.nbr.reduce((a, n) => a ? [Math.min(a[0], n.bb[0]), Math.min(a[1], n.bb[1]), Math.max(a[2], n.bb[2]), Math.max(a[3], n.bb[3])] : n.bb.slice(), null) : S.bb;
    fit(b, 14, ms);
  };

  const ptrs = new Map(); let gest = null, lastTap = { t: 0, x: 0, y: 0 }, tracks = [];
  const rel = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function startGesture() {
    const ps = [...ptrs.values()];
    if (ps.length === 1) gest = { type: 'pan', moved: 0, multi: false };
    else if (ps.length >= 2) { const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) || 1, mxp = (ps[0].x + ps[1].x) / 2, myp = (ps[0].y + ps[1].y) / 2, s = scale(); gest = { type: 'pinch', d0: d, z0: V.z, ax: V.cx + (mxp - W / 2) / s, ay: V.cy + (myp - H / 2) / s, moved: 99, multi: true }; }
  }
  cv.addEventListener('pointerdown', e => {
    if (e.button > 0) return; userMoved = true; try { cv.setPointerCapture(e.pointerId); } catch (err) { } const p = rel(e);
    const wasMoving = !!(anim || inertia); stopAnim();
    ptrs.set(e.pointerId, { x: p.x, y: p.y, x0: p.x, y0: p.y, t: performance.now(), type: e.pointerType, wasMoving });
    const multi = gest && gest.multi; startGesture(); if (multi && gest) gest.multi = true; tracks = [{ x: p.x, y: p.y, t: performance.now() }];
  });
  cv.addEventListener('pointermove', e => {
    const p = rel(e), o = ptrs.get(e.pointerId);
    if (!o) { if (e.pointerType === 'mouse') setHover(p.x, p.y); return; }
    if (gest && gest.type === 'pan' && ptrs.size === 1) {
      const dx = p.x - o.x, dy = p.y - o.y; o.x = p.x; o.y = p.y; gest.moved += Math.abs(dx) + Math.abs(dy);
      if (gest.moved > 3) { const s = scale(); V.cx -= dx / s; V.cy -= dy / s; clampView(); redraw(); }
      tracks.push({ x: p.x, y: p.y, t: performance.now() }); if (tracks.length > 6) tracks.shift();
    } else if (gest && gest.type === 'pinch' && ptrs.size >= 2) {
      o.x = p.x; o.y = p.y; const ps = [...ptrs.values()], d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) || 1, mxp = (ps[0].x + ps[1].x) / 2, myp = (ps[0].y + ps[1].y) / 2;
      V.z = clampZ(gest.z0 + Math.log2(d / gest.d0)); const s = scale(); V.cx = gest.ax - (mxp - W / 2) / s; V.cy = gest.ay - (myp - H / 2) / s; clampView(); redraw();
    }
  });
  function endPtr(e) {
    const o = ptrs.get(e.pointerId); if (!o) return; const p = rel(e); ptrs.delete(e.pointerId);
    const g = gest, quick = performance.now() - o.t < 450, still = Math.hypot(p.x - o.x0, p.y - o.y0) < 10;
    if (ptrs.size === 0) {
      if (g && !g.multi && quick && still && !o.wasMoving && e.type === 'pointerup') tapAt(p.x, p.y);
      else if (g && g.type === 'pan' && !g.multi && tracks.length > 2) fling();
      gest = null;
    } else { gest = null; startGesture(); if (gest) gest.multi = true; }
  }
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && sel) select(null); });
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hover = null; ABG.emit('hover', null); redraw(); } });
  function fling() {
    const a = tracks[0], b = tracks[tracks.length - 1], dt = b.t - a.t; if (dt < 5 || performance.now() - b.t > 80) return;
    let vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt; if (Math.hypot(vx, vy) < 0.25) return; let last = performance.now();
    const step = now => { const dt2 = Math.min(40, now - last); last = now; const s = scale(); V.cx -= vx * dt2 / s; V.cy -= vy * dt2 / s; clampView(); draw(); const f = Math.pow(0.94, dt2 / 16); vx *= f; vy *= f; if (Math.hypot(vx, vy) > 0.03) inertia = requestAnimationFrame(step); else inertia = 0; };
    inertia = requestAnimationFrame(step);
  }
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = rel(e); cancelAnimationFrame(anim); cancelAnimationFrame(inertia); anim = inertia = 0; zoomSmooth(-e.deltaY * (e.ctrlKey ? 0.012 : (e.deltaMode ? 0.05 : 0.0028)), p.x, p.y, e.ctrlKey ? 70 : 110); }, { passive: false });
  cv.addEventListener('keydown', e => {
    const s = scale(), k = 90 / s; let h = true;
    if (e.key === 'ArrowLeft') V.cx -= k; else if (e.key === 'ArrowRight') V.cx += k; else if (e.key === 'ArrowUp') V.cy -= k; else if (e.key === 'ArrowDown') V.cy += k;
    else if (e.key === '+' || e.key === '=') zoomBy(1); else if (e.key === '-') zoomBy(-1); else if (e.key === 'Escape') select(null); else h = false;
    if (h) { e.preventDefault(); clampView(); redraw(); }
  });
  function zoomBy(d) { zoomSmooth(d, W / 2, H / 2, 120); }

  function tapAt(px, py) {
    const now = performance.now();
    if (now - lastTap.t < 320 && Math.hypot(px - lastTap.x, py - lastTap.y) < 28) { lastTap.t = 0; zoomSmooth(1, px, py, 120); return; }
    lastTap = { t: now, x: px, y: py };
    const h = hitTest(px, py);
    const same = h && sel && h.type === sel.type && (h.f ? h.f === sel.f : h.m ? h.m === sel.m : h.p === sel.p);
    select(same ? null : h, { fly: false });
  }
  const muniMode = () => LAY.names && S.nbr.length > 0 && V.z < NAME_Z;
  function hitTest(px, py) {
    if (muniMode()) {
      const s0 = scale(), mx0 = V.cx + (px - W / 2) / s0, my0 = V.cy + (py - H / 2) / s0, m0 = muniAt(mx0, my0);
      return m0 && !(S.iso && m0 !== S.iso) ? { type: 'muni', m: m0 } : null;
    }
    for (let i = HITS.length - 1; i >= 0; i--) { const h = HITS[i], x = (h.wx - V.cx) * scale() + W / 2, y = (h.wy - V.cy) * scale() + H / 2; if (Math.hypot(px - x, py - y) <= h.r + 4) return { type: 'brgy', f: h.f }; }
    for (const h of POI_HITS) { const x = (h.p.x - V.cx) * scale() + W / 2, y = (h.p.y - V.cy) * scale() + H / 2; if (Math.hypot(px - x, py - y) <= h.r) return { type: 'poi', p: h.p }; }
    const s = scale(), wx = V.cx + (px - W / 2) / s, wy = V.cy + (py - H / 2) / s;
    for (const f of S.brgy) { if (S.iso && f.muni !== S.iso) continue; if (featHas(f, wx, wy)) return { type: 'brgy', f }; }
    const mu = muniAt(wx, wy); if (mu && S.iso && mu !== S.iso) return null;
    if (mu) return { type: 'muni', m: mu };
    return null;
  }
  function setHover(px, py) {
    const h = hitTest(px, py), nh = h && (h.type === 'brgy' || h.type === 'muni') ? h : null; if ((nh && (nh.f || nh.m)) !== (hover && (hover.f || hover.m))) { hover = nh; redraw(); }
    cv.style.cursor = h ? 'pointer' : 'grab'; ABG.emit('hover', h ? { x: px, y: py, h } : null);
    const s = scale(); hud.lat = ilat(V.cy + (py - H / 2) / s); hud.lon = ilon(V.cx + (px - W / 2) / s); hud.mouse = true;
  }
  function select(s, opt) {
    sel = s; if (s) { userMoved = true; selT = performance.now(); }
    if (s) { if (s.type === 'muni') S.selMuni = s.m; else if (s.type === 'brgy') S.selMuni = s.f.muni || S.selMuni; else if (s.type === 'poi') S.selMuni = muniAt(s.p.x, s.p.y) || S.selMuni; }
    redraw(); ABG.emit('select', s, opt || {});
    if (s && opt && opt.fly) {
      if (s.type === 'brgy') fit(s.f.bb, 14, 600); else if (s.type === 'muni') fit(s.m.bb, 14, 600); else flyTo(s.p.x, s.p.y, Math.max(V.z, 15), 600);
    }
  }

  const hud = { lat: 0, lon: 0, mouse: false }; let hudKey = '';
  let hudT = 0, hudTm = 0;
  function updateHud() {
    const ppm = SC / MPU, steps = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    let m = steps[0]; for (const s of steps) { m = s; if (s * ppm >= 80) break; }
    if (!hud.mouse) { hud.lat = ilat(V.cy); hud.lon = ilon(V.cx); }
    const key = m + '|' + Math.round(m * ppm) + '|' + hud.lat.toFixed(4) + hud.lon.toFixed(4) + V.z.toFixed(1); if (key === hudKey) return; const now = performance.now(); if (now - hudT < 100) { clearTimeout(hudTm); hudTm = setTimeout(updateHud, 110); return; } hudT = now; hudKey = key;
    $('scaleBar').style.width = Math.round(m * ppm) + 'px'; $('scaleTxt').textContent = m >= 1000 ? (m / 1000) + ' km' : m + ' m';
    $('coord').textContent = hud.lat.toFixed(5) + ', ' + hud.lon.toFixed(5) + '  z' + V.z.toFixed(1);
  }
  cv.addEventListener('pointerdown', () => { hud.mouse = false; });

  let fadeTween = 0, timeTween = 0;
  function tweenFade() { cancelAnimationFrame(fadeTween); if (reduceMotion()) { M.fade = 1; redraw(); return; } const t0 = performance.now(); M.fade = 0; const step = t => { M.fade = Math.min(1, (t - t0) / 450); draw(); if (M.fade < 1) fadeTween = requestAnimationFrame(step); }; fadeTween = requestAnimationFrame(step); }
  let plainTween = 0;
  function tweenPlain(to) {
    cancelAnimationFrame(plainTween); const from = M.plain; if (from === to) return;
    if (reduceMotion()) { M.plain = to; redraw(); return; }
    const t0 = performance.now(), ms = 520 * Math.abs(to - from), step = () => { const k = Math.min(1, (performance.now() - t0) / ms); M.plain = from + (to - from) * k; if (k >= 1) M.plain = to; draw(); if (k < 1) plainTween = requestAnimationFrame(step); };
    plainTween = requestAnimationFrame(step);
  }
  function setMode(m) { M.mode = m; M.t = M.idx; tweenPlain(m === 'heat' || m === 'theme' ? 1 : 0); if (m !== 'none') tweenFade(); else redraw(); ABG.emit('mode', m); }
  function setTime(i, animate) {
    const n = D.LABELS.length; i = Math.max(0, Math.min(n - 1, i)); const from = M.t; if (M.mode === 'theme' && i !== M.idx) xfade(420); M.idx = i; cancelAnimationFrame(timeTween);
    ABG.emit('time', i);
    if (!animate || M.mode === 'none' || from === i || reduceMotion()) { M.t = i; redraw(); return; }
    const ms = 600 + Math.max(0, Math.abs(i - from) - 1) * 220, t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / ms); M.t = from + (i - from) * ease(k); draw(); if (k < 1) timeTween = requestAnimationFrame(step); else M.t = i; };
    timeTween = requestAnimationFrame(step);
  }
  function setLayer(k, v) { LAY[k] = v; redraw(); ABG.emit('layer', k, v); }
  function setIso(name) {
    const o = name ? S.nbr.find(n => n.name === name) || null : null; if (S.iso === o) return;
    xfade(420); S.iso = o; hover = null;
    if (sel) { const m = sel.type === 'muni' ? sel.m : sel.type === 'brgy' ? sel.f.muni : sel.type === 'poi' ? muniAt(sel.p.x, sel.p.y) : null; if (o && m !== o) select(null); }
    const all = S.nbr.reduce((b, n) => b ? [Math.min(b[0], n.bb[0]), Math.min(b[1], n.bb[1]), Math.max(b[2], n.bb[2]), Math.max(b[3], n.bb[3])] : n.bb.slice(), null);
    fit(o ? o.bb : all, 14, 500); redraw(); ABG.emit('iso', o ? o.name : null);
  }

  ABG.map = {
    refit(ms) { if (!userMoved && S.bb) fitMuni(ms || 0); },
    S, LAY, V, M, PAL, POI_NAMES,
    get W() { return W; }, get H() { return H; },
    setMode, setTime, setLayer, themeScale, setIso, getIso: () => S.iso ? S.iso.name : null, select, flyTo, fit, fitMuni, zoomBy, redraw, resize, hitTest,
    getSel: () => sel, setGradNums: v => { M.gradNums = v; redraw(); },
    brgyByKey: k => S.brgy.find(b => b.key === k), brgyName: k => { const f = S.brgy.find(b => b.key === k); return f ? f.name : /:$/.test(k) ? 'Barangay not stated' : k.split(':')[1].toUpperCase(); }, brgyMuni: k => { const f = S.brgy.find(b => b.key === k); return f ? f.mname : ''; },
    project: (lon, lat) => ({ x: mx(lon), y: my(lat) })
  };
  ABG.on('crimefilter', () => { xfade(300); HEAT = null; HB = null; THV++; redraw(); if (M.mode === 'heat') warmHeat(); });
  load();
  new ResizeObserver(() => { if (!document.body.classList.contains('panel-anim')) resize(); }).observe(stage); window.addEventListener('resize', () => resize());
  resize(); fitMuni(0);
  M.idx = Math.max(0, D.LABELS.length - 1); M.t = M.idx;
  ABG.emit('ready');
  setTimeout(warmHeat, 1500);

})();
