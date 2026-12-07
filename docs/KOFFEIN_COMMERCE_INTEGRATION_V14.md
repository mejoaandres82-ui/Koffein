# Koffein Commerce Experience V14 — integración comercial

**Estado:** rama de integración / candidata a staging.  
**Base:** WooCommerce existente de Koffein + plugin `Koffein Coffee Experience`.  
**Objetivo:** una experiencia de marca y descubrimiento que permita comprar sin duplicar catálogo, inventario, precios, carrito ni checkout.

## 1. El sistema integrado

```text
Visitante
  └─ Experiencia Koffein (WordPress shortcode)
       ├─ Capa editorial y motion
       │    ├─ Hero / navegación
       │    ├─ Catálogo segmentado
       │    ├─ Coffee Finder opcional
       │    └─ Tostaduría / visita
       ├─ Comercio real
       │    └─ WooCommerce Store API
       │         ├─ Productos, variantes, precio y stock
       │         ├─ Sesión de carrito
       │         └─ Checkout nativo de WooCommerce
       ├─ Producto 3D opcional
       │    └─ Registro de GLB aprobados por slug WooCommerce
       └─ Medición de experiencia
            └─ Eventos locales → dataLayer solo con consentimiento
       
Photo2Geometry / Blender / 3D Foundry
  └─ GLB candidato → revisión humana → publish-approved-kcx-model
       └─ assets/models + kcx-product-models.v1.json
```

La experiencia visual puede evolucionar sin convertirse en otra tienda. WooCommerce sigue siendo el sistema autoritativo de productos, precios, disponibilidad, variaciones, carrito y pedidos.

## 2. Lo que se reutiliza de los desarrollos V12/V13

| Desarrollo | Papel en V14 | Límite preservado |
|---|---|---|
| V12 segmented menu (PR #1) | Segmentación y descubrimiento por categorías | La carta transcrita no sustituye el catálogo comercial |
| V13 3D Foundry (PR #2) | Generación automatizada de activos GLB y posters; 62 modelos candidatos están indexados | Modelos sin mapeo a un producto WooCommerce y sin revisión visual siguen fuera del escaparate |
| Product image intake / scene specs (PR #3) | Entrada y especificación por SKU | Las fotos conceptuales no se presentan como fotografía real |
| PHOTO2GEOMETRY + material lab (PR #4) | Calidad geométrica/material y adaptadores de producción | Licencias y procedencia se conservan; no se asume calibración física |
| OBSIDIAN / taza y fábrica de utensilios (PR #5–#8) | Productores de modelos candidatos | Solo se publican si corresponden a un producto real y superan revisión |
| Neuro Motion Commerce (PR #9) | Storyboard, evidencia, experimentos, principios de interacción | El prototipo no es el checkout ni una medición de dopamina |
| WooCommerce Experience (PR #10) | Base ejecutable de tienda, carrito y checkout | Requiere staging para validar la versión real de WooCommerce |

Las ramas de investigación y producción 3D se mantienen separadas de la capa de cliente. V14 integra sus contratos y mecanismos de publicación, no vuelca automáticamente cada GLB o prototipo experimental al escaparate.

## 3. Experiencia y movimiento

Se integra una capa de movimiento progresiva:

- Entrada editorial breve de bloques y tarjetas al entrar en viewport.
- Progreso de lectura discreto.
- Reflejo localizado en fotografía y microinteracción de puntero para escritorio.
- Estados claros de botones, carrito y detalle de producto.
- Respeto de `prefers-reduced-motion`; el contenido se mantiene visible si no hay soporte de IntersectionObserver.
- En móvil no se requiere hover ni gesto oculto.
- Precio, disponibilidad y CTA permanecen estables; no se retrasa la interacción con secuencias obligatorias.

La experiencia usa animación como atmósfera y señal de interacción, no como una promesa de liberación de dopamina ni garantía de ventas.

## 4. Analítica con consentimiento

`kcx-neuro-analytics.js` genera el evento local `koffein:analytics`. Envía eventos a `window.dataLayer` únicamente cuando el sitio establece explícitamente:

```js
window.KOFFEIN_ANALYTICS_CONSENT === true
```

Eventos agregados permitidos:

- `catalog_loaded`
- `product_impression`
- `product_detail_view`
- `menu_category_select`
- `menu_search` (solo longitud de búsqueda, nunca el texto)
- `add_to_cart` (solo tras confirmación de Store API)
- `cart_opened`
- `hero_cta_click`

No se crean perfiles, no se guarda la búsqueda, no se añade captura de email/teléfono ni se inyecta Google Analytics / Meta Pixel. El consentimiento debe venir del banner o CMP del sitio; el plugin no se lo auto-concede.

La compra completada, ingresos, tasa de checkout y retorno requieren medición ecommerce posterior y validada en WooCommerce. Un clic, una impresión o el tiempo en página no son ventas ni prueba de dopamina.

## 5. Contrato de activos 3D aprobados

El visor usa `assets/kcx-product-models.v1.json` y se muestra solo si:

1. El slug del modelo coincide con el slug del producto publicado en WooCommerce.
2. `approved === true` y `status === "approved"`.
3. El GLB existe dentro del directorio local de modelos del plugin.
4. El manifiesto incluye texto alternativo, SHA-256, pipeline, revisor, fecha y referencia de aprobación.

El modelo se carga solo después de pulsar “Explorar modelo 3D”. No hay descarga de todos los GLB en la carga inicial. Actualmente el manifiesto está vacío: **no hay ningún modelo 3D aprobado para publicación en esta rama**.

### Publicación GitHub-native (sin descargar GLB)

El registro de aprobación que se edita y versiona es:

`catalog/kcx-product-asset-approvals.v1.json`

Cada activo tiene un `source_path` relativo al repositorio. Se admiten rutas bajo `models/`, `assets/models/` o `photo2geometry/`; así puede tomar modelos de la 3D Foundry o de PHOTO2GEOMETRY cuando esos productores formen parte de la misma rama de integración.

Ejemplo de registro:

```json
{
  "schema_version": "1.0.0",
  "policy": {
    "human_review_required": true,
    "only_approved_assets_publish": true,
    "allowed_source_roots": ["models/", "assets/models/", "photo2geometry/"]
  },
  "assets": [
    {
      "product_slug": "espresso-doble",
      "source_ref": "2a59648f76e11c6962633a8369e354b410ebd8e2",
      "source_path": "models/doble.glb",
      "alt": "Modelo tridimensional aprobado de espresso doble servido en su taza Koffein",
      "source_pipeline": "photo2geometry/factory",
      "approved": true,
      "approved_by": "Responsable de revisión visual",
      "approved_at": "2026-12-06T12:00:00.000Z",
      "approval_reference": "QA-2026-001"
    }
  ]
}
```

Al añadir o editar ese registro en la rama de integración:

1. En un PR, GitHub Actions valida el origen (rama/commit upstream o rama actual), la cabecera GLB, el slug, el texto alternativo y la evidencia de revisión sin escribir en el escaparate.
2. Al entrar el cambio en la rama de integración, el workflow copia solo los activos con `approved: true`.
3. Calcula SHA-256, crea un nombre de archivo inmutable, verifica la copia y actualiza `assets/kcx-product-models.v1.json`.
4. GitHub guarda los modelos publicados y el manifiesto junto al código del plugin; el ZIP se vuelve a empaquetar.

Los registros con `approved: false` se ignoran. Dos modelos aprobados con el mismo slug, rutas inseguras, archivos no GLB o activos sin procedencia hacen fallar el workflow. No se publica un modelo por el mero hecho de haber sido generado. **La revisión humana y la decisión de marcarlo como aprobado siguen siendo obligatorias.**

El registro inicial está vacío, por lo que no se activa todavía ningún visor 3D público. Los 62 GLB del PR #2 están inventariados en `catalog/kcx-3d-candidate-assets.v1.json`, vinculados al commit inmutable `2a59648f76e11c6962633a8369e354b410ebd8e2` de `feat/v13-3d-model-foundry`. Cada candidato permanece con `product_slug: null` y `approved: false`; no se carga en la web.

La propiedad opcional `source_ref` de un registro aprobado puede contener un SHA de commit de 40 caracteres o el nombre de una rama remota del mismo repositorio. El workflow usa `fetch-depth: 0` y lee el GLB con `git show`, sin descargarlo manualmente ni fusionar toda la rama productora. Preferimos fijar el SHA de commit para que la procedencia sea reproducible.

### Publicación local alternativa

Para revisión técnica puntual también existe `tools/publish-approved-kcx-model.mjs`, que recibe un GLB local y requiere explícitamente `--approved`. La operación GitHub-native del registro anterior es la ruta recomendada para mantener los activos y su integración dentro del repositorio.

Validación:

```bash
node tools/validate-kcx-commerce-assets.mjs
node tools/sync-kcx-approved-assets.mjs --check
node --test tests/kcx-commerce-assets.test.mjs
```

## 6. Arquitectura, seguridad y propiedad de datos

- El catálogo no se replica ni se sincroniza desde el JSON histórico: se consulta WooCommerce Store API.
- No se añaden llaves privadas de WooCommerce al navegador.
- El nonce y el Cart-Token son administrados por la integración Store API existente.
- El sitio conserva sus páginas de tienda y checkout actuales.
- No se agregan formularios de captación ni almacenamiento local de datos de clientes.
- Los activos 3D se sirven desde el directorio del plugin y el visor rechaza URLs fuera del origen/directorio permitido.
- La capa visual y los scripts son código de experiencia; el pedido y el pago siguen en WooCommerce.

## 7. Validación pendiente antes de cobrar y publicar

La validación automática de esta rama comprueba sintaxis, el contrato del registro GLB, pruebas unitarias del publicador y empaquetado del plugin. **No demuestra que el checkout funcione en el WordPress real.**

Antes de producción se necesita staging HTTPS y comprobar:

- compatibilidad con la versión concreta de WordPress, WooCommerce, theme, caché y plugins de seguridad;
- carga real de productos, categorías, imágenes y precios;
- variantes, productos agotados, carrito, cantidad, eliminación y Cart-Token/nonce;
- impuestos, entrega/recogida, cupones, pasarelas y pedido confirmado;
- accesibilidad por teclado, móvil, foco de diálogos y reduced motion;
- rendimiento de imágenes, WebGL y carga del modelo 3D bajo demanda;
- texto, ingredientes, alérgenos, fotografías y datos comerciales aprobados por Koffein.

No se ha instalado el plugin en WordPress ni se ha probado un pago real en esta entrega.

## 8. Siguiente evolución: producto vendible de NODALTRA

Esta versión sigue siendo la implementación de Koffein y conserva su marca/configuración. El patrón reutilizable ya queda separado en módulos: motor de experiencia, conector de comercio, analítica consentida y proveedor de activos. Tras validar el primer despliegue pagado, el siguiente paso será extraer logo, paleta, textos, dominio, categorías, módulos y conectores a una configuración por cliente. Así podremos repetir la instalación en otro negocio sin copiar el branding ni arrastrar sus datos.

NODALTRA Core permanece separado y continúa su propio desarrollo; esta experiencia comercial es un vehículo de ingresos, no un reemplazo de Core.

<!-- Temporary CI verification: this branch validates the V14 GitHub-native asset sync contract. -->
