# NODALTRA Security Baseline

**Status:** engineering baseline — not a certification or production security assessment  
**Updated:** 2026-12-09  
**Applies to:** NODALTRA platform, Koffein validation tenant, Control, Store, Storefront, APIs, Workers, CI/CD and future integrations.

## 1. Security objective

NODALTRA will handle commercially sensitive multi-tenant data: menus, pricing, recipes, stock, suppliers, purchase orders, sales, staff, cash movements, payments and eventually tax/fiscal integrations. A compromise must not allow one organization or branch to read, alter or infer another organization's data.

Security requirements are architecture constraints, not optional features to add after product-market fit.

## 2. Threat model

| Asset | Threat | Required control |
|---|---|---|
| Tenant and branch data | IDOR, tenant hopping, branch scope leakage | Session-derived context; object-level checks; composite tenant keys; negative isolation tests |
| Credentials and sessions | Credential stuffing, token theft, fixation, replay | Scrypt/Argon2id password hashing; opaque random tokens; hashed token storage; expiry, revocation, lockout, secure cookies |
| Orders and payments | Replay, duplicate capture/refund, price tampering | Server-side price authority; idempotency; immutable order snapshots; payment provider tokens; append-only ledger |
| Inventory and procurement | Cross-branch stock changes, duplicate receipts, forged supplier data | Tenant/location scope; transactional stock ledger; idempotent commands; supplier identity and approval |
| Recipes and cost data | Unauthorized recipe/cost disclosure or alteration | Scoped RBAC; versioned immutable recipes; audit trails |
| AI-assisted operations | Prompt injection, malformed or unsafe generated actions | Treat output as untrusted; strict schemas; allowlisted operations; human approval; audit |
| CI/CD and source | Secret leakage, poisoned dependency/action, compromised release | Gitleaks; CodeQL; OSV; Dependabot; least-privilege workflow permissions; pinned Actions; provenance |
| Cloud edge | Public API abuse, secret exposure, cross-request state leakage | Worker-specific review; Web Crypto; secret bindings; rate limits; structured observability; tenant context per request |

## 3. Current verified exposure and release gates

The current main Control server is explicitly bound to loopback (127.0.0.1) and checks Host plus exact Origin for mutating requests. This is a useful local-development boundary, **not authentication**.

The current API routes expose workspace, operations, database diagnostics and schema-proposal functionality without user authentication or membership authorization. Therefore:
- Keep Control loopback-only.
- Do not expose it using Cloudflare Tunnel, a public reverse proxy, LAN bind address or public Worker.
- Do not use demo data as a substitute for access control.
- Any future remote access must be preceded by integrated authentication, authorization, CSRF, rate limiting, tenant-scoped persistence and security tests.

The identity, authorization and cookie modules in the open PR chain are not equivalent to a protected application until they are integrated into the HTTP server and every relevant API route is covered.

## 4. Security control layers

### Source and supply chain — adopted now
- **[GitHub CodeQL](https://github.com/github/codeql-action):** semantic SAST for JavaScript/TypeScript, using the security-extended query suite.
- **[Gitleaks](https://github.com/gitleaks/gitleaks) + [Gitleaks Action](https://github.com/gitleaks/gitleaks-action):** detect hardcoded credentials and tokens in repository history and incoming changes.
- **[Google OSV-Scanner](https://github.com/google/osv-scanner) + [OSV Scanner Action](https://github.com/google/osv-scanner-action):** identify known vulnerable dependencies using the OSV advisory database.
- **[Dependabot](https://github.com/dependabot):** weekly updates for GitHub Actions and npm/pnpm projects, including full-SHA action references.
- **[OpenSSF Scorecard](https://github.com/ossf/scorecard) + [Scorecard Action](https://github.com/ossf/scorecard-action):** measure repository and CI supply-chain hygiene.
- **Why this set:** it covers code, secrets, dependencies and repository pipeline hygiene without adding a second overlapping SAST scanner or container scanner to a project that currently has no container deployment.

### Application and API — next controls
- **[OWASP ASVS](https://github.com/OWASP/ASVS):** application security verification checklist; map applicable requirements to tests and evidence rather than claiming blanket compliance.
- **[OWASP API Security Top 10](https://owasp.org/www-project-api-security/):** threat checklist, especially Broken Object Level Authorization, Broken Authentication, Broken Object Property Level Authorization, Unrestricted Resource Consumption and Security Misconfiguration.
- **[OWASP ZAP](https://github.com/zaproxy/zaproxy) + [ZAP Full Scan Action](https://github.com/zaproxy/action-full-scan):** DAST only against an isolated staging target that the project owns and is authorized to test. The full scan performs active attacks; never point it at production or third-party endpoints without explicit authorization.
- **[Schemathesis](https://github.com/schemathesis/schemathesis):** API property-based testing once OpenAPI contracts are stable. Fuzz parsers, validation and state-transition boundaries.
- **[OWASP Threat Dragon](https://github.com/OWASP/threat-dragon):** structured threat modeling for tenant, payment, procurement, supplier and AI-agent domains.

### Supply-chain maturity — later
- **[Syft](https://github.com/anchore/syft):** generate SBOMs when release artifacts and deployable bundles become stable.
- **[Sigstore Cosign](https://github.com/sigstore/cosign) + [SLSA](https://github.com/slsa-framework/slsa):** sign release artifacts and attach verifiable build provenance when NODALTRA begins distributing versioned production releases.
- **Trivy** is intentionally deferred until container images, infrastructure-as-code or deployable OS packages exist; scanning an absent artifact class would add noise.

### Cloudflare
- Use Worker secret bindings; never hardcode credentials in wrangler.toml, source or build output.
- Generate and use platform binding types. Avoid module-level mutable request state.
- Use Web Crypto for tokens and constant-time comparisons where appropriate.
- Enable structured logs and traces with deliberate redaction and sampling.
- Do not assume a Worker is a suitable home for a central relational database simply because it is already in the stack.

## 5. Security CI baseline

The repository security workflow is intended to:
1. Run CodeQL on pull requests and pushes to main.
2. Scan commits and repository content for secrets with Gitleaks.
3. Run OSV-Scanner on a schedule while the initial dependency baseline is triaged.
4. Publish a weekly OpenSSF Scorecard assessment.

After the first full scan:
- Triage existing findings and record owners, severity, remediation and due dates.
- Convert dependency scanning to a merge gate after the existing baseline is understood.
- Keep secret scanning and SAST as required checks once repository rules are configured.
- Pin all third-party Actions to full commit SHAs; Dependabot must keep those SHAs current.

## 6. Repository owner settings still required

The GitHub rulesets collection returned no repository rulesets during this audit. The branch-protection endpoint could not be inspected with the available integration permissions, so protection on main remains **unverified**. Workflow files alone do not enforce merge requirements.

Before treating the security pipeline as a gate, the repository owner should:
- Create a ruleset for main that requires pull requests and the selected passing CI/security checks; prohibit force-pushes and branch deletion.
- Enable private vulnerability reporting in repository Security settings; adding SECURITY.md does not enable the feature.
- Enable secret scanning and push protection if available for the repository's visibility and plan.
- Keep default GITHUB_TOKEN permissions read-only and grant write permissions only to the specific job that needs them.
- Protect the GitHub account with 2FA, preferably a passkey or security key.
- Review who can change Actions workflows, secrets, environments and repository settings.

Do not require human approval counts that the solo-maintainer workflow cannot satisfy; prioritize protected main, successful checks and an auditable PR path.

## 7. Implementation sequence

### P0 — before any remote Control access
- Integrate identity/session modules into HTTP routes.
- Establish one-time owner bootstrap; no default password.
- Derive tenant/location from the session and active membership.
- Enforce permission checks on every API route and data query.
- Add CSRF defense and strict Origin validation for cookie-authenticated mutations.
- Convert password derivation to an asynchronous KDF path before enabling concurrent HTTP login traffic; the current scryptSync primitive blocks the Node event loop and is not the production HTTP implementation.
- Add login rate limiting, session rotation/revocation, secure cookie behavior and safe error responses.
- Test cross-tenant and cross-location denial cases.
- Add audit actor identity from the session; never accept actor identity from request bodies.

### P1 — before real business data
- Move central source of truth to PostgreSQL with tenant-safe constraints and migrations.
- Add database-level tenant isolation (including PostgreSQL RLS where appropriate) and test bypass-resistant transaction context.
- Implement backup/restore drills, encryption in transit/at rest, key rotation and retention policy.
- Add API rate limits, request correlation, alerting and incident response.
- Integrate payment providers using hosted/tokenized flows; do not store card numbers or CVV.

### P2 — before enterprise scale
- Formal threat modeling per domain and external integration.
- DAST and API fuzzing in staging.
- Signed release artifacts, SBOM and verifiable build provenance.
- Security review for supplier onboarding, webhooks, exports, multi-branch analytics and AI agents.
- Incident exercises, access reviews and vulnerability remediation SLAs.

## 8. Non-goals and claims

Automated scanners cannot prove the absence of vulnerabilities. A passing pipeline does not mean the product is secure, production-ready or compliant. PCI DSS scope must be determined with the payment architecture; ISO 27001/SOC 2 require organizational controls and evidence beyond source code. Any future compliance statement needs a defined scope, assessor and evidence set.
