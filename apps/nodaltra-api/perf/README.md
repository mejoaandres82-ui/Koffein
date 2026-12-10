# NODALTRA API performance test

Run only against a staging deployment with synthetic/non-sensitive data. The test performs authenticated, read-only requests to the KDS overview. It does not create or mutate orders.

Requirements: k6 installed locally, one short-lived Supabase Auth access JWT, and an authorized tenant/location scope.

PowerShell:

\`\`\`powershell
$env:NODALTRA_BASE_URL = "https://staging.example.com"
$env:NODALTRA_ACCESS_TOKEN = "<short-lived-access-jwt>"
$env:NODALTRA_TENANT_ID = "<authorized-tenant>"
$env:NODALTRA_LOCATION_ID = "<authorized-location>"
k6 run .\\perf\\k6-kitchen-overview.js
\`\`\`

macOS/Linux:

\`\`\`bash
NODALTRA_BASE_URL=https://staging.example.com \\\
NODALTRA_ACCESS_TOKEN='<short-lived-access-jwt>' \\\
NODALTRA_TENANT_ID='<authorized-tenant>' \\\
NODALTRA_LOCATION_ID='<authorized-location>' \\\
k6 run perf/k6-kitchen-overview.js
\`\`\`

Initial acceptance gates: errors below 1%, p95 below 300 ms, p99 below 600 ms. These are project targets; do not report success unless the k6 result file/output has been retained with region, timestamp, Worker plan and database region. Begin with the default 3 concurrent virtual users because the database and Worker are on free quotas.
