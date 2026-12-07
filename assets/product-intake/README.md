# Koffein — Product Photo Intake (temporarily disabled)

**RECEPCIÓN DESACTIVADA.** La recepción, carga, lectura e indexación de fotografías de productos está temporalmente apagada por decisión del proyecto.

- No se deben subir nuevas imágenes a `assets/product-intake/incoming/`.
- El indexador comprueba primero `intake-policy.v1.json` y termina sin escanear la carpeta cuando la política está desactivada.
- Los archivos históricos que ya existan permanecen intactos; no se indexan, mueven, borran ni publican.
- La galería `review.html` muestra el estado de pausa y no carga fotografías.
- No existe una vía alternativa de carga en esta etapa.

## Método 3D activo

Para el prototipo de taza de espresso se usa el perfil paramétrico:

`catalog/3d-scenes/profiles/japanese_small_handleless_cup.v1.json`

Es un arquetipo de diseño inspirado en dimensiones publicadas de tazas japonesas pequeñas. No representa una medición ni confirma el recipiente que Koffein sirve actualmente. El sistema puede generar un modelo conceptual y sus renders, pero no puede registrarlo como identidad de producto aprobada en el visor público.

La recepción de fotografías solo podrá reactivarse mediante un cambio explícito de la política del repositorio.
