# Koffein OS — engineering specification and open-source adoption decision

**Date:** 2026-12-07  
**Repository:** `mejoaandres82-ui/Koffein`  
**Working branch:** `feat/koffein-os-foundation-2026-12-07`  
**Mode:** DEMO-first; no Koffein café operational access.

## Decision

Koffein OS will not rebuild a complete POS from scratch. It preserves the current Koffein 0.3.4 premium customer experience and integrates a mature offline-first café operations engine. Koffein-specific gaps will be added as isolated, tested extensions.

Selected upstream: [FreeOpenSourcePOS/FloCafe](https://github.com/FreeOpenSourcePOS/FloCafe), MIT. Pinned submodule: `upstream/flocafe`, exact commit `5efbb9e8ce332e896fed9fc355f938ed1e8aaf62`, package version `3.16.0` at the audited snapshot. Upstream files remain unmodified. FloCafe CI and its full cross-platform matrix passed for that snapshot: [CI 47885850311](https://github.com/FreeOpenSourcePOS/FloCafe/actions/runs/47885850311), [matrix 47885850147](https://github.com/FreeOpenSourcePOS/FloCafe/actions/runs/47885850147). The tree contains 410 test files; that is a source-tree count, not a claim that one run executed all 410 tests.

## Open-source candidates and licensing

| Candidate | License | Observed scope | Decision |
|---|---|---|---|
| [FloCafe](https://github.com/FreeOpenSourcePOS/FloCafe) | MIT | Offline POS, orders, tables, bills, cash sessions, KDS, recipes, stock, expenses, CRM/loyalty, reports, audit, backup/restore, demo mode | Adopt as operations engine |
| [OrderRestro](https://github.com/Raktim94/orderrestro) | AGPL-3.0-only | Larger NestJS/Next.js restaurant platform; procurement, payroll/attendance, CRM, accounting, branches | Feature reference only; no source copied |
| [ElitaleRestro](https://github.com/elitale/restro) | AGPL-3.0-only | POS, KDS, orders, tables, recipe/inventory, staff, manager dashboard | Feature reference only; no source copied |
| [TastyIgniter](https://github.com/tastyigniter/TastyIgniter) | MIT | Ordering and reservations; not the required full POS/KDS/stock base | Not selected |
| [Adminium POS](https://github.com/Adminiumjs/point-of-sale) | AGPL-3.0-only | Café POS UI/demo data | Reference only |

MIT and AGPL are not interchangeable. Preserve FloCafe's MIT license and copyright. Do not copy AGPL implementation code into the commercial product without a separate licensing decision.

## Architecture

```text
KOFFEIN OS
├── Customer Experience (existing Koffein 0.3.4; unchanged)
│   ├── Premium menu, stories, Match, Coffee Lab
│   ├── 3D concepts/serviceware with approval gates
│   └── Existing WooCommerce adapter
├── Operations Engine (pinned FloCafe submodule)
│   ├── POS, catalogue, variants, modifiers, orders, tables
│   ├── Bills, split payments, cash sessions, refunds, receipts
│   ├── KDS, stations, server app, customer display
│   ├── Supplies, recipes, stock ledger, waste
│   ├── Expenses, reports, customers/loyalty
│   ├── Staff permissions, audit, backup/restore, demo mode
│   └── Local AI assistant (optional, off until configured)
├── Koffein Extensions (first-party code)
│   ├── Supplier/vendor directory and supplier items
│   ├── Purchase orders, partial receipts, returns and credits
│   ├── Purchase-cost history and reorder suggestions
│   ├── Outbox/reconciliation bridge to FloCafe stock movements
│   └── Management KPI/data-quality extensions
└── Integration boundary
    ├── Authenticated local FloCafe APIs
    ├── Explicit external ID mappings and scoped API credentials
    ├── Idempotency, retries and reconciliation
    └── No production writes from Demo mode
```

FloCafe is an Electron desktop application with a local SQLite database and local/LAN POS, KDS and server surfaces, not a hosted multi-tenant backend. The upstream documents describe the main POS/API on :3001, KDS on :3002 and server app on :3003. Do not expose them directly to the public internet. Do not claim multi-tenant or multi-branch SaaS functionality.

## Current Koffein assets to preserve

- Premium experience and WooCommerce adapter: `wordpress-plugin/koffein-coffee-experience/`.
- V15 transcription: `catalog/koffein-digital-menu.v15.json`, 62 rows, source provenance and unresolved conflicts preserved.
- 62 product GLBs/posters and 29 serviceware GLBs/renders remain concept/prototype assets, not verified products or physical serving ware.
- Asset approval registry remains fail-closed.
- Existing Match, Pairing, Coffee Lab, Favorites and consent-aware analytics remain customer-experience extensions.
- Existing 0.3.4 plugin, catalogue and generated assets are not modified by this integration.

## Functional coverage and build-vs-reuse

| Domain | Upstream coverage | Koffein OS work / acceptance |
|---|---|---|
| Customer menu/3D | Existing Koffein 0.3.4 | Preserve visual experience; gate unapproved assets |
| Catalogue/variants | FloCafe | Map stable SKUs; import demo-labelled V15 rows |
| POS | FloCafe | Verify modifiers, holds, discounts and sale paths |
| Tables/service | FloCafe | Verify floor, occupancy and open-order rules |
| Orders/bills/payments | FloCafe | Verify lifecycle, split tenders, refunds and simulator |
| Kitchen/KDS | FloCafe | Verify station routing, duplicate updates and reconnect |
| Supplies/recipes/stock | FloCafe | Verify conversions, recipe depletion/restore, waste and concurrent orders |
| Suppliers/procurement | Missing | Build supplier directory, purchase orders, receiving, returns, supplier document references and cost history |
| Finance | Partial upstream | Connect cash close, sales, expenses and validated ingredient costs; projections are not statutory accounting |
| CRM/loyalty | Partial upstream | Verify deduplication, consent, points accrual/redemption and opt-out |
| Staff/security | Partial upstream | Verify roles, permission boundaries, audit and local deployment |
| Payroll/attendance | Not accepted as complete | Do not invent Mexican payroll/ISR/IMSS/CFDI calculations; specialist/accountant validation required |
| Marketing | Partial | Add consent-aware segments/campaign drafts; no unsolicited messages |
| Intelligence | Upstream reports + extensions | Add data-quality, missing-cost and anomaly indicators |
| AI | Optional FloCafe assistant | Keep off by default; demo mock; AI cannot authorize payment/refund/staff/stock writes |
| Mexico | Country profile + community tax pack | Test es-MX, MXN and America/Mexico_City. Community pack is not tax certification |
| NODALTRA scale | Not native to FloCafe | Extract shared packages only after actual NODALTRA contracts exist |

## Procurement extension requirements

FloCafe has supplies and recipe-driven stock movements but no supplier purchase-order workflow in the inspected source. Build:

- Supplier: legal/display name, contact, lead time, payment terms, RFC reference (not validation), active state.
- Supplier item: mapped FloCafe supply ID, supplier SKU, purchase unit, pack size, minimum order, last quoted cost, currency, effective date and evidence.
- Purchase order: draft → approved → sent → partially received → received → closed/cancelled.
- Lines: ordered/received quantities, purchase unit, unit cost snapshot and variance.
- Goods receipts: partial receipt, rejection/damage, actor, timestamp and reference to PO line.
- Supplier document references: invoice/credit-note identifiers and provenance, not fiscal validation.
- Return/credit records: reverse stock/cost effects without deleting history.
- Reorder proposals: stock, recipe demand, supplier lead time and minimum order; never auto-submit.
- Audit and idempotency: every receipt is uniquely identified and cannot create duplicate stock.

**Inventory remains authoritative in FloCafe.** Procurement posts approved receipts to FloCafe's supplies movement API. Since the stores do not share a transaction, implement a transactional outbox. A timeout after submission is an unknown outcome: reconcile against FloCafe movements before retrying; never blindly resend a stock write.

## Demo and source-of-truth policy

### DEMO
- FloCafe Demo database is the only operational simulator.
- V15 is a reference transcription, not today's verified menu.
- Prepare its CSV only in a separate disposable local test store; FloCafe blocks import once Demo mode is active.
- Use Settings → Demo mode → Start → Copy of this store to seed the isolated Demo database from that disposable test store.
- 46 single-price transcribed rows may be enabled in the disposable preparation store and then copied into Demo with persistent DEMO/SIMULATION/UNCONFIRMED labels.
- 16 pending/conflict/range rows import disabled at zero price pending human review.
- Costs, recipes, stock, supplier and expense values are not inferred from product descriptions.
- Payment provider remains simulator. Never copy customer/staff PII, keys, real supplier data or real transactions.
- Existing WooCommerce is not called by the Demo import or Demo operations.
- FloCafe's Integration API deliberately denies Demo mode. Do not bypass it.

### SUPERVISED PILOT / LIVE (not enabled)
Before any real deployment, select one authority for product identity, current price, availability, order state and stock. Recommended target is POS authority; customer-facing web becomes a read-only presentation/ordering adapter unless a scoped integration is explicitly accepted. Two systems must never write the same price/stock domain independently. Require stable mappings, least privilege, idempotency, stale-write checks, outbox/retries and an operator reconciliation view.

## Mexico-specific constraints

FloCafe's country profile contains MX, locale es-MX, currency MXN, timezone America/Mexico_City and RFC label. The repository also contains `community-mexico.json`, version 0.0.1, marked community, with a general IVA 16% rule. Upstream docs say generic is the only bundled pack; this Mexico pack is not an official certified pack. It does not establish item-specific treatment, regional exceptions, CFDI/SAT/PAC, payroll ISR/IMSS or tax regime. In Demo it is illustrative only. In live use, the owner/accountant must validate each product's tax category, IVA treatment, invoice requirements and legal records.

## Security, privacy and reliability requirements

- Demo and live stores have separate databases; Demo cannot write to real payment, WhatsApp, webhook, cloud or live integration endpoints.
- POS/KDS/Server App stay on a trusted LAN; no public port exposure.
- Least privilege for staff and external integration keys; sensitive `payments:record` scope is never default.
- Secrets server-side only, encrypted through supported OS storage; never in source, fixtures or browser storage.
- Audit every monetary, refund, inventory, permission and procurement write.
- Use currency minor-unit precision/decimal arithmetic, never floating point for accounting.
- Store-local time for business-day/shift boundaries; UTC for cross-system event transport.
- Historical order price/tax/cost snapshots must not change when today's catalogue changes.
- Inventory writes must be idempotent; insufficient ingredients must not create partial movement.
- Backup/restore and interrupted migration recovery must be tested.
- Core POS/KDS must function offline; integrations fail safely.
- 3D stays optional, lazy-loaded and has 2D fallback.

## Continuous test gates

1. Static/contracts: JSON/CSV schema, SKU uniqueness, category mapping, DEMO labels, upstream SHA and MIT license.
2. Unit: procurement state machine, decimal arithmetic, unit conversion, partial receipts, reorder threshold, idempotency, business-day boundaries.
3. Integration: approved PO → partial receipt → stock outbox → FloCafe supply movement → replay same event → exactly one stock increase; timeout → reconciliation before retry.
4. POS/KDS E2E: menu → order → kitchen ticket → prep → ready → served → simulated payment → bill/receipt → shift close → reports.
5. Inventory E2E: recipe depletion, cancellation restore, waste, adjustment, missing ingredient and concurrent orders.
6. Finance/CRM E2E: expense, cash variance, refund, loyalty accrual/redemption and opt-out.
7. Failure/security: duplicate clicks, stale sync, network loss/recovery, expired session, unauthorized role, cross-store fixture, Demo egress block, corrupt backup/interrupted restore.
8. Release: Windows workstation, second-screen KDS, tablet/server app, responsive menu, accessibility and rollback.

A feature is complete only when its tests pass and its invariant is documented. A screen without passing state-transition tests is not accepted.


### Procurement extension — current implementation
- Supplier directory and supplier-item catalog with SKU, mapped supply, pack size, MOQ, base/purchase units, conversion factors, quoted cost, currency, quote effective date and quote reference.
- Reorder proposal algorithm uses base-unit stock, average daily consumption, minimum stock, supplier lead time and safety days; converts required base quantity upward into purchase units, then rounds to supplier pack size and MOQ.
- Proposals require human approval and explicitly set `autoSubmit: false`. They can prepare a local purchase-order draft; they do not send an order.
- Purchase orders reject quantities that are not a whole number of supplier packs or are below MOQ.
- Costs are integer minor units; quantities are thousandths. Historical quote and PO cost snapshots must not be changed by future quotes.


## Koffein storefront → FloCafe channel orders

The bridge uses FloCafe `POST /api/integrations/v1/channel-orders`, with API-key-bound source identity, required `Idempotency-Key`, POS-side price calculation and cashier review. The 62-item map begins UNMAPPED and must be explicitly owner-approved and verified against FloCafe's current `GET /mappings` before staging use. The pure payload builder has no network transport. It excludes payment, price, tax and stock data and rejects paid WooCommerce orders because this FloCafe route defaults to `pay_later`. See [channel bridge decision and runbook](KOFFEIN_OS_CHANNEL_ORDER_BRIDGE.md).


## Additional channel-order safety decisions

The payload builder accepts the actual FloCafe `GET /mappings` `{data:[...]}` response, and validates all mapping rows before matching. It enforces FloCafe's 100-character `gateway_order_id` ceiling. Delivery is blocked because the current upstream channel-order DTO does not include an address; a future delivery integration must add a separately reviewed address/dispatch contract. Staging mapping approval now includes a documented price-parity evidence reference. That is not real-time validation: a future server relay must compare live WooCommerce Store API and POS product/variant prices before every submission and block drift.


## Channel bridge read-only staging discovery

Koffein's channel order contracts are supported by a separate read-only FloCafe Integration API adapter. It can capture mappings, catalogue products/variants, add-on groups and optional tables over GET-only authenticated endpoints. It does not submit an order. A pure price parity comparator normalizes the WooCommerce Store API minor-unit price string and FloCafe POS decimal price to integer minor units and requires matching currency precision and an explicitly known equal tax display basis.

The future order relay must not depend on WooCommerce Store API for arbitrary order lookup: it is customer-facing and does not expose other customers' order records. A server-side signed webhook or authenticated WooCommerce REST API reader must be reviewed before orders can be relayed. See [channel read adapter](KOFFEIN_OS_CHANNEL_READ_ADAPTER.md).
