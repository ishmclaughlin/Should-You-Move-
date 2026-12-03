"""Build site/data/*.json from raw public sources. Run: python3 pipeline/build.py
Raw inputs live in pipeline/raw (see pipeline/README.md for URLs)."""
import json, re, math, csv, sys, os
from collections import defaultdict
import numpy as np, pandas as pd
from scipy.spatial import cKDTree
import zipcodes
sys.path.insert(0, os.path.dirname(__file__))
from refdata import SKI, CG_RULE, ESTATE, LOCAL, ANCHORS, LOCAL_HILLS

R = os.path.join(os.path.dirname(__file__), 'raw')
OUT = os.path.join(os.path.dirname(__file__), '..', 'site', 'data')
os.makedirs(OUT, exist_ok=True)
STATES = set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split())
STNAME = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','District of Columbia':'DC','Washington DC':'DC','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY'}

def xyz(lat, lon):
    la, lo = np.radians(lat), np.radians(lon)
    return np.c_[np.cos(la)*np.cos(lo), np.cos(la)*np.sin(lo), np.sin(la)]
EARTH_MI = 3958.8
def chord(mi): return 2*math.sin(mi/EARTH_MI/2)
def hav(lat1, lon1, lat2, lon2):
    p = np.pi/180
    a = np.sin((lat2-lat1)*p/2)**2 + np.cos(lat1*p)*np.cos(lat2*p)*np.sin((lon2-lon1)*p/2)**2
    return 2*EARTH_MI*np.arcsin(np.sqrt(a))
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

# ---------- 1. ZIP base: gazetteer + USPS names ----------
g = pd.read_csv(f'{R}/2024_Gaz_zcta_national.txt', sep='\t', dtype={'GEOID': str})
g.columns = [c.strip() for c in g.columns]
g = g.rename(columns={'GEOID':'zip','ALAND_SQMI':'area','INTPTLAT':'lat','INTPTLONG':'lng'})[['zip','area','lat','lng']]
city, st, county = [], [], []
for z in g.zip:
    m = zipcodes.matching(z)
    m = m[0] if m else None
    city.append(m['city'].title() if m else None); st.append(m['state'] if m else None)
    county.append(m['county'] if m else None)
g['city'], g['st'], g['county'] = city, st, county
# fill missing state/city from nearest named ZIP
known = g.st.notna().values
tree = cKDTree(xyz(g.lat[known].values, g.lng[known].values))
_, nn = tree.query(xyz(g.lat[~known].values, g.lng[~known].values))
kn = g[known].reset_index(drop=True)
for col in ['city','st','county']:
    g.loc[~known, col] = kn[col].values[nn]
g = g[g.st.isin(STATES)].reset_index(drop=True)
N = len(g); print('ZIPs', N)

# ---------- 2. ACS 2020-24: population, adults 25-34 ----------
cols = ['GEO_ID'] + [f'B01001_E{i:03d}' for i in (1,3,4,5,11,12,27,28,29,35,36)]
acs = pd.read_csv(f'{R}/b01001.dat', sep='|', usecols=cols, dtype={'GEO_ID':str})
acs = acs[acs.GEO_ID.str.startswith('860Z200US')]
acs['zip'] = acs.GEO_ID.str[-5:]
E = lambda i: acs[f'B01001_E{i:03d}']
acs['pop'] = E(1); acs['young'] = E(11)+E(12)+E(35)+E(36)
acs['pop15'] = E(1) - (E(3)+E(4)+E(5)+E(27)+E(28)+E(29))
g = g.merge(acs[['zip','pop','young','pop15']], on='zip', how='left').fillna({'pop':0,'young':0,'pop15':0})
g['area'] = g.area.clip(lower=0.05)
g['dens'] = (g.pop15/g.area).round(0)
P = xyz(g.lat.values, g.lng.values); T = cKDTree(P)
# pooled densities: each ZIP plus nearest neighbours until >= 10 sq mi of land
# (stops tiny boroughs/downtown ZCTAs from looking denser than their surroundings)
_, knn = T.query(P, k=40)
ya, da = [], []
for i in range(N):
    nb = knn[i]; cum = np.cumsum(g.area.values[nb]); j = int(np.searchsorted(cum, 10)) + 1; nb = nb[:j]
    ar = g.area.values[nb].sum(); ya.append(g.young.values[nb].sum()/ar); da.append(g.pop15.values[nb].sum()/ar)
ya = np.array(ya); g['young_d'] = ya.round(0); g['dens'] = np.round(da)
g['scene_s'] = pct(ya, True, g['pop'])
g['dens_s'] = pct(g.dens, True, g['pop'])

# ---------- 3. Zillow: rent, home value, appreciation ----------
def latest(df, months=6):
    dcols = [c for c in df.columns if re.match(r'\d{4}-\d{2}-\d{2}', c)]
    v = df[dcols[-months:]].ffill(axis=1).iloc[:, -1]
    return v, dcols
zv = pd.read_csv(f'{R}/Zip_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv', dtype={'RegionName':str})
zv['zip'] = zv.RegionName.str.zfill(5)
zv['zhvi'], dc = latest(zv)
zv['zhvi5'] = zv[dc[-61]]
zr = pd.read_csv(f'{R}/Zip_zori_uc_sfrcondomfr_sm_month.csv', dtype={'RegionName':str})
zr['zip'] = zr.RegionName.str.zfill(5)
zr['rent'], rdc = latest(zr)
LAST_MONTH = dc[-1][:7]
g = g.merge(zv[['zip','zhvi','zhvi5','Metro']], on='zip', how='left').merge(zr[['zip','rent']], on='zip', how='left')
g['app5'] = ((g.zhvi/g.zhvi5 - 1)*100).round(1)
g['zhvi_e'] = g.zhvi.isna()
g['rent_e'] = g.rent.isna()
for key in (['st','county'], ['st']):
    med = g.groupby(key).zhvi.transform('median')
    g['zhvi'] = g.zhvi.fillna(med)
    ratio = (g.rent/g.zhvi).where(~g.rent_e)
    rmed = ratio.groupby([g[k] for k in key]).transform('median')
    g['rent'] = g.rent.fillna(rmed*g.zhvi)
g['zhvi'] = g.zhvi.round(-3); g['rent'] = g.rent.round(0)
g['rent_s'] = pct(g.rent, False, g['pop']); g['price_s'] = pct(g.zhvi, False, g['pop'])

# ---------- 4. Housing scarcity (Zillow metro market) ----------
def metro_latest(fn):
    d = pd.read_csv(f'{R}/{fn}'); v, _ = latest(d, 3); return dict(zip(d.RegionName, v))
inv = metro_latest('Metro_invt_fs_uc_sfrcondo_sm_month.csv')
sal = pd.read_csv(f'{R}/Metro_sales_count_now_uc_sfrcondo_month.csv')
sdc = [c for c in sal.columns if re.match(r'\d{4}-', c)]
sal = dict(zip(sal.RegionName, sal[sdc[-6:]].mean(axis=1)))
dom = metro_latest('Metro_med_doz_pending_uc_sfrcondo_sm_month.csv')
s2l = metro_latest('Metro_mean_sale_to_list_uc_sfrcondo_sm_month.csv')
def short(m):
    if not isinstance(m, str): return None
    a, b = m.rsplit(', ', 1); return a.split('-')[0] + ', ' + b.split('-')[0]
# ZIPs without a Zillow metro borrow the nearest Zillow ZIP's metro within 30 mi
hasm = g.Metro.notna().values
tm = cKDTree(P[hasm]); d, ix = tm.query(P[~hasm])
mm = g.Metro[hasm].values[ix]; mm[d > chord(30)] = None
g.loc[~hasm, 'Metro'] = mm
g['metro'] = g.Metro.map(short)
mk = {}
for m in g.metro.dropna().unique():
    i, s = inv.get(m), sal.get(m)
    mk[m] = dict(mos=round(i/s, 1) if i and s and s > 0 else None, dom=dom.get(m), s2l=round(s2l[m]*100, 1) if m in s2l and pd.notna(s2l[m]) else None)
mdf = pd.DataFrame(mk).T
for c in ['mos','dom','s2l']: mdf[c] = pd.to_numeric(mdf[c])
mdf['scar'] = pd.DataFrame({'a': pct(mdf.mos, False), 'b': pct(mdf.dom, False), 'c': pct(mdf.s2l, True)}, index=mdf.index).mean(axis=1).round(0)
for c in ['mos','dom','s2l','scar']:
    g[c] = g.metro.map(mdf[c])
g['scar_s'] = g.scar

# ---------- 5. Airports (FAA CY2025 boardings + OurAirports coordinates) ----------
fa = pd.read_excel(f'{R}/arp-cy2025-commercial-service-enplanements.xlsx').dropna(subset=['Rank'])
fa = fa[fa.Hub.isin(['L','M','S'])]
oa = pd.read_csv(f'{R}/airports.csv', low_memory=False)
oa = oa[oa.iso_country == 'US']
loc = {}
for _, r in oa.iterrows():
    for k in (r.local_code, r.iata_code):
        if isinstance(k, str) and k not in loc: loc[k] = (r.latitude_deg, r.longitude_deg)
AP = []
for _, r in fa.iterrows():
    if r.Locid in loc:
        AP.append([r.Locid, str(r['Airport Name']).strip(), r.Hub, int(r['CY 25 Enplanements']), round(loc[r.Locid][0], 4), round(loc[r.Locid][1], 4)])
AP.sort(key=lambda a: -a[3]); print('airports', len(AP))
apl = np.array([[a[4], a[5]] for a in AP])
TA = cKDTree(xyz(apl[:,0], apl[:,1]))
speed = np.where(g.dens.values > 3000, 40, 55)
air = []
for i, nbrs in enumerate(TA.query_ball_point(P, chord(120/60*55/1.3))):
    if not nbrs: air.append([]); continue
    dmi = hav(g.lat[i], g.lng[i], apl[nbrs,0], apl[nbrs,1])
    mins = np.round(dmi*1.3/speed[i]*60).astype(int)
    o = np.argsort(mins); air.append([[int(nbrs[k]), int(mins[k])] for k in o if mins[k] <= 120])

# ---------- 6. Ski & terrain ----------
def nearest_ski(idxs):
    sk = np.array([[SKI[k][1], SKI[k][2]] for k in idxs]); TS = cKDTree(xyz(sk[:,0], sk[:,1]))
    _, si = TS.query(P, k=min(3, len(idxs))); out = []
    for i in range(N):
        dmi = hav(g.lat[i], g.lng[i], sk[si[i],0], sk[si[i],1]); j = int(np.argmin(dmi))
        out.append((idxs[int(si[i][j])], int(round(dmi[j]*1.3/50*60))))
    return out
major = nearest_ski([k for k, s in enumerate(SKI) if s[0] not in LOCAL_HILLS])
local = nearest_ski([k for k, s in enumerate(SKI) if s[0] in LOCAL_HILLS])
g['ski_i'] = [b[0] for b in major]; g['ski_m'] = [b[1] for b in major]
g['skl_i'] = [b[0] for b in local]; g['skl_m'] = [b[1] for b in local]

# ---------- 6b. Trauma centers (HIFLD Next Hospitals v1.1.0, open hospitals) ----------
ROM = {'I':1,'II':2,'III':3,'IV':4,'V':5}
def trauma_level(t):
    t = str(t).upper()
    if 'NOT AVAILABLE' in t or t in ('NONE','NAN',''): return None
    adult, ped = [], []
    for part in re.split(r'[,/]', t):
        m = re.search(r'LEVEL\s+(V|IV|III|II|I)\b', part)
        if not m:
            continue
        lv = ROM[m.group(1)]
        (ped if 'PEDIATRIC' in part else adult).append(lv)
    if adult: return min(adult)
    if ped: return min(ped) + 1          # pediatric-only centers count one level lower for adults
    return 4                             # state-specific codes (TRH, CTH, RTC...) treated as Level IV
hp = pd.read_parquet(f'{R}/hospitals.parquet')
hp = hp[(hp.STATUS == 'OPEN') & hp.STATE.isin(STATES)].copy()
hp['lvl'] = hp.TRAUMA.map(trauma_level)
hp = hp[hp.lvl.notna()].reset_index(drop=True)
print('trauma centers', len(hp), hp.lvl.value_counts().sort_index().to_dict())
HOSP = []
for need in (1, 2, 3):
    sub = hp[hp.lvl <= need]; hix = sub.index.values
    TT = cKDTree(xyz(sub.LATITUDE.values, sub.LONGITUDE.values))
    _, ti = TT.query(P, k=3); mins, idx = [], []
    for i in range(N):
        dmi = hav(g.lat[i], g.lng[i], sub.LATITUDE.values[ti[i]], sub.LONGITUDE.values[ti[i]]); j = int(np.argmin(dmi))
        mins.append(int(round(dmi[j]*1.3/speed[i]*60))); idx.append(int(hix[ti[i][j]]))
    g[f'tr{need}_m'] = mins; g[f'tr{need}_i'] = idx
HOSP = [[str(r.NAME).title(), str(r.CITY).title(), r.STATE, int(r.lvl)] for r in hp.itertuples()]
el = oa[oa.type.isin(['small_airport','medium_airport','large_airport','heliport','seaplane_base']) & oa.elevation_ft.notna()]
EL = el.elevation_ft.values; TE = cKDTree(xyz(el.latitude_deg.values, el.longitude_deg.values))
rel, med = [], []
for n in TE.query_ball_point(P, chord(25)):
    if len(n) < 2: rel.append(0); med.append(None); continue
    e = EL[n]; rel.append(int(e.max()-e.min())); med.append(int(np.median(e)))
g['relief'], g['elev'] = rel, med
g['terr_s'] = pct(g.relief, True, g['pop'])

# ---------- 7. Safety: FBI 2024 city rates, else state rate ----------
txt = open(f'{R}/crime.wiki').read()
tab = txt[txt.index('{|'):]; tab = tab[:tab.index('|}')]
city_crime = {}
for row in tab.split('\n|-')[1:]:
    cells = [c.strip() for c in re.split(r'\|\||\n\|', row) if c.strip()]
    if len(cells) < 14: continue
    m = re.search(r'flaglist\|([^}]+)\}', cells[0]); c = re.search(r'\[\[[^|\]]+\|([^\]]+)\]\]|\[\[([^\]]+)\]\]', cells[1])
    if not m or not c: continue
    s = STNAME.get(m.group(1).strip()); nm = (c.group(1) or c.group(2)).strip()
    num = lambda x: float(re.sub(r'[^\d.]', '', x.split('|')[-1]) or 'nan')
    vals = [num(x) for x in cells[3:]]
    if s and len(vals) >= 11: city_crime[(s, nm)] = (vals[5], vals[10])
print('crime cities', len(city_crime))
stxt = open(f'{R}/statecrime.wiki').read()
stab = stxt[stxt.index('{|'):]; stab = stab[:stab.index('|}')]
state_v = {}
for row in stab.split('\n|-')[1:]:
    m = re.search(r'\|(?:name=)?([A-Z][A-Za-z .]+)\}\}\s*\|\|\s*([\d,\.]+)', row)
    if m and m.group(1).strip() in STNAME: state_v[STNAME[m.group(1).strip()]] = float(m.group(2).replace(',', ''))
print('crime states', len(state_v))
NYC = {"New York County","Kings County","Queens County","Bronx County","Richmond County"}
alias = {'New York City':None, 'New York':None, 'Urban Honolulu':'Honolulu', 'Nashville':'Nashville', 'Louisville':'Louisville', 'Indianapolis':'Indianapolis'}
cc = {}
for (s, nm), v in city_crime.items():
    cc[(s, alias.get(nm, nm).upper() if alias.get(nm, nm) else 'NYC')] = v
viol, prop, csrc = [], [], []
for _, r in g.iterrows():
    key = (r.st, 'NYC') if (r.st == 'NY' and r.county in NYC) else (r.st, str(r.city).upper())
    if key in cc: viol.append(cc[key][0]); prop.append(cc[key][1]); csrc.append(1)
    else: viol.append(state_v.get(r.st)); prop.append(None); csrc.append(0)
g['viol'], g['prop'], g['crime_city'] = viol, prop, csrc
g['safe_s'] = pct(g.viol, False, g['pop'])

# ---------- 8. Taxes ----------
tf = pd.read_html(f'{R}/inc2026.html')[1]
tf.columns = ['state','sr','g1','sb','mr','g2','mb','sds','sdm','pes','pem','ped']
def money(x):
    x = str(x); m = re.search(r'\$([\d,]+)', x)
    return 0 if ('credit' in x or not m) else int(m.group(1).replace(',', ''))
def rate(x):
    m = re.search(r'([\d.]+)%', str(x)); return float(m.group(1)) if m else None
TAX = {}; cur = None
for _, r in tf.iterrows():
    name = re.sub(r'\s*\(.*', '', str(r.state)).lstrip('- ').replace('*', '').strip()
    s = STNAME.get(name)
    if not s: continue
    if s != cur:
        cur = s; TAX[s] = {'s': [], 'm': [], 'sd': [money(r.sds)+money(r.pes), money(r.sdm)+money(r.pem)]}
    if rate(r.sr) is not None: TAX[s]['s'].append([money(r.sb), rate(r.sr)])
    if rate(r.mr) is not None: TAX[s]['m'].append([money(r.mb), rate(r.mr)])
for s in STATES:
    TAX.setdefault(s, {'s': [], 'm': [], 'sd': [0, 0]})
TAX['WA'] = {'s': [], 'm': [], 'sd': [0, 0]}  # WA taxes capital gains only (see CG)
TAX['NH'] = {'s': [], 'm': [], 'sd': [0, 0]}
print('tax states with brackets', sum(1 for v in TAX.values() if v['s']))
def toprate(s): return max([b[1] for b in TAX[s]['m']] or [0])
CG = {}
for s in STATES:
    rule = CG_RULE.get(s); top = toprate(s)
    CG[s] = 0 if (rule and rule[0] == 'none') else (rule[1] if rule and rule[0] == 'flat' else round(top*(1-(rule[1] if rule else 0)), 2))
# local tax index per ZIP
LOC = []; lidx = []
def find_local(s, county, cty):
    for key, v in LOCAL:
        if key[0] != s: continue
        if len(key) == 2 and key[1] == county: return v
    for key, v in LOCAL:
        if key[0] == s and len(key) == 3 and key[2] and key[2].upper() == str(cty).upper(): return v
    for key, v in LOCAL:
        if key[0] == s and len(key) == 3 and key[1] is None and key[2] is None: return v
    return None
for _, r in g.iterrows():
    v = find_local(r.st, r.county, r.city)
    if v is None: lidx.append(-1); continue
    if v not in LOC: LOC.append(v)
    lidx.append(LOC.index(v))
g['loc'] = lidx

# ---------- 9. Write ----------
def col(c, nd=None):
    out = []
    for v in g[c].values:
        if v is None or (isinstance(v, float) and math.isnan(v)): out.append(None)
        elif nd is None: out.append(v.item() if hasattr(v, 'item') else v)
        else: out.append(round(float(v), nd) if nd else int(round(float(v))))
    return out
D = {k: col(k, nd) for k, nd in [('zip',None),('city',None),('st',None),('county',None),('metro',None),('lat',4),('lng',4),('pop',0),('dens',0),('young_d',0),
     ('scene_s',0),('dens_s',0),('rent',0),('rent_e',None),('zhvi',0),('zhvi_e',None),('app5',1),('rent_s',0),('price_s',0),('mos',1),('dom',0),('s2l',1),('scar_s',0),
     ('ski_i',0),('ski_m',0),('skl_i',0),('skl_m',0),('tr1_m',0),('tr2_m',0),('tr3_m',0),('tr1_i',0),('tr2_i',0),('tr3_i',0),('relief',0),('elev',0),('terr_s',0),('viol',0),('prop',0),('crime_city',0),('safe_s',0),('loc',0)]}
D['rent_e'] = [1 if v else 0 for v in D['rent_e']]; D['zhvi_e'] = [1 if v else 0 for v in D['zhvi_e']]
D['air'] = air
meta = dict(n=N, month=LAST_MONTH, airports=AP, ski=[s[0] for s in SKI], hosp=HOSP, hosp_date='HIFLD Next Hospitals v1.1.0 (2026-04)', anchors=ANCHORS, tax=TAX, cg=CG,
            estate={k: list(v) for k, v in ESTATE.items()}, local=LOC, built=pd.Timestamp.now().strftime('%Y-%m-%d'))
json.dump({'meta': meta, 'd': D}, open(f'{OUT}/data.json', 'w'), separators=(',', ':'))
g[['zip']].to_csv(os.path.join(os.path.dirname(__file__), 'zips_kept.csv'), index=False)
print('stats: rent est %.0f%%, zhvi est %.0f%%, city crime %.0f%%, no scarcity %.0f%%, no airport<=120 %.0f%%' % (
    100*g.rent_e.mean(), 100*g.zhvi_e.mean(), 100*np.mean(csrc), 100*g.scar.isna().mean(), 100*np.mean([not a for a in air])))
print('wrote', os.path.getsize(f'{OUT}/data.json')//1024, 'KB')
