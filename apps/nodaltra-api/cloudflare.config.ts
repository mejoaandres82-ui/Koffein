import { bindings, defineConfig, defineWorker } from "cf/config";

const hyperdriveId = process.env.CLOUDFLARE_HYPERDRIVE_ID;

export default defineConfig({
  worker: defineWorker({
    name: "nodaltra-api",
    entrypoint: "./src/index.mjs",
    compatibilityDate: "2026-12-10",
    compatibilityFlags: ["nodejs_compat"],
    ...(hyperdriveId ? { env: { HYPERDRIVE: bindings.hyperdrive({ id: hyperdriveId }) } } : {}),
    triggers: { crons: ["* * * * *"] }
  })
});