"""Home value per ZIP from Zillow's top-tier ZIP index, with a labelled fallback.

build.py calls top_tier() during a full rebuild. Run on its own, this file refreshes only
the home value columns (zhvi, zhvi_e, app5, price_s) of an existing site/data/data.json:

    python3 pipeline/prices.py      # needs only the two Zip_zhvi_* files in pipeline/raw

zhvi_e says where a ZIP's value comes from:
  0  measured: Zillow top-tier index
  2  scaled: Zillow mid-tier index x the county (else state, else U.S.) median top-to-mid ratio
  1  area median: no Zillow value at all, so the county (else state) median of the ZIPs above
"""
import json, os, re
import numpy as np, pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw')
DATA = os.path.join(HERE, '..', 'site', 'data', 'data.json')
ZHVI = 'Zip_zhvi_uc_sfrcondo_tier_{}_sm_sa_month.csv'
MID, TOP = ZHVI.format('0.33_0.67'), ZHVI.format('0.67_1.0')

def pct(x, higher_better=True, w=None):
    """Percentile 0-100. With w (population), the share of residents living in a
    ZIP with a lower value - 'better than where X% of Americans live'."""
    s = pd.Series(np.asarray(x, dtype=float))
    if w is None:
        r = s.rank(pct=True, na_option='keep')
        if not higher_better: r = 1 - r + 1/len(s.dropna())
        return (r*100).round(0).values
    w = pd.Series(np.asarray(w, dtype=float) + 1)
    ok = s.notna(); v = s[ok].values; ww = w[ok].values
    o = np.argsort(v, kind='mergesort'); vs, wsrt = v[o], ww[o]
    cum = np.cumsum(wsrt); tot = cum[-1]
    lo = np.searchsorted(vs, v, 'left'); hi = np.searchsorted(vs, v, 'right')
    below = np.where(lo > 0, cum[np.maximum(lo-1, 0)], 0); upto = cum[hi-1]
    p = (below + upto) / 2 / tot
    if not higher_better: p = 1 - p
    out = np.full(len(s), np.nan); out[ok.values] = np.round(p*100)
    return out

def read_tier(fn, month):
    """Value in `month` (YYYY-MM; up to 5 months older if blank) and 60 months before it, by ZIP."""
    d = pd.read_csv(os.path.join(RAW, fn), dtype={'RegionName': str})
    dc = [c for c in d.columns if re.match(r'\d{4}-\d{2}-\d{2}', c)]
    k = next((i for i, c in enumerate(dc) if c[:7] == month), None)
    if k is None: raise SystemExit(f'{fn} has no column for {month}')
    return pd.DataFrame({'now': d[dc[max(0, k-5):k+1]].ffill(axis=1).iloc[:, -1].values, 'ago': d[dc[k-60]].values},
                        index=d.RegionName.str.zfill(5))

def top_tier(zips, st, county, pop, month):
    """Columns zhvi, zhvi_e, app5, price_s, in the order of `zips`."""
    g = pd.DataFrame({'zip': list(zips), 'st': list(st), 'county': list(county)})
    mid, top = (read_tier(f, month).reindex(g.zip).reset_index(drop=True) for f in (MID, TOP))
    ratio = top.now / mid.now
    r = ratio.groupby([g.st, g.county]).transform('median').fillna(ratio.groupby(g.st).transform('median')).fillna(ratio.median())
    v = top.now.fillna(mid.now * r)
    g['zhvi_e'] = np.select([top.now.notna(), mid.now.notna()], [0, 2], 1)
    med = v.groupby([g.st, g.county]).transform('median').fillna(v.groupby(g.st).transform('median'))
    g['zhvi'] = v.fillna(med).round(-3)
    # five-year change comes from whichever index the value itself comes from
    g['app5'] = ((top.now/top.ago - 1).where(top.now.notna(), mid.now/mid.ago - 1)*100).round(1)
    g['price_s'] = pct(g.zhvi, False, pop)
    return g[['zhvi', 'zhvi_e', 'app5', 'price_s']]

def main():
    j = json.load(open(DATA)); D = j['d']
    p = top_tier(D['zip'], D['st'], D['county'], D['pop'], j['meta']['month'])
    for c in ('zhvi', 'zhvi_e', 'price_s'): D[c] = [int(v) for v in p[c]]
    D['app5'] = [None if pd.isna(v) else float(v) for v in p.app5]
    json.dump(j, open(DATA, 'w'), separators=(',', ':'))
    print(j['meta']['month'], 'home values:', p.zhvi_e.map({0: 'measured', 2: 'scaled from mid-tier', 1: 'area median'}).value_counts().to_dict())

if __name__ == '__main__': main()
