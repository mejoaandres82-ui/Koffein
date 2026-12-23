# NODALTRA Agro — red de productores, compradores y cadena de suministro

## Visión de producto

NODALTRA es una infraestructura multiempresa para coordinar producción, comercialización y movimiento agroalimentario. El objetivo es que una unidad productiva pueda registrar su capacidad y lotes disponibles con muy poca fricción, y que compradores —cooperativas, centros de acopio, empacadoras, industria alimentaria, distribuidores y mayoristas— expresen sus necesidades y encuentren oferta compatible.

El mercado se apoya en cinco capas conectadas: registro productivo, inventario real por lote, inteligencia de mercado, matching oferta-demanda y ejecución B2B/logística. Cada organización conserva sus propios datos y solo publica lo que autoriza.

## Modelo canónico

- **Organización, sucursal y membresías:** reutiliza identidad, roles y límites multiempresa del ledger.
- **Unidad productiva:** finca, rancho, invernadero, huerta, apiario, establo, granja avícola, engorda, acuacultura, centro de acopio, empacadora, planta de proceso, cámara fría o almacén.
- **Ciclo productivo:** cultivo, pecuario, apícola, acuícola, mixto o proceso. Incluye producto, especie/variedad/raza, fechas, área y cantidades planeadas/reales.
- **Lote:** origen, producto, cantidad producida, disponible, reservada, vendida y perdida; unidad, precio indicativo, cosecha/producción, caducidad y estado de calidad.
- **Mermas:** evento tipificado, cantidad, causa, acción correctiva, valor estimado, evidencia e idempotencia. Un evento no puede consumir volumen ya comprometido en ofertas.
- **Calidad:** verificaciones con método, resultado y evidencia. Una verificación fallida marca el lote como rechazado; no equivale por sí sola a un certificado sanitario.
- **Trazabilidad:** eventos append-only encadenados con SHA-256. El hash detecta alteraciones de continuidad del registro; no certifica por sí mismo el origen físico.
- **Oferta:** siempre enlaza un lote existente y un anuncio B2B. Conserva cantidad, precio unitario, moneda, unidad, origen, calidad y ventana de entrega.
- **Demanda:** comprador define producto, cantidad, unidad, presupuesto objetivo, destino, plazo y requisitos de calidad.
- **Matching:** puntuación determinística y explicable. Producto/categoría y unidad/moneda incompatibles excluyen la oferta; destino, precio, volumen y ventana aportan puntos.
- **Pedido y reserva:** la función PostgreSQL bloquea orden, oferta y lote. La reserva y las actualizaciones de disponibilidad ocurren en la misma transacción B2B.
- **Cumplimiento:** rechazo/cancelación libera reserva; completar el pedido convierte reserva en cantidad vendida y actualiza la demanda. La recepción física debe confirmarse en el flujo de logística existente.

## Perfiles de organización

- Productor agrícola.
- Productor pecuario.
- Productor agropecuario mixto.
- Cooperativa / centro de acopio.
- Empacadora / procesador.
- Comprador mayorista.
- Industria alimentaria.
- Proveedor de insumos agropecuarios.
- Operador logístico agroalimentario.
- Operador de almacenamiento y cadena de frío.

Cada perfil recibe módulos diferentes a partir del mismo modelo de datos. Un comprador no necesita cargar unidades productivas; un productor necesita producción, lotes, calidad y comercialización.

## API

Base: `/api/agro/network`

| Método | Ruta | Operación |
|---|---|---|
| GET / POST | `/production-units` | Consultar y registrar unidades productivas |
| GET / POST | `/cycles` | Consultar y registrar ciclos |
| GET / POST | `/lots` | Consultar y registrar lotes |
| POST | `/lots/:lotId/losses` | Registrar merma con idempotencia |
| POST | `/lots/:lotId/quality-checks` | Añadir verificación de calidad |
| GET / POST | `/lots/:lotId/traceability` | Consultar y añadir eventos |
| GET / POST | `/offers` | Consultar y publicar oferta ligada a lote |
| POST | `/offers/:offerId/publish` | Publicar borrador |
| GET / POST | `/demand` | Consultar y publicar demanda |
| GET | `/demand/:demandId/matches` | Calcular coincidencias explicables |
| POST | `/matches/:matchId/order` | Crear pedido B2B y reservar inventario |

Todas las operaciones requieren sesión, origen válido en escrituras, scope de organización/sucursal, permiso RBAC y módulo habilitado. Los datos internos permanecen tenant/location scoped; solo anuncios publicados y demandas públicas se ofrecen a la red.

## Integridad transaccional

La migración 027 agrega diez tablas con claves compuestas por organización/sucursal, RLS y FORCE RLS. Las dos funciones SECURITY DEFINER de reserva y transición tienen EXECUTE revocado para PUBLIC, anon, authenticated y service_role; solo el rol runtime dedicado puede invocarlas después de la validación de scope.

Las invariantes centrales son:
- `available + reserved + sold + lost <= produced` por lote.
- `available + reserved + sold <= offered` por anuncio.
- Nunca se reserva más que el disponible o menos que el mínimo de compra.
- Las claves de idempotencia evitan repetir mermas y pedidos.
- Una transición repetida no puede volver a liberar o cumplir una reserva ya liquidada.
- Evidencia y eventos de mermas/calidad/trazabilidad son append-only.

## Límites explícitos del alcance actual

- No se cobran ni dispersan fondos, no hay escrow y no se ofrece crédito automático. Se reutiliza el módulo actual de pagos registrados/conciliación, que no es una pasarela de pago.
- La cotización logística y la optimización de rutas dependen de integrar proveedores externos; se reutiliza la administración de transportistas, rutas y entregas ya existente.
- El score de matching son reglas explicables, no un modelo ML predictivo.
- La verificación de identidad, unidades, certificados sanitarios y documentación debe completarse mediante flujos de revisión; los campos y evidencias no son una certificación oficial automática.

## Validación antes de producción

CI debe ejecutar PostgreSQL 16 real, las migraciones, las pruebas de permisos/RLS, el ciclo reserva → cancelar → liberar → completar → vender y el test de sobreventa. Producción solo puede recibir la migración 027 después de aplicar secuencialmente 015–026, crear y verificar un backup cifrado, y ejecutar el workflow protegido de promoción.
