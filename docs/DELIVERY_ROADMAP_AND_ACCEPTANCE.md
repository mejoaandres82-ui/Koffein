# Koffein Café OS — roadmap de construcción, despliegue y aceptación

**Estado:** plan propuesto; no es un compromiso de calendario ni prueba de que las fases estén construidas.  
**Punto de partida:** release candidate de menú 0.3.4.  
**Estrategia:** poner en producción una capacidad verificable a la vez, midiendo valor y riesgo.

## 1. Separar el piloto actual del sistema integral

El precio conversado anteriormente ($14,900 MXN de implementación + $1,490 MXN/mes) corresponde a una oferta inicial del **piloto de experiencia de menú**, su configuración, conciliación, staging, QA y soporte de alcance definido. No debe interpretarse como precio del Koffein Café OS completo.

El sistema integral agrega POS/caja, mesas, producción, inventario, compras, finanzas, usuarios, reportes e integraciones. Se debe estimar por módulos y fases después de levantar la operación real. No se debe prometer todo ese alcance por el precio del menú.

## 2. Orden de ejecución recomendado

### Fase 0 — Descubrimiento operacional y baseline

**Objetivo:** entender el café antes de automatizarlo.

Entregables:
- mapa de canales (mostrador, QR, web, mesa, pickup y delivery si existe);
- recorrido de pedido y pago actual;
- lista de usuarios, turnos, roles y permisos;
- catálogo vendible actual con SKU, variantes, modificadores, precio, impuesto y disponibilidad;
- mesas, estaciones y layout de producción;
- inventario inicial, unidades, recetas autorizadas y proveedores;
- métodos de pago, cierre de caja, gastos, devoluciones y cortes;
- datos que se pueden capturar y política de privacidad;
- línea base de ventas, pedidos, ticket, tiempos, agotados, merma y diferencias de caja, si existen.

**Puerta de salida:** gerente/propietario aprueba el mapa operativo y los datos fuente. Los vacíos quedan como bloqueos, no se rellenan con datos inventados.

### Fase 1 — Menú premium y comercio real en staging

**Objetivo:** hacer que la experiencia 0.3.4 refleje la oferta actual y permita un flujo de compra comprobable.

Entregables:
- staging HTTPS;
- conciliación completa de catálogo y mapeo exacto WooCommerce;
- aprobación de textos, precios, disponibilidad, ingredientes/alérgenos, fotos y conceptos 3D a mostrar;
- carrito, checkout y pago sandbox;
- consentimiento, privacidad, CSP/CDN, accesibilidad, móvil y rendimiento;
- registro de pruebas y plan de rollback.

**Puerta de salida:** compra sandbox completa, pedido confirmado por WooCommerce, ninguna inconsistencia crítica de precio/SKU/stock, aceptación escrita. Solo entonces se decide publicación.

### Fase 2 — Order Hub y consola de operación

**Objetivo:** unificar los pedidos que realmente ingresen desde canales conectados.

Entregables:
- contrato canónico de pedido;
- inbox/consola de pedidos con origen, estado y referencia externa;
- deduplicación/idempotencia;
- roles iniciales de caja, encargado y gerencia;
- registro de eventos y auditoría;
- reconciliación de pedidos fallidos/repetidos y protocolo manual de contingencia.

**Puerta de salida:** pruebas de flujo por cada canal activo; ningún pedido aceptado sin referencia; duplicados y reintentos no generan producción doble; operación manual de fallback probada.

**Dependencia:** decidir si WooCommerce sigue siendo el sistema que toma el pedido y cómo se ingresa el pedido de caja. No construir un segundo checkout independiente en paralelo sin una decisión explícita.

### Fase 3 — POS, pagos y caja

**Objetivo:** registrar ventas presenciales y cierres con trazabilidad.

Entregables:
- venta en mostrador;
- métodos de pago habilitados y estados separados;
- apertura/cierre de caja y movimientos;
- anulaciones/reembolsos con permisos;
- recibo/ticket;
- conciliación entre pedido, payment provider/terminal y caja.

**Puerta de salida:** prueba por cada método real, reintentos, cancelaciones, reembolsos, corte por turno y diferencia de caja. Koffein firma el procedimiento y responsabilidades.

**Dependencia:** proveedor/terminal disponible, documentación técnica, ambiente de prueba y política fiscal/contable revisada.

### Fase 4 — Producción, mesas y servicio

**Objetivo:** reducir la pérdida de información entre caja, servicio y barra/cocina.

Entregables:
- estaciones;
- KDS con cola, prioridad, antigüedad y bloqueo;
- ticket de producción vinculado a pedido/línea;
- mesas/sesiones/cuentas si aplica;
- handoff y notificaciones operativas;
- modo contingencia manual.

**Puerta de salida:** pedido simulado y real por canal, estados auditables, tiempos medidos, tickets sin duplicidad, cierre de mesa condicionado a cuenta/pedidos.

### Fase 5 — Inventario, recetas, merma y compras

**Objetivo:** conocer lo que entra, se consume, se desperdicia y se compra.

Entregables:
- catálogo de ingredientes/artículos, unidades y ubicaciones;
- carga inicial de stock con conteo y responsable;
- recetas versionadas aprobadas;
- movimientos de consumo idempotentes;
- registro de merma y motivos;
- conteos, variaciones y ajustes;
- proveedores, órdenes de compra y recepción parcial;
- punto de reposición sugerido, siempre sujeto a aprobación humana.

**Puerta de salida:** conteo físico inicial conciliado, receta piloto validada, consumo por línea sin duplicidades, merma trazable, compra y recepción probadas. No activar descuentos automáticos de inventario antes de probar receta/unidades/rendimientos.

### Fase 6 — Finanzas gerenciales y analítica

**Objetivo:** convertir datos confiables en decisiones.

Entregables:
- ventas por día/canal/categoría/producto;
- descuentos, impuestos, reembolsos y neto separados;
- pagos y corte por método;
- costo teórico basado en recetas aprobadas;
- merma y costo real de compra;
- conciliación de caja;
- tablero de excepciones, agotados y tiempos;
- export CSV/Excel con filtros y trazabilidad.

**Puerta de salida:** propietario valida definiciones y totales contra cierres/estados de cuenta de referencia. No llamar “utilidad” al ingreso menos costo parcial si faltan nómina, renta, comisiones, impuestos y demás gastos.

### Fase 7 — Clientes, campañas y retención

**Objetivo:** construir relación consentida con clientes y medir recurrencia real.

Entregables opcionales:
- opt-in y preferencias por canal;
- perfiles mínimos y vínculo de pedido únicamente con base legítima;
- campañas con supresión, baja y auditoría;
- beneficios/recompensas con ledger, caducidad y reversos;
- segmentación por comportamiento validado;
- medición de recompra con cohortes y periodo definido.

**Puerta de salida:** aviso de privacidad y finalidades aprobados, consentimiento verificable, recompensas reconciliadas y mecanismo de baja probado. Favoritos locales actuales no se presentan como loyalty.

## 3. Prioridad recomendada

No construir todas las fases simultáneamente. Prioridad sugerida:

1. Fase 0: descubrir cómo opera Koffein y conseguir datos de verdad.
2. Fase 1: desplegar correctamente la experiencia que ya existe.
3. Fases 2 y 3: tener pedidos, caja y cobro confiables.
4. Fase 4: conectar producción y servicio.
5. Fase 5: inventario y compras una vez que catálogo/recetas sean fiables.
6. Fase 6: finanzas y reportes sobre hechos reales.
7. Fase 7: CRM/loyalty solo si hay necesidad y consentimiento.

## 4. Requisitos no funcionales

- **Disponibilidad:** definir objetivos con el negocio; no prometer SLA antes de medir proveedor y operación.
- **Recuperación:** backups automatizados, restauración probada y RPO/RTO acordados antes de producción.
- **Rendimiento:** objetivos para menú móvil, consola de caja y KDS; medir en hardware/red reales.
- **Seguridad:** HTTPS, MFA para roles sensibles si disponible, permisos mínimos, sesiones y secretos protegidos.
- **Auditabilidad:** pedidos, pagos, reembolsos, precios, recetas, inventario, cierres y permisos trazables.
- **Accesibilidad:** teclado, contraste, estados legibles, alternativas sin WebGL y reducción de movimiento.
- **Privacidad:** minimización, finalidad, consentimiento cuando aplique, retención y bajas.
- **Resiliencia:** protocolo manual para caída de internet, terminal, proveedor, impresora o KDS.
- **Mantenibilidad:** migraciones repetibles, contratos versionados, pruebas y rollback.

## 5. Métricas de aceptación por módulo

| Módulo | Indicador de verificación |
|---|---|
| Menú | SKU/precio/disponibilidad exactos en productos publicados |
| Commerce | Pedido/pago verificados en sistema de autoridad |
| Order Hub | 0 duplicados en pruebas de replay/reintento |
| POS/Cash | Caja esperada vs conteo real, con diferencia explicada |
| Production | Tickets vinculados y tiempos desde eventos reales |
| Inventory | Saldo calculado = inicial + movimientos; sin dobles consumos |
| Procurement | Cantidad pedida vs recibida y diferencia documentada |
| Finance | Totales comparados contra fuente contable/terminal |
| CRM | Opt-ins, bajas y retención respetados |
| Reliability | Restauración real de backup y rollback ensayado |

Las métricas de negocio (ticket, ventas, merma, recompra) se comparan con una línea base del mismo horario/días o periodo comparable. No se atribuye un cambio al software sin controlar promociones, horarios, personal, temporada y otros factores relevantes.

## 6. Gobierno y aprobaciones

- Propietario/gerencia aprueba alcance, políticas de negocio, precios, recetas, alérgenos, promociones y publicación.
- Líder de operación valida flujos de caja, barra, cocina, servicio e inventario.
- Implementador configura, documenta, prueba y presenta evidencia.
- Responsable de datos/privacidad valida finalidad y tratamiento.
- Cada release tiene checklist, aceptación escrita, respaldo y rollback.

No se habilita la siguiente fase si existe una falla crítica en pagos, alérgenos, precios, pedido, caja o inventario.

## 7. Paquete de entrega por fase

1. Alcance y exclusiones firmados.
2. Arquitectura/contratos actualizados.
3. Configuración e integraciones.
4. Datos conciliados y excepciones documentadas.
5. Evidencia de pruebas automatizadas y pruebas con operación real.
6. Manual por rol y protocolo de contingencia.
7. Procedimiento de respaldo/rollback.
8. Aceptación de Koffein y lista de pendientes.

## 8. Riesgos iniciales y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Carta/recetas incompletas | No vender ni descontar inventario de registros no conciliados |
| Diferentes fuentes de precio | Una sola autoridad por canal y mapeo validado |
| Pagos con estado incierto | Verificación del proveedor; nunca asumir éxito |
| Reintentos duplican pedidos | Idempotency key + restricciones únicas + outbox |
| Personal no adopta el KDS | Pilotear una estación, capacitación y fallback impreso/manual |
| Inventario poco confiable | Conteo inicial, unidades, recetas/versiones y auditoría |
| Afirmaciones comerciales no probadas | Línea base y medición antes/después |
| Sobrecarga de alcance | Fases firmadas, no mezclar OS completo con el piloto del menú |
| Privacidad/marketing no autorizado | Minimizar datos, consentimiento y baja funcional |

## 9. Decisión de arquitectura

**Construir Koffein Café OS como una aplicación operativa separada del plugin 0.3.4, con backend modular y adaptadores de canal.** Mantener la experiencia premium existente como canal web del primer despliegue. Reutilizar después en NODALTRA solo las capacidades que encajen en contratos de tenant, sucursal, catálogo, oferta, pedido y permisos ya probados.

No iniciar el desarrollo del backend integral antes de terminar Fase 0 y acordar el alcance/presupuesto de Fases 1–3.
