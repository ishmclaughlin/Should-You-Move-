#!/usr/bin/env bash
# Fetch raw public inputs into pipeline/raw, then run: python3 pipeline/build.py
set -euo pipefail
cd "$(dirname "$0")" && mkdir -p raw && cd raw
Z=https://files.zillowstatic.com/research/public_csvs
for p in zhvi/Zip_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv zori/Zip_zori_uc_sfrcondomfr_sm_month.csv \
  invt_fs/Metro_invt_fs_uc_sfrcondo_sm_month.csv med_doz_pending/Metro_med_doz_pending_uc_sfrcondo_sm_month.csv \
  sales_count_now/Metro_sales_count_now_uc_sfrcondo_month.csv mean_sale_to_list/Metro_mean_sale_to_list_uc_sfrcondo_sm_month.csv; do
  curl -fsSLO "$Z/$p"; done
curl -fsSLO https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip && unzip -oq 2024_Gaz_zcta_national.zip
curl -fsSLO https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_zcta520_500k.zip && unzip -oq cb_2020_us_zcta520_500k.zip -d zcta
curl -fsSL -o b01001.dat https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-b01001.dat
curl -fsSLO https://davidmegginson.github.io/ourairports-data/airports.csv
curl -fsSLO https://www.faa.gov/airports/planning_capacity/passenger_allcargo_stats/passenger/arp-cy2025-commercial-service-enplanements.xlsx
curl -fsSL -o crime.wiki "https://en.wikipedia.org/w/index.php?title=List_of_United_States_cities_by_crime_rate&action=raw"
curl -fsSL -o statecrime.wiki "https://en.wikipedia.org/w/index.php?title=List_of_U.S._states_and_territories_by_violent_crime_rate&action=raw"
curl -fsSL -o inc2026.html https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/
curl -fsSL -o normals.tgz https://noaa-normals-pds.s3.amazonaws.com/normals-annualseasonal/1991-2020/archive/us-climate-normals_1991-2020_v1.0.1_annualseasonal_multivariate_by-station_c20230404.tar.gz
mkdir -p normals && tar xzf normals.tgz -C normals
