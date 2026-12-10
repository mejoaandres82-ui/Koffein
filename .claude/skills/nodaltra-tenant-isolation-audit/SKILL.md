---
name: nodaltra-tenant-isolation-audit
description: Audit NODALTRA multi-tenant authorization, SQL queries, API handlers, exports, background jobs, or data migrations for cross-tenant and cross-location access. Use whenever tenantId, locationId, branchId, membership, role, permission, or organization ownership changes.
---

# NODALTRA Tenant Isolation Audit

## Goal

Prove that an actor in one tenant or location cannot read, infer, mutate, export or replay data belonging to another tenant or unauthorized location.

## Review sequence

1. Identify the authenticated principal and the exact source of session identity.
2. Trace tenant and location context from session to handler, domain service, repository and SQL query.
3. Verify active user, active membership, active tenant and active location; verify the location belongs to the tenant.
4. Check object-level ownership for every resource ID, not only route-level role checks.
5. Inspect joins, foreign keys, unique constraints, indexes and transactions for tenant-scoped integrity.
6. Inspect list, search, aggregate, report, export, attachment, websocket, webhook and background-job paths. Indirect data leakage also counts.
7. Verify that client-supplied tenantId/locationId/branchId cannot override authenticated context.
8. Verify audit records attribute actions to the authenticated actor, not a request-body actor field.
9. Test both allowed and denied cases.

## Required negative tests

- User with no membership cannot access tenant resources.
- Revoked or suspended membership is denied immediately.
- Tenant A cannot read, update, delete, export or infer Tenant B resources by substituting IDs.
- Location A cannot access Location B data when the role is location-scoped.
- A tenant-scoped permission applies only inside that tenant.
- An inactive tenant or location is denied.
- Cross-tenant foreign-key combinations fail at the database boundary.
- Replayed idempotency keys cannot mutate another tenant's state.
- Background jobs and webhook handlers preserve the original tenant scope and cannot trust payload ownership claims.

## Red flags

- Queries filter only by resource ID without tenant scope.
- Authorization is implemented only in the UI.
- Tenant context comes from a header or query parameter without membership validation.
- A role name is trusted instead of resolving permissions from persisted bindings.
- A branch ID is used without proving its tenant/location relationship.
- An aggregate query omits tenant scope.
- An audit actor can be supplied by the client.
- A cache key omits tenant or location context.

## Evidence

For every finding, cite the handler, service, query and schema/constraint that demonstrate the issue. Do not mark a path safe because a nearby function appears to check permissions; follow the actual call graph.
