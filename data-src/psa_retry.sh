#!/bin/bash
for i in 1 2 3 4 5 6 7 8; do
  curl -sS -m 150 -G "https://portal.georisk.gov.ph/arcgis/rest/services/PSA/Barangay/MapServer/4/query" --data-urlencode "where=psgc_10d LIKE '10309%'" --data-urlencode "outFields=brgy_name,city_name,psgc_10d,last_edited_date" --data-urlencode "outSR=4326" --data-urlencode "geometryPrecision=6" --data-urlencode "f=geojson" -o psa-iligan.json -w "try $i http=%{http_code} bytes=%{size_download}\n" >> psa_retry.log 2>&1
  if [ "$(stat -c %s psa-iligan.json 2>/dev/null)" -gt 50000 ]; then echo SUCCESS >> psa_retry.log; exit 0; fi
  sleep 30
done
echo GAVEUP >> psa_retry.log
