/* Income and estate tax math. Plain script in the browser (window.Taxes), CommonJS module in tests.
   Estate schedules: resident decedent who dies July 1 – December 31, 2026, all property in state,
   no surviving spouse or charity, heirs are children. Review every January: DC, ME, NY and RI index
   their amounts each year. Sources are listed in methodology.html. */
(root => {
const M = 1e6;

// Marginal brackets [[from, rate%], ...] applied to x
function marginal(br, x) {
  let t = 0;
  for (let k = 0; k < br.length; k++) { const lo = br[k][0], hi = k + 1 < br.length ? br[k+1][0] : Infinity; if (x > lo) t += (Math.min(x, hi) - lo) * br[k][1] / 100; }
  return t;
}

// ---- income ----
function bracketTax(T, inc, fs) {
  if (!T) return 0;
  return marginal(fs === 'm' ? T.m : T.s, Math.max(0, inc - T.sd[fs === 'm' ? 1 : 0]));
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

// ---- estate ----
// Pre-2002 federal credit for state death taxes (IRC § 2011(b)), still the base of the IL, MA, MD and RI
// taxes. Brackets apply to the taxable estate minus $60,000.
const CREDIT = [[40e3,.8],[90e3,1.6],[140e3,2.4],[240e3,3.2],[440e3,4],[640e3,4.8],[840e3,5.6],[1.04*M,6.4],[1.54*M,7.2],[2.04*M,8],
  [2.54*M,8.8],[3.04*M,9.6],[3.54*M,10.4],[4.04*M,11.2],[5.04*M,12],[6.04*M,12.8],[7.04*M,13.6],[8.04*M,14.4],[9.04*M,15.2],[10.04*M,16]];
const credit = x => marginal(CREDIT, x - 60e3);

const NY_EXCL = 7.35*M;
const NY = [[0,3.06],[.5*M,5],[1*M,5.5],[1.5*M,6.5],[2.1*M,8],[2.6*M,8.8],[3.1*M,9.6],[3.6*M,10.4],[4.1*M,11.2],[5.1*M,12],[6.1*M,12.8],[7.1*M,13.6],[8.1*M,14.4],[9.1*M,15.2],[10.1*M,16]];
// exempt = amount subtracted before the brackets; br = marginal brackets; cap = most tax the state collects;
// calc = states whose rule isn't "brackets above an exemption"
const ESTATE = {
  CT: {kind: 'estate', exempt: 15*M, br: [[0,12]], cap: 15*M},
  DC: {kind: 'estate', exempt: 0, br: [[4988400,11.2],[5*M,12],[6*M,12.8],[7*M,13.6],[8*M,14.4],[9*M,15.2],[10*M,16]]},
  HI: {kind: 'estate', exempt: 5.49*M, br: [[0,10],[1*M,11],[2*M,12],[3*M,13],[4*M,14],[5*M,15.7],[10*M,20]]},
  // Lesser of the § 2011 credit and 40% of the excess over $4M, both figured after deducting the Illinois
  // tax itself ("interrelated calculation"). The right side falls as t rises, so bisect for t.
  IL: {kind: 'estate', calc: x => { let lo = 0, hi = x;
    for (let k = 0; k < 60; k++) { const t = (lo + hi) / 2; if (Math.min(credit(x - t), Math.max(0, x - t - 4*M) * .4) > t) lo = t; else hi = t; }
    return lo; }},
  ME: {kind: 'estate', exempt: 0, br: [[7.16*M,8],[10.16*M,10],[13.16*M,12]]},
  MD: {kind: 'estate', calc: x => Math.min(credit(x), Math.max(0, x - 5*M) * .16)},
  MA: {kind: 'estate', calc: x => Math.max(0, credit(x) - 99600)},
  MN: {kind: 'estate', exempt: 3*M, br: [[0,13],[7.1*M,13.6],[8.1*M,14.4],[9.1*M,15.2],[10.1*M,16]]},
  // Cliff: the credit that shelters the exclusion fades to zero at 105% of it; above that the whole estate is taxed.
  NY: {kind: 'estate', calc: x => { if (x <= NY_EXCL) return 0;
    const left = Math.max(0, 1 - (x - NY_EXCL) / (.05 * NY_EXCL));
    return marginal(NY, x) - marginal(NY, NY_EXCL * left); }},
  OR: {kind: 'estate', exempt: 0, br: [[1*M,10],[1.5*M,10.25],[2.5*M,10.5],[3.5*M,11],[4.5*M,11.5],[5.5*M,12],[6.5*M,13],[7.5*M,14],[8.5*M,15],[9.5*M,16]]},
  RI: {kind: 'estate', calc: x => Math.max(0, credit(x) - 87940)},
  VT: {kind: 'estate', exempt: 5*M, br: [[0,16]]},
  WA: {kind: 'estate', exempt: 3*M, br: [[0,10],[1*M,14],[2*M,15],[3*M,16],[4*M,18],[6*M,19],[7*M,19.5],[9*M,20]]},
  PA: {kind: 'inheritance', exempt: 0, br: [[0,4.5]]},
  NE: {kind: 'inheritance', exempt: 100e3, br: [[0,1]]},   // $100k per child; one child assumed
};
function estateTax(st, x) {
  const E = ESTATE[st]; if (!E || !(x > 0)) return 0;
  return E.calc ? E.calc(x) : Math.min(marginal(E.br, x - E.exempt), E.cap ?? Infinity);
}

// ---- scores ----
// Zero sits just above the highest rate in the tables, so no place hits the floor and a tie means equal tax:
// income 15% (New York City tops out at 10.9% + 3.876%), estate 20% (top bracket in HI and WA).
const INC_ZERO = 15, EST_ZERO = 20;
const scale = (rate, zero) => Math.max(0, Math.min(100, 100 - rate / zero * 100));
const incScore = rate => scale(rate, INC_ZERO), estScore = rate => scale(rate, EST_ZERO);

const api = {marginal, bracketTax, localTax, ESTATE, credit, estateTax, INC_ZERO, EST_ZERO, incScore, estScore};
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Taxes = api;
})(typeof window !== 'undefined' ? window : globalThis);
