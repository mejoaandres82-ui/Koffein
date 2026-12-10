# NODALTRA — stack gratuito y línea base de rendimiento

**Decisión:** 10 de diciembre de 2026.

## Stack

| Capa | Selección | Función |
|---|---|---|
| Entrega web | Cloudflare Workers Static Assets | HTML/CSS/JS/medios desde edge |
| API | Cloudflare Workers + Hono | HTTP breve, auth, permisos, comandos |
| Build | Vite + Cloudflare Vite plugin | Árbol muerto, chunks y assets con hash |
| Base de datos | Supabase PostgreSQL Free (piloto de baja carga) | Datos transaccionales |
| Conexión | Cloudflare Hyperdrive | Pooling y caché opcional de lecturas |
| Identidad | Supabase Auth + JWT asimétrico/JWKS | Passwords y rotación de sesiones |
| Archivos | Cloudflare R2 | Medios, exportaciones y backups |
| Proyección | Cron + Outbox/Inbox PostgreSQL | Procesamiento KDS |
| Calidad | node:test, Playwright, Lighthouse, k6 | Contratos, navegador, rendimiento y carga |

Es una solución sin costo inicial dentro de las cuotas gratuitas, no infraestructura ilimitada ni SLA gratuito. Supabase Free puede pausar proyectos inactivos y no incluye backup diario automático. Workers Free tiene un presupuesto finito de CPU y solicitudes.

## Velocidad por diseño

1. Vite compila y divide por rutas; archivos hashados se sirven directamente desde Static Assets, sin forzar cada request al Worker.
2. La primera pintura no depende de consultar PostgreSQL.
3. El API Worker es pequeño; usa Hono y reduce round-trips.
4. Hyperdrive administra el pool de conexiones al origen. El Worker crea clientes pg efímeros por operación; no mantiene un pool global.
5. Lecturas de permisos, stock, pedidos, precios para confirmar pedidos, caja y pagos son frescas.
6. Caché solo en lecturas públicas tolerantes a staleness, después de diseñar invalidación y medición.
7. Cuando se elija región de PostgreSQL, colocar cómputo de Cloudflare cerca del origen. Hyperdrive no configura placement por sí mismo.
8. KDS obtiene tickets y pedidos entrantes con una sola sentencia y una sola petición de lectura.
9. Evitar bundles globales, N+1, crypto pesada síncrona, imágenes procesadas en Worker y payloads sin límite.

## Presupuestos de ingeniería (metas, no resultados medidos)

- JavaScript inicial principal: <=150 KB gzip.
- CSS crítico: <=30 KB gzip.
- LCP: <=2.5 s en p75.
- INP: <=200 ms en p75.
- CLS: <=0.1 en p75.
- API lectura p95: <=300 ms desde Querétaro.
- API escritura p95: <=500 ms desde Querétaro.
- Cero stale reads para permisos, stock, importes, caja y confirmación de pago.
- Una llamada de lectura KDS por polling, con respuesta limitada.

## Seguridad

- No service_role en navegador ni Worker.
- JWT verificado localmente contra JWKS asimétrico, issuer y audience.
- Cookies HttpOnly, Secure, SameSite=Strict; Origin exacto en rutas mutables; API same-site.
- Tenant/location del cliente nunca se consideran autoridad: membership, sucursal activa y permiso se verifican en PostgreSQL.
- El actor viene del JWT; envelope rechaza user/tenant/actor/permissions suministrados por el cliente.
- Runtime PostgreSQL: NOSUPERUSER, NOBYPASSRLS, no owner de tablas protegidas.
- Catálogo: HMAC timestamped, ámbito desde configuración, snapshot completo y transaccional.
- Control local SQLite permanece loopback-only.

## Bloqueos de despliegue

- Migraciones 001–009 preparan el modelo de acceso de la base.
- El Worker expone auth, bootstrap, commands, dispositivos, KDS reads y catálogo firmado.
- La proyección programada se configura para un tenant/location piloto; antes de incorporar múltiples negocios se necesita scheduler global seguro.
- La cuenta Cloudflare conectada actualmente no tiene Hyperdrive; no hay proyecto PostgreSQL ni credenciales proporcionadas. No desplegar el API hasta provisionar DB, aplicar migraciones y verificar roles.
- Se incluyen workflow de backup PostgreSQL cifrado a R2 y script de restauración con bloqueo destructivo; están inactivos hasta configurar secretos Supabase/R2 y probar una restauración. Pagos, CFDI/PAC, consumo de stock, alertas y herramientas operativas DLQ quedan fuera de esta entrega.

## Validación de rendimiento

Medir desde Querétaro con conexiones frías y calientes, escritorio y red móvil: TTFB, LCP, INP, CLS, CPU Worker, tiempo Hyperdrive y consultas SQL. Playwright se ejecuta contra el origen real. k6 solo en entorno de pruebas con datos sintéticos. Registrar p50/p95/p99 y error rate. No declarar objetivos alcanzados sin métricas adjuntas al PR.