/**
 * Read-only economic and agri-food reference intelligence.
 * The caller must establish an authenticated tenant/location transaction first.
 */
export async function readAgroEconomicIntelligence(client, { stateCode = "MX-QRO" } = {}) {
  if (!client || typeof client.query !== "function") {
    throw new TypeError("Se requiere un cliente PostgreSQL.");
  }
  if (typeof stateCode !== "string" || !/^MX-[A-Z]{3}$/.test(stateCode)) {
    throw new TypeError("stateCode debe usar el formato MX-XXX.");
  }

  const [indicators, marketQuotes] = await Promise.all([
    client.query(
      `SELECT source_code, source_name, authority, official_url,
              indicator_code, indicator_name, period_start, period_end,
              published_at, geography_code, geography_label, value, unit,
              variation_basis, reference_base, observation_status,
              source_url, notes
         FROM (
           SELECT i.*, s.source_name, s.authority, s.official_url,
                  row_number() OVER (
                    PARTITION BY i.source_code, i.indicator_code,
                                 i.geography_code, i.variation_basis
                    ORDER BY i.period_end DESC, i.published_at DESC NULLS LAST,
                             i.imported_at DESC
                  ) AS row_number
             FROM nodaltra_agro_ref_indicators i
             JOIN nodaltra_agro_ref_sources s USING (source_code)
            WHERE i.geography_code = $1
               OR i.geography_code IN ('MX', 'MX-URBAN', 'MX-RURAL')
         ) latest
        WHERE row_number = 1
        ORDER BY geography_code, indicator_code, variation_basis`,
      [stateCode]
    ),
    client.query(
      `SELECT q.source_code, s.source_name, s.authority, q.observed_on,
              q.market_code, q.market_name, q.state_code, q.product_code,
              q.product_name, q.origin, q.quality_grade, q.presentation,
              q.presentation_quantity, q.presentation_unit,
              q.price_min, q.price_max, q.price_mode, q.currency_code,
              q.normalized_min_per_kg, q.normalized_max_per_kg,
              q.normalized_mode_per_kg, q.normalization_method,
              q.source_url, q.notes
         FROM nodaltra_agro_ref_market_quotes q
         JOIN nodaltra_agro_ref_sources s USING (source_code)
        WHERE q.state_code = $1
          AND q.observed_on = (
            SELECT max(q2.observed_on)
              FROM nodaltra_agro_ref_market_quotes q2
             WHERE q2.state_code = $1
               AND q2.market_code = q.market_code
          )
        ORDER BY q.product_name`,
      [stateCode]
    )
  ]);

  const observations = indicators.rows ?? [];
  const quotes = marketQuotes.rows ?? [];
  return {
    ok: true,
    geographyCode: stateCode,
    generatedAt: new Date().toISOString(),
    asOf: {
      latestOfficialIndicatorPeriod: observations.reduce(
        (latest, row) => !latest || row.period_end > latest ? row.period_end : latest,
        null
      ),
      latestWholesaleQuoteDate: quotes.reduce(
        (latest, row) => !latest || row.observed_on > latest ? row.observed_on : latest,
        null
      )
    },
    indicators: observations,
    marketQuotes: quotes,
    interpretationRules: [
      "INPC mide precios al consumidor; no es precio recibido por el productor.",
      "INPP mide precios al productor por agregados sectoriales; no sustituye cotizaciones por cultivo.",
      "SNIIM publica precios de mercado y presentaciones comerciales; normalización por kg es una conversión aritmética, no un precio en origen.",
      "No comparar periodos, coberturas geográficas o unidades distintas sin transformaciones explícitas."
    ]
  };
}
