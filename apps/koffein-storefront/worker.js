const NO_STORE_PATHS = new Set([
  "/",
  "/index.html",
  "/assets/koffein-experience.js",
  "/assets/koffein-experience.css",
  "/assets/kcx-favorites.js",
  "/assets/kcx-favorites.css",
  "/assets/kcx-design-pass.css",
  "/assets/kcx-menu-redesign.css",
  "/assets/kcx-menu-editorial.js",
  "/assets/kcx-motion.css",
  "/assets/kcx-motion.js"
]);

export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);

    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    headers.set("X-Frame-Options", "SAMEORIGIN");

    const pathname = new URL(request.url).pathname;
    if (NO_STORE_PATHS.has(pathname)) {
      headers.set("Cache-Control", "no-store");
    } else if (pathname.startsWith("/assets/")) {
      headers.set("Cache-Control", "public, max-age=3600");
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
};
