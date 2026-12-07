import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../prototypes/koffein_neuro_motion_commerce_v13.html", import.meta.url), "utf8");
const viewer = await readFile(new URL("../assets/js/koffein-demo-product-viewer.v13.js", import.meta.url), "utf8");
const approvedViewer = await readFile(new URL("../assets/js/koffein-product-3d-viewer.v13.js", import.meta.url), "utf8");

assert.match(html, /koffein-demo-product-viewer\.v13\.js/);
assert.match(html, /KoffeinDemoViewer\.show\(id\)/);
assert.match(html, /koffein:demo-viewer-ready/);
assert.match(viewer, /\.\.\/products\//);
assert.match(viewer, /toDemoId/);
assert.match(viewer, /__DEMO\.glb/);
assert.match(viewer, /new URL\(/);
assert.match(viewer, /three\/addons\/loaders\/GLTFLoader\.js/);
assert.match(viewer, /three\/addons\/controls\/OrbitControls\.js/);
assert.match(viewer, /KoffeinDemoViewer/);
assert.match(viewer, /simulation_only: true/);
assert.match(viewer, /MODELO DEMO/);
assert.match(viewer, /prefers-reduced-motion/);
assert.doesNotMatch(viewer, /koffein-product-models\.v13\.json|KoffeinProductViewer/);
assert.match(approvedViewer, /koffein-product-models\.v13\.json/);

console.log("PASS: demo viewer loads only DEMO GLBs and remains isolated from the approved public-model viewer.");
