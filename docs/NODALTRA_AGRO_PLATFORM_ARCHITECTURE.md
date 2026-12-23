# NODALTRA Agro — arquitectura de plataforma

**Estado:** arquitectura ejecutable en expansión. La rama de referencia es `feat/nodaltra-agro-producer-buyer-network`; promoción a producción permanece bloqueada por backup y credenciales. Esta arquitectura excluye la vertical de restaurantes.

## 1. Decisión arquitectónica

NODALTRA debe operar como un **modular monolith multi-tenant con contratos de dominio explícitos**, no como una colección prematura de microservicios. La primera carga comercial exige consistencia transaccional entre inventario, reservas, pedidos y despachos; separar esos flujos antes de tener volumen y equipos independientes agregaría latencia, operación y puntos de fallo.

- **Edge/API:** Cloudflare Worker con Hono para APIs autenticadas, validación, rate limiting y enrutamiento.
- **Identidad:** Supabase Auth emite la identidad; NODALTRA resuelve membresías, permisos RBAC y scope de organización/sucursal.
- **Fuente de verdad:** PostgreSQL en Supabase; Hyperdrive es la conexión gestionada del Worker, no otra base.
- **Persistencia:** migraciones SQL versionadas, claves compuestas tenant/location, transacciones, índices, restricciones, RLS y FORCE RLS.
- **Asíncrono:** outbox/inbox existentes para tareas que no deben bloquear operaciones transaccionales; consumers idempotentes.
- **Archivos/evidencias:** almacenamiento de objetos desacoplado del ledger; R2 sigue fuera de los requisitos de lanzamiento de este corte.
- **Observabilidad:** logs estructurados y métricas por request, tenant, operación y resultado; alertas de errores, cola, reservas vencidas y fallos de integración.

## 2. Contextos delimitados

| Contexto | Responsabilidad | Estado del núcleo |
|---|---|---|
| Identidad y tenancy | organizaciones, sucursales, membresías, scopes y permisos | existente |
| Producción | unidades, ciclos agrícolas/pecuarios, capacidad, cosecha/producción | migration 027 + API |
| Lote e inventario | disponibilidad, reservas, ventas, mermas y estados | migration 027 + invariantes SQL |
| Calidad y trazabilidad | inspecciones, evidencias y eventos append-only | migration 027 + API |
| Inteligencia económica | referencias oficiales, indicadores, cotizaciones y series | main + staging |
| Mercado B2B | catálogo/ofertas, demandas, matching explicable y pedidos | existente + Agro |
| Cumplimiento logístico | transportistas, envíos, eventos y rutas | logística existente |
| Integración de cumplimiento | enlaza reserva/lote/pedido con el envío y publica estado al comprador | migration 029 + API |
| Conciliación | registro de pagos y conciliación manual | existente; sin ejecución de pagos |

Los módulos son paquetes desplegados juntos inicialmente, pero con interfaces y tablas propiedad de cada contexto. Extraer un servicio requiere evidencia de carga, ownership independiente y contrato versionado.

## 3. Flujo operativo de extremo a extremo

1. **Alta:** empresa, sucursal, miembros, perfil de negocio y permisos mínimos.
2. **Capacidad:** registrar finca/rancho/centro de acopio/planta/cámara fría, unidad productiva y ciclo.
3. **Producción:** registrar cosecha o lote, cantidades y unidad; la cantidad disponible nunca puede ser mayor que producción menos reservas, ventas y mermas.
4. **Confianza:** adjuntar verificaciones de calidad y eventos trazables; un resultado fallido puede poner el lote en rechazo/cuarentena. El registro no sustituye un certificado sanitario.
5. **Comercialización:** el productor publica una oferta enlazada a un lote real; el comprador expresa demanda con destino, volumen, unidad, presupuesto y ventana de entrega.
6. **Matching:** filtros duros de producto/unidad/moneda y puntuación explicable por destino, precio, cantidad y entrega.
7. **Pedido y reserva:** PostgreSQL bloquea la demanda, pedido, oferta y lote; reserva inventario dentro de la misma transacción, con clave idempotente y sin sobreventa.
8. **Aceptación:** el vendedor acepta y gestiona el pedido con transiciones permitidas; notas, snapshot comercial y participantes no se pueden alterar libremente.
9. **Despacho:** el vendedor crea un envío existente de tipo `b2b_order`. La tabla `nodaltra_agro_fulfillments` enlaza envío, pedido, reserva y lote. Solo el vendedor puede crear/actualizar el cumplimiento; comprador y vendedor pueden leer la proyección autorizada.
10. **Entrega y cierre:** los estados del envío actualizan el cumplimiento; el comprador confirma el pedido después de la entrega. La transición final convierte reserva en venta y actualiza la demanda.
11. **Conciliación:** NODALTRA registra referencias y conciliación. No cobra, dispersa fondos ni mantiene escrow.

## 4. Contratos de trazabilidad e interoperabilidad

El modelo de evento debe capturar los datos de evento crítico (CTE) y elementos de datos clave (KDE): quién, qué, dónde, cuándo y por qué; incluye actor, objeto/lote, operación, localización, timestamp, cantidad/unidad, evidencia y vínculo al evento anterior. GS1 usa estos elementos para describir eventos como recepción, transformación, empaque, envío y transporte. Véase [GS1 CTE/KDE](https://ref.gs1.org/standards/cte-kde/) y [GS1 EPCIS 2.0](https://ref.gs1.org/standards/epcis/2.0.0/).

La secuencia actual encadena eventos internos con SHA-256 y mantiene el registro append-only. Esto demuestra continuidad e integridad del historial almacenado, no que el dato de origen sea verdadero ni que el productor esté certificado. **Los UUID internos no son GTIN, GLN, SSCC ni EPC GS1.** Para interoperabilidad EPCIS estricta, cada empresa debe registrar/validar sus identificadores GS1 y mapear puntos de lectura/ubicaciones; hasta entonces, la integración se describe como alineada conceptualmente y no certificada ni plenamente EPCIS-conforme.

El diseño de trazabilidad se guía por los principios de sistemas a lo largo de la cadena de alimentos y piensos de [ISO 22005:2007](https://www.iso.org/standard/36297.html). La ejecución comercial se divide en Buy–Ship–Pay conforme al modelo de [UN/CEFACT](https://unece.org/trade/uncefact/buy-ship-pay): pedido/reserva, movimiento físico y conciliación son etapas conectadas, pero no se confunden.

## 5. Seguridad, consistencia y aislamiento

- Las tablas operativas tienen claves compuestas de organización/sucursal, foreign keys compuestas y políticas RLS; las tablas protegidas usan FORCE RLS.
- El Worker valida sesión, origen, rol, permiso y scope antes de cada operación. La API nunca acepta el tenant del cuerpo como sustituto del scope autorizado.
- El rol runtime debe ser NOSUPERUSER, NOBYPASSRLS y no propietario de tablas protegidas.
- Las funciones SECURITY DEFINER tienen `search_path` fijo y permisos EXECUTE explícitos; se revocan a PUBLIC, anon, authenticated y service_role.
- Evidencia y eventos son append-only; operaciones mutables usan transacciones, bloqueos, checks y claves idempotentes.
- Reserva/cancelación/entrega no se hacen mediante secuencias de llamadas independientes que puedan dejar inventario a medias.
- El comprador lee únicamente una proyección del cumplimiento; no obtiene acceso a los registros logísticos privados del vendedor.
- La autorización de un evento se verifica además de RLS: RLS no sustituye validaciones de negocio ni la autorización de actor.

## 6. Disponibilidad y recuperación

- CI usa PostgreSQL 16 y prueba migraciones, restricciones, RLS, permisos, matching, reserva, sobreventa, cancelación, cumplimiento y cierre.
- Las migraciones son secuenciales y checksum-tracked; no se reescribe una migración aplicada, se añade una nueva.
- La promoción exige backup PostgreSQL cifrado verificado en la misma ejecución y revisión del entorno production.
- Se deben probar restauraciones, no solo la creación de backups; objetivos RPO/RTO todavía no se declaran cumplidos hasta medir un ejercicio real.
- Los procesos asíncronos deben ser idempotentes, reintentables, con backoff, dead-letter y alarma; los errores irreconciliables se detienen y requieren intervención.

## 7. Límites actuales y decisiones pendientes

- El workspace visible del piloto mantiene ubicación de Querétaro preseleccionada; antes de abrir a escala nacional debe sustituirse por catálogo nacional de estados/municipios y validación contra claves oficiales.
- Matching es determinístico y explicable, no pronóstico ML. La predicción de mermas necesita series históricas propias, variables meteorológicas/logísticas y backtesting.
- Cotización y optimización de rutas requieren proveedores externos; NODALTRA reutiliza la gestión logística propia, pero aún no calcula tarifas nacionales ni selecciona transportista óptimo.
- Pago es registro/conciliación; no hay pasarela, escrow, crédito ni dispersión.
- Documentos y evidencias requieren estrategia de almacenamiento, retención, análisis malware, acceso temporal y recuperación; R2 no es requisito de este corte.
- No se debe mostrar un perfil como verificado sin proceso, evidencia y responsable; tampoco inferir certificaciones sanitarias de una inspección interna.
- No hay una red operativa real hasta que empresas independientes usen la plataforma y confirmen inventario, calidad, pedido y entrega.

## 8. Criterios de aceptación del corte

- [ ] CI verde en las tres suites (API, architecture/PostgreSQL, SIAP).
- [ ] Reserva → aceptación → envío → seguimiento → entrega → cierre probados en PostgreSQL 16.
- [ ] Buyer read isolation y seller write isolation probados.
- [ ] Migración 029 aplicada y comprobada en staging (RLS, políticas, triggers, no datos ficticios).
- [ ] UI muestra el cumplimiento y permite al vendedor vincular el envío sin editar estados directamente.
- [ ] Cobertura geográfica piloto convertida a catálogo nacional antes de expansión.
- [ ] Backup/restauración verificados antes de promover a producción.

## Fuentes técnicas

- [GS1 CTE/KDE Standard](https://ref.gs1.org/standards/cte-kde/)
- [GS1 EPCIS 2.0](https://ref.gs1.org/standards/epcis/2.0.0/)
- [ISO 22005:2007](https://www.iso.org/standard/36297.html)
- [UN/CEFACT Buy–Ship–Pay](https://unece.org/trade/uncefact/buy-ship-pay)
- [PostgreSQL Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
