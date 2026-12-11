# NODALTRA API performance test

Run only against staging with synthetic/non-sensitive data. This profile performs authenticated, read-only requests to the KDS overview; it does not create or mutate orders.

Requirements: k6, a short-lived Supabase Auth access JWT, and an authorized tenant/location scope.

PowerShell:

```powershell
$env:NODALTRA_BASE_URL = "https://staging.example.com"
$env:NODALTRA_ACCESS_TOKEN = "<short-lived-access-jwt>"
$env:NODALTRA_TENANT_ID = "<authorized-tenant>"
$env:NODALTRA_LOCATION_ID = "<authorized-location>"
k6 run .\perf\k6-kitchen-overview.js
```

macOS/Linux:

```bash
export NODALTRA_BASE_URL=https://staging.example.com
export NODALTRA_ACCESS_TOKEN='<short-lived-access-jwt>'
export NODALTRA_TENANT_ID='<authorized-tenant>'
export NODALTRA_LOCATION_ID='<authorized-location>'
k6 run perf/k6-kitchen-overview.js
```

Initial acceptance gates: errors below 1%, p95 below 300 ms, p99 below 600 ms. These are targets, not measured results. Retain the k6 output with region, timestamp, Worker plan and database region. Start with the default three virtual users because this environment is designed for free quotas.
