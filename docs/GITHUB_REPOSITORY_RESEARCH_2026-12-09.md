# Investigación de repositorios para el ecosistema Koffein

**Corte:** 9 de diciembre de 2026. Los conteos de estrellas son una fotografía de ese día y cambian constantemente. La selección pondera estrellas, actividad, licencia y ajuste al negocio; las estrellas no prueban por sí solas calidad, seguridad ni madurez.

## Decisión ejecutiva

Koffein debe tener tres aplicaciones independientes y conectadas por datos y reglas comunes:

1. **Store:** experiencia de marca y venta de café en grano. La tienda oficial de Koffein ya muestra café, presentaciones y flujo de carrito. Mantener WooCommerce como fuente comercial actual; crear una experiencia premium separada que consuma su API de cliente.
2. **Menu:** evolución de la aplicación digital existente para bebidas, alimentos, cafés, extras, recomendaciones, especificaciones y QR. No convertir automáticamente la carta de 62 productos en inventario comercial de la tienda.
3. **Control:** aplicación privada para POS, mesas, comandas, cocina, inventario, recetas, compras, proveedores, costos, merma, caja, personal, auditoría y manual de operación.

No recomiendo migrar ahora de WooCommerce a Medusa: duplicaría el motor comercial ya instalado. Medusa queda como opción futura si Koffein necesita marketplace, múltiples canales complejos o independencia completa de WordPress.

## 1. Comercio / tienda

| Repositorio | Estrellas | Licencia | Decisión |
|---|---:|---|---|
| medusajs/medusa | 37,726 | MIT para core; módulos Enterprise identificados aparte | Mejor referencia headless TypeScript para una futura plataforma de comercio propia. |
| medusajs/dtc-starter | 184 | MIT | Starter actual para DTC con Next.js, catálogo, variantes, carrito, checkout y cuentas. |
| saleor/saleor | 23,643 | BSD-3-Clause | Alternativa madura GraphQL/headless; storefront separado tiene unas 1,658 estrellas. |
| woocommerce/woocommerce | 10,623 | GPL-2.0 | Elegido como fuente de verdad mientras la tienda de Koffein siga en WooCommerce. |
| mercadopago/cart-woocommerce | 97 | GPL-2.0 | Plugin oficial de Mercado Pago. Revisar qué gateway está configurado antes de cambiar pagos. |

**Implementación Store:** Next.js + React + TypeScript para SEO y páginas de producto, componentes propios sobre shadcn/ui/Radix, WooCommerce Store API para catálogo, carrito y checkout. El backend actual de WooCommerce conserva precio, variaciones, stock publicado y pagos. Para carrito headless, usar Cart-Token o sesión permitida por WooCommerce. Nunca exponer claves administrativas en el navegador. El gateway configurado en la tienda sigue procesando el pago.

### Shortlist adicional: storefront Next.js específico para WooCommerce

La búsqueda adicional encontró pocos starters con adopción demostrable. No hay en esta shortlist un starter de WooCommerce headless con comunidad comparable a los principales frameworks de comercio o UI.

| Repositorio | Estrellas aprox. al corte | Observación | Decisión |
|---|---:|---|---|
| [vakulkin/nextjs-woocommerce](https://github.com/vakulkin/nextjs-woocommerce) | 15 | Next.js 16, React 19, WooCommerce Store API, ISR, Zustand, Zod, Server Actions, wishlist, cart y checkout. README declara Stripe Checkout y webhooks. La ficha consultada no muestra una licencia declarada. | **Referencia técnica para estudiar patrones**, no copiar el código ni el gateway. Exigir licencia explícita y adaptar pagos al gateway actual de Koffein. |
| [Onixaz/nextjs-woocommerce-storefront](https://github.com/Onixaz/nextjs-woocommerce-storefront) | 99 | Next.js + WooCommerce REST API; último push observado en 2023. | No elegido por antigüedad de código. |
| [cocart-headless/cocart-template-nextjs](https://github.com/cocart-headless/cocart-template-nextjs) | 0 | Template headless sobre CoCart/Next.js, actividad observada en 2026. | Revisar si la tienda ya usa CoCart; no introducir un plugin/backend adicional solo por el starter. |
| [lanz-2024/nextjs-headless-storefront](https://github.com/lanz-2024/nextjs-headless-storefront) | 0 | Next.js 16, adapter WooCommerce/Shopify, ISR y Zustand. | Demasiado poca adopción para tomarlo como cimiento sin auditoría propia. |

**Conclusión para Store:** el camino más seguro es construir un frontend Next.js propio sobre la API oficial de WooCommerce, reutilizando patrones del starter de 15 estrellas solo tras revisar licencia, checkout y seguridad. No se cambia el gateway a Stripe por conveniencia de un starter.

## 2. Menú / experiencia QR

| Repositorio | Estrellas | Licencia | Uso |
|---|---:|---|---|
| tastyigniter/TastyIgniter | 3,903 | MIT | Referencia funcional de pedidos online, reservas y operaciones de restaurante. |
| FreeOpenSourcePOS/FloCafe | 229 | MIT | Referencia de POS, KDS, mesas, modificadores, recetas e inventario offline-first. |
| Raktim94/orderrestro | 325 | AGPL-3.0 | Checklist de cobertura funcional: POS, KDS, reservas, QR, inventario, personal y multi-sucursal. No copiar sin aceptar obligaciones AGPL; sus pagos UPI/GST son de India. |
| medusajs/medusa-eats | 269 | MIT | Referencia de flujo de delivery; no es la base principal. |

**Implementación Menu:** conservar la app actual y el catálogo V15 como punto de partida. El cliente puede explorar, filtrar, buscar, guardar favoritos y recibir recomendaciones basadas en datos expresos. La fase QR enviará un pedido a Control con mesa y estado; el navegador nunca descuenta inventario ni confirma pagos. Las especificaciones alimentarias no validadas permanecen «Por confirmar».

## 3. Control / operación del restaurante

| Repositorio | Estrellas | Licencia | Uso |
|---|---:|---|---|
| FreeOpenSourcePOS/FloCafe | 229 | MIT | Primer candidato de código base: offline-first, SQLite, Express, WebSockets y renderer Next.js/React; POS, KDS, mesas, mesero, recetas, existencias, merma, impresión y respaldo. |
| Raktim94/orderrestro | 325 | AGPL-3.0 | Referencia de módulos, no base de código sin revisión de licencia. |
| frappe/erpnext | 42,015 | GPL-3.0 | Referencia de procesos de compras, proveedores, almacén, contabilidad y manufactura; pesado para el piloto. |
| odoo/odoo | 56,404 | Revisar edición y licencia de cada módulo | Suite amplia de POS, inventario, almacén, contabilidad, CRM y RR. HH.; no seleccionado como base directa. |
| satisfecho/pos | 72 | Revisar licencia antes de reutilizar | Referencia adicional para POS multi-tenant, KDS, turnos, inventario y compras. |

**Decisión Control:** hacer primero un spike de FloCafe, no un fork ciego. Validar compras/proveedores, recepción de mercancía, fiscalidad mexicana, permisos por acción, backups, integración de QR remoto y seguridad. Su arquitectura local-first es valiosa para que caja y cocina sigan operando si se cae Internet. Añadir abastecimiento y manuales si no están cubiertos.

Módulos mínimos: servicio/POS; KDS; inventario; recetas y costos; proveedores y compras; recepción; merma; caja y finanzas; personal/permisos; auditoría; manual vivo con procedimientos de apertura, preparación, servicio, recepción, inventario, limpieza, cierre y contingencias.

## 4. UI, datos y animación

| Repositorio | Estrellas | Licencia | Aplicación |
|---|---:|---|---|
| shadcn-ui/ui | 130,354 | MIT | Componentes personalizables; no usar el tema por defecto sin dirección de arte propia. |
| TanStack/query | 50,897 | MIT | Caché, sincronización, reintentos y estados de APIs. |
| TanStack/table | 28,774 | MIT | Tablas de inventario, compras, movimientos, ventas y auditoría. |
| radix-ui/primitives | 19,829 | MIT | Primitivas accesibles: diálogos, menús, tabs, popovers, selects. |
| motiondivision/motion | 36,243 | MIT | Microinteracciones, gestos y transiciones de UI. |
| greensock/GSAP | 32,074 | Verificar licencia de la versión fijada | Secuencias editoriales, SVG y scroll storytelling; el repositorio indica que sus plugins son gratis. |
| darkroomengineering/lenis | 17,731 | MIT | Scroll suave opcional en la web editorial; no forzarlo en paneles operativos. |
| LottieFiles/dotlottie-web | 978 | MIT | Reproductor 2D .lottie/.json con WebAssembly; usar pocas animaciones originales y aprobadas. |
| rive-app/rive-wasm | 1,059 | MIT para runtime | Estados interactivos si se crean assets .riv; revisar por separado las condiciones de autoría. |

**Política de motion:** GSAP para narrativa de Store; Motion para microinteracciones; dotLottie solo para piezas de marca. Lenis queda opcional. No sumar varias librerías que resuelven lo mismo. Toda animación debe respetar reduced-motion, pausarse offscreen cuando sea posible, tener fallback estático y nunca retrasar lectura, pedido o checkout. No usar Three.js/React Three Fiber ni volver a introducir modelos 3D en este piloto.

## 5. Arquitectura y límites entre las tres aplicaciones

- **Store** publica los productos de café en grano y utiliza WooCommerce como autoridad de comercio.
- **Menu** publica bebidas y alimentos del local y, al habilitar QR, crea pedidos de servicio.
- **Control** es la autoridad de operación: precios aprobados del menú, modificadores, recetas, consumo de ingredientes, caja, comandas y permisos.
- El catálogo comparte IDs y descripciones base, pero cada canal puede tener disponibilidad, presentación, precio y reglas diferentes.
- Los precios de compra y venta, impuestos, pagos, descuentos e inventario se calculan/validan en servidor.
- Los movimientos de inventario deben tener ledger auditable e idempotencia; no descontar dos veces una receta por reintentos.
- La cuenta de mesa no se cierra con tickets pendientes o pagos sin conciliar.
- Control debe funcionar local-first en caja/cocina; la conexión externa usa una cola de sincronización con autenticación, no un puerto local expuesto a Internet.
- Aplicaciones públicas se alojan en Cloudflare; Control queda en red local o detrás de Cloudflare Access/Tunnel correctamente autenticado. No publicar el POS de manera abierta.

## 6. Secuencia de implementación

1. **Fundación:** contratos de producto, variante, precio, disponibilidad, receta, movimiento de inventario, pedido, ticket, pago y auditoría.
2. **Store:** nueva presentación premium de la tienda real, WooCommerce Store API, variaciones y prueba real de carrito/checkout con el gateway existente.
3. **Menu:** preservar la experiencia y conectar pedido QR a Control, primero en modo de prueba, sin tocar inventario real.
4. **Control:** evaluar FloCafe, elegir los módulos reutilizables, añadir compras/proveedores y fiscalidad mexicana, y completar el manual operativo.
5. **Integración:** pedido → ticket → preparación → entrega → pago → movimiento de inventario, con pruebas de reintento, cancelación y operación offline.
6. **Producción:** probar con datos de Koffein, validar precios/recetas con el establecimiento, revisar seguridad, respaldos y procedimientos de recuperación.

## 7. Riesgos de licencias

MIT/BSD permiten reutilización respetando avisos. GPL/AGPL requieren revisión legal antes de integrar código en un producto propietario o servicio modificado. ERPNext declara GPL-3.0; OrderRestro y OCA POS declaran AGPL-3.0; WooCommerce y el plugin oficial de Mercado Pago declaran GPL-2.0. Medusa declara core MIT y módulos Enterprise con condiciones comerciales. La licencia del reproductor no concede automáticamente derechos sobre fotografías, tipografías, modelos, música o archivos de animación.

## Fuentes

- https://github.com/medusajs/medusa
- https://github.com/medusajs/dtc-starter
- https://github.com/saleor/saleor
- https://github.com/saleor/storefront
- https://github.com/woocommerce/woocommerce
- https://developer.woocommerce.com/docs/apis/store-api/
- https://developer.woocommerce.com/docs/apis/store-api/cart-tokens/
- https://github.com/mercadopago/cart-woocommerce
- https://github.com/TastyIgniter/TastyIgniter
- https://github.com/FreeOpenSourcePOS/FloCafe
- https://github.com/Raktim94/orderrestro
- https://github.com/frappe/erpnext
- https://github.com/odoo/odoo
- https://github.com/shadcn-ui/ui
- https://github.com/radix-ui/primitives
- https://github.com/TanStack/query
- https://github.com/TanStack/table
- https://github.com/motiondivision/motion
- https://github.com/greensock/GSAP
- https://github.com/darkroomengineering/lenis
- https://github.com/LottieFiles/dotlottie-web
- https://github.com/rive-app/rive-wasm
