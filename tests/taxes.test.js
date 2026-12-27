// Hand-checked tax examples. Run: npm test
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const T = require('../site/taxes.js');
const {meta, d} = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/data/data.json')));

const near = (got, want, msg) => assert.ok(Math.abs(got - want) <= 1, `${msg}: got ${got}, want ${want}`);
const INCOMES = [2e6, 4e6, 7.5e6, 15e6], ESTATES = [30e6, 75e6, 150e6];

test('estate tax on $30M, worked by hand from each state schedule', () => {
  const want = {
    CT: 1800000,   // 12% × (30M − 15M)
    DC: 3881299,   // 681,299 + 16% × (30M − 10M)
    HI: 4287000,   // 30M − 5.49M = 24.51M; 1,385,000 + 20% × 14.51M
    IL: 3678276,   // t = 1,082,800 + 16% × (30M − t − 60k − 10.04M), so t = 4,266,800 ÷ 1.16
    MA: 4167200,   // 1,082,800 + 16% × (29.94M − 10.04M) = 4,266,800; − 99,600
    MD: 4000000,   // 16% × (30M − 5M), below the 4,266,800 credit
    ME: 2560800,   // 540,000 + 12% × (30M − 13.16M)
    MN: 4059000,   // 30M − 3M = 27M; 1,355,000 + 16% × 16.9M
    NE: 299000,    // 1% × (30M − 100k)
    NY: 4266800,   // 1,082,800 + 16% × (30M − 10.1M), no exclusion above the cliff
    OR: 4302500,   // 1,022,500 + 16% × (30M − 9.5M)
    PA: 1350000,   // 4.5% × 30M
    RI: 4178860,   // 4,266,800 − 87,940
    VT: 4000000,   // 16% × (30M − 5M)
    WA: 5090000,   // 30M − 3M = 27M; 1,490,000 + 20% × 18M
  };
  assert.deepEqual(Object.keys(T.ESTATE).sort(), Object.keys(want).sort());
  for (const [st, tax] of Object.entries(want)) near(T.estateTax(st, 30e6), tax, st);
});

test('states without a tax on children owe nothing', () => {
  for (const st of ['FL', 'TX', 'CA', 'NJ', 'KY']) assert.equal(T.estateTax(st, 150e6), 0);
  assert.equal(T.estateTax('NY', 0), 0);
});

test('Connecticut stops at its $15M cap', () => {
  near(T.estateTax('CT', 75e6), 7200000, '12% × 60M');
  near(T.estateTax('CT', 150e6), 15000000, '12% × 135M = 16.2M, capped');
});

test('New York cliff', () => {
  assert.equal(T.estateTax('NY', 7.35e6), 0);
  // $7.5M: tax 650,800 + 13.6% × 400k = 705,200. Exclusion left: 7.35M − 20 × 150k = 4.35M,
  // whose credit is 290,800 + 11.2% × 250k = 318,800.
  near(T.estateTax('NY', 7.5e6), 386400, 'phase-out');
  // 105% of the exclusion: fully taxed, 650,800 + 13.6% × 617,500
  near(T.estateTax('NY', 7717500), 734780, 'end of cliff');
});

test('Illinois matches the Attorney General fact sheet', () => {
  assert.equal(Math.round(T.estateTax('IL', 4e6)), 0);
  near(T.estateTax('IL', 5e6), 285714, '$5M example');
});

test('credit-based states start at their published thresholds', () => {
  near(T.estateTax('MA', 2e6), 0, 'MA'); assert.ok(T.estateTax('MA', 2.1e6) > 0);
  near(T.estateTax('RI', 1838056), 0, 'RI'); assert.ok(T.estateTax('RI', 1.9e6) > 0);
  near(T.estateTax('MD', 5.5e6), 80000, 'MD 16% limit');
});

test('schedules reproduce the published tax at the foot of the top bracket', () => {
  const foot = {DC: [10e6, 681299], HI: [15.49e6, 1385000], ME: [13.16e6, 540000], MN: [13.1e6, 1355000], NY: [10.1e6, 1082800], OR: [9.5e6, 1022500], WA: [12e6, 1490000]};
  for (const [st, [x, tax]] of Object.entries(foot)) near(T.estateTax(st, x), tax, st);
});

test('income tax worked by hand', () => {
  // MA, married, $2M: taxable 1,991,200; 5% × 1,083,150 + 9% × 908,050
  near(T.bracketTax(meta.tax.MA, 2e6, 'm'), 135882, 'MA');
  // Multnomah County, married, $2M: 1% × 1.8M + 1.5% × 200k + 3% × 1.6M
  near(T.localTax({pdx: 'mult'}, 2e6, 'm', 0), 69000, 'Multnomah');
  near(T.localTax({rate: 3.876}, 2e6, 'm', 0), 77520, 'New York City');
});

test('no place hits the floor, and different taxes give different scores, at every bracket', () => {
  const places = [...new Set(d.st.map((s, i) => s + '|' + d.loc[i]))].map(k => k.split('|'));
  const check = (rates, score, label) => {
    const seen = new Map();
    for (const r of rates) {
      const s = score(r); assert.ok(s > 0 && s <= 100, `${label}: rate ${r} scores ${s}`);
      if (seen.has(s)) assert.ok(Math.abs(seen.get(s) - r) < 1e-9, `${label}: ${r} ties ${seen.get(s)}`);
      seen.set(s, r);
    }
  };
  for (const fs of ['m', 's']) for (const inc of INCOMES)
    check(places.map(([st, l]) => { const t = T.bracketTax(meta.tax[st], inc, fs); return (t + T.localTax(meta.local[l], inc, fs, t)) / inc * 100; }), T.incScore, `income ${fs} ${inc}`);
  for (const e of ESTATES) check(places.map(([st]) => T.estateTax(st, e) / e * 100), T.estScore, `estate ${e}`);
});
