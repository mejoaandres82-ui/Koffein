# NODALTRA Managed Supply — operating model

## Purpose

NODALTRA sells a completed sourcing and supply-coordination service to agricultural and livestock buyers, processors, packers, wholesalers, distributors and other B2B operators. The buyer purchases an outcome: a qualified shortlist, confirmed availability, comparable quotes, evidence-backed risks and coordinated follow-through.

This is not a public marketplace launch promise and it is not an AI-tool sale. The Agro application is the internal operating system used to deliver the service. Human operators retain responsibility for supplier trust, commercial judgement, exceptions and buyer approval.

## Commercial boundaries

- The buyer contracts with and pays the selected producer/supplier directly.
- The buyer contracts with and pays any independent carrier directly.
- NODALTRA does not purchase or take title to inventory, hold customer funds, lend, pre-finance suppliers, or operate a fleet.
- A declaration, certificate image, URL or model output is not proof of supplier identity, capacity, quality or regulatory compliance.
- A human reviewer must inspect supporting evidence. Quality or regulatory approval remains with the authorized inspector or competent authority.
- No commitment is made until the buyer approves supplier, specification, price, quantity and terms in writing.

## Standard service pathway

1. **Buyer intake:** capture buyer authority, product/specification, grade, presentation, tolerances, volume, unit, destination, delivery window, packing and acceptance criteria.
2. **Requirements and risk:** establish which sanitary, quality, traceability and transport requirements apply; record the authoritative source and unknowns.
3. **Supplier discovery:** assemble direct producer/supplier candidates and alternatives. Record source of lead and declared capabilities.
4. **Supplier review:** assess identity, references, site/capacity evidence, available documentation and risk flags. Do not label a supplier verified from a self-declaration alone.
5. **Availability confirmation:** confirm the specific lot or production capacity, amount, unit, ready date, validity window and evidence freshness.
6. **RFQ:** send the same specification and response deadline to eligible suppliers.
7. **Quote normalization:** compare product, compatible unit, quantity, MOQ, price, currency, packaging, quote validity, payment terms, delivery basis and separately quoted logistics. Never silently convert sacks, boxes or bales into weight.
8. **Quality/document review:** separate received, reviewed and verified evidence. Confirm samples or inspection through the buyer/authorized inspector where required.
9. **Logistics options:** obtain independent carrier quotes; compare route, capacity, temperature/cold-chain and insurance requirements when relevant. NODALTRA coordinates but is not the carrier.
10. **Buyer recommendation:** deliver comparable alternatives, supporting evidence, risks, missing facts and assumptions. No recommendation is made on price alone.
11. **Buyer approval and direct purchase:** record the buyer's written selection and ensure buyer and supplier confirm the purchase directly.
12. **Delivery and closeout:** track milestones, quantity/quality received, discrepancies, claims and resolution; score supplier performance from observed outcomes.

The seeded workflow nodaltra.managed_supply.sourcing creates 17 required tasks in the existing Agro case/event ledger. It does not create fictitious supplier verification or mark the sourcing work complete automatically.

### RFQ outreach tracking
Each private supplier contact record is linked to the confirmed sourcing specification version and its SHA-256 snapshot. It records supplier/contact, channel, response deadline and idempotency key. The append-only event stream records draft creation, operator-confirmed send, response, decline, no response after deadline, or cancellation. The system does not send email or WhatsApp itself; the operator sends through the stated channel and then confirms the action. Contact details remain tenant/location scoped and are not copied into event details.

### What the current Managed Supply implementation actually enforces

- Each Managed Supply case owns its specification and private supplier quote set. Quote creation is versioned, idempotent and tenant/location-scoped; the API returns no quote records outside the selected case scope.
- Supplier identity verification and current availability are distinct states. A supplier starts as declared/unverified. A human operator records identity evidence (HTTPS reference + SHA-256), review notes and reviewer; a URL/hash is traceability evidence, not independent proof that the document is authentic.
- Availability is recorded separately as `unconfirmed`, `confirmed` or `unavailable`. A positive confirmation requires sufficient volume for the quote, the checking actor and timestamp, notes, and HTTPS evidence with a 64-character SHA-256. The database rejects future timestamps and incomplete evidence.
- Buyer selection is blocked unless supplier identity is `verified`, the quoted quantity has a positive availability confirmation from the preceding 24 hours, the quote validity date has not expired, and the buyer's written approval has an HTTPS reference and actor. The 24-hour check is a freshness gate at the moment of selection, not a guarantee that inventory remains available afterwards.
- Marking a supplier unavailable cannot retain the prior positive availability quantity or evidence. Legacy selections made before the new availability gate are moved back to shortlist and a reason is preserved in the append-only event ledger.
- The workflow does not independently validate supplier legal identity, inspect physical inventory, certify quality, authenticate source documents or bind the buyer/supplier contract. Those remain human/commercial or competent-authority checks.

The complete implementation is covered by PostgreSQL 16 integration tests for RLS, immutable quote events, stale availability, missing evidence, future timestamps and buyer-approval checks. Migration 039 adds the supplier-availability gate.

## Mapping to the current Agro architecture

| Service work | Existing NODALTRA component | Current boundary |
|---|---|---|
| Buyer/producer scope | Identity, tenant/location authorization, roles | Access is scoped to tenant and location; operator access must be separately authorized. |
| Producer/unit/lot information | Production units, cycles, lots | Records and quantities are tenant-owned; supplier must onboard and authorize sharing. |
| Supplier offers and buyer requirements | Demand, offer, public supply/demand, matching | Only published, quality-verified listings are public/matchable. No external supplier lead CRM yet. |
| Supplier quality | Quality checks, evidence references, lot quarantine/expiry guards | Evidence URI and metadata are stored; file bytes and independent authenticity verification are not provided in this release. |
| Buyer sourcing assignment | Commercial case + generated Managed Supply tasks | Provides queue, required stages, task status and event history. |
| Quotes and comparison | Private per-case supplier quote ledger, sourcing specification comparison, quote evidence and case events | Structured multi-supplier quotes and version-pinned RFQ outreach tracking are implemented for Managed Supply cases. The ledger captures supplier, product/category/code, quality, variety, volume/unit, price/currency, packaging, MOQ, freight/other charges, lead time, delivery window/destination, quote validity, notes and evidence references. The deterministic comparison blocks product/unit/currency/grade/variety/packaging/window/destination incompatibilities and flags partial volume or missing evidence. Quotes remain private to the authorized buyer case and tenant/location. |
| Purchase commitment | Buyer/supplier direct purchase; existing B2B order workflow when both parties transact within NODALTRA | No payment collection, escrow, settlement or financing. |
| Freight and delivery | Order state and case follow-up | No carrier marketplace, dispatch optimization, freight contract or proof-of-delivery integration. Use independent carriers and manual confirmation. |
| Audit and controls | Idempotency, append-only intelligence run, case events, RLS | Staging ledger must be reconciled before deployment; external vendor/certificate verification remains human. |

## Pilot unit and acceptance criteria

Start with one paying buyer, one product category and one precise purchase request in Querétaro. Do not onboard the whole market or promise national coverage before proving this flow.

A sourcing job is complete only when:
- the buyer's written specification and authority are recorded;
- each recommended supplier has an evidence-backed capability/availability review or is explicitly marked unverified;
- at least two comparable qualified alternatives are presented when the market actually provides them (otherwise the shortage is disclosed);
- units, currency, volume, validity and delivery conditions are comparable or clearly flagged;
- logistics are priced separately by identified independent carriers;
- the buyer's approval and direct purchase confirmation are recorded;
- delivery, discrepancies and closeout are documented.

Measure time-to-shortlist, verified alternatives per request, quote comparability, buyer acceptance, fill rate, on-time delivery, claims, repeat purchase and gross service margin. Do not invent SLA, savings or fulfilment guarantees before baselining the first completed jobs.

## Pricing and service control

Use a written project/sourcing fee for the pilot, or a recurring retainer only after recurring work is proven. Do not invent a standard price before measuring operator time, supplier coverage, exception load and buyer value. Keep buyer and seller compensation transparent; avoid double-sided commissions at launch.

Escalate to a human and stop the relevant commitment when: product/grade is ambiguous; units are not comparable; availability is stale or unsupported; supplier identity or evidence conflicts; quality/health status is uncertain; a lot is expired/quarantined/recalled; price/terms change; freight capacity is unconfirmed; or buyer approval is missing.

## Deployment gate

This operating workflow is seeded in migrations 034–039 and is usable only after the complete migration ledger and dedicated least-privilege runtime DB role are validated in the target environment. The current Supabase staging ledger discrepancy (022–032 schema objects versus recorded versions 001–021) is a hard stop. The current repository migration series contains 039 migrations. Do not apply 033–039 or deploy the Worker until the ledger and checksums are reconciled.


## Cloudflare Hyperdrive and database runtime identity

The Worker binding must point to a **dedicated Hyperdrive configuration** for the staging project, not the existing shared `nodaltra-postgres` configuration. The deployment preflight now queries the Cloudflare API and verifies all of the following without printing credentials:

- PostgreSQL direct endpoint `db.xsiwxnjrfnnlujgfctsn.supabase.co:5432`, database `postgres`;
- query caching disabled (the application performs authorization, stock, quality and availability reads immediately after mutations);
- origin username exactly `nodaltra_agro_runtime`;
- the Hyperdrive ID is the same one declared for the Worker.

The database login role `nodaltra_agro_runtime` must be `LOGIN INHERIT NOSUPERUSER NOBYPASSRLS`, must inherit the privileges of the non-login grant role `nodaltra_app`, and must not own NODALTRA tables. The Worker `/readyz` checks that actual connected identity. Never connect this Worker as `postgres` or `service_role`.

Hyperdrive pools in transaction mode. The API creates a new `pg.Client` per request and establishes a transaction before setting `app.user_id`, `app.tenant_id` and `app.location_id` with transaction-local `set_config(..., true)`; do not move these settings outside the transaction. Cloudflare documents that transaction mode returns a connection to the pool after each transaction and resets session state. It also documents that cached reads are not invalidated by writes; therefore the current operational binding is required to have caching disabled for correct read-after-write, authorization and stock behavior.

An analytics-only, eventually consistent read path may use a separate cached Hyperdrive later. It must never serve authentication, permission, stock, reservation, quality or immediate post-write reads.


## RFQ-to-quote closure (migration 041)

When an operator registers a supplier quote against an RFQ marked as sent, the quote stores the originating RFQ UUID. PostgreSQL validates tenant, case, supplier name and sourcing-specification version; only one quote may be linked to an RFQ. In the same transaction, the RFQ changes from `sent` to `responded` and receives an append-only `outreach_responded` event containing the quote ID. A failed validation rolls back both records. Replaying the same idempotency key returns the original quote. NODALTRA still does not send email or WhatsApp automatically.
