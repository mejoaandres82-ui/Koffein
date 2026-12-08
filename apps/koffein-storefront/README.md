# Koffein standalone storefront (pilot)

This app extracts the existing V15 customer experience from the WordPress plugin into a static site that runs without WordPress, PHP, WooCommerce, or paid hosting.

## Current behaviour

- Reuses the existing V15 interface, 62 menu records, 62 conceptual menu models/posters, 29 serviceware prototypes, Coffee Lab, recommendations, and favorites.
- Reads the canonical built asset bundle from `wordpress-plugin/koffein-coffee-experience/assets/`.
- Uses a static-menu adapter. It deliberately makes no WooCommerce Store API or cart calls.
- Marks the experience as a pilot: transcribed prices and availability must be confirmed by Koffein.
- Does not claim that an order, payment, inventory movement, or POS transaction has occurred.
- Does not expose FloCafe or any secret/API credential to the browser.

The action for products without a verified live commerce mapping remains “Consultar en barra · pedido web por validar”. Online ordering is not enabled in this phase.

## Local build and tests

From the repository root:

```bash
npm --prefix apps/koffein-storefront run verify
```

The build writes the complete static site to `apps/koffein-storefront/dist`.

## Cloudflare Workers Static Assets

The correct deployment target for this new static site is **Cloudflare Workers Static Assets**. The dashboard's simple uploader is not the deployment path for this multi-module app. The repository includes a `wrangler.jsonc` config and pinned Wrangler CLI version 4.171.1.

The connected Cloudflare account already has the `koffein` Workers.dev subdomain enabled. The Worker name is `koffein-digital-menu`, so its intended public URL is:

`https://koffein-digital-menu.koffein.workers.dev`

### First deployment (one-time setup)

1. Open PowerShell in the cloned Koffein repository.
2. Sign in to Cloudflare through Wrangler (a browser window opens):

```powershell
npx --yes wrangler@4.171.1 login
```

3. Validate the build, tests and Wrangler configuration:

```powershell
npm --prefix apps/koffein-storefront run verify
npm --prefix apps/koffein-storefront run deploy:dry-run
```

4. Publish the site:

```powershell
npm --prefix apps/koffein-storefront run deploy
```

Wrangler reads `apps/koffein-storefront/wrangler.jsonc`, rebuilds the static output and uploads the folder directly. Do not upload the ZIP from the Cloudflare dashboard for this route. No API token should be pasted into the repository or chat.

For later updates, pull the latest `main` and run the same deploy command. Wrangler will update the existing Worker named `koffein-digital-menu`.

### Why the dashboard ZIP upload failed

The previous ZIP had 210 static files, including multiple independent JS modules and 91 GLB model assets. Cloudflare's new static-site flow expects a build/deployment tool for projects like this. Wrangler packages static assets and deploys them without flattening or deleting their module structure. Cloudflare Free currently supports up to 20,000 files per Worker version and a 25 MiB limit per individual file.

### Existing Pages project

An empty Pages Direct Upload project named `koffein-digital-menu` was created earlier and has no deployment. It is not used by this Workers Static Assets deployment. It can remain idle; do not confuse its `pages.dev` URL with the Worker URL above.

## Why production uses Cloudflare, not Vercel Hobby

Vercel's Hobby plan is restricted to personal or non-commercial use by its Terms of Service. Koffein is a client/commercial pilot, so using Hobby for its production deployment would conflict with those terms. Vercel Pro is paid. Cloudflare Workers Static Assets is the zero-budget deployment target for this project.

## Future commerce and FloCafe integration

Before enabling online orders:
1. Approve the live menu, price, modifiers, stock policy, allergens and product photography with Koffein.
2. Choose the order channel: WhatsApp handoff, pickup-order service, or a separately contracted payment provider.
3. Implement server-side order validation and durable order storage; never put administrative keys in browser code.
4. Only then add Worker routes and a database binding if required.

Before connecting FloCafe:
1. Keep the local API bound to localhost and keep port 3001 closed to inbound internet traffic.
2. Use a Cloudflare Tunnel; no raw port forwarding.
3. A Quick Tunnel is for temporary development only: its URL changes and it has no uptime guarantee.
4. A stable named tunnel/public hostname requires a domain managed in the Cloudflare account. The current account has no zones, so production tunnel routing is not configured yet.
5. Test idempotency, retries, 409 conflicts, returns, and inventory reconciliation before enabling staff workflows.

## Asset truthfulness

The menu records remain owner-transcribed and not yet verified as current. The 62 menu GLBs and 29 serviceware GLBs are labelled conceptual/prototype assets, not exact product photographs or verified tableware. Keep those labels visible.
