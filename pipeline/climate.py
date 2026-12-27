"""Build site/data/climate.json: summer heat and winter cold per ZIP.
Run after build.py: python3 pipeline/climate.py

Kept apart from build.py so climate can be refreshed without the Zillow, Census
and tax inputs. Rows follow the ZIP order of site/data/data.json, so rerun this
whenever build.py changes that file.

Inputs
- NOAA U.S. Climate Normals 1991-2020, annual/seasonal by station
  (pipeline/raw/normals/*.csv, fetched by download.sh).
- Terrain Tiles on AWS (USGS 3DEP and others), fetched here and cached in raw/terrain.
"""
import csv, glob, io, json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
import zipcodes

HERE = os.path.dirname(os.path.abspath(__file__))
R = os.path.join(HERE, 'raw')
OUT = os.path.join(HERE, '..', 'site', 'data')
EARTH_MI = 3958.8

K, MAX_MI = 8, 60          # blend up to 8 stations within 60 miles
NEAR_MI = 3                # softens the distance weight for stations almost on top of a ZIP
DZ_FT = 1000               # a station 1,000 ft higher or lower counts half as much
LAPSE_HEAT = 4.0           # deg F lost per 1,000 ft: summer highs. Checked by leave-one-out below
LAPSE_COLD = 1.5           # winter lows change less, because cold air pools in valleys
ZOOM = 10                  # terrain tile zoom, about 120 m per pixel

def xyz(lat, lon):
    la, lo = np.radians(lat), np.radians(lon)
    return np.c_[np.cos(la)*np.cos(lo), np.cos(la)*np.sin(lo), np.sin(la)] * EARTH_MI

def stations():
    rows = []
    for fn in sorted(glob.glob(f'{R}/normals/*.csv')):
        with open(fn) as f: r = next(csv.DictReader(f))
        try: v = [float(r[k]) for k in ('LATITUDE', 'LONGITUDE', 'ELEVATION', 'JJA-TMAX-NORMAL', 'DJF-TMIN-NORMAL')]
        except (KeyError, ValueError): continue          # precipitation-only station
        if v[2] > -900 and v[3] > -900 and v[4] > -900: rows.append(v)   # NOAA codes missing values below -900
    a = np.array(rows); a[:, 2] *= 3.28084
    return a

def elevation_ft(lat, lon):
    n = 2**ZOOM * 256
    x = ((lon + 180) / 360 * n).astype(int)
    y = ((1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n).astype(int)
    tiles = {}
    for i in range(len(lat)): tiles.setdefault((int(x[i]//256), int(y[i]//256)), []).append(i)
    out = np.full(len(lat), np.nan); cache = f'{R}/terrain'; os.makedirs(cache, exist_ok=True)
    def fetch(t):
        fn = f'{cache}/{ZOOM}-{t[0]}-{t[1]}.png'
        if not os.path.exists(fn):
            url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{t[0]}/{t[1]}.png'
            for attempt in range(3):
                try: b = urllib.request.urlopen(url, timeout=30).read(); break
                except OSError:
                    if attempt == 2: raise
            with open(fn, 'wb') as f: f.write(b)
        im = np.asarray(Image.open(fn).convert('RGB'), float); i = tiles[t]
        p = im[y[i] % 256, x[i] % 256]
        out[i] = (p[:, 0]*256 + p[:, 1] + p[:, 2]/256 - 32768) * 3.28084
    with ThreadPoolExecutor(32) as ex: list(ex.map(fetch, tiles))
    return out

def blend(d, dz, v, lapse):
    """Weighted mean of station values v after moving each to the target's elevation.
    d: miles, dz: target minus station elevation in ft; one row per target."""
    w = np.where(d <= MAX_MI, 1 / (d**2 + NEAR_MI**2) / (1 + (dz/DZ_FT)**2), 0)
    tot = w.sum(1)
    with np.errstate(invalid='ignore'):
        return np.where(tot > 0, (w * (v - lapse*dz/1000)).sum(1) / tot, np.nan)

def main():
    with open(f'{OUT}/data.json') as f: D = json.load(f)['d']
    zips, pop = D['zip'], np.array(D['pop'], float)
    lat, lon = np.array(D['lat'], float), np.array(D['lng'], float)
    # Neither point alone says where people live: the centre of a large ZIP can sit on a
    # mountain, and so can some USPS town points. Homes are mostly in the valley, so use
    # whichever of the two is lower.
    town = [(float(m[0]['lat']), float(m[0]['long'])) if m else p for m, p in zip(map(zipcodes.matching, zips), zip(lat, lon))]
    tlat, tlon = np.array(town).T
    # The terrain tiles include sea floor; nothing on land is below Death Valley
    e_mid, e_town = (np.where(e < -300, 0, e) for e in (elevation_ft(lat, lon), elevation_ft(tlat, tlon)))
    use = e_town <= e_mid
    lat, lon, elev = np.where(use, tlat, lat), np.where(use, tlon, lon), np.minimum(e_mid, e_town)

    st = stations(); S = xyz(st[:, 0], st[:, 1]); T = cKDTree(S)
    print('stations with temperature normals', len(st))
    # Leave-one-out check: predict every station from its neighbours
    d, ix = T.query(S, k=K+1); own = ix == np.arange(len(st))[:, None]
    own[~own.any(1), -1] = True                          # co-located stations can hide the station itself
    d, ix = d[~own].reshape(-1, K), ix[~own].reshape(-1, K)
    for name, c, lapse in (('summer high', 3, LAPSE_HEAT), ('winter low', 4, LAPSE_COLD)):
        e = np.abs(blend(d, st[:, 2][:, None] - st[ix, 2], st[ix, c], lapse) - st[:, c])
        print(f'leave-one-out {name}: mean error {np.nanmean(e):.1f} F, 95th percentile {np.nanpercentile(e, 95):.1f} F')

    d, ix = T.query(xyz(lat, lon), k=K); dz = elev[:, None] - st[ix, 2]
    heat, cold = (blend(d, dz, st[ix, c], l) for c, l in ((3, LAPSE_HEAT), (4, LAPSE_COLD)))
    for m in (10, 20, MAX_MI):
        ok = d[:, 0] <= m
        print(f'station within {m} mi: {100*ok.mean():.2f}% of ZIPs, {100*pop[ok].sum()/pop.sum():.2f}% of residents')
    r1 = lambda a: [None if np.isnan(v) else round(float(v), 1) for v in a]
    out = {'n': len(zips), 'heat': r1(heat), 'cold': r1(cold), 'mi': [int(round(v)) for v in d[:, 0]]}
    with open(f'{OUT}/climate.json', 'w') as f: json.dump(out, f, separators=(',', ':'))
    print('wrote', os.path.getsize(f'{OUT}/climate.json')//1024, 'KB')

if __name__ == '__main__': main()
