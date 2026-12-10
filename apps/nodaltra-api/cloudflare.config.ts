import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

const hyperdriveId = process.env.CLOUDFLARE_HYPERDRIVE_ID;

export default defineConfig({
  accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
  worker: defineWorker({
    name: "nodaltra-api",
    entrypoint: "./src/index.mjs",
    compatibilityDate: "2026-12-10",
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*", "/healthz", "/readyz"]
    },
    observability: {
      enabled: true,
      headSamplingRate: 0.1,
      redactQueryString: true,
      logs: {
        enabled: true,
        invocationLogs: true,
        persist: true
      },
      traces: {
        enabled: true,
        headSamplingRate: 0.05,
        persist: true
      }
    },
    env: {
      ASSETS: bindings.assets(),
      ...(hyperdriveId ? { HYPERDRIVE: bindings.hyperdrive({ id: hyperdriveId }) } : {}),
      SUPABASE_URL: bindings.text("https://upjnqzfwujoebzwekpiw.supabase.co"),
      APP_ORIGIN: bindings.text("https://nodaltra-api.koffein.workers.dev"),
      SUPABASE_PUBLISHABLE_KEY: bindings.secret(),
      ...(process.env.BOOTSTRAP_SECRET ? { BOOTSTRAP_SECRET: bindings.secret() } : {}),
      AUTH_LOGIN_LIMITER: bindings.rateLimit({
        namespace: "1206101001",
        simple: { limit: 10, period: 60 }
      }),
      MUTATION_LIMITER: bindings.rateLimit({
        namespace: "1206101002",
        simple: { limit: 60, period: 60 }
      })
    },
    triggers: [triggers.scheduled({ schedule: "* * * * *" })]
  })
});
