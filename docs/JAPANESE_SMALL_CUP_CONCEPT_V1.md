# Espresso doble — diseño paramétrico de taza japonesa pequeña

**Estado:** concepto 3D generado · pendiente de revisión visual/QA humano  
**Perfil:** catalog/3d-scenes/profiles/japanese_small_handleless_cup.v1.json  
**Intake fotográfico:** temporalmente desactivado

## Dirección de diseño

Taza baja y ancha, inspirada en tazas japonesas contemporáneas pequeñas (yunomi/espresso): cilindro suavemente abierto, sin asa, sin plato, sin cuchara ni accesorios. Acabado de look-development en cerámica opaca negro carbón mate, con microtextura discreta.

## Dimensiones paramétricas

| Parámetro | Valor provisional |
|---|---:|
| Altura | 56 mm |
| Diámetro exterior máximo | 70 mm |
| Diámetro interior de borde | 62.4 mm |
| Diámetro de base | 46 mm |
| Espesor nominal de pared | 4 mm |
| Espesor de piso | 5 mm |

Son cotas de diseño para el modelo conceptual, informadas por comparables japoneses publicados. **No son mediciones de una taza real de Koffein.** Las referencias informan solo proporciones/dimensiones; no se usaron fotos de terceros ni se afirma que la silueta coincida con el menaje actual del local.

## Capacidad de look-development

El perfil geométrico estima aproximadamente 108 ml al ras, con incertidumbre aproximada ±12 ml. El render usa una relación de llenado visual de 0.62 (aprox. 55.5 ml, derivado del perfil). Esto no describe una receta, dosis, rendimiento ni volumen real de servicio; no debe convertirse en especificación de barra.

## Build conceptual generado

Ruta base: assets/products/espresso_doble/

- model/espresso_doble__CONCEPT.blend — escena Blender editable.
- exports/espresso_doble__CONCEPT.glb — GLB independiente, no apto aún para publicación.
- exports/espresso_doble__CONCEPT.glb.report.json — reporte estructural Khronos.
- renders/espresso_doble__CONCEPT__editorial-hero.png — hero 4:5.
- renders/espresso_doble__CONCEPT__three-zone-lookbook.png — lookbook de tres zonas.
- renders/espresso_doble__CONCEPT__panel-*.png — tres paneles de composición.
- qa/espresso_doble__CONCEPT__*inspection.png — vistas frontal, lateral, cenital y macro.

**Validación técnica del GLB:** Khronos Validator 2.0.0-dev.3.10 · 0 errores · 0 warnings · 0 infos · 0 hints.

## Límites y siguientes gates

1. La geometría, color, material y volumen siguen siendo decisiones paramétricas reversibles de diseño.
2. No se han confirmado identidad real de la taza, esmalte, textura física, llenado, crema ni receta Koffein.
3. El archivo __CONCEPT.glb no está agregado al manifiesto del visor V13: assets/models/koffein-product-models.v13.json conserva src: null y awaiting_approved_glb.
4. La recepción, escaneo e indexación de fotografías permanece apagada. No se procesan nuevas fotos y los archivos históricos se conservan intactos.
5. Antes de usarlo como modelo de producto final se requiere revisión humana del concepto, QA independiente y aprobación explícita. El gate final permanece separado y bloqueado.

## Referencias dimensionales

Se usan como comparables independientes, sin reutilizar sus imágenes:
- 1616/Arita TY espresso cup, aproximadamente Ø60 × H52 mm.
- Miyama/Washokki small porcelain cup, aproximadamente Ø64 × H68 mm.
- Asemi small Iga-yaki cup, aproximadamente W70 × H65 mm.
- Tezumi matte-black Hantsutsu yunomi, aproximadamente W78 × H61 mm.

Las cotas finales de 70 × 56 mm son un perfil nuevo elegido para una silueta más baja y ancha, no un promedio ni la réplica de una referencia comercial.
