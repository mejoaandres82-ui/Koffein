# Koffein Premium Experience Engine — arquitectura maestra

**Snapshot:** 2026-12-07  
**Rama de integración:** feat/koffein-premium-experience-engine-2026-12-07  
**Plugin:** Koffein Coffee Experience 0.3.3  
**Estado:** candidata de integración; no desplegada.

## Misión del producto

La experiencia Koffein conecta descubrimiento, presentación de producto, comercio WooCommerce y contenido cultural en una sola interfaz. El catálogo original, los activos de marca y las decisiones comerciales permanecen bajo control de Koffein. NODALTRA reutilizará patrones y motores técnicos, no el contenido ni la identidad del establecimiento.

## Arquitectura operativa actual

1. **Capa de experiencia:** plugin WordPress con shortcode [koffein_experience], HTML semántico, CSS aislado bajo .kcx-root y JavaScript clásico con módulos globales pequeños.
2. **Catálogo editorial:** catalog/koffein-digital-menu.v15.json; 62 productos transcritos, procedencia y estados pending/conflict conservados.
3. **Comercio:** WooCommerce Store API. La tienda decide precio vigente, variantes, disponibilidad, carrito y checkout.
4. **Activos:** manifiestos JSON para conceptos de producto, utensilios y modelos aprobados. Los activos conceptuales/prototipos no se publican como réplicas verificadas.
5. **Descubrimiento:** Koffein Match usa categorías explícitas del menú y devuelve razones deterministas. No presupone un modelo IA ni inventa notas sensoriales.
6. **Medición:** eventos locales de experiencia; el envío a dataLayer depende de consentimiento explícito.
7. **Coffee Lab:** UI educativa conectada a un manifiesto separado con 27 fichas de preparación, 3 cafés de origen y 3 conceptos técnicos; no crea pedidos ni autoridad comercial.
8. **Automatización:** GitHub Actions valida, construye geometría, sincroniza manifiestos y empaqueta el plugin.

## Fuentes de verdad

| Dominio | Autoridad |
|---|---|
| Nombres, categorías y transcripción original | Menú fuente V15 y su registro de procedencia |
| Precio vigente, stock y comprabilidad | WooCommerce Store API |
| Variantes y su precio | Producto/variación de WooCommerce |
| Carrito y estado de compra | WooCommerce Store API |
| Pago y pedido confirmado | WooCommerce + proveedor configurado en el sitio |
| Aprobación de GLB público | catalog/kcx-product-asset-approvals.v1.json |
| Identidad y logotipo | Koffein; el plugin solo referencia activos existentes |
| Métricas | Eventos de experiencia con consentimiento aplicable |

Un poster, GLB, texto editorial o resultado de recomendación no puede reemplazar la fuente comercial.

## Límites de entorno

- **Producción:** no se ha verificado el despliegue en koffein.mx.
- **Staging:** requiere URL HTTPS, acceso WordPress administrador y WooCommerce activo.
- **Demo:** cualquier dato artificial debe etiquetarse DEMO/SIMULACIÓN; no se conecta a inventario, kitchen ni pagos.
- **Pendiente de validar:** recetas, notas sensoriales, alérgenos, variantes reales, disponibilidad y aprobaciones de activos.

## Mapa de módulos

| Módulo | Estado |
|---|---|
| Premium Digital Experience | Implementación candidata en plugin V15 |
| Product Engine | Pipeline de conceptos y prototipos; aprobación visual pendiente |
| Product Experience | Ficha, precio, estado y CTA WooCommerce disponibles |
| Koffein Match | Implementado con reglas explícitas y 11 pruebas propias |
| Smart Pairing / Upsell | Motor approval-gated integrado y probado; registro vacío hasta aprobación comercial |
| Product Configurator | Handoff a variaciones WooCommerce; configurador integrado pendiente |
| Coffee Lab | UI educativa integrada en plugin 0.3.3; payload aislado y opcional |
| Customer Experience | Menú, carrito y favoritos locales (máx. 100 slugs/dispositivo); historial/recompra backend pendientes |
| Membership / Loyalty | Pendiente; favoritos locales no son puntos ni membresía |
| Checkout | Handoff al checkout nativo; prueba de transacción staging pendiente |
| Commerce Intelligence | Eventos locales/consentidos; almacenamiento y dashboard pendientes |
| Experimentation | Hipótesis documentables; asignación A/B y análisis pendientes |
| Multi-tenant | No implementado en Koffein; extracción a NODALTRA posterior |

## Contratos de integración

- WordPress registra assets y controla el ciclo de carga.
- El JavaScript de Match recibe objetos de menú; nunca cambia precio, stock o pedido.
- Los CTA se muestran según el objeto vivo de WooCommerce.
- El publicador 3D solo acepta registros explícitamente aprobados con procedencia y checksum.
- El futuro adaptador NODALTRA debe implementar interfaces de catálogo y comercio sin copiar marca, contenidos ni datos de clientes de Koffein.

## Decisiones arquitectónicas

Se conserva PHP/WordPress + JavaScript/CSS nativos. No se introduce React, Three.js ni un backend adicional sin una necesidad demostrada. El visor model-viewer se carga como mejora progresiva y los modelos se abren por acción explícita. La experiencia debe seguir permitiendo consultar la carta y comprar aunque falle WebGL.

## Próxima frontera

Completar y persistir el paquete generado V15, validar el plugin en staging HTTPS, aprobar datos y activos con Koffein, verificar la compra real de principio a fin y después aprobar reglas reales de pairing, añadir analítica persistente y retención.
