---
name: nodaltra-repository-evaluation
description: Find, qualify and select proven open-source repositories for missing NODALTRA capabilities. Use before adopting a framework, service, ERP module, SDK, infrastructure tool, agent skill or starter repository.
---

# NODALTRA Repository Evaluation

## Hard filter

The user requires repositories with more than 2,000 GitHub stars. Verify the exact repository and current star count. Do not confuse a parent project with a subproject or count forks, templates, archived repositories or unrelated packages.

## Evidence required

For each candidate, inspect:
1. Official GitHub repository, owner, language, license and license boundaries.
2. Stars and forks, release cadence, last meaningful commit, maintainers and security policy.
3. CI workflows, test coverage evidence, integration/E2E suites, sample deployments and documented production architecture.
4. Open critical/high security advisories and dependency health.
5. Runtime, database, hosting, memory, storage, queue and operational requirements.
6. Tenant isolation, authorization, auditability, idempotency, data export and migration path.
7. Fit with NODALTRA's TypeScript modular monolith, PostgreSQL central source of truth, SQLite local/offline node, Cloudflare edge and low operating budget.
8. License compatibility, especially GPL/AGPL, BSL, fair-code and commercial Enterprise modules.
9. What to reuse: full product, bounded module, library, pattern/reference, or no adoption.

## Proof standard

"Popular" is not "production-proven". Prefer:
- Integration tests against real supported databases/services.
- Maintained release history and upgrade guides.
- Documented self-hosted/production deployment.
- Security policy and vulnerability response.
- Real users/deployments or official case studies where available.

If evidence is not found, mark it unverified; do not invent adoption claims.

## Decision rubric

Score 0–5 per dimension:
- Functional maturity and integration-test evidence (25%)
- Architectural and runtime fit (20%)
- Security and tenant isolation (20%)
- Maintenance and release health (15%)
- License and commercial compatibility (10%)
- Operational cost and reversibility (10%)

A score of 4+ is a strong candidate, 3–3.9 requires a spike, below 3 is reject/defer. A security or license blocker overrides the numeric score.

## Adoption modes

- Adopt: integrate as a dependency or deployable service.
- Extract: reuse a bounded module with license and provenance review.
- Benchmark: use workflows/data models as a reference, implement natively.
- Defer: valid project but premature operational burden.
- Reject: license, security, maintenance or architecture mismatch.

## NODALTRA invariants

- Never replace the domain source of truth with a vendor's UI, generated CRUD API or workflow tool.
- No external component may bypass tenant authorization, ledger invariants, idempotency or audit.
- Do not add two tools that solve the same job without a documented reason.
- Do not introduce a queue/cache/search service before the operational use case requires it.
- Keep PostgreSQL portable; SQLite is a local node, not a global multi-tenant database.
- Test all integrations with synthetic data and negative authorization cases.
- Preserve the existing application behavior during migration; use vertical slices and reversible changes.

## Deliverable

Create/update a research document containing:
- Current gap inventory based on actual repository files and open PRs.
- Qualified repositories with exact stars snapshot, license, language and official URL.
- Evidence of functionality and maintenance.
- Adoption decision and rejected alternatives.
- Phased implementation plan and acceptance tests.
- Open assumptions and items requiring human/legal/vendor validation.
