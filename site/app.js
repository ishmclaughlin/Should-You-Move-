/* Should you move? — client app. Data: data/data.json (built by pipeline/build.py). */
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => n == null ? '—' : Math.round(n).toLocaleString('en-US');
const usd = n => n == null ? '—' : '$' + Math.round(n).toLocaleString('en-US');
const usdK = n => n >= 1e6 ? '$' + (n/1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : '$' + Math.round(n/1e3) + 'k';
const clamp = x => Math.max(0, Math.min(100, x));
const hav = (a, b, c, d) => { const p = Math.PI/180, s = Math.sin((c-a)*p/2)**2 + Math.cos(a*p)*Math.cos(c*p)*Math.sin((d-b)*p/2)**2; return 7917.6*Math.asin(Math.sqrt(s)); };

// ---- factors: key, label, signed, short description ----
const F = [
 ['scene','Social life',0,'Young adults (25–34) per sq mi nearby: a proxy for restaurants, bars and people your age'],
 ['dens','Density',1,'Right: prefer busy, dense places. Left: prefer space and quiet'],
 ['anchor','Near my city',0,'Door-to-door hours to the city you chose, by car or plane, whichever is faster'],
 ['air','Air travel',0,'Annual passengers at airports within your drive limit'],
 ['ski','Skiing',0,'Drive time to the nearest of 80 major ski areas'],
 ['terr','Hills & mountains',0,'Elevation change within 25 miles: hiking, cycling, scenery'],
 ['cost','Rent',0,'Typical monthly rent (Zillow). Lower scores better'],
 ['price','Home prices',0,'Typical home value (Zillow). Lower scores better'],
 ['inc','Income tax',0,'State + local income tax at your income'],
 ['cg','Capital gains tax',0,'State + local top long-term capital gains rate'],
 ['est','Estate tax',0,'State estate or inheritance tax on your estate size'],
 ['safe','Safety',0,'Violent crime per 100k (FBI 2024): city where available, else state'],
 ['scar','Housing scarcity',1,'Right: tight markets that hold value. Left: loose markets, easier to buy'],
 ['trauma','Trauma care',0,'Drive time to the nearest trauma center at the level you pick (HIFLD hospitals)'],
 ['clim','Climate',0,'Mild summers and winters score best: average summer high and winter low (NOAA 1991–2020)'],
];
const KEYS = F.map(f => f[0]);
const PRESETS = {
 balanced: {label:'Balanced', w:{scene:4,dens:0,anchor:0,air:4,ski:1,terr:2,cost:5,price:3,inc:3,cg:1,est:0,safe:5,scar:0,trauma:2,clim:3}},
 move20: {label:'The 20-Year Move (creator’s picks)', w:{scene:6,dens:0,anchor:6,air:4,ski:2,terr:2,cost:4,price:0,inc:3,cg:1,est:1,safe:2,scar:0,trauma:3,clim:3}, s:{anchor:0,inc:2e6,fs:'m',hub:2,drive:60}},
 budget: {label:'Budget first', w:{scene:2,dens:0,anchor:0,air:2,ski:0,terr:1,cost:9,price:8,inc:5,cg:0,est:0,safe:5,scar:-3,trauma:1,clim:1}},
 outdoors: {label:'Outdoors first', w:{scene:2,dens:-4,anchor:0,air:3,ski:8,terr:8,cost:3,price:2,inc:2,cg:0,est:0,safe:4,scar:0,trauma:2,clim:3}},
 city: {label:'City life', w:{scene:9,dens:6,anchor:0,air:6,ski:0,terr:0,cost:3,price:0,inc:2,cg:0,est:0,safe:3,scar:0,trauma:1,clim:2}},
 retire: {label:'Retire well', w:{scene:0,dens:-3,anchor:0,air:4,ski:0,terr:2,cost:4,price:3,inc:4,cg:6,est:6,safe:8,scar:2,trauma:7,clim:5}, s:{estate:30e6}},
};
const DEF = {w:{...PRESETS.balanced.w}, anchor:-1, inc:2e6, fs:'m', estate:0, drive:60, hub:2, airOn:true, maxRent:0, maxPrice:0, cmp:[], trLvl:2, clim:0};
let S = structuredClone(DEF);
const CLIMS = [[0, 'Both'], [1, 'Summer heat'], [2, 'Winter cold']];
const HUBR = {S:1, M:2, L:3};
const RAMP = ['#efe7d6','#d2e2cf','#9fcdbd','#5dae9f','#228680','#0a524e'];
const BINS = [[0,.35,'Bottom 35%'],[.35,.65,'Middle 30%'],[.65,.85,'Top 35%'],[.85,.95,'Top 15%'],[.95,.99,'Top 5%'],[.99,1.01,'Top 1%']];
const RENTS = [0,1500,2000,2500,3000,4000,5000,7500], PRICES = [1.5e6,3e6,5e6,7e6,0];  // 0 = $10M+ (no cap)
// Income and estate brackets; each is scored at a representative value inside the range
const INCOMES = [[2e6,'$1–3M'],[4e6,'$3–5M'],[7.5e6,'$5–10M'],[15e6,'$10M+']];
const ESTATES = [[0,'No estate tax concern'],[30e6,'$10–50M'],[75e6,'$50–100M'],[150e6,'$100M+']];
const snap = (v, opts) => opts.reduce((b, o) => Math.abs(o[0] - v) < Math.abs(b[0] - v) ? o : b)[0];

let D, M, N, AP, score, pass, rank, order = [], map, sel = -1, GJ, anchorH = null, anchorKey = '';

// ---- taxes ----
function bracketTax(st, inc, fs) {
  const T = M.tax[st]; if (!T) return 0;
  const br = fs === 'm' ? T.m : T.s, sd = T.sd[fs === 'm' ? 1 : 0], x = Math.max(0, inc - sd);
  let t = 0;
  for (let k = 0; k < br.length; k++) { const lo = br[k][0], hi = k + 1 < br.length ? br[k+1][0] : Infinity; if (x > lo) t += (Math.min(x, hi) - lo) * br[k][1] / 100; }
  return t;
}
function localTax(L, inc, fs, stTax) {
  if (!L) return 0;
  if (L.rate) return inc * L.rate / 100;
  if (L.pct_of_state) return stTax * L.pct_of_state / 100;
  if (L.pdx) { const t1 = fs === 'm' ? 200e3 : 125e3, t2 = fs === 'm' ? 400e3 : 250e3;
    let t = Math.max(0, inc - t1) * 0.01;
    if (L.pdx === 'mult') t += Math.max(0, Math.min(inc, t2) - t1) * 0.015 + Math.max(0, inc - t2) * 0.03;
    return t; }
  return 0;
}
const taxCache = new Map();
function taxes(i) {
  const key = D.st[i] + '|' + D.loc[i];
  if (taxCache.has(key)) return taxCache.get(key);
  const st = D.st[i], L = D.loc[i] >= 0 ? M.local[D.loc[i]] : null;
  const s = bracketTax(st, S.inc, S.fs), l = localTax(L, S.inc, S.fs, s);
  const incRate = S.inc > 0 ? (s + l) / S.inc * 100 : 0;
  let cg = M.cg[st] || 0; if (L && (L.name === 'New York City' || /Maryland|Baltimore/.test(L.name))) cg += L.rate;
  if (L && L.pdx) cg += L.pdx === 'mult' ? 4 : 1;
  const E = M.estate[st]; let est = 0;
  if (E && S.estate > 0) { const [ex, top, kind] = E, X = S.estate; let t = 0;
    if (kind === 'inheritance') t = Math.max(0, X - ex) * top / 100;
    else if (kind === 'cliff') t = X <= ex ? 0 : X >= ex * 1.05 ? X * top / 100 * 0.8 : (X - ex) / (0.05 * ex) * X * top / 100 * 0.8;
    else t = Math.max(0, X - ex) * top / 100 * 0.8;
    est = t / X * 100; }
  const r = {incRate, local: L, cg, est, estRule: E};
  taxCache.set(key, r); return r;
}

// ---- anchor travel time ----
function anchorHours() {
  const key = S.anchor; if (anchorKey === key && anchorH) return anchorH;
  anchorKey = key; anchorH = new Float32Array(N).fill(NaN);
  if (S.anchor < 0) return anchorH;
  const [, la, lo, code] = M.anchors[S.anchor];
  const ap = AP.find(a => a[0] === code) || AP[0];
  for (let i = 0; i < N; i++) {
    const dm = hav(D.lat[i], D.lng[i], la, lo), drive = dm * 1.25 / 55 + 0.25;
    let fly = Infinity;
    for (const [a, m] of D.air[i]) { const A = AP[a]; if (HUBR[A[2]] >= 2) { const fm = hav(A[4], A[5], ap[4], ap[5]); if (fm > 150) fly = m / 60 + 2 + fm / 450 + 0.75; break; } }
    anchorH[i] = Math.min(drive, fly);
  }
  return anchorH;
}

function airFor(i) { let sum = 0, best = null;
  for (const [a, m] of D.air[i]) { if (m > S.drive) break; const A = AP[a]; if (HUBR[A[2]] >= S.hub) { sum += A[3]; if (!best) best = [A, m]; } }
  return {sum, best, s: sum > 0 ? clamp((Math.log10(sum) - 6) / 2 * 100) : 0}; }

const skiS = m => clamp(100 * (1 - Math.log(Math.max(m, 20) / 20) / Math.log(24)));
// Climate: summer high 100 at <=80°F, 0 at >=105°F; winter low 100 at >=45°F, 0 at <=5°F. No station nearby: null
const heatS = i => D.heat[i] == null ? null : clamp((105 - D.heat[i]) / 25 * 100);
const coldS = i => D.cold[i] == null ? null : clamp((D.cold[i] - 5) / 40 * 100);
const climS = i => { const h = heatS(i), c = coldS(i); return h == null || c == null ? null : S.clim === 1 ? h : S.clim === 2 ? c : (h + c) / 2; };
function subs(i) {
  const t = taxes(i), a = airFor(i), h = anchorHours()[i];
  return { scene: D.scene_s[i], dens: S.w.dens < 0 ? 100 - D.dens_s[i] : D.dens_s[i],
    clim: climS(i),
    anchor: isNaN(h) ? null : clamp(100 * (1 - Math.log(Math.max(h, .75) / .75) / Math.log(10 / .75))),
    air: a.s, ski: Math.max(skiS(D.ski_m[i]), 0.6 * skiS(D.skl_m[i])), terr: D.terr_s[i],
    trauma: clamp(100 * (1 - Math.log(Math.max(D['tr' + S.trLvl + '_m'][i], 15) / 15) / Math.log(8))),
    cost: D.rent_s[i], price: D.price_s[i], inc: clamp(100 - t.incRate / 12 * 100), cg: clamp(100 - t.cg / 14 * 100),
    est: clamp(100 - t.est / 16 * 100), safe: D.safe_s[i], scar: D.scar_s[i] == null ? null : S.w.scar < 0 ? 100 - D.scar_s[i] : D.scar_s[i],
    _a: a, _t: t, _h: h };
}
function compute() {
  taxCache.clear(); score = new Float32Array(N); pass = new Uint8Array(N);
  const w = KEYS.map(k => k === 'anchor' && S.anchor < 0 ? 0 : Math.abs(S.w[k])), tw = w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < N; i++) {
    const s = subs(i); let v = 0;
    for (let k = 0; k < KEYS.length; k++) if (w[k]) v += w[k] * (s[KEYS[k]] ?? 50);
    score[i] = tw ? v / tw : 50;
    pass[i] = (!S.airOn || s._a.best) && (!S.maxRent || D.rent[i] <= S.maxRent) && (!S.maxPrice || D.zhvi[i] <= S.maxPrice) ? 1 : 0;
  }
  order = []; for (let i = 0; i < N; i++) if (pass[i]) order.push(i);
  order.sort((a, b) => score[b] - score[a]);
  rank = new Int32Array(N).fill(-1); order.forEach((i, r) => rank[i] = r);
}
const tier = i => { if (!pass[i]) return -1; const p = 1 - rank[i] / Math.max(order.length - 1, 1); return BINS.findIndex(b => p >= b[0] && p < b[1]); };

// ---- URL state ----
function toHash() {
  const p = new URLSearchParams();
  p.set('w', KEYS.map(k => S.w[k]).join('.')); if (S.anchor >= 0) p.set('a', S.anchor);
  p.set('i', S.inc); p.set('f', S.fs); if (S.estate) p.set('e', S.estate);
  p.set('d', S.drive); p.set('h', S.hub); if (!S.airOn) p.set('ao', 0);
  if (S.trLvl !== 2) p.set('tl', S.trLvl);
  if (S.clim) p.set('cl', S.clim);
  if (S.maxRent) p.set('r', S.maxRent); if (S.maxPrice) p.set('p', S.maxPrice);
  if (S.cmp.length) p.set('c', S.cmp.join('.')); if (sel >= 0) p.set('z', D.zip[sel]);
  return p.toString();
}
function fromHash(h) {
  const p = new URLSearchParams(h.replace(/^#/, '')); if (!p.has('w')) return false;
  const w = p.get('w').split('.').map(Number);
  S.w.clim = 0;  // links made before the climate factor have no weight for it, and must keep their ranking
  KEYS.forEach((k, j) => { if (Number.isFinite(w[j])) S.w[k] = Math.max(F[j][2] ? -10 : 0, Math.min(10, w[j])); });
  const num = (k, d) => p.has(k) && Number.isFinite(+p.get(k)) ? +p.get(k) : d;
  S.anchor = Math.min(num('a', -1), M ? M.anchors.length - 1 : 99); S.inc = num('i', DEF.inc); S.fs = p.get('f') === 's' ? 's' : 'm';
  S.estate = num('e', 0); S.drive = num('d', 60); S.hub = num('h', 2); S.airOn = p.get('ao') !== '0';
  S.trLvl = [1, 2, 3].includes(num('tl', 2)) ? num('tl', 2) : 2; S.clim = [1, 2].includes(num('cl', 0)) ? num('cl', 0) : 0; S.maxRent = num('r', 0); S.maxPrice = num('p', 0); S.cmp = (p.get('c') || '').split('.').filter(z => /^\d{5}$/.test(z)).slice(0, 4);
  S.inc = snap(S.inc, INCOMES); S.estate = S.estate > 0 ? snap(S.estate, ESTATES.slice(1)) : 0;
  S.maxPrice = S.maxPrice > 0 && S.maxPrice < 10e6 ? snap(S.maxPrice, PRICES.slice(0, -1).map(v => [v])) : 0;
  S._z = p.get('z'); return true;
}
const save = () => { const h = toHash(); history.replaceState(null, '', '#' + h); try { localStorage.setItem('sym', h); } catch (e) {} };

// ---- paint ----
let painted = null;
function paint() {
  if (!map || !map.getSource('z')) return;
  for (let i = 0; i < N; i++) { const c = tier(i); if (!painted || painted[i] !== c) map.setFeatureState({source: 'z', id: i}, {c}); }
  painted = new Int8Array(N); for (let i = 0; i < N; i++) painted[i] = tier(i);
  $('#legn').textContent = `${fmt(order.length)} of ${fmt(N)} ZIPs pass your filters. Grey: filtered out.`;
  const st = $('#stat'); if (st) st.textContent = `${fmt(order.length)} of ${fmt(N)} ZIPs pass these filters.`;
}
let t0; const update = () => { clearTimeout(t0); t0 = setTimeout(() => { compute(); paint(); renderTop(); if (sel >= 0) renderDet(sel); renderCmpBadge(); save(); }, 90); };
function legend() { $('#leg').innerHTML = BINS.map((b, k) => [b, k]).reverse().map(([b, k]) => `<li><i style="background:${RAMP[k]}"></i>${b[2]}</li>`).join('') + '<li><i style="background:#dfe3e6"></i>Filtered out</li>'; }

// ---- controls panel ----
function controls() {
  const seg = (id, opts, cur) => `<div class="seg" data-id="${id}">${opts.map(([v, l]) => `<button data-v="${v}" class="${v == cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const sel_ = (id, opts, cur) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${v == cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  $('#ctl').innerHTML = `
  <div class="acts"><button class="btn small" id="cQuiz">Retake the quiz</button>${sel_('preset', [['', 'Load a preset…'], ...Object.entries(PRESETS).map(([k, p]) => [k, p.label])], '')}</div>
  <h3>Your situation</h3>
  <div class="f"><label class="lab" for="anchor">A city you need to reach often</label>${sel_('anchor', [[-1, 'None'], ...M.anchors.map((a, k) => [k, a[0]])], S.anchor)}</div>
  <div class="grid2 f"><div><label class="lab" for="inc">Household income</label>${sel_('inc', INCOMES, S.inc)}</div>
   <div><span class="lab">Filing</span>${seg('fs', [['s', 'Single'], ['m', 'Married']], S.fs)}</div></div>
  <div class="f"><label class="lab" for="estate">Estate size (for estate tax)</label>${sel_('estate', ESTATES, S.estate)}</div>
  <div class="f"><span class="lab">Trauma center you want nearby</span>${seg('trLvl', [[1, 'Level I'], [2, 'Level I–II'], [3, 'Level I–III']], S.trLvl)}<p>Level I: full-service, 24/7 surgeons, research. Level II: nearly the same care. Level III: stabilizes and transfers.</p></div>
  <div class="f"><span class="lab">Weather you want to avoid</span>${seg('clim', CLIMS, S.clim)}<p>Sets what the Climate factor scores. “Both” averages the two.</p></div>
  <h3>Filters</h3>
  <div class="row"><span>Must have an airport within reach</span><button class="sw" role="switch" id="airOn" aria-checked="${S.airOn}" aria-label="Airport filter"></button></div>
  <div class="f"><div class="l"><label for="drive">Max drive to airport</label><output id="dv">${S.drive} min</output></div>
   <input type="range" id="drive" min="15" max="120" step="15" value="${S.drive}"><p>Estimated: straight-line miles × 1.3 at 55 mph (40 in dense areas).</p>
   ${seg('hub', [[1, 'Any size'], [2, 'Mid-size+'], [3, 'Major hub']], S.hub)}</div>
  <div class="grid2 f"><div><label class="lab" for="maxRent">Max rent / month</label>${sel_('maxRent', RENTS.map(v => [v, v ? usd(v) : 'Any']), S.maxRent)}</div>
   <div><label class="lab" for="maxPrice">Max home value</label>${sel_('maxPrice', PRICES.map(v => [v, v ? usdK(v) : '$10M+']), S.maxPrice)}</div></div>
  <p id="stat"></p>
  <h3>How much each factor matters (0–10)</h3>
  ${F.map(([k, l, sg, n]) => `<div class="f"><div class="l"><label for="w_${k}">${l}</label><output id="o_${k}">${(sg && S.w[k] > 0 ? '+' : '') + S.w[k]}</output></div>
   <input type="range" id="w_${k}" min="${sg ? -10 : 0}" max="10" step="1" value="${S.w[k]}"><p>${n}${k === 'anchor' && S.anchor < 0 ? ' <b>Pick a city above to use this.</b>' : ''}</p></div>`).join('')}
  <div class="acts"><button class="btn ghost small" id="reset">Reset to balanced</button></div>`;
  F.forEach(([k, , sg]) => $('#w_' + k).addEventListener('input', e => { S.w[k] = +e.target.value; $('#o_' + k).textContent = (sg && S.w[k] > 0 ? '+' : '') + S.w[k]; update(); }));
  $('#drive').addEventListener('input', e => { S.drive = +e.target.value; $('#dv').textContent = S.drive + ' min'; update(); });
  $('#airOn').addEventListener('click', e => { S.airOn = !S.airOn; e.currentTarget.setAttribute('aria-checked', S.airOn); update(); });
  for (const id of ['inc', 'estate', 'maxRent', 'maxPrice']) $('#' + id).addEventListener('change', e => { S[id] = +e.target.value; update(); });
  $('#anchor').addEventListener('change', e => { S.anchor = +e.target.value; if (S.anchor >= 0 && !S.w.anchor) S.w.anchor = 5; controls(); update(); });
  $$('#ctl .seg').forEach(g => g.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    S[g.dataset.id] = g.dataset.id === 'fs' ? b.dataset.v : +b.dataset.v; g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); update(); }));
  $('#preset').addEventListener('change', e => { const p = PRESETS[e.target.value]; if (!p) return; applyPreset(p); toast(`Loaded “${p.label}”`); });
  $('#reset').addEventListener('click', () => applyPreset(PRESETS.balanced));
  $('#cQuiz').addEventListener('click', quiz);
}
function applyPreset(p) { S.w = {...p.w}; Object.assign(S, p.s || {}); if (!p.s || p.s.anchor === undefined) { if (!p.w.anchor) S.anchor = -1; } controls(); update(); }

// ---- top places ----
let topMode = 'zip';
function renderTop() {
  const head = `<div class="seg sm" style="margin-top:12px"><button data-m="zip" class="${topMode === 'zip' ? 'on' : ''}">ZIP codes</button><button data-m="metro" class="${topMode === 'metro' ? 'on' : ''}">Metro areas</button></div>`;
  let body;
  if (topMode === 'zip') {
    body = `<table><tbody>${order.slice(0, 50).map((i, r) => `<tr class="go" data-i="${i}"><td class="n k1">${r + 1}</td><td><b>${esc(D.city[i])}, ${esc(D.st[i])}</b> <span class="k1">${esc(D.zip[i])}</span><div class="k1">${usd(D.rent[i])}/mo rent · ${usdK(D.zhvi[i])} home</div></td><td class="n"><b>${score[i].toFixed(1)}</b></td></tr>`).join('')}</tbody></table>`;
  } else {
    const g = new Map(); for (const i of order) { const m = D.metro[i]; if (!m) continue; if (!g.has(m)) g.set(m, []); const a = g.get(m); if (a.length < 10) a.push(i); }
    const rows = [...g].filter(([, a]) => a.length >= 5).map(([m, a]) => [m, a.reduce((s, i) => s + score[i], 0) / a.length, a[0]]).sort((x, y) => y[1] - x[1]).slice(0, 30);
    body = `<p class="k1">Average of each metro's 10 best-scoring ZIPs (metros with 5+ passing ZIPs).</p><table><tbody>${rows.map(([m, s, i], r) => `<tr class="go" data-i="${i}"><td class="n k1">${r + 1}</td><td><b>${esc(m)}</b><div class="k1">Best: ${esc(D.city[i])} ${esc(D.zip[i])}</div></td><td class="n"><b>${s.toFixed(1)}</b></td></tr>`).join('')}</tbody></table>`;
  }
  $('#topv').innerHTML = head + body;
  $$('#topv .seg button').forEach(b => b.addEventListener('click', () => { topMode = b.dataset.m; renderTop(); }));
  $$('#topv tr.go').forEach(tr => tr.addEventListener('click', () => pick(+tr.dataset.i, true)));
}

// ---- details ----
function facts(i) {
  const s = subs(i), a = s._a, t = s._t, ap = a.best, h = s._h;
  const L = t.local, E = t.estRule;
  return {
    scene: [`${fmt(D.young_d[i])} adults 25–34 per sq mi nearby`, 'Census ACS 2020–24'],
    dens: [`${fmt(D.dens[i])} residents 15+ per sq mi`, 'Census ACS 2020–24'],
    anchor: [S.anchor < 0 ? 'No city chosen' : `~${h.toFixed(1)} h door-to-door to ${esc(M.anchors[S.anchor][0])}`, 'Estimate: drive vs. fly, whichever is faster'],
    air: [ap ? `${(a.sum / 1e6).toFixed(1)}M yearly passengers in reach · nearest: ${esc(ap[0][0])} (${ap[1]} min)` : 'No qualifying airport within your limit', 'FAA 2025 boardings'],
    ski: [`${esc(M.ski[D.ski_i[i]])}, ~${fmt(D.ski_m[i])} min${D.skl_m[i] < D.ski_m[i] ? ` · local hill: ${esc(M.ski[D.skl_i[i]])}, ~${fmt(D.skl_m[i])} min` : ''}`, 'Estimate from distance; local hills earn up to 60%'],
    trauma: (() => { const h = M.hosp[D['tr' + S.trLvl + '_i'][i]]; return [`${esc(h[0])}, ${esc(h[1])} (Level ${['', 'I', 'II', 'III', 'IV', 'V'][h[3]]}) · ~${fmt(D['tr' + S.trLvl + '_m'][i])} min`, 'HIFLD hospitals 2026 · drive estimate']; })(),
    clim: D.heat[i] == null ? ['No weather station nearby', 'NOAA normals 1991–2020'] : [`Summer highs ~${Math.round(D.heat[i])}°F · winter lows ~${Math.round(D.cold[i])}°F`, `NOAA normals 1991–2020, adjusted for elevation · nearest station ${D.cl_mi[i] < 1 ? 'under 1' : D.cl_mi[i]} mi`],
    terr: [`${fmt(D.relief[i])} ft of elevation change within 25 mi`, 'Proxy from airfield elevations'],
    cost: [`${usd(D.rent[i])}/mo typical rent${D.rent_e[i] ? ' <span class="est">estimated</span>' : ''}`, `Zillow ZORI, ${M.month}`],
    price: [`${usd(D.zhvi[i])} typical home${D.zhvi_e[i] ? ' <span class="est">estimated</span>' : ''}${D.app5[i] != null ? ` · ${D.app5[i] > 0 ? '+' : ''}${D.app5[i]}% in 5 yrs` : ''}`, `Zillow ZHVI, ${M.month}`],
    inc: [`${t.incRate.toFixed(1)}% effective at ${usdK(S.inc)}${L ? ' · incl. ' + esc(L.name) : ''}`, 'Tax Foundation 2026 brackets'],
    cg: [`${t.cg.toFixed(1)}% top state${L && t.cg > (M.cg[D.st[i]] || 0) ? ' + local' : ''} rate`, 'Tax Foundation; state rules'],
    est: [S.estate ? (E ? `~${t.est.toFixed(1)}% of a ${usdK(S.estate)} estate (${E[2]} tax)` : `No ${D.st[i]} estate or inheritance tax`) : 'Set an estate size to use this', 'Rough estimate'],
    safe: [`${fmt(D.viol[i])} violent crimes per 100k${D.crime_city[i] ? ' (city)' : ' (state average)'}`, 'FBI 2024'],
    scar: [D.mos[i] != null || D.dom[i] != null ? `${D.mos[i] ?? '—'} months of supply · ${D.dom[i] ?? '—'} days to pending · ${D.s2l[i] ?? '—'}% sale-to-list` : 'No metro market data', `Zillow, ${esc(D.metro[i] || 'no metro')}`],
    _s: s };
}
function renderDet(i) {
  const f = facts(i), s = f._s, inCmp = S.cmp.includes(D.zip[i]);
  const p = pass[i] ? `Ranked #${fmt(rank[i] + 1)} of ${fmt(order.length)} for you` : 'Filtered out by your filters';
  $('#det').innerHTML = `<h2>${esc(D.city[i])}, ${esc(D.st[i])} <span class="k1">${esc(D.zip[i])}</span></h2>
   <div class="k1">${esc(D.county[i] || '')}${D.metro[i] ? ' · ' + esc(D.metro[i]) + ' metro' : ''} · pop. ${fmt(D.pop[i])}</div>
   <div class="big">${score[i].toFixed(1)}</div><div class="src">${p}</div>
   <div class="acts"><button class="btn small" id="dCmp">${inCmp ? 'Remove from compare' : 'Add to compare'}</button><button class="btn ghost small" id="dZoom">Zoom to</button></div>
   <h3>Factor scores (0–100, higher is better for you)</h3>
   ${F.map(([k, l]) => { const v = s[k], w = S.w[k]; return `<div class="f"><div class="l"><span>${l}</span><span>${v == null ? '—' : Math.round(v)}</span></div>
     <div style="font-size:14px">${f[k][0]}</div><div class="bar2 ${w ? '' : 'off'}"><i style="width:${v ?? 0}%"></i></div><div class="src">${f[k][1]}${w ? ' · weight ' + w : ' · not weighted'}</div></div>`; }).join('')}`;
  $('#dCmp').addEventListener('click', () => toggleCmp(D.zip[i]));
  $('#dZoom').addEventListener('click', () => map.flyTo({center: [D.lng[i], D.lat[i]], zoom: 10}));
}
function pick(i, fly) {
  sel = i; show('det'); renderDet(i); save();
  if (fly) map.flyTo({center: [D.lng[i], D.lat[i]], zoom: Math.max(map.getZoom(), 9.5)});
  map.getSource('sel')?.setData({type: 'FeatureCollection', features: GJ.features.filter(f => f.id === i)});
}
function show(t) { $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); $('#ctl').hidden = t !== 'ctl'; $('#topv').hidden = t !== 'top'; $('#det').hidden = t !== 'det'; }
$$('.tabs button').forEach(b => b.addEventListener('click', () => show(b.dataset.t)));

// ---- compare ----
let markers = [];
function renderCmpBadge() {
  $('#nCmp').textContent = S.cmp.length;
  markers.forEach(m => m.remove()); markers = [];
  if (!map) return;
  S.cmp.forEach((z, k) => { const i = ZI.get(z); if (i == null) return;
    const el = document.createElement('div'); el.className = 'pin'; el.textContent = k + 1;
    el.style.cssText = 'width:24px;height:24px;border-radius:50%;background:#d6246e;color:#fff;font:700 13px Figtree,sans-serif;display:grid;place-items:center;border:2px solid #fff;box-shadow:0 2px 6px #0004;cursor:pointer';
    el.addEventListener('click', ev => { ev.stopPropagation(); pick(i, false); });
    markers.push(new maplibregl.Marker({element: el}).setLngLat([D.lng[i], D.lat[i]]).addTo(map)); });
}
function toggleCmp(z) {
  const k = S.cmp.indexOf(z);
  if (k >= 0) S.cmp.splice(k, 1);
  else { if (S.cmp.length >= 4) { toast('You can compare up to 4 places. Remove one first.'); return; } S.cmp.push(z); toast(`Added ${z} to compare (${S.cmp.length}/4)`); }
  renderCmpBadge(); if (sel >= 0) renderDet(sel); save();
}
function compareView() {
  const ids = S.cmp.map(z => ZI.get(z)).filter(i => i != null);
  if (!ids.length) { openModal(`<h1 id="mTitle">Compare places</h1><p class="lede">Open any ZIP's details and press “Add to compare”. You can line up to four side by side.</p>`); return; }
  const fs = ids.map(facts);
  const best = k => { const v = fs.map(f => f._s[k] ?? -1); const m = Math.max(...v); return v.map(x => x === m && m >= 0 && ids.length > 1); };
  const rows = F.map(([k, l]) => { const b = best(k); return `<tr><th>${l}${S.w[k] ? ` <span class="k1">w${S.w[k]}</span>` : ''}</th>${fs.map((f, j) => `<td class="${b[j] ? 'win' : ''}"><b>${f._s[k] == null ? '—' : Math.round(f._s[k])}</b><div class="k1">${f[k][0]}</div></td>`).join('')}</tr>`; }).join('');
  openModal(`<h1 id="mTitle">Compare places</h1><p class="lede">Scores use your current priorities. Shaded cells are the best in each row.</p>
   <div class="cmpwrap"><table class="cmp"><thead><tr><th></th>${ids.map((i, j) => `<th class="hd">${j + 1}. ${esc(D.city[i])}, ${esc(D.st[i])}<div class="k1">${esc(D.zip[i])}</div><button class="btn ghost small" data-rm="${esc(D.zip[i])}">Remove</button></th>`).join('')}</tr></thead>
   <tbody><tr class="tot"><th>Your score</th>${ids.map(i => `<td>${score[i].toFixed(1)}<div class="k1">${pass[i] ? '#' + fmt(rank[i] + 1) : 'filtered out'}</div></td>`).join('')}</tr>${rows}</tbody></table></div>
   <div class="qa"><span class="k1">The link keeps this comparison and your priorities.</span><button class="btn" id="cShare">Copy share link</button></div>`, true);
  $$('[data-rm]').forEach(b => b.addEventListener('click', () => { toggleCmp(b.dataset.rm); compareView(); }));
  $('#cShare').addEventListener('click', share);
}

// ---- quiz ----
const Q = [
 {id:'vibe', t:'What kind of place feels like home?', o:[['city','Big-city energy','Walkable, dense, lots going on'],['lively','A lively neighborhood','Restaurants nearby, not downtown'],['suburb','A quiet suburb','Space, calm streets, still near a city'],['rural','Small town or countryside','Room to breathe, few neighbors']]},
 {id:'anchor', t:'Is there a city you need to get to often?', sub:'Family, work, a partner: anything you’ll travel to regularly.', custom:'anchor'},
 {id:'fly', t:'How often do you fly?', o:[['often','Monthly or more','A big airport nearby matters a lot'],['some','A few times a year','A decent airport within an hour'],['rare','Rarely','Airports don’t matter much']]},
 {id:'out', t:'What do you want nearby outdoors?', sub:'Pick any.', multi:1, o:[['ski','Skiing','Major ski areas within a short drive'],['mtn','Hills and mountains','Hiking, cycling, views'],['none','Not a priority','']]},
 {id:'money', t:'Let’s talk money', sub:'Used for tax estimates and budget filters. Nothing leaves your browser.', custom:'money'},
 {id:'cost', t:'How much does cost of living matter?', o:[['tight','A lot','Cost is one of my top factors'],['mid','Somewhat','I’ll pay more for the right place'],['low','Not much','Cost isn’t really a constraint']]},
 {id:'wealth', t:'Do taxes on investments or an estate matter to you?', o:[['no','Not really','Mostly salary income'],['cg','Investment gains','I realize sizable capital gains'],['est','Gains and an estate of $10–50M',''],['big','Gains and an estate of $50–100M',''],['huge','Gains and an estate over $100M','']]},
 {id:'safe', t:'How important is low crime?', o:[['top','Top priority',''],['imp','Important',''],['some','A factor, not a dealbreaker','']]},
 {id:'hosp', t:'How important is a major hospital nearby?', sub:'Measured by drive time to a verified trauma center.', o:[['l1','Very: I want a Level I trauma center close','Top-tier emergency and specialty care'],['l2','Important: any major trauma center','Level I or II within easy reach'],['meh','Not a big factor','']]},
 {id:'clim', t:'What weather would you rather avoid?', o:[['both','Both extremes','Mild summers and winters matter to me'],['heat','Hot summers','Keep me out of desert and Deep South heat'],['cold','Cold winters','I’m done with freezing'],['any','I don’t mind either','']]},
 {id:'mkt', t:'What kind of housing market do you want?', o:[['hold','One that holds value','Tight supply, prices hold up'],['easy','One that’s easy to buy in','More homes for sale, less competition'],['any','No preference','']]},
];
let qa = {}, qk = 0;
function quiz() { qa = {anchor: S.anchor, freq: 'month', inc: S.inc, fs: S.fs, maxPrice: S.maxPrice}; qk = 0; renderQ(); }
function renderQ() {
  const q = Q[qk];
  let body = '';
  if (q.o) body = `<div class="opts">${q.o.map(([v, b, s]) => { const on = q.multi ? (qa[q.id] || []).includes(v) : qa[q.id] === v;
    return `<button class="opt ${q.multi ? 'multi' : ''} ${on ? 'on' : ''}" data-v="${v}" aria-pressed="${on}"><i class="ck"></i><span><b>${b}</b>${s ? `<span>${s}</span>` : ''}</span></button>`; }).join('')}</div>`;
  else if (q.custom === 'anchor') body = `<label class="lab" for="qa1">City</label><select id="qa1"><option value="-1">No, nowhere in particular</option>${M.anchors.map((a, k) => `<option value="${k}" ${k == qa.anchor ? 'selected' : ''}>${esc(a[0])}</option>`).join('')}</select>
    <p class="qsub">How often?</p><div class="seg" id="qa2">${[['week','Every week'],['month','Every month'],['year','A few times a year']].map(([v, l]) => `<button data-v="${v}" class="${qa.freq === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  else body = `<div class="grid2"><div><label class="lab" for="qm1">Household income</label><select id="qm1">${INCOMES.map(([v, l]) => `<option value="${v}" ${v == qa.inc ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div><span class="lab">Filing</span><div class="seg" id="qm2">${[['s','Single'],['m','Married']].map(([v, l]) => `<button data-v="${v}" class="${qa.fs === v ? 'on' : ''}">${l}</button>`).join('')}</div></div></div>
    <p class="qsub">Most you’d spend on a home</p><select id="qm3">${PRICES.map(v => `<option value="${v}" ${v == qa.maxPrice ? 'selected' : ''}>${v ? usdK(v) : '$10M+'}</option>`).join('')}</select>`;
  openModal(`<div class="step">Question ${qk + 1} of ${Q.length}</div><div class="prog"><i style="width:${(qk + 1) / Q.length * 100}%"></i></div>
   <h1 id="mTitle">${q.t}</h1>${q.sub ? `<p class="lede">${q.sub}</p>` : ''}${body}
   <div class="qa"><button class="btn ghost" id="qBack" ${qk ? '' : 'style="visibility:hidden"'}>Back</button><span><button class="btn ghost" id="qSkip">Skip quiz</button> <button class="btn" id="qNext">${qk === Q.length - 1 ? 'See my map' : 'Next'}</button></span></div>`);
  $$('.opt').forEach(b => b.addEventListener('click', () => {
    if (q.multi) { let a = qa[q.id] || []; const v = b.dataset.v; a = v === 'none' ? ['none'] : a.filter(x => x !== 'none'); a = a.includes(v) && v !== 'none' ? a.filter(x => x !== v) : a.includes(v) ? a : [...a, v]; qa[q.id] = a; renderQ(); }
    else { qa[q.id] = b.dataset.v; renderQ(); } }));
  $('#qa1')?.addEventListener('change', e => qa.anchor = +e.target.value);
  $('#qm1')?.addEventListener('change', e => qa.inc = +e.target.value);
  $('#qm3')?.addEventListener('change', e => qa.maxPrice = +e.target.value);
  for (const [id, key] of [['#qa2', 'freq'], ['#qm2', 'fs']]) $(id)?.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { qa[key] = b.dataset.v; renderQ(); } });
  $('#qBack').addEventListener('click', () => { qk--; renderQ(); });
  $('#qSkip').addEventListener('click', () => { closeModal(); try { localStorage.setItem('symSeen', 1); } catch (e) {} });
  $('#qNext').addEventListener('click', () => { if (qk < Q.length - 1) { qk++; renderQ(); } else finishQuiz(); });
}
function finishQuiz() {
  const w = {scene:3,dens:0,anchor:0,air:3,ski:0,terr:1,cost:4,price:2,inc:2,cg:0,est:0,safe:4,scar:0,trauma:2};
  ({city: () => { w.scene = 9; w.dens = 5; }, lively: () => { w.scene = 7; w.dens = 1; }, suburb: () => { w.scene = 2; w.dens = -3; }, rural: () => { w.scene = 0; w.dens = -7; }})[qa.vibe]?.();
  S.anchor = qa.anchor; w.anchor = qa.anchor >= 0 ? {week: 8, month: 5, year: 2}[qa.freq] : 0;
  if (qa.fly === 'often') { w.air = 7; S.hub = 3; S.airOn = true; S.drive = 60; } else if (qa.fly === 'some') { w.air = 4; S.hub = 2; S.airOn = true; S.drive = 75; } else if (qa.fly === 'rare') { w.air = 1; S.airOn = false; }
  const out = qa.out || []; if (out.includes('ski')) w.ski = 6; if (out.includes('mtn')) w.terr = 6; if (out.includes('none')) { w.ski = 0; w.terr = 0; }
  S.inc = qa.inc; S.fs = qa.fs; S.maxPrice = qa.maxPrice; w.inc = S.inc >= 7.5e6 ? 6 : 5;
  ({tight: () => { w.cost = 8; w.price = 6; }, mid: () => { w.cost = 4; w.price = 3; }, low: () => { w.cost = 1; w.price = 0; }})[qa.cost]?.();
  S.estate = 0; ({cg: () => { w.cg = 4; }, est: () => { w.cg = 4; w.est = 4; S.estate = 30e6; }, big: () => { w.cg = 5; w.est = 6; S.estate = 75e6; }, huge: () => { w.cg = 6; w.est = 8; S.estate = 150e6; }})[qa.wealth]?.();
  w.safe = {top: 8, imp: 5, some: 2}[qa.safe] ?? 4;
  w.scar = {hold: 5, easy: -5}[qa.mkt] ?? 0;
  w.trauma = {l1: 7, l2: 4, meh: 1}[qa.hosp] ?? 2; S.trLvl = qa.hosp === 'l1' ? 1 : 2;
  w.clim = {both: 5, heat: 5, cold: 5, any: 0}[qa.clim] ?? 3; S.clim = {heat: 1, cold: 2}[qa.clim] ?? 0;
  S.w = w; try { localStorage.setItem('symSeen', 1); } catch (e) {}
  controls(); compute(); paint(); renderTop(); renderCmpBadge(); save();
  const top = F.filter(f => S.w[f[0]]).sort((a, b) => Math.abs(S.w[b[0]]) - Math.abs(S.w[a[0]])).slice(0, 4).map(f => f[1]);
  const b5 = order.slice(0, 5);
  openModal(`<h1 id="mTitle">Your map is ready</h1><p class="lede">You care most about <b>${top.join(', ')}</b>. Every ZIP is now shaded by how well it fits. Tweak any slider to see the map change.</p>
   <h3>Your top 5 right now</h3><table><tbody>${b5.map((i, r) => `<tr class="go" data-i="${i}"><td class="n k1">${r + 1}</td><td><b>${esc(D.city[i])}, ${esc(D.st[i])}</b> <span class="k1">${esc(D.zip[i])}</span></td><td class="n"><b>${score[i].toFixed(1)}</b></td></tr>`).join('')}</tbody></table>
   <div class="qa"><button class="btn ghost" id="qAgain">Retake</button><button class="btn" id="qGo">Explore the map</button></div>`);
  $$('#mBody tr.go').forEach(tr => tr.addEventListener('click', () => { closeModal(); pick(+tr.dataset.i, true); }));
  $('#qAgain').addEventListener('click', quiz);
  $('#qGo').addEventListener('click', () => { closeModal(); show('top'); });
}

// ---- modal, toast, share ----
let lastFocus = null;
function openModal(html, wide) { lastFocus = lastFocus || document.activeElement; $('#mBody').innerHTML = html; $('.sheet').classList.toggle('wide', !!wide); $('#modal').hidden = false; ($('#mBody button.btn:not(.ghost)') || $('#mClose')).focus(); }
function closeModal() { $('#modal').hidden = true; lastFocus?.focus?.(); lastFocus = null; }
$('#mClose').addEventListener('click', closeModal);
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 2600); }
async function share() {
  save(); const url = location.href;
  try { await navigator.clipboard.writeText(url); toast('Link copied: it keeps your priorities, filters and comparison'); }
  catch (e) { openModal(`<h1 id="mTitle">Share your map</h1><p class="lede">Copy this link. It keeps your priorities, filters and comparison.</p><input class="num" id="shareUrl" readonly value="${esc(url)}">`); $('#shareUrl').select(); }
}
$('#bShare').addEventListener('click', share);
$('#bCmp').addEventListener('click', compareView);
$('#bQuiz').addEventListener('click', quiz);

// ---- search ----
let idx = [], ZI = new Map();
$('#q').addEventListener('input', e => {
  const v = e.target.value.trim().toLowerCase(), box = $('#sug');
  if (v.length < 2 || !D) { box.hidden = true; return; }
  const hits = []; for (const [k, i] of idx) { if (k.includes(v)) { hits.push(i); if (hits.length >= 40) break; } }
  hits.sort((a, b) => (D.pop[b] - D.pop[a])); const top = hits.slice(0, 10);
  box.innerHTML = top.map(i => `<button data-i="${i}"><span>${esc(D.city[i])}, ${esc(D.st[i])} · ${esc(D.zip[i])}</span><small>${pass[i] ? score[i].toFixed(1) + ' · #' + fmt(rank[i] + 1) : 'filtered out'}</small></button>`).join('') || '<p class="k1" style="padding:8px">No match</p>';
  box.hidden = false;
});
$('#sug').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('#sug').hidden = true; $('#q').value = ''; pick(+b.dataset.i, true); });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') $('#sug button')?.click(); if (e.key === 'Escape') $('#sug').hidden = true; });
document.addEventListener('click', e => { if (!e.target.closest('.search')) $('#sug').hidden = true; });

// ---- loading ----
let got = 0; const TOTAL = 3.4e6;
async function getJSON(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  if (!r.body) return r.json();
  const rd = r.body.getReader(), ch = [];
  for (;;) { const {done, value} = await rd.read(); if (done) break; ch.push(value); got += value.length;
    $('#lmsg').textContent = `${(got / 1e6).toFixed(1)} MB received`; $('#lbar').style.width = Math.min(98, got / 13e6 * 100) + '%'; }
  return JSON.parse(new TextDecoder().decode(await new Blob(ch).arrayBuffer()));
}
async function baseStyle() {
  const local = {version: 8, sources: {}, layers: [{id: 'bg', type: 'background', paint: {'background-color': '#eef1f2'}}]};
  try { const c = new AbortController(), t = setTimeout(() => c.abort(), 5000);
    const r = await fetch('https://tiles.openfreemap.org/styles/positron', {signal: c.signal}); clearTimeout(t);
    if (!r.ok) throw 0; return {style: await r.json(), tiles: true}; }
  catch (e) { return {style: local, tiles: false}; }
}

(async () => {
  try {
    const [data, topo, states, base, cl] = await Promise.all([getJSON('data/data.json'), getJSON('data/zips.topo.json'), getJSON('data/states.topo.json'), baseStyle(), getJSON('data/climate.json')]);
    D = data.d; M = data.meta; N = M.n; AP = M.airports;
    if (cl.n !== N) throw new Error('climate.json is out of date: rerun pipeline/climate.py');
    D.heat = cl.heat; D.cold = cl.cold; D.cl_mi = cl.mi;
    ZI = new Map(D.zip.map((z, i) => [z, i]));
    idx = D.zip.map((z, i) => [`${z} ${D.city[i]} ${D.st[i]} ${D.city[i]}, ${D.st[i]}`.toLowerCase(), i]);
    const firstVisit = !fromHash(location.hash) && !(() => { try { const h = localStorage.getItem('sym'); return h && fromHash(h); } catch (e) { return false; } })();
    GJ = topojson.feature(topo, topo.objects[Object.keys(topo.objects)[0]]);
    GJ.features = GJ.features.filter(f => ZI.has(f.properties.z)); GJ.features.forEach(f => f.id = ZI.get(f.properties.z));
    const ST = topojson.mesh(states, states.objects.states, (a, b) => a !== b);
    compute(); controls(); legend(); renderTop();
    map = new maplibregl.Map({container: 'map', style: base.style, center: [-96, 38.6], zoom: 3.5, minZoom: 2.5, maxZoom: 14, attributionControl: {compact: true}});
    map.addControl(new maplibregl.NavigationControl({showCompass: false}), 'bottom-right');
    const fitUS = () => { const mob = innerWidth <= 820, sh = $('#side').getBoundingClientRect();
      map.setPadding(mob ? {top: 0, left: 0, right: 0, bottom: sh.height + 8} : {top: 0, left: 0, bottom: 0, right: sh.width + 12});
      map.fitBounds([[-124.8, 24.4], [-66.9, 49.4]], {padding: 16, duration: 0}); };
    fitUS();
    map.on('load', () => {
      const firstSym = base.tiles ? map.getStyle().layers.find(l => l.type === 'symbol')?.id : undefined;
      map.addSource('z', {type: 'geojson', data: GJ, tolerance: 0.45});
      const c = ['case', ['==', ['feature-state', 'c'], null], '#dfe3e6', ['<', ['feature-state', 'c'], 0], '#dfe3e6', ['match', ['feature-state', 'c'], 0, RAMP[0], 1, RAMP[1], 2, RAMP[2], 3, RAMP[3], 4, RAMP[4], 5, RAMP[5], '#dfe3e6']];
      map.addLayer({id: 'zf', type: 'fill', source: 'z', paint: {'fill-color': c, 'fill-opacity': ['case', ['<', ['coalesce', ['feature-state', 'c'], -1], 0], .5, .82]}}, firstSym);
      map.addLayer({id: 'zl', type: 'line', source: 'z', minzoom: 7.5, paint: {'line-color': '#ffffff', 'line-width': .5, 'line-opacity': .7}}, firstSym);
      map.addSource('st', {type: 'geojson', data: ST});
      map.addLayer({id: 'stl', type: 'line', source: 'st', paint: {'line-color': '#5b6470', 'line-width': .7, 'line-opacity': .6}}, firstSym);
      map.addSource('sel', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
      map.addLayer({id: 'sell', type: 'line', source: 'sel', paint: {'line-color': '#d6246e', 'line-width': 3}});
      paint(); renderCmpBadge(); $('#load').remove();
      const tip = $('#tip');
      map.on('mousemove', 'zf', e => { const i = e.features[0].id; map.getCanvas().style.cursor = 'pointer'; tip.hidden = false;
        const r = $('#map').getBoundingClientRect(); tip.style.left = Math.min(e.point.x + 14, r.width - 260) + 'px'; tip.style.top = (e.point.y + 14) + 'px';
        tip.textContent = `${D.city[i]}, ${D.st[i]} ${D.zip[i]} — ${pass[i] ? score[i].toFixed(1) + ' · #' + fmt(rank[i] + 1) : 'filtered out'}`; });
      map.on('mouseleave', 'zf', () => { tip.hidden = true; map.getCanvas().style.cursor = ''; });
      map.on('click', 'zf', e => pick(e.features[0].id, false));
      if (S._z && ZI.has(S._z)) pick(ZI.get(S._z), true);
      if (firstVisit) { let seen = false; try { seen = localStorage.getItem('symSeen'); } catch (e) {} if (!seen) quiz(); }
      save();
    });
    window.__sym = {get S() { return S; }, get order() { return order; }, score: () => score, D: () => D, subs, applyPreset: k => applyPreset(PRESETS[k]), PRESETS};
  } catch (err) { $('#lmsg').textContent = 'Could not load the data: ' + err.message; console.error(err); }
})();
}
