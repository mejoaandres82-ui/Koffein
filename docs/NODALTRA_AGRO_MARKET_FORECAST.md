# NODALTRA Agro — market reference and forecast v1.1
## Product boundary
The connected forecast currently admits only the SNIIM Querétaro fruits-and-vegetables series (`source_code=SNIIM_QRO`, `product_category=frutas_hortalizas`) in `nodaltra_agro_ref_market_quotes`, grouped as monthly means of normalized modal prices in MXN/kg for one exact state, market, product, origin and quality. API validation rejects other sources, categories, currencies and units. SNIIM pecuario, milk and egg series are not forecasted in this release; they need product-specific unit semantics and validation before being enabled.
SNIIM says its prices are wholesale references offered to the public, not producer prices, guaranteed transactions or official producer prices. SIAP annual municipal production and precio medio rural are a separate dataset.
## Validation
The engine compares naive, seasonal-naive and trailing-three-month mean baselines. Expanding-window rolling-origin multi-step MAE selects a model using at least six origins and at least 24 months of history at each origin; every month in each requested forecast path contributes to MAE. The last 12 calendar months form an untouched holdout and are evaluated across every forecast month. The minimum series length depends on the requested horizon: 42 months for a one-month horizon, increasing to 53 months for a 12-month horizon. Missing months are surfaced, not imputed. The empirical P90 band is computed from absolute rolling-origin training errors at all forecast leads. It is diagnostic and has no coverage guarantee.
Each run and its input snapshot are stored in tenant/location-scoped append-only nodaltra_agro_forecast_runs. A prediction is not inventory, verified availability, an offer or a purchase commitment.
## Current data limitation
Existing migrations seed only point-in-time SNIIM Querétaro fruits-and-vegetables examples from 2026-12-17, not a multi-year monthly series. The endpoint therefore returns insufficient data until verified history is ingested.
## References
- Tashman (2000), Out-of-sample tests of forecasting accuracy, International Journal of Forecasting 16(4), 437–450. https://doi.org/10.1016/S0169-2070(00)00065-0
- Makridakis, Spiliotis & Assimakopoulos (2020), The M4 Competition: 100,000 time series and 61 forecasting methods, International Journal of Forecasting 36(1), 54–74. https://doi.org/10.1016/j.ijforecast.2019.04.014
- SIAP open municipal agricultural data: https://nube.agricultura.gob.mx/datosAbiertos/Agricola.php
- SNIIM FAQ: https://www.economia-sniim.gob.mx/Nuevo/Preguntas%20Frecuentes.htm
- NASA POWER monthly API: https://power.larc.nasa.gov/docs/services/api/temporal/monthly/


## Official indicator context in the Workbench
The operator view exposes preloaded SIAP-IVF, SIAP-SIACON, SIAP municipal and Querétaro INEGI-ITAEE indicator observations from the read-only reference schema. Each row carries period, geography, unit, variation basis, status, publisher date when available, source URL and notes. These are contextual official snapshots, not live market quotes or producer-level current prices. The SIAP 2025 municipal livestock close has an official CSV (3.23 MB) and a separate official data dictionary (XLSX) for coverage 2006–2025. The current GitHub/web connector could verify their portal entries and metadata (updated 2026-08-12), but could not retrieve the binary files. Automated loading is therefore withheld until the actual workbook and CSV headers can be inspected and the source units, missing-value codes and municipal keys are mapped and tested. Portal: https://nube.agricultura.gob.mx/datosAbiertos/Pecuario.php . The agricultural 2025 municipal close and dictionary are published separately at https://nube.agricultura.gob.mx/datosAbiertos/Agricola.php .


## Operational import policy
SIAP producer price / precio medio rural, production value, physical volume, inventory and slaughter metrics must remain distinct from SNIIM wholesale quote observations. Never substitute INPC, INPP or a generic aggregate index for an observed product-market quote. An import run must retain source file SHA-256, reference year, source URL, publication date, rows seen/loaded/rejected and a reproducible rejection report. Upsert keys must include source, period, geography/municipality, product/species and production stage. Unit conversions may only be made from a source-dictionary-backed rule; otherwise keep source value and source unit without deriving a normalized field.
