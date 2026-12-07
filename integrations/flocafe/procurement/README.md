# Procurement domain (Koffein extension)

This module is first-party Koffein code. It is separate from the FloCafe upstream submodule and has no external network or database dependency.

## Supported domain behaviour

- Supplier identity and active state.
- Purchase-order line snapshots and currency consistency.
- Draft → approved → ordered → partially received → received/cancelled.
- Partial receipt, over-receipt rejection and immutable receipt history.
- Quantity conversion to the FloCafe supply base unit at 0.001 precision.
- Cost calculations in integer minor units.
- Receipt replay detection with SHA-256 fingerprint and a deterministic stock-posting key.
- Stock posting outbox: pending → in-flight → posted, or needs-reconciliation on unknown network outcome.
- A timed-out remote stock write is never resent blindly. An operator must inspect FloCafe's supply movements and explicitly mark found or confirmed absent before retry.

## Integration boundary

The module currently implements and tests the procurement domain and the outbox state machine. It does not yet contain the persistent store, UI, authenticated FloCafe HTTP transport, vendor invoice validation or fiscal accounting. Those are separate integration gates. Never claim a remote stock movement occurred until FloCafe confirms it.

Amounts use integer minor units; quantities use thousandths of the declared purchase/base unit. Every current fixture is synthetic and must be labelled SIMULATION.
