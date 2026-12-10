import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

const hyperdriveId = process.env.CLOUDFLARE_HYPERDRIVE_ID;

export default defineConfig({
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
    env: {
      ASSETS: bindings.assets(),
      ...(hyperdriveId ? { HYPERDRIVE: bindings.hyperdrive({ id: hyperdriveId }) } : {})
    },
    triggers: [triggers.scheduled({ schedule: "* * * * *" })]
  })
});
