---
name: nodaltra-cloudflare-edge-security
description: Review or implement NODALTRA Cloudflare Workers, APIs, bindings, secrets, tunnels, Access policies, observability, or edge-to-database connections. Use whenever Cloudflare infrastructure or remote administrative access is involved.
---

# NODALTRA Cloudflare Edge Security

## Operating rule

Use current Cloudflare documentation and the repository's installed Wrangler schema for API fields, compatibility dates, limits and runtime behavior. Do not rely on remembered configuration syntax.

## Worker review

- Verify compatibility_date, compatibility flags, entrypoint and bindings against the actual configuration.
- Generate binding types with Wrangler; do not maintain a handwritten Env type that drifts.
- Keep API keys and credentials in Worker secrets, never vars, source code, committed .dev.vars or build output.
- Use Web Crypto for security-sensitive randomness and constant-time comparison where appropriate.
- Keep request-scoped identity, tenant, authorization and database state local to each invocation; never use mutable module-global request state.
- Bound request bodies and validate content type, schema, size and state transitions.
- Stream large/unbounded bodies; buffer only known, bounded payloads.
- Await background work or attach it to ctx.waitUntil; never leave floating promises.
- Use structured JSON logs and traces, with passwords, cookies, tokens, personal data and payment details redacted.
- Use service bindings for Worker-to-Worker calls where appropriate.
- Do not assume Workers or D1 should replace the planned central PostgreSQL source of truth. Evaluate Hyperdrive and regional placement only after provider and region are known.

## Remote administration and Zero Trust

- Cloudflare Tunnel is connectivity, not authorization.
- Use a default-deny Cloudflare Access application/policy for private admin surfaces, but retain application authentication, tenant membership and permission enforcement.
- Verify that the origin cannot be reached directly around Access.
- Test authorized, unauthorized, expired-session, revoked-user and service-token cases.
- Keep service tokens narrowly scoped and separate machine identities from human memberships.
- Do not expose Koffein Control publicly until its HTTP auth, RBAC, CSRF, rate limiting, audit actor and tenant-isolation tests are integrated.
- Stage Access policy changes to a small pilot and define rollback before changing production traffic.

## Validation

1. Inspect existing Worker config and deployed routes before editing.
2. Validate bindings and generated types.
3. Run unit/runtime tests for the affected request path.
4. Verify logs redact secrets and tenant data.
5. Test both successful and denied Access/application authorization.
6. Document remaining platform, account and deployment assumptions.
