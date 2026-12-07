# KOFFEIN — Repository Status (updated 2026-12-07)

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
- Primer intento CI del test simulado falló porque el cliente comprobaba la presencia del token antes de validar los argumentos. Se corrigió en `860ebfe6df025586a3ef45399406ea4b6ff95691`; la corrida [47768726679](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768726679) pasó incluyendo tests mockeados del carrito, el conector SKU y el sondeo Store API de solo lectura.


### Corrección de política de intake y cierre de CI — 7 de diciembre de 2026
- Las instrucciones antiguas de carga se cambiaron por avisos de pausa en `README.md`, `docs/ASSET_INTAKE_STATUS.md` y `docs/PRODUCT_IMAGE_INTAKE_AND_3D_PIPELINE.md`. El HTML de revisión permanece sin input de archivos y la policy sigue con uploads/scans apagados.
- `tools/asset-intake/test-photo-intake-policy.mjs` ahora verifica también que la interfaz y la documentación no reactiven la carga. Una primera versión del test (run [47768911060](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768911060)) falló por un literal regex escapado incorrectamente; se reemplazó por comprobaciones deterministas con strings en `32d5b5a6b2358f9830a68aa8483204b9e1517a61`. La validación de assets [47768926255](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768926255) pasó después de la corrección.
- En el mismo commit `32d5b5a`: validación V13 [47768938143](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768938143) **success**; cliente carrito + probe Store API solo lectura [47768938153](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768938153) **success**; research gate [47768938096](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768938096) **success**. Los pasos de aprobación final del research gate aparecen como skipped por falta de dossier aprobado; esto es un bloqueo deliberado, no un fallo.
- El build conceptual ejecutado en [47768074893](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768074893) generó 13 archivos (Blend, GLB, renders y vistas QA), subió el artifact [16037231692](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768074893/artifacts/16037231692) y Khronos informó 0 errores/0 warnings. Su paso final de commit/push falló porque la rama remota avanzó durante el render; no se presenta como commit de assets exitoso.
- Se corrigió `.github/workflows/koffein-japanese-cup-concept.yml` en `c01be6a5ef7f80d55d418d0b8cc427edc70c2df9`: ahora hace `git fetch` + `git rebase` antes del push, con fallo seguro si hay conflictos en los mismos archivos. El nuevo run [47768841216](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768841216) quedó pendiente detrás de una generación anterior aún activa durante la última comprobación; no se cuenta como resultado aprobado todavía.
- La nueva validación de asset branch [47768938271](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768938271) estaba en ejecución al cierre del reporte. La corrida equivalente [47768926255](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47768926255) ya terminó correctamente.


## Actualización DEMO_ONLY — catálogo, comercio local y fábrica 3D (7 de diciembre de 2026)

### Qué se generó para la demostración
- Catálogo sintético catalog/demo-commerce-catalog.v1.json: 30 registros —27 elementos de menú y 3 cafés de origen/retail— con siete arquetipos de producto.
- Perfiles geométricos paramétricos sintéticos en catalog/3d-scenes/demo-product-profiles.v1.json; incluyen taza japonesa pequeña, taza cerámica mediana, vaso alto, bowl de matcha, plato pequeño y bolsa pouch.
- Registro persistente por producto en catalog/3d-scenes/generated-demo/demo-scene-registry.v1.json y 30 especificaciones de escena Blender individuales en catalog/3d-scenes/generated-demo/.
- Fábrica batch tools/blender/build_demo_product_batch.py y workflow .github/workflows/koffein-demo-3d-build.yml.
- El workflow [47774319089](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47774319089) terminó con **success**: generó 30/30 GLB __DEMO, 30 reportes QA y el resumen assets/products/_demo-factory/demo-build-summary.v1.json. Los 30 GLB pasaron el validador Khronos con 0 errores y 0 advertencias cada uno. Tamaño agregado reportado: aproximadamente 12.2 MB.
- Los modelos están guardados en assets/products/demo_<product-id>/exports/; los reportes de build en assets/products/demo_<product-id>/qa/. Cada salida mantiene demo_only=true, simulation_only=true, final_approval=false y human_review_required=true.
- Se añadió el visor separado assets/js/koffein-demo-product-viewer.v13.js, que carga únicamente GLB terminados en __DEMO desde assets/products/demo_<id>/exports/. No lee ni escribe el manifiesto assets/models/koffein-product-models.v13.json.
- Se agregó docs/DEMO_ENVIRONMENT_V13.md, con el inventario, los comandos de generación y los límites del modo de muestra.

### Comercio de muestra
- assets/js/koffein-commerce-ui.v13.mjs ejecuta un carrito local de demostración: selección de variante sintética, cantidades, eliminación, subtotal, recogida/entrega simuladas y referencia de pedido ficticia.
- El flujo usa solamente el catálogo sintético y almacenamiento local. No llama rutas de carrito o checkout de WooCommerce, no reserva stock, no envía pedidos, no solicita datos personales y no procesa pagos.
- Los controles de presentaciones sintéticas de café en grano usan atributos data-demo-bean-* propios y no reemplazan los selectores oficiales data-bean-*.
- La consulta de WooCommerce permanece GET/solo lectura. El cliente Cart-Token sigue aislado, no conectado a la UI y sin prueba de mutaciones reales.
- Los precios, presentaciones, porciones, ingredientes paramétricos, cantidades de receta, dimensiones, materiales y packaging generados están identificados como sintéticos. La información de alérgenos del demo no es apta para decisiones de consumo o salud.

### Validación más reciente
Para el HEAD de la rama registrado en esta actualización:
- V13 prototype validation: **success**, run [47774516126](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47774516126).
- WooCommerce Store API read-only probe: **success**, run [47774516100](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47774516100).
- Product asset / 3D scene validation: **success**, run [47774516079](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47774516079).
- Research packet gate: **success**, run [47774515990](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47774515990).

### Límites preservados
- Khronos validation acredita conformidad estructural del contenedor/glTF; no acredita realismo visual, colisiones, escala física, receta ni identidad Koffein.
- El visor DEMO tiene validación de sintaxis y pruebas estáticas de aislamiento; no se ha completado una prueba E2E en navegador desde un hosting HTTPS público.
- Ningún GLB __DEMO se registra en el manifiesto de producción. El modelo conceptual japonés y los datos de taza real siguen sin aprobación de identidad.
- Photo intake permanece desactivado; no se aceptan nuevas fotos, no se escanean ni se indexan archivos y los datos históricos quedan intactos.
- PR #9 continúa abierto como borrador con destino main; no hay merge ni despliegue.
- main tiene un commit de reversión para retirar un archivo que se publicó allí accidentalmente durante una escritura sin branch. El árbol actual de main fue verificado idéntico al árbol anterior a ese evento; no contiene el archivo ni cambios de producto de esta ejecución.
