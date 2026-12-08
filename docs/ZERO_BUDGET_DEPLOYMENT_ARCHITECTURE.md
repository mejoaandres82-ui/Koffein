# Koffein zero-budget deployment architecture

**Decision:** publish the V15 customer experience as Cloudflare Workers Static Assets using Wrangler. Do not use the dashboard's simple uploader for this multi-module app.

## Why this change is necessary

The accessible site `koffeindotblog.wordpress.com` is on the WordPress.com free platform and cannot install the current PHP plugin. The V15 repo previously contained only a WordPress/WooCommerce adapter, not a standalone entrypoint.

The new `apps/koffein-storefront` build reuses the existing HTML/CSS/JS experience and asset library without WordPress, PHP, or WooCommerce.

The dashboard uploader rejected the archive with: "This uploader does not yet support projects that require a build process. Multiple JavaScript files were found. Please use wrangler deploy instead for full feature support." This is expected for the multi-file app and is not evidence of a malformed build. Cloudflare recommends Workers Static Assets and `wrangler deploy` for new static sites.

## Zero-budget topology

```text
Customer browser
   |
   v
Cloudflare Workers Static Assets
   |-- static HTML/CSS/JS modules
   |-- V15 catalog + concept posters
   |-- 62 menu GLBs + 29 serviceware GLBs
   |
   +-- Future order API: Worker routes + D1 (only after design and validation)
   |
   +-- Future staff integration: Cloudflare Tunnel
                       |
                       v
                FloCafe on Windows
                localhost:3001
```

## Actual Cloudflare account state (2026-12-08)

- The account's Workers.dev subdomain is enabled as `koffein`.
- No Worker scripts were present before this deployment work.
- No DNS zones are managed in this account.
- An empty Pages Direct Upload project `koffein-digital-menu` was created earlier, but it has no deployments and is not used by the Workers Static Assets deployment.

The Workers Static Assets script name is `koffein-digital-menu`. Its intended public hostname is `https://koffein-digital-menu.koffein.workers.dev`.

## Build and deploy

The config is `apps/koffein-storefront/wrangler.jsonc` and points at `./dist`. Wrangler CLI is pinned to 4.171.1 in the app's scripts.

From PowerShell at the repository root:

```powershell
npx --yes wrangler@4.171.1 login
npm --prefix apps/koffein-storefront run verify
npm --prefix apps/koffein-storefront run deploy:dry-run
npm --prefix apps/koffein-storefront run deploy
```

Authentication is an interactive Cloudflare browser login. Never put API credentials in source control or paste them into chat. Later updates use the same deploy script after pulling main.

## Static asset constraints

Cloudflare Workers Free currently allows up to 20,000 static files per Worker version and 25 MiB per individual asset. The build script and automated tests enforce both limits. The current storefront package has 210 files including 91 GLBs.

## Hosting decision and plan terms

- **Cloudflare Workers Static Assets Free:** primary pilot host. Static asset requests are free and unlimited; static assets have no additional storage charge.
- **Cloudflare Pages Free:** an empty Direct Upload project exists but is not the deployment target for this flow.
- **Vercel Hobby:** not used for a client/commercial deployment. Vercel's terms restrict Hobby to personal or non-commercial use; Vercel Pro is paid.
- **WordPress.com Free:** retained as a separate blog if desired; it is not the app host and cannot install the plugin.

## Scope boundary of the first deployment

Included: the 62-product V15 menu, styling, recommendations, Coffee Lab, favorites, conceptual 3D menu models, serviceware prototypes and responsive frontend.

Not included: verified live prices/availability, WooCommerce cart/checkout, card payments, persistent order storage, restaurant order dashboard, automatic ingredient inventory synchronization, or production FloCafe API connection.

Products stay non-orderable unless the business approves an actual ordering channel and provides validated prices, modifiers, availability and contact/payment configuration.

## Cloudflare Tunnel gate

Quick Tunnels supply a temporary `trycloudflare.com` hostname with no account/domain requirement and are useful for isolated connectivity tests. They change hostnames, have no uptime guarantee, and are not production tunnels.

A stable named Cloudflare Tunnel needs a domain zone managed by the account. The connected account currently has no zones; the WordPress.com subdomain is not an owned DNS zone and cannot be moved into Cloudflare DNS.

Do not expose FloCafe port 3001 directly to the internet. Run `cloudflared` on the machine hosting FloCafe and route through an authenticated tunnel only after the domain and security policy are in place.
