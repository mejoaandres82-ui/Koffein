# Koffein — estado de integraciones

| Integración | Estado | Evidencia / requisito |
|---|---|---|
| GitHub | Conectado | Rama feature, lectura/escritura y Actions |
| WordPress plugin | Candidato 0.3.3 | CI 47784846602: 40/40 tests y ZIP preview íntegro; build V15 push 47783512658: ZIP completo de 38,266,527 bytes |
| WooCommerce Store API | Código integrado | Sesión, Nonce/Cart-Token; requiere URL de staging y smoke tests reales |
| Pago | Externo / pendiente | Proveedor, sandbox y webhooks configurados por Koffein |
| Catálogo/precios | Parcial | 62 registros transcritos; WooCommerce authoritative |
| Menú 3D | Generado y persistido | 62 GLB conceptuales + 62 posters; manifiesto 62/62; todos sin aprobación comercial |
| Serviceware 3D | Generado y persistido | 29 GLB + 29 renders Cycles; mapeo 62 productos / 29 utensilios; prototipos no equivalen a vajilla real |
| Blender | Build aprobado en Actions | Blender 5.2.4 con checksum; run 47783512658 PASS |
| model-viewer | CDN | Google CDN 4.4.0; revisar disponibilidad/CSP/SRI |
| Analítica | Local/consentida | Eventos dataLayer solo tras CMP; no colector/dashboard persistente |
| Coffee Lab | UI 0.3.3 integrada | 27 fichas, 3 cafés de origen y 3 conceptos técnicos; payload aislado sin precios transcritos ni recetas confirmadas |
| Pairing | Motor probado; reglas vacías | Solo relaciones aprobadas y productos vivos WooCommerce; no genera descuentos |
| Favoritos | Implementación local 0.3.3 | 8 tests de contrato dentro del conjunto 40/40; máximo 100 slugs/dispositivo; no cuenta, sincronización ni loyalty |
| Membership/Loyalty | Pendiente | Backend/ledger y reglas reales |
| CRM | No conectado | Proveedor/credenciales no suministrados |
| Inventario y cocina | No conectado | Pertenecen a sistemas operativos reales, no al prototipo de menú |
| NODALTRA multi-tenant | Diseño posterior | Separar Core y tenant config después de validar Koffein |

## Evidencia de activos V15

La ejecución 47783512658 terminó correctamente, generó y sincronizó:
- 62 modelos conceptuales de producto y 62 posters JPG.
- 29 modelos de vajilla/equipo GLB y 29 renders PNG de Blender/Cycles.
- 62 asignaciones de menú a 29 utensilios.
- Catálogo V15 de 62 productos en el directorio de assets del plugin.

Commit que persiste el resultado: 015e9ba930f1c83902488eeeb8eee09dd47994d8.

Los conceptos/prototipos están etiquetados como no aprobados. El build no representa aprobación visual, ergonómica, material o comercial.

## Dependencias externas para producción

- URL HTTPS de staging WordPress.
- Acceso administrador temporal o proceso de despliegue del responsable.
- WooCommerce activo y catálogo/variaciones sincronizados.
- Proveedor de pagos configurado en sandbox.
- Ajustes reales de impuestos, entrega/recogida, cupones y checkout.
- Consent Management Platform y textos legales revisados.
- Aprobación de productos, imágenes, modelos, ingredientes y menú.

No se requieren consumer_secret ni llaves REST administrativas para el flujo de cliente Store API actual.
