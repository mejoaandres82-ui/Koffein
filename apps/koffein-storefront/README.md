# Koffein standalone storefront

This is the deployable, standalone customer-facing Koffein menu. It runs without WordPress, PHP, WooCommerce, or a paid hosting plan.

## Current behaviour

- Includes the V15 interface, 62 menu records, product-specific editorial descriptions, 55 unique reference photographs across the menu; 54 visible catalogue cards each use a unique photo, recommendations, and favorites.
- Production excludes all GLB models, every concept poster except the single original hero visual, Photo Geometry/serviceware renders and the isolated 32-card Coffee Lab library.
- Builds from the maintained source files in `apps/koffein-storefront/source-assets/`; it no longer reads assets from the removed WordPress plugin tree.
- Uses a static-menu adapter. It deliberately makes no WooCommerce Store API or cart calls.
- Menu prices and availability are transcribed records and must be confirmed by Koffein before being represented as current/live.
- Does not claim that an order, payment, inventory movement, or POS transaction has occurred.
- Adds a staff-only entry point to FloCafe at `http://flo.local:3001/dashboard`; it works only from the restaurant LAN while FloCafe is running and still requires FloCafe staff login.
- Does not expose FloCafe API keys or other credentials to the browser.

Products without a live commerce mapping use the concise “Consulta en barra” action. Online ordering is not enabled. The existing hero composition is preserved with its single original static visual; all product cards use their own sourced reference photo.

## Local build and tests

From the repository root:

```bash
npm --prefix apps/koffein-storefront run verify
```

The build writes the complete static site to `apps/koffein-storefront/dist`.

## Cloudflare Workers Static Assets

The deployment target is **Cloudflare Workers Static Assets**. The dashboard's simple uploader is not the deployment path for this multi-module app. The repository includes `wrangler.jsonc` and pins Wrangler CLI version 4.171.1.

The connected Cloudflare account has the `koffein` Workers.dev subdomain enabled. The Worker name is `koffein-digital-menu`, so its intended public URL is:

`https://koffein-digital-menu.koffein.workers.dev`

### First deployment

1. Open PowerShell in the cloned Koffein repository.
2. Sign in to Cloudflare through Wrangler (a browser window opens):

```powershell
npx --yes wrangler@4.171.1 login
```

3. Validate the build, tests, and Wrangler configuration:

```powershell
npm --prefix apps/koffein-storefront run verify
npm --prefix apps/koffein-storefront run deploy:dry-run
```

4. Publish:

```powershell
npm --prefix apps/koffein-storefront run deploy
```

Wrangler reads `apps/koffein-storefront/wrangler.jsonc`, rebuilds the static output, and uploads the configured asset directory. Do not upload the ZIP through the Cloudflare dashboard for this route. Do not paste an API token into the repository or chat.

For later updates, pull the latest `main` and run the deploy command again. Wrangler updates the Worker named `koffein-digital-menu`.

### Existing Pages project

An empty Pages Direct Upload project named `koffein-digital-menu` was created earlier and has no deployment. It is not used by this Workers Static Assets deployment. Do not confuse its `pages.dev` URL with the intended Worker URL above.

## Why production uses Cloudflare, not Vercel Hobby

Vercel's Hobby plan is restricted to personal or non-commercial use by its Terms of Service. Koffein is a commercial client project, so Hobby is not the appropriate production target. Cloudflare Workers Static Assets is the selected zero-budget hosting route.

## Future commerce and FloCafe integration

Before enabling online orders:
1. Confirm current menu prices, modifiers, stock policy, allergens, and product photography with Koffein.
2. Choose the order channel: WhatsApp handoff, pickup-order service, or a separately contracted payment provider.
3. Implement server-side order validation and durable order storage; never put administrative keys in browser code.
4. Only then add Worker routes and a database binding if required.

Before connecting FloCafe beyond the local network:
1. Keep the local API bound to the restaurant host and keep port 3001 closed to inbound internet traffic.
2. Use a Cloudflare Tunnel; do not expose a raw port.
3. A Quick Tunnel is for temporary development only: its URL changes and it has no uptime guarantee.
4. A stable named tunnel/public hostname requires a domain managed in the Cloudflare account. The account currently has no zones, so production tunnel routing is not configured.
5. Test idempotency, retries, conflict handling, returns, and inventory reconciliation before enabling staff workflows.

## Asset truthfulness

The menu records remain owner-transcribed and have not been confirmed as current. Product photography is editorial reference imagery from external sources and is not represented as Koffein-owned photography. The unidentified third smoothie is withheld from the catalogue until its actual name and photo are confirmed. Add-on products and coffee pack sizes are integrated into product details.
