#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import validator from "gltf-validator";

const [inputArg, reportArg] = process.argv.slice(2);
if (!inputArg || inputArg === "--help") {
  console.log("Usage: npm run glb:validate -- <asset.glb|asset.gltf> [report.json]");
  process.exit(inputArg ? 0 : 2);
}
const input = path.resolve(inputArg);
const reportPath = path.resolve(reportArg || input + ".report.json");
const bytes = new Uint8Array(await fs.readFile(input));
const format = path.extname(input).toLowerCase() === ".glb" ? "glb" : "gltf";
const report = await validator.validateBytes(bytes, {
  uri: path.basename(input),
  format,
  maxIssues: 0,
  writeTimestamp: true
});
await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");
const issues = report.issues || {};
const errors = Number(issues.numErrors || 0);
const warnings = Number(issues.numWarnings || 0);
const infos = Number(issues.numInfos || 0);
console.log(JSON.stringify({input, report:reportPath, errors, warnings, infos}, null, 2));
if (errors > 0) {
  console.error("GLB rejected: Khronos validator reported errors.");
  process.exitCode = 1;
} else {
  console.log("GLB passed the Khronos structural validation gate.");
}
