#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const html = await readFile(resolve(root, "prototypes/koffein_neuro_motion_commerce_v13.html"), "utf8");
const viewer = await readFile(resolve(root, "assets/js/koffein-demo-product-viewer.v13.js"), "utf8");

assert.match(html, /function demoHeroPath\(productId\)/, "A single deterministic DEMO hero path helper must exist.");
assert.match(html, /__DEMO__editorial-hero\.png/, "Menu imagery must use generated DEMO editorial hero PNGs.");
assert.match(html, /data-demo-product-art="\$\{p\.id\}"/, "Every rendered menu card must be keyed to its product.");
assert.match(html, /src="\$\{demoHeroPath\(p\.id\)\}"/, "Every menu card must load its own product image.");
assert.match(html, /id="modalProductArt"/, "The detail modal must include the individual editorial render.");
assert.match(html, /modalArt\.src=demoHeroPath\(id\)/, "Opening a product must switch the modal to that product's image.");
assert.match(html, /id="product3dStage"/, "The interactive 3D stage must remain available.");
assert.match(html, /window\.KoffeinDemoViewer\.show\(id\)/, "Opening a product must continue loading the isolated DEMO GLB.");
assert.match(viewer, /__DEMO\.glb/, "The 3D viewer must load only DEMO-suffixed GLBs.");
assert.doesNotMatch(viewer, /koffein-product-models\.v13\.json/, "The demo viewer must not load the approved model manifest.");

console.log("PASS: all menu cards and product details are wired to their individual DEMO editorial renders while retaining isolated interactive GLB viewing.");
