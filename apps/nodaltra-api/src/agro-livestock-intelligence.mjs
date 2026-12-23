/**
 * Read-only livestock and animal-product intelligence from SIAP and INEGI.
 * Caller must establish authenticated tenant/location scope.
 */
export async function readAgroLivestockIntelligence(client, { stateCode = "MX-QRO" } = {}) {
  if (!client || typeof client.query !== "function") {
    throw new TypeError("Se requiere un cliente PostgreSQL.");
  }
  if (typeof stateCode !== "string" || !/^MX-[A-Z]{3}$/.test(stateCode)) {
    throw new TypeError("stateCode debe usar el formato MX-XXX.");
  }

  const [production, priceIndicators] = await Promise.all([
    client.query(
      `SELECT source_code, period_start, period_end,
              geography_code, geography_label, municipality_code, municipality_label,
              species_code, species_name, product_code, product_name, production_stage,
              volume, volume_unit, previous_year_volume, absolute_change_volume,
              annual_change_pct, average_price_mxn, price_unit, production_value_mxn,
              animals_slaughtered, inventory_heads, average_live_weight_kg,
              average_carcass_weight_kg, observation_status, source_url, notes, metadata
         FROM nodaltra_agro_ref_livestock_production
        WHERE geography_code IN ($1, 'MX')
        ORDER BY CASE WHEN geography_code=$1 THEN 0 ELSE 1 END,
                 period_end DESC, species_code, product_code
        LIMIT 500`,
      [stateCode]
    ),
    client.query(
      `SELECT source_code, indicator_code, indicator_name,
              period_start, period_end, published_at, geography_code, geography_label,
              value, unit, variation_basis, reference_base, observation_status,
              source_url, notes
         FROM nodaltra_agro_ref_indicators
        WHERE geography_code IN ($1, 'MX')
          AND (
            source_code IN ('INEGI_INPC','INEGI_INPP')
            OR source_code LIKE 'SIAP_PECUARIO%'
            OR source_code = 'SIAP_IVF'
          )
        ORDER BY period_end DESC, indicator_code, variation_basis
        LIMIT 250`,
      [stateCode]
    )
  ]);

  const rows = production.rows ?? [];
  const indicators = priceIndicators.rows ?? [];
  const annualValue = rows.find(row =>
    row.geography_code === stateCode &&
    row.product_code === "livestock_total" &&
    row.production_stage === "total_value"
  ) ?? null;
  const nationalValue = rows.find(row =>
    row.geography_code === "MX" &&
    row.product_code === "livestock_total" &&
    row.production_stage === "total_value"
  ) ?? null;

  return {
    ok: true,
    geographyCode: stateCode,
    generatedAt: new Date().toISOString(),
    asOf: {
      latestProductionPeriod: rows.reduce(
        (latest, row) => !latest || row.period_end > latest ? row.period_end : latest,
        null
      ),
      latestPriceIndicatorPeriod: indicators.reduce(
        (latest, row) => !latest || row.period_end > latest ? row.period_end : latest,
        null
      )
    },
    summary: {
      stateLivestockProductionValueMxn: annualValue?.production_value_mxn ?? null,
      nationalLivestockProductionValueMxn: nationalValue?.production_value_mxn ?? null
    },
    production: rows,
    priceIndicators: indicators,
    interpretationRules: [
      "SIAP volume is physical output; value is nominal MXN unless the source specifies constant prices.",
      "For meat, distinguish live weight from carcass weight; never compare the two as the same product volume.",
      "Milk is measured in litres, eggs/honey/wool in their published units, and production units must remain explicit.",
      "INPP describes producer-side price changes; INPC describes consumer prices. Neither is a farm-gate quote for an individual producer.",
      "A monthly flow must not be presented as an annual total. SIAP municipal annual closure and monthly advances have different reference periods."
    ]
  };
}
