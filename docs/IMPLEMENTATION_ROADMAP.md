# Koffein — roadmap de implementación

## P0 — Integridad y base
- Verificado: build V15 47783512658 persiste 62 conceptos, 29 utensilios, manifiestos y catálogo; inspeccionar visualmente los activos y aprobarlos con Koffein.
- Completar validación del menú, conflictos, ingredientes, precios y alérgenos con Koffein.
- Ejecutar pruebas visuales, responsive, keyboard y reduced motion.
- Validar modelo de activos y lista de dependencias/CSP.

## P1 — Conversión
- Probar instalación del plugin 0.3.3 en staging HTTPS.
- Verificar Store API, match de slugs, variantes, carrito, cantidades, remove, cupones, checkout y orden de prueba.
- Completar ficha de producto con campos confirmados y fotos auténticas/aprobadas.
- Desarrollar configurador solo con variantes reales de WooCommerce.
- Añadir estados de error/stock/precio actualizados.

## P2 — Incremento comercial
- Motor de pairing integrado y probado; curar reglas reales solo tras aprobación de Koffein y coincidencia WooCommerce exacta.
- Integrar tarjetas de complementos con stock/precio vivo y atribución.
- Coffee Lab ya está integrado como capa educativa opcional; completar revisión editorial, fuentes, móvil/teclado y staging.
- Probar Koffein Match con preferencias de clientes; medir selección/adición sin afirmar aumento de conversión antes de tiempo.

## P3 — Retención
- Favoritos locales están disponibles como lista privada de este dispositivo; no equivalen a cuenta ni membresía.
- Medir uso de favoritos solo cuando el CMP autorice la analítica; validar efecto en visita/recompra con pedidos reales antes de atribuir impacto.
- Definir con Koffein si se requiere sincronización, cuenta o favoritos multi-dispositivo y qué datos requiere.
- Definir si Koffein quiere cuenta/favoritos y qué datos necesita.
- Diseñar Koffein Regulars como ledger backend auditable.
- No crear puntos ficticios ni persistencia local que simule saldos reales.
- Integrar consentimiento de marketing separado de analítica.

## P4 — Inteligencia y experimentación
- Construir colector persistente con minimización de datos.
- Panel de embudo, producto y categoría.
- Diseñar experimentos con hipótesis, asignación persistente y tamaño muestral.
- No utilizar resultados concluyentes con muestras pequeñas.

## P5 — Producto NODALTRA
- Separar tenant config de identidad Koffein.
- Extraer catálogo, reglas de comercio, recomendación, assets y eventos a contratos Core.
- Añadir aislamiento multi-tenant/sucursal y RBAC solo cuando el modelo operativo real lo requiera.
- Conectar luego operaciones/abastecimiento a NODALTRA Restaurant OS.

## Criterios de prioridad

Primero cierre y seguridad del camino de compra. Después upsell medible y retención. La productización multi-tenant no debe ralentizar el primer despliegue Koffein.
