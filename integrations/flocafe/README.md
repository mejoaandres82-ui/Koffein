# Koffein OS — FloCafe operations engine

This integration pins FloCafe as the operations engine while preserving the Koffein 0.3.4 customer experience.

## Upstream pin
- Submodule: `upstream/flocafe`
- Commit: `5efbb9e8ce332e896fed9fc355f938ed1e8aaf62`
- Version at pin: `3.16.0`
- License: MIT; preserve the upstream `LICENSE` and copyright.
- Runtime: Electron, Express, SQLite, Next.js/React; POS/API, KDS and server surfaces are local/LAN.

Clone with the pinned source:
```bash
git clone --recurse-submodules https://github.com/mejoaandres82-ui/Koffein.git
cd Koffein
git submodule status
```

Initialize later:
```bash
git submodule update --init --recursive
```

FloCafe requires Node.js >=22.12.0. Follow its upstream development setup:
```bash
cd upstream/flocafe
npm ci
npm --prefix frontend ci
npm run dev
```

Do not modify the submodule. Koffein first-party adapters/extensions live outside it.

## Generate a Koffein DEMO menu import

From repository root:
```bash
node integrations/flocafe/tools/build-menu-import.mjs
```

Default output is `.generated/flocafe-koffein-demo/` with categories.csv, products.csv and summary.json. Import only into a fresh FloCafe **Demo** database, using CSV import preview before confirm.

Current V15 source snapshot:
- 62 menu records.
- 46 single-price transcribed records enabled for DEMO only.
- 16 pending/conflicting/range records disabled at zero price pending review.
- All rows labelled DEMO/SIMULATION/UNCONFIRMED.
- No ingredients, allergens, costs, recipes or tax categories inferred.
- Live import explicitly prohibited by the summary.

These are historical transcription values, not the current verified Koffein menu. Never import this package into a live store or use it to take real orders/payments.

## Demo safety

FloCafe Demo mode uses a separate database and blocks external integration API/webhooks, cloud and real payment providers. Only its payment simulator is available. Its training credentials are public, so keep the demo on a trusted LAN and never insert real customer/staff details.

## Integration boundary

Koffein 0.3.4 and its WooCommerce adapter remain unchanged. This branch does not enable live order sync. Any future pilot must select one authoritative source for current price, stock and order state, then use scoped API keys, mappings, idempotency, stale-write checks, an outbox and operator reconciliation. Never bypass FloCafe's Demo-mode network guards.


## Koffein OS — local operations demo

The pinned FloCafe operations engine lives at `upstream/flocafe`. To open the first Koffein-specific Procurement Demo console without exposing a network service:

```bash
python -m http.server 8787 --directory integrations/flocafe/procurement-demo
```

Visit `http://localhost:8787`. This is a browser-local simulation only: it stores synthetic suppliers, purchase orders, receipts and outbox events in localStorage. It does not write to FloCafe or to the real café. See [Procurement extension README](integrations/flocafe/procurement/README.md) and [Koffein OS engineering specification](docs/KOFFEIN_OS_ENGINEERING_SPEC.md).


For raw supply-ledger reconciliation details and the current read-only boundary, see [FloCafe supply adapter decision](../../docs/KOFFEIN_OS_FLOCAFE_SUPPLY_ADAPTER.md).

## Channel-order bridge
The Koffein storefront bridge is a separate first-party module at `integrations/flocafe/channel-orders/`. It currently builds a dry-run request only; see [bridge engineering specification](../../docs/KOFFEIN_OS_CHANNEL_ORDER_BRIDGE.md). It must not be treated as a live connector.


## Channel-order read adapter
A read-only staging snapshot helper for FloCafe integrations is located in `channel-orders/channel-read-adapter.mjs`. It only performs GET reads and exposes no write methods. See [the read-adapter design](../../docs/KOFFEIN_OS_CHANNEL_READ_ADAPTER.md).
