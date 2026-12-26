# NODALTRA Agro — historical climate context
## Provider and method
For a production unit with saved coordinates, the Workbench requests NASA POWER's Monthly Point API (community AG) for T2M, T2M_MAX, T2M_MIN, PRECTOTCORR, RH2M, WS10M and ALLSKY_SFC_SW_DWN, 1991–2025. It uses provider-returned units and monthly values, drops the -999 missing-value sentinel, and computes same-calendar-month baseline means for 1991–2020. For observations from 2021 onward it reports the difference from the matching-month baseline.
The route reads coordinates from the authenticated tenant/location production-unit row; the caller cannot query arbitrary coordinates using a request body. Cloudflare edge caches the public provider response for 24 hours. It does not store third-party climate data in the database.
## Interpretation boundaries
POWER provides analysis-ready solar and meteorological data. Meteorological monthly values derive from MERRA-2 and solar variables from CERES/SRB products; the monthly product is gridded data, not a farm weather-station measurement. Meteorological spatial resolution is approximately 0.5 × 0.625 degree and solar 1 × 1 degree. A unit's point query should not be interpreted as a field-scale observation.
A positive or negative anomaly is a numeric departure from the long-term same-month mean, not a drought, frost, heat-stress, disease or yield alert. Crop-specific thresholds require a crop, phenological stage, local validation and domain-expert review; no such rules are claimed here.
## Baseline
1991–2020 is the WMO climatological standard normal period. The panel displays the number of baseline years for each calendar month and withholds anomalies when fewer than 20 observations exist.
## References
- NASA POWER Monthly and Annual API: https://power.larc.nasa.gov/docs/services/api/temporal/monthly/
- NASA POWER parameter dictionary and source descriptions: https://power.larc.nasa.gov/docs/tutorials/parameters/
- NASA POWER FAQ on source products and units: https://power.larc.nasa.gov/docs/faqs/data/
- World Meteorological Organization, Climatological Normals: https://community.wmo.int/site/knowledge-hub/programmes-and-initiatives/climate-services/wmo-climatological-normals
