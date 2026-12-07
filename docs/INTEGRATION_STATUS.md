# Koffein — estado de integraciones y activos

**Interpretación:** este repositorio es un prototipo/caso de referencia para una futura vertical NODALTRA. No es una oferta de plugin WordPress ni un despliegue comercial.

| Área | Estado real | Límite |
|---|---|---|
| GitHub | Conectado | Fuente de código, documentación, workflows y activos |
| WordPress | Adaptador experimental 0.3.3 | No es producto de venta ni arquitectura destino |
| WooCommerce Store API | Integrada en el adaptador | No se ha probado contra staging/producción real |
| Pago | No conectado de forma validada | Sin sandbox ni transacción probada |
| Catálogo | 62 registros transcritos | Faltan validaciones de negocio; no es un catálogo Core |
| Menú 3D | 62 GLB conceptuales + 62 posters | Generados, sin aprobación comercial/visual |
| Serviceware 3D | 29 GLB + 29 renders Cycles | Prototipos no aprobados; no equivalen a vajilla real |
| Pipeline Blender | Build verificado en Actions | Reproducibilidad técnica, no control de calidad físico |
| Koffein Match | Motor determinista probado | Aún dentro del prototipo; extracción futura pendiente |
| Smart Pairing | Motor probado, reglas vacías | Requiere aprobaciones comerciales; extracción futura pendiente |
| Coffee Lab | UI/payload modular integrado | Contenido editorial pendiente de revisión de Koffein |
| Favoritos | Locales por dispositivo | No son cuentas, fidelidad ni sincronización |
| Analítica | Eventos locales/consentidos | Sin colector ni dashboard persistente |
| CRM, inventario y cocina | No conectados | No simular integraciones |
| NODALTRA Core | No conectado | Se integrará cuando exista una base de plataforma funcional |

## Evidencia de validación técnica

- Run V15 push: 47783512658 — build integral completado.
- 62 modelos de producto y 62 posters JPG generados.
- 29 modelos de vajilla/equipo y 29 renders PNG de Blender/Cycles generados.
- 62 asignaciones de menú a 29 utensilios.
- Catálogo V15 de 62 productos sincronizado al paquete del adaptador.
- Commit de persistencia: 015e9ba930f1c83902488eeeb8eee09dd47994d8.
- Validación Premium Experience: 40/40 tests; sintaxis JS/PHP y sincronización Coffee Lab validadas.
- ZIP de plugin generado íntegro por GitHub Actions.

Los tests verifican contratos del prototipo; no equivalen a QA de producción, pruebas de compra real ni validación comercial.

## Dependencias que no se deben construir ahora

No hacen falta para preservar el activo: staging de venta, pagos, CRM, backend propio, analytics de pago, base de datos, membership o multi-tenancy. No se deben contratar con el presupuesto actual.

## Condiciones para la futura integración NODALTRA

Retomar solo cuando NODALTRA disponga de contratos estables para tenant/sucursal, catálogo, precios/disponibilidad y pedidos. Después se extraerán los motores reutilizables y se reemplazará el adaptador WooCommerce por puertos de NODALTRA.
