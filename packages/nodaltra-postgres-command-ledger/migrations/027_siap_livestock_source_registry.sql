-- Register the official SIAP municipal livestock closure used by the CSV importer.
INSERT INTO nodaltra_agro_ref_sources
(source_code,source_name,authority,dataset_name,official_url,cadence,geographic_coverage,data_notes)
VALUES
('SIAP_PECUARIO_MUNI',
 'Cierre de la producción pecuaria municipal',
 'SIAP, Secretaría de Agricultura',
 'Cierre anual municipal pecuario 2006–2025',
 'https://nube.agricultura.gob.mx/datosAbiertos/Pecuario.php',
 'annual',
 'Municipal, estatal y nacional',
 'Cierre oficial descargable. Conserva año, clave de entidad y municipio, especie, producto, producción, unidad, precio medio rural, valor, peso y animales sacrificados según columnas publicadas.')
ON CONFLICT (source_code) DO UPDATE SET
 source_name=EXCLUDED.source_name,
 authority=EXCLUDED.authority,
 dataset_name=EXCLUDED.dataset_name,
 official_url=EXCLUDED.official_url,
 cadence=EXCLUDED.cadence,
 geographic_coverage=EXCLUDED.geographic_coverage,
 data_notes=EXCLUDED.data_notes,
 updated_at=now();
