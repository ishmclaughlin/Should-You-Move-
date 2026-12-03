#!/usr/bin/env bash
# Simplify ZCTA boundaries to the ZIPs build.py kept. Run after build.py.
set -euo pipefail
cd "$(dirname "$0")"
(echo "zip,keep"; tail -n +2 zips_kept.csv | sed 's/$/,1/') > keep.csv
npx mapshaper raw/zcta/cb_2020_us_zcta520_500k.shp -rename-fields z=ZCTA5CE20 -filter-fields z \
  -join keep.csv keys=z,zip string-fields=zip -filter 'keep == 1' -filter-fields z \
  -simplify 4% weighted keep-shapes -o ../site/data/zips.topo.json format=topojson quantization=60000
