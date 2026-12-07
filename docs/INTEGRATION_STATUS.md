# Koffein — estado de integraciones

| Integración | Estado | Evidencia / requisito |
|---|---|---|
| GitHub | Conectado | Rama feature, lectura/escritura y Actions |
| WordPress plugin | Candidato 0.3.3 | Integración Favorites local añadida; CI 0.3.3 pendiente; instalar solo tras staging |
| WooCommerce Store API | Código integrado | Sesión, Nonce/Cart-Token; requiere URL y smoke tests reales |
| Pago | Externo / pendiente | Proveedor, sandbox y webhooks configurados por Koffein |
| Catálogo/precios | Parcial | 62 registros transcritos; WooCommerce authoritative |
| Menú 3D | Build automatizado | Conceptos pendientes de revisión; output persistido debe confirmarse tras Actions |
| Serviceware 3D | Build automatizado | 29 prototipos, no equivalen a vajilla real |
| Blender | Actions runner | Blender 5.2.4 con checksum verificado; build integral de 29 prototipos aún en ejecución |
| model-viewer | CDN | Google CDN 4.4.0; revisar disponibilidad/CSP/SRI |
| Analítica | Local/consentida | dataLayer externo solo tras CMP; no colector/dashboard |
| Coffee Lab | UI 0.3.2; 27 fichas + 3 orígenes + 3 conceptos técnicos | Payload aislado y sync probado; aprendizaje opcional; revisión editorial y staging pendientes |
| Pairing | Motor probado en CI; registro de reglas vacío | Solo mostrará relaciones aprobadas y productos vivos WooCommerce; no genera descuentos |
| Favorites | Implementación local 0.3.3; suite de módulo añadida | Máximo 100 slugs/dispositivo; fallback memoria de sesión; no cuenta ni loyalty |
| Favoritos | Implementado localmente en plugin 0.3.3; 7 tests de módulo | Slugs validados en localStorage, máximo 100; sin cuenta/sincronización/ledger; CI nuevo pendiente |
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
