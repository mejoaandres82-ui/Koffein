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
