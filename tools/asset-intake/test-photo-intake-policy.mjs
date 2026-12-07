import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
const root=process.cwd();
const policy=JSON.parse(fs.readFileSync(path.join(root,"assets/product-intake/intake-policy.v1.json"),"utf8"));
assert.equal(policy.photo_intake.enabled,false);
assert.equal(policy.photo_intake.accepts_uploads,false);
assert.equal(policy.photo_intake.scans_incoming,false);
const run=spawnSync(process.execPath,["tools/asset-intake/index-assets.mjs","--check"],{cwd:root,encoding:"utf8"});
assert.equal(run.status,0,run.stderr||run.stdout);
const result=JSON.parse(run.stdout);
assert.equal(result.status,"disabled");
assert.equal(result.scanned,false);
assert.equal(result.files_indexed,0);
assert.equal(result.generated_index,"not_modified");
const review=fs.readFileSync(path.join(root,"tools/asset-intake/review.html"),"utf8");
assert.match(review,/Photo intake is paused/);
assert.doesNotMatch(review,/Sube archivos a assets\/product-intake\/incoming/);
assert.doesNotMatch(review,/type=["']file["']/i);

const readme=fs.readFileSync(path.join(root,"README.md"),"utf8");
assert.match(readme,/Photo intake is intentionally disabled/i);
assert.doesNotMatch(readme,/Upload real product photographs/i);

const status=fs.readFileSync(path.join(root,"docs/ASSET_INTAKE_STATUS.md"),"utf8");
assert.match(status,/PAUSED BY PROJECT POLICY/);
assert.equal(status.includes("1. Upload images into"),false);

const pipeline=fs.readFileSync(path.join(root,"docs/PRODUCT_IMAGE_INTAKE_AND_3D_PIPELINE.md"),"utf8");
assert.ok(pipeline.toLowerCase().includes("photo intake pause — authoritative policy".toLowerCase()));
assert.ok(pipeline.includes("Deferred capture protocol (not active)"));
assert.equal(pipeline.includes("node tools/asset-intake/index-assets.mjs"),false);

console.log("PASS: photo intake is fail-closed, scan-free and upload instructions are disabled.");
