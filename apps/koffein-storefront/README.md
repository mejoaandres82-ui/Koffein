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

The Pages project `koffein-digital-menu` has already been created in the connected Cloudflare account. Its public hostname is `https://koffein-digital-menu.pages.dev`. It is currently a **Direct Upload project** and has no deployment yet.

The first deployment artifact is produced by GitHub Actions (`koffein-cloudflare-pages-preview`) and contains the complete static output with `index.html` at its root. Upload the ZIP in the Cloudflare dashboard:

1. Open Workers & Pages and select `koffein-digital-menu`.
2. Select **Create a new deployment** and choose the production environment.
3. Upload the validated Pages ZIP, then select **Save and Deploy**.

For a local build, use:

- Root directory: `/` (repository root).
- Build command: `npm --prefix apps/koffein-storefront run build`.
- Build output directory: `apps/koffein-storefront/dist`.
- Build system: Node.js 22.

Cloudflare Pages Free allows up to 500 builds/month, 20,000 files/site and 25 MiB per file; direct dashboard drag-and-drop allows up to 1,000 files and 25 MiB per file. The current validated package has 210 files and the build checks each file against the 25 MiB limit.

The Cloudflare GitHub integration currently returns error `8000011` (missing/stale GitHub App installation link). This is separate from the Pages project and does not stop a manual Direct Upload. A Direct Upload project cannot later be changed to Git integration; to get automatic deployments, create a separate Git-integrated Pages project after installing and authorizing Cloudflare Workers & Pages on GitHub.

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
