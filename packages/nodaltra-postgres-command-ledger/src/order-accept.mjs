import { consumeOrderInventory } from "./inventory.mjs";
function invalid(message, code='ORDER_TRANSITION_INVALID', status=409) {
 const error=new Error(message); error.code=code; error.status=status; return error;
}

/** Accepts only a received order; acceptance is the explicit kitchen hand-off boundary. */
export function createOrderAcceptHandler({now=()=>new Date()}={}) {
 return async function acceptOrder(tx,{context,envelope}) {
  if (Object.keys(envelope.payload || {}).length) throw invalid('order.accept no admite campos de estado enviados por el cliente.','INVALID_ORDER_ACCEPT_PAYLOAD',422);
  const selected=await tx.query(
   'SELECT order_id,status FROM nodaltra_orders WHERE tenant_id=$1 AND location_id=$2 AND order_id=$3 FOR UPDATE',
   [context.tenantId,context.locationId,envelope.aggregateId]
  );
  if (!selected.rowCount) throw invalid('El pedido no existe en esta sucursal.','ORDER_NOT_FOUND',404);
  if (selected.rows[0].status!=='received') throw invalid('Solo se pueden aceptar pedidos en estado received.','ORDER_TRANSITION_INVALID',409);
  const orderLines = await tx.query(
   'SELECT line_number AS "lineNumber",item_id AS "itemId",quantity,item_name_snapshot AS "itemName" FROM nodaltra_order_lines WHERE tenant_id=$1 AND location_id=$2 AND order_id=$3 ORDER BY line_number',
   [context.tenantId,context.locationId,envelope.aggregateId]
  );
  // Inventory is consumed at the explicit acceptance boundary, not while a
  // new order is merely received. Any stock/recipe failure rolls back accept.
  await consumeOrderInventory(tx, {
   tenantId: context.tenantId, locationId: context.locationId,
   userId: context.userId, orderId: envelope.aggregateId, lines: orderLines.rows
  });
  const acceptedAt=now().toISOString();
  await tx.query(
   "UPDATE nodaltra_orders SET status='accepted' WHERE tenant_id=$1 AND location_id=$2 AND order_id=$3 AND status='received'",
   [context.tenantId,context.locationId,envelope.aggregateId]
  );
  return {
   result:{orderId:envelope.aggregateId,status:'accepted',acceptedAt},
   eventPayload:{orderId:envelope.aggregateId,status:'accepted',acceptedAt}
  };
 };
}
