# NODALTRA Agro — Productor Workbench

## Objetivo de lanzamiento

Centro de operaciones inicial para productores agrícolas y pecuarios independientes de México. El productor registra una vez unidad, ciclos, lotes, costos y documentos; NODALTRA organiza expedientes, pendientes, ofertas, demandas, pedidos y trazabilidad.

El core loop que se debe demostrar: oferta real y verificada → comprador → orden → reserva atómica → aceptación → entrega → recepción confirmada → recompra.

## Alcance de esta versión

- Unidades productivas y ciclos agrícolas, pecuarios, apícolas, acuícolas y de procesamiento.
- Lotes, disponibilidad, costos, mermas y pérdidas.
- Expedientes para apoyos, agua, energía, seguros, sanidad, movilización, finanzas, comercialización, insumos, mano de obra, seguridad y maquinaria.
- Plantillas versionadas, listas de tareas, plazos y eventos.
- Metadatos y referencias documentales; no se almacenan bytes de archivos.
- Ofertas, demandas, coincidencias y pedidos B2B con reserva de inventario en PostgreSQL.
- Decisión de vendedor, entrega y confirmación de recepción.
- UI responsive, autenticación, permisos y selección de organización/unidad.

## Arquitectura y límites

- Worker aislado apps/nodaltra-agro; no expone rutas de Koffein/Restaurant.
- Reutiliza auth, autorización y transacciones de apps/nodaltra-api.
- Hyperdrive separado a nodaltra-staging (xsiwxnjrfnnlujgfctsn).
- RLS/FORCE RLS por tenant_id y location_id.
- /readyz valida migraciones y rol runtime sin superuser, BYPASSRLS ni propiedad de tablas nodaltra_*.
- Los trámites se preparan y siguen; NODALTRA no determina elegibilidad ni declara presentada una solicitud sin acuse oficial.
- Flujos iniciales son reference_only/archived, no reglas legales activas.
- PEUA 2027: fecha anunciada 18-dic-2026 ya había pasado el 25-dic-2026; se marca archivado y no promete retroactividad.
- REPDA no reemplaza título ni resolución; SENASICA determina requisitos y emite certificados por producto/ruta.
- No diagnóstico veterinario, prescripción, ni recomendación fitosanitaria autónoma.
- Calidad requiere permiso agro.quality.verify.
- Sin carga de archivos, pagos bancarios, CFDI, conciliación, crédito, seguros, Carta Porte, aduanas o exportación automatizada.
- No hay productores ni órdenes reales sembradas.

## Bloqueo actual de staging

Las tablas Agro/B2B y funciones de reserva/liberación ya existen. La tabla nodaltra_schema_migrations registra 001–021, pero objetos 022–032 están presentes en el esquema. Reconciliar historial y checksums antes de aplicar 033 o conectar el Worker. El preflight exige NODALTRA_AGRO_STAGING_LEDGER_RECONCILED=true; /readyz devolverá 503 hasta que las 33 migraciones estén registradas y el rol sea seguro.

No ejecutar el migrador general contra staging antes de reconciliar 022–032. No cambiar el Worker principal ni su Hyperdrive.

## Roles y métricas

agro.read = lectura; agro.manage = gestión operativa; agro.quality.verify = inspección de calidad. Nunca usar service_role.

Medir pedidos entregados, aceptados y cobrados; recompra por frecuencia comercial; productores que vuelven a ofrecer; margen de contribución; tiempos de entrega/cobro; mermas/rechazos/disputas; tiempo de resolución y coste de captura administrativa. No medir retención por aperturas diarias.
