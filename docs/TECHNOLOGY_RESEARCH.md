# Koffein Premium Experience Engine — investigación tecnológica

**Fecha de corte:** 2026-12-07. Las puntuaciones representan adecuación al proyecto, no popularidad ni una medición de estrellas.

## Método de evaluación

Ponderación: compatibilidad 20%, mantenimiento/documentación 15%, licencia 15%, rendimiento 15%, seguridad 15%, facilidad de integración 10%, capacidad de QA 10%. Las valoraciones son decisiones de ingeniería basadas en el código y documentación revisados; no sustituyen una auditoría legal ni pruebas de campo.

## Tecnologías examinadas

| Tecnología / recurso | Adecuación | Decisión | Razón |
|---|---:|---|---|
| WooCommerce Store API | 95/100 | Integrar | Ya gobierna precios, variantes, stock, carrito y checkout; evita duplicar comercio |
| WordPress enqueue APIs | 92/100 | Integrar | Registro de scripts/estilos con dependencias y versión para cache busting |
| Google model-viewer 4.4.0 | 90/100 | Conservar/adaptar | GLB, controles táctiles, poster, carga diferida y errores; ya está en el plugin |
| Blender 5.2.4 | 89/100 | Conservar en pipeline | Generación paramétrica, archivos editables y renders; versión se comprueba por SHA en CI |
| Khronos glTF 2.0 | 95/100 | Estándar de intercambio | Formato portable GLB/glTF con material PBR metallic-roughness |
| Khronos glTF Sample Viewer | 80/100 | Referencia de QA | Viewer oficial WebGL2 para inspección; no se necesita integrar toda su aplicación |
| Three.js | 72/100 | Posponer | No justifica un segundo runtime para el flujo actual basado en model-viewer |
| GSAP / ScrollTrigger | 70/100 | Referencia, no ampliar aún | La capa de movimiento actual es CSS/IntersectionObserver; evitar dependencias no necesarias |
| Lenis | 63/100 | Descartar del flujo actual | Scroll suave no es requisito de compra y puede complicar accesibilidad/scroll nativo |
| Reglas deterministas de Match | 94/100 | Integrar | Explicables, sin coste de inferencia ni dependencia externa; limitadas a datos confirmados |

## Evidencia de compatibilidad

### WooCommerce

La Store API está diseñada para la experiencia de compra del cliente. Los endpoints de carrito aceptan Nonce Token o Cart Token; las respuestas de carrito pueden devolver Cart-Token. Las operaciones POST requieren el mecanismo de seguridad correspondiente. La implementación existente usa sesión same-origin y actualiza los tokens recibidos. No deben agregarse llaves REST administrativas al navegador.

Documentación oficial:
- https://developer.woocommerce.com/docs/apis/store-api/
- https://developer.woocommerce.com/docs/apis/store-api/cart-tokens/
- https://developer.woocommerce.com/docs/apis/store-api/nonce-tokens/
- https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/cart/

### model-viewer

La documentación soporta GLB/glTF, alt, poster, loading=lazy/eager, reveal manual, eventos load/error y controles. El plugin actual fija la versión CDN 4.4.0, carga el componente tras acción del usuario y presenta un estado de error. El paquete declara licencia Apache-2.0. Riesgo: el runtime depende de CDN externo y actualmente no está vendorizado ni lleva Subresource Integrity.

Fuentes:
- https://modelviewer.dev/docs/
- https://modelviewer.dev/examples/loading/
- https://github.com/google/model-viewer/blob/master/packages/model-viewer/package.json

### glTF / GLB

glTF 2.0 define el material PBR metallic-roughness; la especificación normaliza factores baseColor, metallic y roughness. No certifica que un objeto sea una réplica real, que los datos físicos sean correctos ni que la geometría sea visualmente convincente. El validador Khronos revisa estructura/formato; la aprobación de producto requiere inspección visual separada.

Fuentes:
- https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
- https://github.com/KhronosGroup/glTF-Sample-Viewer
- https://github.com/KhronosGroup/glTF-Sample-Viewer/blob/main/LICENSE.md

### Blender y producción de activos

El workflow V15 instala dependencias fijadas, genera 29 SKUs, descarga Blender 5.2.4, comprueba el checksum publicado y crea archivos .blend y previews Cycles. La salida sigue siendo prototipo hasta revisión de proporción, ergonomía, material y correspondencia con el objeto real.

### Coffee Lab / conocimiento técnico

Se reutiliza el modelo editorial V7 ya existente en el repositorio, pero se proyecta a un payload de aprendizaje separado que no incluye precios ni atributos de checkout. Las cápsulas CVA, Agtron y química del agua se basan en fuentes primarias/sectoriales; no equivalen a mediciones de Koffein. El CVA de SCA organiza evaluaciones física, descriptiva, afectiva y extrínseca; el contenido Agtron explica medición instrumental de color y el bloque de agua explica minerales/alcalinidad sin fijar valores de operación.

Fuentes:
- https://sca.coffee/value-assessment
- https://www.agtroninc.com/product-applications/coffee/
- https://www.agtroninc.com/s/M-BASIC-II-OM.pdf
- https://sca.coffee/sca-news/25/issue-21/what-color-is-your-coffee-37lk7
- https://sca.coffee/sca-news/news-from-our-partners/water-and-the-taste-of-coffee-ay9gh
- https://static1.squarespace.com/static/587af1d4db29d69a1a226b95/t/62d5e2682f806f1ecf0501d4/1658184296410/SCAE%2Bwater-standards.pdf

### WordPress

El plugin registra scripts con dependencias y una versión explícita, lo que permite cache busting. La nueva versión 0.3.2 mantiene el runtime principal vanilla JS y registra Match, Pairing y Coffee Lab como módulos separados del script base.

Fuente: https://developer.wordpress.org/reference/functions/wp_register_script/

### Accesibilidad y rendimiento

El diseño conserva alternativas estáticas y soporte de prefers-reduced-motion. W3C documenta la desactivación de animación no esencial iniciada por interacción como técnica para SC 2.3.3 (nivel AAA); esto no equivale a una certificación WCAG del sitio completo.

Objetivos de medición para el percentil 75, separados por móvil/escritorio: LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1. Aún no hay medición de campo de koffein.mx.

Fuentes:
- https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions
- https://web.dev/articles/vitals

## Repositorios del proyecto revisados

- feat/koffein-menu-digital-v15-3d-serviceware: base de experiencia y comercio con 62 productos, contratos de menú, fábrica de 29 utensilios y plugin.
- feat/automatic-utensil-factory-2026-12-07: contiene expansión PHOTO2GEOMETRY, materiales y control de calidad; rama divergente, no fusionar completa sin revisión.
- feat/koffein-food-beverage-asset-library-2026-12-06: catálogo de candidatos CC0, matriz de requisitos y pipeline de adquisición; sus gates de estructura pasaron, pero una corrida de generación de derivadas MikkTSpace falló.
- feat/neuro-motion-commerce-v13: contiene tienda de demo y rutas de prueba; separada del checkout real.

No se adoptan repositorios externos de alimentos o geometría sin validar licencia exacta, atribución, hash, compatibilidad y correspondencia del activo con el producto.

## Decisiones y límites

- No sumar dependencias solo por popularidad.
- Mantener WooCommerce como autoridad.
- No usar IA remota para recomendaciones básicas.
- Mantener 3D bajo demanda; priorizar fotografía/placeholder estable para el catálogo.
- No convertir referencias analógicas en réplicas exactas.
- Revalidar versiones y licencias antes de distribuir cada plugin ZIP.
