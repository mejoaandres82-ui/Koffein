---
name: nodaltra-security-review
description: Review NODALTRA code, pull requests, architecture changes, dependencies, CI workflows, or deployments for security weaknesses. Use whenever a change touches authentication, authorization, APIs, data, payments, inventory, suppliers, AI, Cloudflare, secrets, or release pipelines.
---

# NODALTRA Security Review

## Mission

Perform a threat-driven security review of the actual diff and its execution path. Do not produce a generic checklist detached from the code. NODALTRA is a multi-tenant commerce platform; tenant isolation, financial integrity and operational continuity are first-class security properties.

## Procedure

1. Read the relevant architecture documents, root AGENTS.md, SECURITY.md and the affected domain contracts.
2. Inspect the full diff and follow every changed entry point to persistence, external services, background jobs and logs.
3. Identify trust boundaries: browser, API, session, tenant, location, supplier, payment provider, Worker, database, webhook, AI output and CI runner.
4. Build abuse cases before reviewing implementation. Consider unauthorized reads, writes, exports, replay, race conditions, privilege escalation, secret exposure, data exfiltration and denial of service.
5. Check input validation, object-level authorization, tenant/location scope, idempotency, immutable snapshots, audit actor, safe errors and logging redaction.
6. Inspect dependencies, lockfiles, GitHub Actions permissions, action SHA pins, secrets, build artifacts and deployment settings.
7. Run the narrowest relevant tests, then the full repository checks that are available. Distinguish executed checks from proposed checks.
8. Report findings first, ordered by severity, with file/line references, concrete impact, preconditions and a testable remediation.
9. If no issue is found, state the scope and limitations of the review. Never claim that a scan proves the system secure.

## Severity

- **Critical:** cross-tenant compromise, unauthenticated privileged access, payment/ledger corruption, exposed production secrets or remote code execution.
- **High:** authorization bypass, account/session takeover, sensitive data disclosure, insecure public admin endpoint, exploitable CI/CD compromise.
- **Medium:** meaningful abuse requiring constraints, missing defense in depth, unsafe error/log exposure or availability weakness.
- **Low:** hardening or low-impact information exposure.
- **Informational:** architecture debt or future control with no demonstrated exploit path.

## Mandatory NODALTRA invariants

- Tenant, membership, role and location context must be derived from a verified session and revalidated at each boundary.
- Client-supplied IDs are selectors, never proof of ownership.
- Every query, export, mutation and background job must enforce tenant and applicable location scope.
- Price authority stays server-side. Order/recipe snapshots are immutable. Payment, inventory and procurement commands are idempotent and auditable.
- AI-generated plans are untrusted proposals; validate schemas, allowlist operations, authorize and require approval for consequential changes.
- Control remains loopback-only until HTTP authentication, authorization, CSRF, rate limiting and negative integration tests are complete.
- No default credentials, hardcoded secrets or secret-bearing logs.
- Do not run active scans against production or third-party systems without explicit authorization.

## Output format

1. Executive result: pass / pass with findings / blocked.
2. Findings table: severity, location, exploit path, impact, remediation.
3. Tests and scans actually executed, with exact results.
4. Residual risk and merge/deployment blockers.
