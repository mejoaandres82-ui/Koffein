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



## Managed Supply interno

El Productor Workbench incluye un flujo privado de abastecimiento para compradores B2B, no un marketplace público nuevo. Cada expediente puede tener una especificación confirmada, tareas operativas, varias cotizaciones de proveedores, comparación determinista, revisión humana de identidad, confirmación de disponibilidad, decisión documentada del comprador y seguimiento del cierre. La selección de una cotización requiere proveedor verificado, cotización vigente, evidencia de disponibilidad de volumen suficiente de menos de 24 horas y aprobación escrita del comprador. El comprador y el proveedor siguen contratando y pagando directamente; NODALTRA no toma inventario ni financia compras.

La captura de cotizaciones y sus referencias de evidencia está implementada; el almacenamiento de bytes de archivos, CRM automático de leads externos, autenticación independiente de proveedores, verificación automática de certificados, marketplace de transportistas, pagos, CFDI y prueba digital de entrega siguen fuera del alcance. La confirmación de disponibilidad es una comprobación operativa puntual, no una garantía continuada.

## Inteligencia de mercado y clima

- El Workbench muestra indicadores oficiales de referencia SIAP/INEGI y cotizaciones SNIIM por separado. La cotización mayorista SNIIM no es precio medio rural SIAP ni una oferta firme.
- La evaluación de precios mensuales usa los modelos base ingenuo, estacional y media móvil de tres meses; selecciona por validación temporal, reserva 12 meses para holdout y no produce pronóstico con menos de 24 meses de entrenamiento o si faltan meses. La banda de error es empírica, no un intervalo calibrado.
- La interfaz de contexto NASA POWER usa coordenadas de una unidad productiva y requiere consentimiento explícito para enviarlas al proveedor. Es información climática mensual en rejilla comparada con la normal 1991–2020, no pronóstico meteorológico, alerta de sequía ni modelo de rendimiento.
- Las observaciones SNIIM precargadas son puntuales (17-dic-2026), no un histórico mensual. La serie de predicción permanece en estado insuficiente hasta que se ingiera histórico real y verificado.
- SIAP publica el cierre pecuario municipal 2025 y su diccionario de datos (cobertura 2006–2025), pero la descarga binaria/diccionario y sus encabezados no se han validado en esta etapa. No se debe activar una ingesta automática con un mapeo de columnas supuesto.

## Bloqueo actual de staging

Las tablas Agro/B2B y funciones de reserva/liberación ya existen. La tabla nodaltra_schema_migrations registra 001–021, pero objetos 022–032 están presentes en el esquema. Reconciliar historial y checksums antes de aplicar 033–039 o conectar el Worker. El preflight exige NODALTRA_AGRO_STAGING_LEDGER_RECONCILED=true; /readyz devolverá 503 hasta que las 40 migraciones estén registradas y el rol sea seguro.

No ejecutar el migrador general contra staging antes de reconciliar 022–032 y verificar que el historial refleje las 40 migraciones versionadas. No cambiar el Worker principal ni su Hyperdrive.

## Roles y métricas

agro.read = lectura; agro.manage = gestión operativa; agro.quality.verify = inspección de calidad. Nunca usar service_role.

Medir pedidos entregados, aceptados y cobrados; recompra por frecuencia comercial; productores que vuelven a ofrecer; margen de contribución; tiempos de entrega/cobro; mermas/rechazos/disputas; tiempo de resolución y coste de captura administrativa. No medir retención por aperturas diarias.


### RFQ y cotización vinculados

La captura de una cotización puede seleccionar un RFQ previamente enviado. La base valida que coincidan proveedor, expediente y versión de especificación; registra el UUID de origen y cierra la respuesta del RFQ dentro de la misma transacción, añadiendo un evento inmutable. Un RFQ admite como máximo una cotización vinculada. El operador continúa enviando los mensajes manualmente.
