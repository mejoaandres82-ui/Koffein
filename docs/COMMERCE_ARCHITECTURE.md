# Koffein — arquitectura de comercio del prototipo

## Alcance

Este documento describe exclusivamente el adaptador experimental de comercio incluido en el prototipo Koffein. **No define el modelo comercial de NODALTRA y no significa que se vaya a vender o desplegar un plugin WordPress.**

WordPress/WooCommerce se utilizó como entorno disponible para probar un recorrido de catálogo y compra. Es una implementación sustituible, no el núcleo del producto futuro.

## Flujo que existe en el prototipo

Visitante → shortcode WordPress → catálogo transcrito de 62 registros + consulta Store API → coincidencia por woocommerceSlug → ficha/filtros → CTA según stock/comprabilidad/variación → Store API cart → checkout WooCommerce.

El flujo está acoplado al adaptador WordPress/WooCommerce en esta versión. No afirmar que los motores están completamente extraídos o desacoplados: esa tarea pertenece a la futura integración con NODALTRA.

## Reglas de compra del adaptador

- Producto simple: puede añadirse cuando existe objeto Store API, está en stock y es comprable.
- Producto variable: se envía a su ficha para seleccionar atributos.
- Producto sin coincidencia exacta: no se inventa ID ni una compra directa.
- Agotado: se informa; no se intenta añadir.
- Precio transcrito: nunca sustituye al precio autoritativo del adaptador.
- Carrito: los importes provienen de la respuesta viva del carrito.
- Pago: un clic o abrir checkout no significa que se haya pagado.

Estas reglas son contratos probados en el contexto WooCommerce; NODALTRA deberá implementar sus propias reglas y fuente autoritativa.

## Smart Pairing

El prototipo contiene un motor determinista y un registro de reglas vacío por defecto. Para habilitar una relación requiere aprobación humana, responsable, fecha, razón y productos identificados. Rechaza descuentos y sobrescrituras de precio.

La lógica de aprobación es reutilizable como patrón. La comprobación de stock/precio mediante WooCommerce es específica del adaptador y deberá sustituirse por el servicio de comercio de NODALTRA.

## Lo que todavía no existe

- Backend propio de NODALTRA conectado al prototipo.
- Interfaces/puertos extraídos de WooCommerce.
- Multi-tenancy y sucursales.
- Persistencia de pedidos, clientes, membresía o loyalty propia.
- Inventario, cocina, pickup/delivery o CRM conectado.
- Idempotencia y procesamiento de pedidos en un backend de NODALTRA.
- Pruebas de staging, transacciones o pagos reales.

## Reutilización futura

Cuando NODALTRA esté listo, la extracción deberá depender de interfaces de dominio como:

- `CatalogPort`: consultar productos y variantes del tenant/sucursal.
- `CommercePort`: consultar oferta, precio, moneda y disponibilidad.
- `CartPort`: crear/actualizar carrito y validar cantidades.
- `OrderPort`: confirmar pedido y consultar estados.
- `RecommendationPolicy`: producir resultados explicables sin cambiar precio.
- `PairingPolicy`: servir únicamente relaciones aprobadas.
- `AssetRegistryPort`: entregar assets autorizados y su estado.

Los identificadores WooCommerce vivirán en un adaptador o tabla de mapeo externo; nunca serán la identidad primaria del producto en NODALTRA. La implementación concreta debe ajustarse al diseño existente de NODALTRA cuando esté disponible, sin crear ahora interfaces ficticias ni un segundo backend.

## Regla de continuidad

Conservar el adaptador como evidencia y referencia técnica. No invertir ahora en ampliarlo como producto WordPress. Retomar la experiencia desde los contratos de NODALTRA cuando la plataforma exista.
