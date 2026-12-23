import test from "node:test";
import assert from "node:assert/strict";
import { readAgroEconomicIntelligence } from "../src/agro-economic-intelligence.mjs";

test("returns official observations and market quotes for the requested state", async () => {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      return calls.length === 1
        ? { rows: [{ period_end: "2026-11-30", geography_code: "MX-QRO" }] }
        : { rows: [{ observed_on: "2026-12-17", product_name: "Jitomate saladette" }] };
    }
  };
  const result = await readAgroEconomicIntelligence(client, { stateCode: "MX-QRO" });
  assert.equal(result.ok, true);
  assert.equal(result.asOf.latestOfficialIndicatorPeriod, "2026-11-30");
  assert.equal(result.asOf.latestWholesaleQuoteDate, "2026-12-17");
  assert.equal(result.indicators.length, 1);
  assert.equal(result.marketQuotes.length, 1);
  assert.deepEqual(calls.map(call => call.params), [["MX-QRO"], ["MX-QRO"]]);
  assert.match(calls[0].sql, /nodaltra_agro_ref_indicators/);
  assert.match(calls[1].sql, /nodaltra_agro_ref_market_quotes/);
});

test("rejects malformed state codes before querying", async () => {
  await assert.rejects(
    () => readAgroEconomicIntelligence({ query: async () => ({ rows: [] }) }, { stateCode: "Querétaro" }),
    /MX-XXX/
  );
});
