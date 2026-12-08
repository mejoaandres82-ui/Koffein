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

## Deployment settings and actual state (2026-12-08)

A Cloudflare Pages project named `koffein-digital-menu` has been created. Its URL is `https://koffein-digital-menu.pages.dev`, and its configured build fields are:

| Setting | Value |
|---|---|
| Project | `koffein-digital-menu` |
| Deployment mode | Direct Upload |
| Build root | `/` |
| Build command | `npm --prefix apps/koffein-storefront run build` |
| Build output | `apps/koffein-storefront/dist` |
| Node | 22 |

**Deployment status:** the project exists but its first deployment has not yet been uploaded. A validated ZIP is available from the successful GitHub Actions artifact `koffein-cloudflare-pages-preview` (run `48142100668`, artifact `16205931622`). It contains 210 files with `index.html` at the archive root, 62 menu GLBs and 29 serviceware GLBs. The build's file-size guard passed.

The Cloudflare GitHub source connection returned error `8000011`: Cloudflare reports that the account has no link to the repository owner's GitHub App installation or that the installation is stale. The API cannot complete Git authorization. The Direct Upload project avoids this blocker. Upload the artifact through Workers & Pages → `koffein-digital-menu` → Create a new deployment → Production → upload ZIP → Save and Deploy.

Cloudflare states that a Direct Upload project cannot later be switched to Git integration. To add automatic deployments later, install/authorize the Cloudflare Workers & Pages GitHub App and create a separate Git-integrated Pages project. Do not delete the current Direct Upload project; it is the ready-made first deployment target.

The connected Cloudflare account currently has no managed DNS zones, so a custom-domain binding is not available yet. The first site can use the Cloudflare-provided `pages.dev` hostname.

## Scope boundary of the first deployment

Included: the 62-product V15 menu, current styling, recommendations, Coffee Lab, favourites, conceptual 3D menu models, serviceware prototypes, and responsive front-end.

Not included: verified live prices/availability, WooCommerce cart/checkout, card payments, persistent order storage, a restaurant order dashboard, automatic ingredient inventory synchronization, or a production FloCafe API connection.

Products stay non-orderable unless the business approves an actual ordering channel and provides validated item prices, modifiers, availability, and contact/payment configuration.

## Cloudflare Tunnel gate

Quick Tunnels supply a temporary `trycloudflare.com` hostname with no account/domain requirement and are useful for an isolated connectivity test. They change hostnames, have no uptime guarantee, and are not production tunnels.

A stable Cloudflare Tunnel needs a domain zone managed by the Cloudflare account. The connected Cloudflare account currently has no zones; the WordPress.com subdomain is not a user-owned DNS zone and cannot be moved into Cloudflare DNS.

Do not expose FloCafe port 3001 directly to the internet. Run `cloudflared` on the machine hosting FloCafe and route through an authenticated tunnel only after the domain and security policy are in place.
