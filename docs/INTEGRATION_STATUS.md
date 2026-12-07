# Koffein — estado de integraciones

| Integración | Estado | Evidencia / requisito |
|---|---|---|
| GitHub | Conectado | Rama feature, lectura/escritura y Actions |
| WordPress plugin | Candidato 0.3.1 | ZIP generado por Actions; falta instalarlo en staging |
| WooCommerce Store API | Código integrado | Sesión, Nonce/Cart-Token; requiere URL y smoke tests reales |
| Pago | Externo / pendiente | Proveedor, sandbox y webhooks configurados por Koffein |
| Catálogo/precios | Parcial | 62 registros transcritos; WooCommerce authoritative |
| Menú 3D | Build automatizado | Conceptos pendientes de revisión; output persistido debe confirmarse tras Actions |
| Serviceware 3D | Build automatizado | 29 prototipos, no equivalen a vajilla real |
| Blender | Actions runner | Blender 5.2.4 con checksum |
| model-viewer | CDN | Google CDN 4.4.0; revisar disponibilidad/CSP/SRI |
| Analítica | Local/consentida | dataLayer externo solo tras CMP; no colector/dashboard |
| Coffee Lab | Documentación | Falta UI integrada y validar lotes/recetas |
| Pairing | Motor implementado; registro de reglas vacío | Solo mostrará relaciones aprobadas y productos vivos WooCommerce; no genera descuentos || Pairing | Pendiente | Faltan reglas aprobadas por Koffein |
| Membership/Loyalty | Pendiente | Backend/ledger, reglas, consentimiento |
| CRM | No conectado | Proveedor/credenciales no suministrados |
| Inventario y cocina | No conectado | Pertenecen a sistemas operativos reales, no al prototipo de menú |
| NODALTRA multi-tenant | Diseño posterior | Separar Core y tenant config después de validar Koffein |

## Dependencias externas para producción

- URL HTTPS de staging WordPress.
- Acceso administrador temporal o proceso de despliegue del responsable.
- WooCommerce activo y catálogo/variaciones sincronizados.
- Proveedor de pagos configurado en sandbox.
- Ajustes reales de impuestos, entrega/recogida, cupones y checkout.
- Consent Management Platform y textos legales revisados.
- Aprobación de productos, imágenes, modelos, ingredientes y menú.

No se requieren consumer_secret ni llaves REST administrativas para el flujo de cliente Store API actual.
