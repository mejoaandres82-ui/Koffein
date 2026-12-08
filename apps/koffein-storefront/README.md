# Koffein standalone storefront (pilot)

This app extracts the existing V15 customer experience from the WordPress plugin into a static site that can run without WordPress, PHP, WooCommerce, or paid hosting.

## Current behaviour

- Reuses the existing V15 interface, 62 menu records, 62 conceptual menu models/posters, 29 serviceware prototypes, Coffee Lab, recommendations, and favorites.
- Reads the canonical built asset bundle from `wordpress-plugin/koffein-coffee-experience/assets/`.
- Uses a static-menu adapter. It deliberately makes no WooCommerce Store API or cart calls.
- Marks the experience as a pilot: transcribed prices and availability must be confirmed by Koffein.
- Does not claim that an order, payment, inventory movement, or POS transaction has occurred.
- Does not expose FloCafe or any secret/API credential to the browser.

The action for products without a verified live commerce mapping remains “Consultar en barra · pedido web por validar”. Online ordering is not enabled in this phase.

## Local build

From the repository root:

```bash
npm --prefix apps/koffein-storefront run verify
```

The static output is written to `apps/koffein-storefront/dist`.

## Cloudflare Pages

Create a Pages project from the public GitHub repository `mejoaandres82-ui/Koffein`.

Use:

- Production branch: `main` after the pilot PR is merged.
- Root directory: `/` (repository root).
- Build command: `npm --prefix apps/koffein-storefront run build`.
- Build output directory: `apps/koffein-storefront/dist`.
- Build system: Node.js 22.

Cloudflare will provide a `*.pages.dev` hostname; a separately owned custom domain is not required for the first preview. Static asset requests do not invoke a Worker. Cloudflare Pages Free lists up to 500 builds/month, 20,000 files/site and 25 MiB/file. The build script enforces the file-count and per-file limits.

Do not connect the WordPress.com free site to this app as its runtime or API. It remains a separate blog/content site.

## Why production uses Cloudflare, not Vercel Hobby

Vercel's Hobby plan is restricted to personal or non-commercial use by its Terms of Service. Koffein is a client/commercial pilot, so using Hobby for its production deployment would conflict with those terms. Vercel Pro is a paid plan. Cloudflare Pages is the zero-budget deployment target for this project.

## Future commerce and FloCafe integration

Before enabling online orders:
1. Approve the live menu, price, modifiers, stock policy, allergens and product photography with Koffein.
2. Choose the order channel: WhatsApp handoff, pickup-order service, or a separately contracted payment provider.
3. Implement server-side order validation and durable order storage; never put administrative keys in browser code.
4. Only then add Cloudflare Worker/Pages Functions routes and a database binding if required.

Before connecting FloCafe:
1. Keep the local API bound to localhost and keep port 3001 closed to inbound internet traffic.
2. Use a Cloudflare Tunnel; no raw port forwarding.
3. A Quick Tunnel is for temporary development only: its URL changes and it has no uptime guarantee.
4. A stable named tunnel/public hostname requires a domain managed in the Cloudflare account. The current account has no zones, so production tunnel routing is not configured yet.
5. Test idempotency, retries, 409 conflicts, returns, and inventory reconciliation before enabling staff workflows.

## Asset truthfulness

The menu records remain owner-transcribed and not yet verified as current. The 62 menu GLBs and 29 serviceware GLBs are labelled conceptual/prototype assets, not exact product photographs or verified tableware. Keep those labels visible.
