# Should you move?

An interactive map that ranks every U.S. ZIP code (33,642 of them) by what matters to *you*: social life, density, travel to a city you care about, airports, skiing, terrain, rent, home prices, income / capital-gains / estate taxes, safety and housing scarcity.

- A short quiz sets your starting weights; 13 sliders fine-tune them.
- Shareable links keep your priorities, filters and comparison.
- Compare up to 4 places side by side.
- Everything runs in the browser: no accounts, no tracking.

See [`site/methodology.html`](site/methodology.html) for formulas, sources and coverage.

## Layout

```
site/            static site served by GitHub Pages
  taxes.js       income and estate tax math, state estate tax schedules (review every January)
  data/          data.json (factors), zips.topo.json (boundaries), states.topo.json
pipeline/        rebuilds site/data from public sources
  download.sh    fetch raw inputs (Census, Zillow, FAA, OurAirports, FBI via Wikipedia, Tax Foundation)
  build.py       compute per-ZIP factors -> site/data/data.json
  boundaries.sh  simplify ZIP boundaries -> site/data/zips.topo.json
  refdata.py     hand-maintained tables: ski areas, capital-gains rules, local taxes, anchor cities
```

## Refresh the data

```bash
pip install pandas numpy scipy openpyxl lxml zipcodes
npm install
pipeline/download.sh && python3 pipeline/build.py && pipeline/boundaries.sh
```

Commit `site/data` and push to `main`; the Pages workflow redeploys.

## Test

```bash
npm test   # tax math; needs Node 22+, no install
```

## Run locally

```bash
cd site && python3 -m http.server 8000   # open http://localhost:8000
```
