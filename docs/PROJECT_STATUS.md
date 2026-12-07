# KOFFEIN — Repository Status (2026-12-05)

## Repository
- GitHub: https://github.com/mejoaandres82-ui/Koffein
- Default branch: main
- Visibility: public
- Repository was empty when the connected GitHub account inspected it.
- Initial documentation commit created README.md; supporting docs and archived prototypes were added afterwards.

## Available artifacts uploaded
- Project overview, brand/design system, menu information architecture and transcription.
- Consumer Coffee Laboratory V7 documentation and product-content model.
- V12 implementation roadmap and design/technical/WooCommerce specifications.
- Repository and license references, V9 motion spec and V10 premium design spec.
- Historical V5 models/system documentation.
- Prototype HTML archives V5, V7, V8, V9 and V10.

## Not yet implemented / not verified
- V11 segmented-menu HTML file was not present in the available Library when repository setup began; menu navigation and its requirements are captured in docs.
- No V12 production application source has been built in this repository yet.
- Figma design file not created; detected seat is View, which may prevent editing.
- WooCommerce not connected; no staging order has been tested.
- No production deployment, QR, analytics, CRM or payment configuration has been completed.
- Product photos generated for prototypes remain illustrative until Koffein approves them.
- Exact GLB/GLTF product models for all catalogue items do not yet exist.

## Known technical tasks
- Fix V11 first-render issue: initial Bebidas list was empty in prior smoke test because renderMenu() was not called during initialization.
- Add safe fallback for localStorage in restricted contexts.
- Re-run browser QA on HTTPS staging with live CDN/network.
- Verify product IDs, variations, prices and stock against WooCommerce.

## Next recommended steps
1. Review and confirm docs/catalog data.
2. Stabilize the menu source and establish V12 app structure.
3. Create Figma file once Editor access is available.
4. Map WooCommerce product IDs and variants on staging.
5. Produce and approve product photography.
6. Implement menu/cart/motion in feature branches.


## Estado de la rama V13 — 6 de diciembre de 2026

- Rama activa: `feat/neuro-motion-commerce-v13`; el PR de integración a `main` sigue abierto en borrador.
- Prototipo Neuro Motion Commerce V13 creado a partir de V10; el histórico no se sobrescribe.
- La fábrica 3D GitHub-first, los dossiers de investigación, los perfiles de escenas, el builder Blender y el validador GLB están integrados en esta rama.
- Workflows de fábrica, research gate, asset intake/3D validation y producción aprobada están habilitados para V13.
- Se agregó un registro automático de GLB al visor, bloqueado por aprobación humana, handoff hash-verified y Khronos validation.
- GitHub Actions pasó los workflows V13, research gate, product factory y asset intake/3D validation en las últimas iteraciones.
- Piloto `espresso_doble`: expediente `draft`, geometría `draft_blocked`, escala no resuelta, sin fotos propias aprobadas y sin GLB final. La última búsqueda corta devolvió 31 metadatos E2 (Openverse/Wikimedia); no se ha hecho análisis visual ni aprobación de identidad.
- Los demás arquetipos tienen especificaciones y perfiles; el builder final de Blender solo implementa `espresso_beverage`.
- No hay despliegue a producción, checkout headless ni compra confirmada desde V13. Los tres cafés de grano enlazan a las fichas oficiales de la tienda.
- Próximos gates: fotos propias reales de Koffein desde varios ángulos, medidas del recipiente, confirmación de servicio/receta, QA independiente, aprobación humana y build Blender validado.


## Actualización — pausa de fotografías y taza japonesa paramétrica (7 de diciembre de 2026)

- Recepción, escaneo e indexación de fotos de producto temporalmente desactivados en `assets/product-intake/intake-policy.v1.json`.
- Los archivos existentes no se borran ni se mueven; el indexador no escanea ni modifica el índice cuando el intake está apagado.
- Perfil reutilizable `japanese_small_handleless_cup_v1`: 70 mm de diámetro máximo, 56 mm de altura, Ø interior superior 62.4 mm, base 46 mm y pared nominal de 4 mm.
- Dirección: silueta baja/ancha, sin asa ni plato, cerámica negro carbón mate.
- Las dimensiones se basan en comparables japoneses publicados y se mantienen provisionales; no representan el recipiente real de Koffein.
- El modo Blender `concept` generó espresso_doble__CONCEPT.blend, espresso_doble__CONCEPT.glb, cuatro vistas QA y cinco renders/lookbook; Khronos validó el GLB con 0 errores y 0 warnings.
- El GLB conceptual no está registrado en assets/models/koffein-product-models.v13.json; src sigue null y el estado awaiting_approved_glb.
- La taza es un arquetipo paramétrico y no una réplica verificada del recipiente de servicio de Koffein. La aprobación humana, QA independiente y compuerta final permanecen activos.


## Auditoría de ejecución — 7 de diciembre de 2026

### Estado verificado del repositorio y PR
- Rama de trabajo: `feat/neuro-motion-commerce-v13`.
- PR [#9](https://github.com/mejoaandres82-ui/Koffein/pull/9) continúa abierto como borrador, con destino `main`. No se hizo merge, no se modificó `main` y no se realizó despliegue.
- La rama conserva V13, sus artefactos conceptuales, el viewer, la conexión Store API de solo lectura y la fábrica procedural; no se reconstruyeron prototipos históricos.
- README actualizado para reflejar el estado real de V13 y prohibir instrucciones de carga mientras intake permanezca desactivado.
- Se agregó [REPOSITORY_RESEARCH_REGISTER_V13.md](REPOSITORY_RESEARCH_REGISTER_V13.md) con evaluación comparativa de repositorios, licencias, compatibilidad, puntuaciones, decisiones y gaps de reproducibilidad.
- Se actualizó [EXTERNAL_REPOSITORY_INTEGRATIONS.md](EXTERNAL_REPOSITORY_INTEGRATIONS.md) para diferenciar capacidades implementadas, smoke tests y gates aún no completados.

### Cambios implementados en esta ejecución
- `tools/blender/build_product_scene.py`: los reportes QA ahora registran recuentos de mallas, vértices, polígonos, estimación de triángulos/draw calls, slots de materiales, capas UV, caras degeneradas, validez finita/no nula de normales, dimensiones por objeto y medida de bordes no manifold cuando `bmesh` está disponible.
- El builder inspecciona el contenedor GLB exportado (magic, versión y longitud declarada) y falla si el encabezado/longitud no es válido.
- El reporte indica explícitamente que las auto-intersecciones no se han evaluado; no se presenta esta métrica como un QA geométrico completo.
- `tools/blender/tests/test_scene_builder.py`: se añadieron pruebas unitarias para métricas de geometría y encabezado/longitud GLB, incluyendo casos de GLB inválido y ausente.

### CI observado
Para el commit de código `ec234be0781fdd875bd6bdd8b16d14378018eb9b`, GitHub Actions reportó:
- V13 prototype validation — **success**, run [47768084133](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768084133).
- WooCommerce Store API read-only probe + unit tests — **success**, run [47768084135](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768084135).
- Product asset / 3D scene validation — **success**, run [47768084147](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768084147); incluyó sintaxis Python y suite unitaria del builder.
- Research packet gate — **success**, run [47768084180](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768084180).
- Push validation for asset / 3D scene — **success**, run [47768080394](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768080394).
- El workflow de reconstrucción visual de taza [47768080510](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768080510) se observó en estado `pending` sin job asignado durante esta auditoría. No se reporta como completado. La generación visual previa en otro commit sí había producido el artefacto de concepto con Khronos sin errores/advertencias, pero no sustituye esta nueva ejecución pendiente.

### Límites y tareas pendientes
- El conector de catálogo permanece en modo GET/solo lectura. Se añadió un cliente de carrito Cart-Token aislado con GET/POST/PUT/DELETE y pruebas unitarias simuladas; aún no está conectado a la UI ni se ha probado contra rutas de carrito reales. La selección local continúa sin ser carrito, pedido ni reserva.
- No se ejecutaron mutaciones reales de carrito, POST/PUT de checkout, pagos ni órdenes. El siguiente gate comercial requiere origen HTTPS de staging autorizado, CORS de preflight y exposición del encabezado Cart-Token, además de revisión de métodos/gateway de pago.
- El builder final continúa limitado a `espresso_beverage`; los demás arquetipos son perfiles/specs, no adaptadores Blender de producción.
- El GLB japonés sigue marcado como concepto; identidad física, material real, volumen servido y receta de Koffein permanecen sin verificar. No se publica en el manifiesto del viewer.
- Playwright no está instalado; no se han medido LCP/INP/CLS en un dominio desplegado. Los workflows actuales no equivalen a E2E de navegador ni a una auditoría WCAG 2.2 AA completa.
- `package.json` utiliza rangos semver y no había lockfile raíz en la rama inspeccionada. La cadena Node y la versión de Blender aún necesitan fijación para reproducibilidad de release.
- Las licencias/permisos de medios y contenido de marca deben revisarse antes de un despliegue comercial público; el registro de investigación marca la licencia/atribución de cada referencia como gate independiente.


### Actualización de comercio — cliente aislado Cart-Token
- Nuevo módulo: `assets/js/koffein-woocommerce-cart.v13.mjs`.
- Pruebas deterministas con mocks: `scripts/test-koffein-woocommerce-cart.v13.mjs`, añadidas a `koffein-store-api-v13.yml` y al script `npm run storefront:cart:test`.
- Mantiene el token anónimo únicamente en `sessionStorage` y aislado por origen; solicita con `credentials: omit`; no conserva direcciones ni datos de pago.
- Las mutaciones admitidas son add/update/remove y cada una refresca el carrito completo para recuperar los totales del servidor.
- No se agregó ningún endpoint de checkout ni de pagos. El cliente no se inicializa desde el prototipo público y no se afirma que esté integrado comercialmente.
- Primer intento CI del test simulado: falló por orden incorrecto de validación de argumentos/token. La corrección se subió en `860ebfe6df025586a3ef45399406ea4b6ff95691`; la nueva corrida quedó iniciada y pendiente de resultado al actualizar este estado.
