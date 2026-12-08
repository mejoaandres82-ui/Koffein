# Koffein zero-budget deployment architecture

**Decision:** publish the V15 customer experience as a static Cloudflare Pages application, not as a WordPress plugin runtime.

## Why this change is necessary

The accessible site `koffeindotblog.wordpress.com` reports the WordPress.com Simple platform with limited plugin-management support. Its current free plan does not permit the required plugin installation. The V15 repo currently contains a PHP/WordPress adapter, not a standalone website entrypoint.

The new `apps/koffein-storefront` build reuses the existing HTML/CSS/JS experience and the asset library without requiring WordPress or PHP.

## Zero-budget topology

```text
Customer browser
   |
   v
Cloudflare Pages (*.pages.dev)
   |-- static HTML/CSS/JS
   |-- V15 catalog + concept posters
   |-- 62 menu GLBs + 29 serviceware GLBs
   |
   +-- Future order API: Cloudflare Worker / Pages Function
   |
   +-- Future staff integration: Cloudflare Tunnel
                       |
                       v
                FloCafe on Windows
                localhost:3001
```

## Hosting decision and plan terms

- **Cloudflare Pages Free:** production pilot host. Static asset requests are free and unlimited; current documented plan limits include 500 builds/month, 20,000 files/site, and 25 MiB per file.
- **Cloudflare Workers Free:** future API option. Current documented quota includes 100,000 requests/day and 10 ms CPU per invocation. Database and request quotas must be checked before enabling order writes.
- **Vercel Hobby:** not used for a client/commercial deployment. Vercel's terms restrict Hobby use to personal or non-commercial use. Vercel Pro is paid.
- **WordPress.com Simple/free:** retained as a separate blog if desired; it is not the app host and cannot install the current plugin.

## Deployment settings

Cloudflare Pages, connected to GitHub repository `mejoaandres82-ui/Koffein`:

| Setting | Value |
|---|---|
| Production branch | `main` after acceptance |
| Root directory | `/` |
| Build command | `npm --prefix apps/koffein-storefront run build` |
| Build output | `apps/koffein-storefront/dist` |
| Node | 22 |

The first deployment uses the Cloudflare-provided `pages.dev` host. The current Cloudflare account has no managed DNS zones and no Pages projects, so no custom-domain binding or Pages deployment is currently active.

## Scope boundary of the first deployment

Included: the 62-product V15 menu, current styling, recommendations, Coffee Lab, favourites, conceptual 3D menu models, serviceware prototypes, and responsive front-end.

Not included: verified live prices/availability, WooCommerce cart/checkout, card payments, persistent order storage, a restaurant order dashboard, automatic ingredient inventory synchronization, or a production FloCafe API connection.

Products stay non-orderable unless the business approves an actual ordering channel and provides validated item prices, modifiers, availability, and contact/payment configuration.

## Cloudflare Tunnel gate

Quick Tunnels supply a temporary `trycloudflare.com` hostname with no account/domain requirement and are useful for an isolated connectivity test. They change hostnames, have no uptime guarantee, and are not production tunnels.

A stable Cloudflare Tunnel needs a domain zone managed by the Cloudflare account. The connected Cloudflare account currently has no zones; the WordPress.com subdomain is not a user-owned DNS zone and cannot be moved into Cloudflare DNS.

Do not expose FloCafe port 3001 directly to the internet. Run `cloudflared` on the machine hosting FloCafe and route through an authenticated tunnel only after the domain and security policy are in place.
