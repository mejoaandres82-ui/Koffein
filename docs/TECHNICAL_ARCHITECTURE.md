# Koffein — technical architecture of the reference prototype

## Purpose and boundary

This repository preserves a premium café/restaurant experience prototype for possible future reuse in NODALTRA Restaurant OS. It is not intended to be sold as a WordPress plugin. WordPress/WooCommerce is only the host and commerce adapter used by one prototype iteration.

The current code is not yet fully decoupled from that adapter. Do not claim that its engines are already portable packages. The future extraction should happen against the actual NODALTRA architecture when that platform exists.

## Current prototype layers
1. Presentation: semantic HTML, responsive CSS, visual tokens and accessible interaction patterns.
2. Interaction: JavaScript for catalogue browsing, filters, search, product details, Match, Pairing, Coffee Lab and local favorites.
3. Motion: progressive enhancement; reduced-motion and static fallbacks should remain.
4. 3D: generated GLB concept assets and Cycles renders, with manifests and approval states.
5. Experimental commerce adapter: WordPress/WooCommerce Store API for product lookup, live prices, availability, cart and checkout in this prototype only.
6. Catalogue/content: structured product transcription, educational content and asset manifests with validation caveats.

## Future NODALTRA integration

When NODALTRA has stable domain contracts, port reusable capabilities behind its own ports/adapters. Expected boundaries include tenant/branch context, catalogue, variants, offers, availability, cart/order, recommendation policies, content, asset registry and experience events.

WooCommerce identifiers and WordPress lifecycle code must remain in the legacy adapter. They must not become NODALTRA domain identifiers or infrastructure assumptions. The exact interfaces must be designed against the real NODALTRA codebase, not prebuilt speculatively here.

## Budget-zero operating rule

Keep GitHub as the source of truth. Prefer existing free CI and reproducible scripts. Do not require paid hosting, managed databases, analytics, APIs or payment services to preserve this work. Do not build a second backend, SaaS or tenant system in this repository.

## Motion and 3D
- Keep static fallbacks for WebGL scenes.
- Lazy-load 3D only when requested or visible.
- Avoid one WebGL renderer per product card.
- Respect `prefers-reduced-motion`.
- Generated concepts remain unpublished until provenance, license, checksum and human approval are recorded.
- Procedural renders do not prove physical dimensions, ergonomics, recipe fidelity or exact product resemblance.

## Security and data integrity
- Never expose authenticated WooCommerce REST API keys in browser code.
- The experimental client flow uses Store API session tokens only.
- Never store payment data, passwords or administrative secrets in localStorage.
- Keep DEMO/SIMULATION/UNCONFIRMED data visibly labelled.
- Do not imply that a payment, order, inventory or kitchen integration exists without a real verified connection.

## Performance and accessibility

Preserve lazy loading, responsive asset sizes, dynamic 3D loading, GPU resource cleanup, semantic navigation, keyboard control, visible focus, Escape-close dialogs, meaningful alt text, strong contrast and reduced-motion fallbacks.
