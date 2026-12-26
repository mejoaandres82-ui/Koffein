# NODALTRA Agro — market reference and forecast v1.1
## Product boundary
The connected forecast consumes SNIIM quotations in nodaltra_agro_ref_market_quotes, grouped as monthly means of normalized modal prices in MXN/kg for one exact source, state, market, product, origin and quality. It does not mix currencies, grades, origins or markets.
SNIIM says its prices are wholesale references offered to the public, not producer prices, guaranteed transactions or official producer prices. SIAP annual municipal production and precio medio rural are a separate dataset.
## Validation
The engine compares naive, seasonal-naive and trailing-three-month mean baselines. Expanding-window rolling-origin MAE selects a model on the first part of the series; the last 12 months form an untouched holdout. At least 24 training and 12 holdout months are required. Missing months are surfaced, not imputed. The empirical P90 band is diagnostic and has no coverage guarantee.
Each run and its input snapshot are stored in tenant/location-scoped append-only nodaltra_agro_forecast_runs. A prediction is not inventory, verified availability, an offer or a purchase commitment.
## Current data limitation
Existing migrations seed only point-in-time SNIIM Querétaro examples from 2026-12-17, not a multi-year monthly series. The endpoint therefore returns insufficient data until verified history is ingested.
## References
- Tashman (2000), Out-of-sample tests of forecasting accuracy, International Journal of Forecasting 16(4), 437–450. https://doi.org/10.1016/S0169-2070(00)00065-0
- Makridakis, Spiliotis & Assimakopoulos (2020), The M4 Competition: 100,000 time series and 61 forecasting methods, International Journal of Forecasting 36(1), 54–74. https://doi.org/10.1016/j.ijforecast.2019.04.014
- SIAP open municipal agricultural data: https://nube.agricultura.gob.mx/datosAbiertos/Agricola.php
- SNIIM FAQ: https://www.economia-sniim.gob.mx/Nuevo/Preguntas%20Frecuentes.htm
- NASA POWER monthly API: https://power.larc.nasa.gov/docs/services/api/temporal/monthly/


## Official indicator context in the Workbench
The operator view exposes preloaded SIAP-IVF, SIAP-SIACON, SIAP municipal and Querétaro INEGI-ITAEE indicator observations from the read-only reference schema. Each row carries period, geography, unit, variation basis, status, publisher date when available, source URL and notes. These are contextual official snapshots, not live market quotes or producer-level current prices. The 2025 annual livestock municipal dataset has a separate CSV/dictionary; automated loading is withheld until the actual current dictionary and source headers can be verified.
