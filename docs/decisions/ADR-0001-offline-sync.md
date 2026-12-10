# ADR-0001 — Sincronización offline por comandos de dominio

- **Estado:** Propuesto; no adoptar motor todavía.
- **Fecha:** 2026-12-09.
- **Contexto:** NODALTRA necesita operar en locales con conectividad inestable y múltiples terminales. El backend PostgreSQL será la autoridad central; los clientes web/desktop necesitan lectura local y captura de operaciones sin red.
- **Candidato que supera el filtro solicitado:** [RxDB](https://github.com/pubkey/rxdb) (23.5k estrellas observadas; Apache-2.0). Alternativas examinadas: [Electric](https://github.com/electric-sql/electric), [Dexie.js](https://github.com/dexie/Dexie.js), [WatermelonDB](https://github.com/Nozbe/WatermelonDB). PowerSync JS no supera el umbral de 2,000 estrellas en la revisión.

## Decisión propuesta

Evaluar RxDB como **capa local de lectura/proyección y persistencia de una outbox de comandos**, no como fuente de verdad ni como motor que pueda modificar directamente ledgers centrales.

El motor de sincronización transporta cambios; no decide si una venta, consumo, devolución, movimiento de caja o transferencia es válida. Las reglas de dominio y la aceptación final viven en el backend NODALTRA.

## Frontera de autoridad

```text
PostgreSQL (autoridad central)
  ├─ sesiones, tenant/location y permisos
  ├─ catálogo/precios y versiones de receta
  ├─ órdenes, pagos, caja e inventario
  ├─ ledgers append-only + idempotency keys
  └─ transactional outbox
          ⇅ API de sincronización autenticada
Cliente local (RxDB / storage compatible)
  ├─ read models filtrados por tenant/location
  ├─ cache local con versión/cursor
  └─ outbox durable de CommandEnvelope
```

### Lectura (pull)

- El servidor solo entrega proyecciones permitidas por la sesión y el tenant/location resueltos en el servidor.
- Cada respuesta usa cursor/checkpoint estable, versión de esquema y tombstones para revocaciones/eliminaciones.
- Los filtros tenant/location se aplican en servidor y en consultas SQL; nunca se confía en un filtro enviado por el cliente como control de seguridad.
- El cliente puede leer su cache sin red, pero no convierte el cache en autoridad para precio, disponibilidad o permisos actuales.

### Escritura (push)

El cliente envía comandos de negocio, no reemplazos de documentos autoritativos. Sobre conceptual:

```json
{
  "requestId": "uuid-idempotente",
  "schemaVersion": 1,
  "deviceId": "device-registrado",
  "aggregateType": "order",
  "aggregateId": "order-local-id",
  "expectedVersion": 4,
  "commandType": "order.submit",
  "occurredAt": "timestamp-cliente",
  "payload": {}
}
```

El servidor deriva actor, tenant y location de la sesión/membresía y valida:
1. sesión vigente, dispositivo y permiso;
2. scope tenant/location;
3. idempotencia por requestId;
4. versión/estado del agregado;
5. precio vigente o snapshot de precio válido;
6. receta vigente, stock, caja y reglas del caso de uso;
7. invariantes de negocio antes de escribir cualquier movimiento.

La aceptación se ejecuta en una transacción: evento/ledger + actualización de proyección + outbox. El servidor responde `accepted` con versión canónica o `rejected` con código recuperable/no recuperable y estado actual. Repetir el mismo requestId nunca duplica el efecto.

## Reglas de conflicto no negociables

- **Inventario:** no aplicar merge automático de cantidades. El servidor valida disponibilidad y registra movimientos atómicos; el cliente muestra movimientos no confirmados como provisionales.
- **Caja/pagos/refunds:** nunca resolver por last-write-wins. Cada captura/reembolso requiere idempotencia y conciliación central.
- **Órdenes/comandas:** comandos de transición con estado esperado y versión; un ticket no puede retroceder de listo a preparando por una réplica atrasada.
- **Precio/catálogo:** el precio vigente y el snapshot aceptado los determina el servidor; no confiar en importes editados en cliente.
- **Recetas/consumo:** cada orden referencia una versión inmutable; no consumir dos veces por replay.
- **Permisos:** el servidor vuelve a comprobar permisos al sincronizar. Una operación creada offline por un usuario revocado no se acepta por el mero hecho de existir en la outbox.

## Spike técnico requerido antes de adoptar

Implementar en rama aislada, con datos sintéticos y sin conectar a producción:

1. RxDB en una pantalla PWA de prueba con IndexedDB; evaluar también SQLite para el runtime desktop si es necesario.
2. Pull por cursor de una proyección de catálogo/órdenes, aislada por tenant/location.
3. Push de CommandEnvelope con idempotencia y aceptación/rechazo en un endpoint de prueba.
4. Pruebas de dos terminales offline editando la misma mesa y consumiendo el mismo stock.
5. Replays duplicados, mensajes fuera de orden, corte de red durante commit, crash/reinicio, dispositivo revocado y membresía revocada.
6. Migración de schema local y recuperación de una outbox después de actualización de app.
7. Medir tamaño de cache, latencia de sync, CPU/memoria y recuperación tras 24 h y 7 días offline.

### Criterios de aceptación

- Cero escrituras cross-tenant y cero lecturas fuera del scope, demostradas por tests negativos.
- Cero efectos duplicados al reenviar cualquier requestId.
- Ningún saldo de inventario/caja/pago se modifica por conflicto automático del cliente.
- Los comandos aceptados permanecen en el ledger y se recuperan tras reinicio.
- Las operaciones rechazadas se conservan para diagnóstico/reintento seguro sin mutar el estado central.
- Los cursores no omiten eventos al paginar ni al reconectar.
- Las revocaciones de usuario/dispositivo impiden nuevas sincronizaciones.
- La app explica visualmente qué acciones están pendientes, aceptadas o rechazadas.

## Por qué no elegir las alternativas todavía

- **Electric:** fuerte para sincronizar lectura desde PostgreSQL mediante Shapes; no resuelve por sí solo la semántica de escrituras offline de inventario/caja.
- **Dexie.js:** gran wrapper Apache-2.0 para IndexedDB; el sync moderno se apoya en Dexie Cloud, servicio separado, así que no cumple por sí solo la meta de sync abierto/autohospedado.
- **WatermelonDB:** ofrece primitivas y protocolo de sincronización, pero su centro es React/React Native y requiere construir el backend; menor encaje con la PWA/JS actual.
- **PowerSync JS:** técnicamente interesante para SQLite ↔ backend, pero su repositorio no supera el umbral solicitado de 2,000 estrellas en la revisión actual.
- **PouchDB/CouchDB:** revisar solo si el requisito de replicación multi-master justifica operar CouchDB; no se añade otro datastore central por anticipación.

## Referencias primarias

- https://github.com/pubkey/rxdb
- https://rxdb.info/replication.html
- https://rxdb.info/transactions-conflicts-revisions.html
- https://rxdb.info/partial-sync.html
- https://github.com/electric-sql/electric
- https://github.com/dexie/Dexie.js
- https://dexie.org/docs/Dexie.js
- https://github.com/Nozbe/WatermelonDB
- https://watermelondb.dev/docs/Sync/Intro
- https://github.com/powersync-ja/powersync-js
