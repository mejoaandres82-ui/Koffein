import test from "node:test";
import assert from "node:assert/strict";
import { readAgroLivestockIntelligence } from "../src/agro-livestock-intelligence.mjs";

test("returns SIAP production, annual livestock values and INEGI price signals", async () => {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      return calls.length === 1
        ? { rows: [
            { geography_code: "MX-QRO", period_end: "2025-12-31", product_code: "livestock_total", production_stage: "total_value", production_value_mxn: "35446965000" },
            { geography_code: "MX", period_end: "2025-12-31", product_code: "livestock_total", production_stage: "total_value", production_value_mxn: "848921917000" },
            { geography_code: "MX", period_end: "2025-12-31", product_code: "pork_carcass", volume: "187500", volume_unit: "toneladas", annual_change_pct: "10.41" }
          ] }
        : { rows: [
            { geography_code: "MX", period_end: "2026-11-30", indicator_code: "inpc.pecuarios", value: "-1.97", variation_basis: "annual_pct" }
          ] };
    }
  };
  const result = await readAgroLivestockIntelligence(client, { stateCode: "MX-QRO" });
  assert.equal(result.ok, true);
  assert.equal(result.summary.stateLivestockProductionValueMxn, "35446965000");
  assert.equal(result.summary.nationalLivestockProductionValueMxn, "848921917000");
  assert.equal(result.production.length, 3);
  assert.equal(result.priceIndicators[0].indicator_code, "inpc.pecuarios");
  assert.deepEqual(calls.map(call => call.params), [["MX-QRO"], ["MX-QRO"]]);
  assert.match(calls[0].sql, /nodaltra_agro_ref_livestock_production/);
  assert.match(calls[1].sql, /nodaltra_agro_ref_indicators/);
});

test("rejects malformed state codes before querying", async () => {
  await assert.rejects(
    () => readAgroLivestockIntelligence({ query: async () => ({ rows: [] }) }, { stateCode: "Querétaro" }),
    /MX-XXX/
  );
});
