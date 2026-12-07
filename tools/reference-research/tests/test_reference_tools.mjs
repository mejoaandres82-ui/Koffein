import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("reference search help exits without network access", () => {
  const result = spawnSync(process.execPath, ["tools/reference-research/search-references.mjs", "--help"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /metadata/i);
});
