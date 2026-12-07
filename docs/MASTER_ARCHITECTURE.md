# Koffein Premium Experience Engine — arquitectura de referencia

**Snapshot:** 2026-12-07  
**Rama:** feat/koffein-premium-experience-engine-2026-12-07  
**Versión del adaptador experimental:** 0.3.4  
**Estado del activo:** candidato técnico para piloto de implementación supervisada; no producción.  
**Objetivo futuro:** reutilización como vertical de experiencia dentro de NODALTRA Restaurant OS.

## Misión

Koffein es un caso de referencia para investigar y conservar una experiencia premium de catálogo, descubrimiento, contenido educativo, visualización 3D y comercio para cafeterías/restaurantes.

No se está creando para vender un plugin WordPress autoinstalable ni un SaaS. Puede ofrecerse como servicio de implementación piloto, con staging, conciliación del catálogo, pruebas de compra y aceptación del negocio antes de cualquier publicación. WordPress/WooCommerce es solo el host y adaptador de una iteración técnica. No es la arquitectura de destino ni una dependencia que NODALTRA deba adoptar.

El objetivo es preservar los aprendizajes, motores, activos y contratos para retomarlos cuando NODALTRA tenga una base funcional.

## Situación actual: prototipo, no plataforma

La implementación presente incluye una capa WordPress, JavaScript/CSS, catálogos JSON, manifiestos 3D y reglas de experiencia. El adaptador conecta parte del flujo con WooCommerce Store API.

Esto demuestra que ciertos recorridos y contratos pueden ejecutarse en ese entorno. No demuestra que exista un backend propio, un producto SaaS, un sistema multi-tenant, una operación de restaurante conectada ni un despliegue de producción.

## Componentes presentes

1. **Experiencia:** interfaz HTML/CSS/JavaScript con navegación, búsqueda, filtros, fichas, favoritos locales y capas opcionales.
2. **Catálogo editorial:** transcripción V15 de 62 productos con procedencia y estados pendientes/conflictivos conservados.
3. **Adaptador de comercio experimental:** WooCommerce Store API para precio/stock/variantes/carrito/checkout en esta implementación. No define el futuro comercio Core.
4. **Activos visuales:** manifiestos para conceptos de menú y prototipos de vajilla/equipo.
5. **Discovery:** Koffein Match utiliza categorías explícitas y razones deterministas.
6. **Pairing:** motor basado en reglas aprobadas; el registro vacío evita recomendaciones no autorizadas.
7. **Contenido:** Coffee Lab modular con 27 fichas de preparación, 3 cafés de origen y 3 conceptos técnicos.
8. **Medición:** eventos de experiencia y envío a dataLayer sujeto a consentimiento; no existe colector persistente.
9. **Automatización:** GitHub Actions para pruebas, generación, sincronización y empaquetado.

## Autoridad de datos en el prototipo

| Dominio | Autoridad actual del prototipo |
|---|---|
| Nombres/categorías transcritos | Catálogo V15 y registro de procedencia |
| Precio, stock y variantes en el adaptador | WooCommerce Store API |
| Carrito/checkout en el adaptador | WooCommerce |
| Aprobación de GLB | Manifiesto de aprobaciones de activos |
| Marca y contenido Koffein | Responsable de Koffein |
| Aprobación visual/ergonómica/material | Revisión humana pendiente |

Esta tabla describe el prototipo, no el diseño de NODALTRA.

## Reglas de conservación de activos

- Los 62 modelos de menú son conceptos generados, no réplicas verificadas.
- Los 29 modelos de serviceware son prototipos, no vajilla medida o aprobada.
- Cada asset debe conservar procedencia, licencia, checksum, estado de aprobación y vínculo al SKU de referencia.
- La generación exitosa no equivale a aprobación comercial.
- Los datos de ejemplo deben identificarse como DEMO/SIMULACIÓN/POR CONFIRMAR.

## Separación futura para NODALTRA

Cuando exista una base de NODALTRA, los módulos reutilizables deberán desacoplarse de WordPress mediante contratos/puertos para:

- Contexto de tenant y sucursal.
- Catálogo, categorías y variantes.
- Oferta, precio, disponibilidad y elegibilidad.
- Carrito, pedido y estado de compra.
- Reglas aprobadas de recomendación y pairing.
- Registro de activos visuales y aprobación.
- Contenido educativo/editorial.
- Eventos de experiencia y consentimiento.

Los IDs y detalles WordPress/WooCommerce deben permanecer en el adaptador actual. Los motores genéricos no deben depender de ellos. Esta separación es una dirección de diseño para la futura extracción, no una capacidad multi-tenant ya terminada.

## Restricciones actuales

Con presupuesto cero:
- No construir backend nuevo ni infraestructura SaaS.
- No contratar hosting, base de datos, analytics o servicios externos pagados.
- No implementar CRM, lealtad real, cuentas o sincronización multi-dispositivo.
- No desplegar ni vender el plugin.
- No integrar datos de pedidos/inventario/cocina que no estén conectados.
- No duplicar la arquitectura de NODALTRA antes de que exista.

## Próxima frontera

**Ahora:** preservar código, pruebas, manifiestos, licencias y evidencia; mantener los límites del prototipo claros.

**Después:** cuando NODALTRA tenga contratos estables para tenant/sucursal, catálogo, comercio y pedidos, revisar este repositorio y portar las capacidades que realmente encajen.

**Escala:** probar con Koffein como primer tenant de referencia y luego con un segundo negocio aislado, sin copiar marca ni datos entre tenants.

Ver también: [Estrategia de reutilización NODALTRA](NODALTRA_REUSE_STRATEGY.md).


## Separación del sistema operativo futuro

Este documento se limita al **Premium Experience Engine y al release candidate 0.3.4**. No describe POS, caja, KDS, inventario, compras ni finanzas operativas.

La arquitectura objetivo más amplia está documentada en:
- [Koffein Café OS](KOFFEIN_CAFE_OS_ARCHITECTURE.md)
- [Flujos operativos](OPERATING_WORKFLOWS.md)
- [Modelo de dominio y API](DOMAIN_MODEL_AND_API_CONTRACTS.md)
- [Roadmap y aceptación](DELIVERY_ROADMAP_AND_ACCEPTANCE.md)

Esos documentos son especificaciones de diseño y roadmap; **no significan que exista un backend, API, base de datos operacional o módulos construidos**. La restricción de no construir infraestructura con presupuesto cero se mantiene para el estado actual. Una nueva fase de backend solo debe comenzar después del descubrimiento operacional, aprobación de alcance y presupuesto del cliente.
