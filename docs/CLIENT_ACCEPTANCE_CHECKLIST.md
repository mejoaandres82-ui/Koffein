# Checklist de aceptación de Koffein — tres aplicaciones

La aceptación técnica de GitHub no sustituye la aprobación comercial/operativa de Koffein. No se activa un canal de venta o pedido si falla precio, pago, inventario, alérgenos, privacidad o conciliación.

## A. Store — café en grano
- [ ] Productos y presentaciones se leen desde WooCommerce.
- [ ] Variaciones y precios corresponden exactamente a la tienda oficial.
- [ ] Disponibilidad, promociones y stock coinciden con WooCommerce.
- [ ] La cesta conserva el mismo estado al navegar.
- [ ] Añadir, actualizar, quitar, envío y checkout probados.
- [ ] Pago completado se confirma en WooCommerce; no basta una pantalla de éxito.
- [ ] Reintentos y doble clic no generan órdenes duplicadas.
- [ ] El frontend no contiene claves administrativas.
- [ ] El gateway de pago y su configuración fueron validados por el responsable de la tienda.

## B. Menu — experiencia de barra y QR
- [ ] Los 62 registros se conservan y cotejan contra la carta vigente.
- [ ] Precios conflictivos/rangos/pendientes siguen identificados.
- [ ] Nombres ilegibles no se inventan.
- [ ] Ingredientes, azúcar, lactosa, gluten, veganismo, alérgenos y contacto cruzado están confirmados o siguen «Por confirmar».
- [ ] Las imágenes temporales están etiquetadas y los derechos revisados.
- [ ] Búsqueda, categorías, subcategorías, favoritos y recomendaciones funcionan.
- [ ] Mobile 390/768 px y desktop 1440 px se ven sin superposición.
- [ ] Reduced motion, teclado, foco, contraste y texto alternativo aprobados.
- [ ] Si se activa QR: pedido se crea una sola vez y Control confirma aceptación antes de mostrarlo como enviado.

## C. Control — operación
- [ ] POS, mesas, turnos, caja y pagos probados por el equipo.
- [ ] KDS muestra tickets por estación y estados correctos.
- [ ] Recetas versionadas y consumo de ingrediente conciliados.
- [ ] Un reintento no duplica consumo ni movimientos de stock.
- [ ] Falta de ingrediente crítico genera excepción visible; no consumo parcial silencioso.
- [ ] Compras/proveedores/recepción tienen evidencia y responsable.
- [ ] Mermas y ajustes requieren motivo, actor y registro de auditoría.
- [ ] IVA, facturación y cortes se revisaron para la operación mexicana.
- [ ] Roles y permisos por acción se validan en servidor.
- [ ] Respaldo y restauración se probaron en una base de prueba.
- [ ] Caja y cocina siguen operando al desconectar Internet.

## D. Manual operativo
- [ ] Apertura, preparación, recepción, inventario, merma, servicio, limpieza y cierre tienen procedimientos.
- [ ] Cada SOP incluye responsable, prerequisitos, pasos, verificación, excepción y evidencia.
- [ ] Existe responsable y fecha de revisión del manual.
- [ ] Personal recibió capacitación y completó una operación de prueba.

## E. Integración y seguridad
- [ ] Store, Menu y Control tienen límites de autoridad y contratos versionados.
- [ ] Pagos, precios, descuentos, impuestos y autorización se validan del lado servidor.
- [ ] Movimientos de inventario tienen ledger e idempotency key.
- [ ] Pedidos QR tienen mesa válida, token de sesión y expiración.
- [ ] Cloudflare Access protege acceso remoto al Control.
- [ ] Ningún puerto local del POS/KDS queda expuesto directamente a Internet.
- [ ] Se validaron logs, errores, reintentos, alertas y rollback.

## F. Publicación
- [ ] Build, tests, deploy dry-run y chequeos de seguridad aprobados.
- [ ] Store pasó checkout real en staging.
- [ ] Menu pasó pruebas con catálogo validado.
- [ ] Control pasó una jornada simulada y restauración desde backup.
- [ ] Responsable técnico y responsable de Koffein aprobaron por escrito.
