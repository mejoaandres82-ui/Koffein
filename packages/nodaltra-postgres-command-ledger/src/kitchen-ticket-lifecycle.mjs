import { reverseOrderInventory } from "./inventory.mjs";
const TRANSITIONS = Object.freeze({
 'kitchen.ticket.start': { from:'queued', to:'preparing' },
 'kitchen.ticket.ready': { from:'preparing', to:'ready' },
 'kitchen.ticket.serve': { from:'ready', to:'served' },
 'kitchen.ticket.cancel': { froms:['queued','preparing'], to:'cancelled' }
});

function fail(message,code='KITCHEN_TRANSITION_INVALID',status=409){
 const error=new Error(message);error.code=code;error.status=status;return error;
}

/** State changes are server-owned, locked and audited in the command transaction. */
export function createKitchenTicketLifecycleHandler({now=()=>new Date()}={}){
 return async function transitionKitchenTicket(tx,{context,envelope}){
  if(Object.keys(envelope.payload||{}).length)throw fail('La transición de cocina no admite estado ni actor enviados por el cliente.','INVALID_KITCHEN_PAYLOAD',422);
  const transition=TRANSITIONS[envelope.commandType];
  if(!transition)throw fail('Transición de cocina no soportada.','KITCHEN_COMMAND_UNSUPPORTED',422);
  const selected=await tx.query(
   'SELECT ticket_id,status,source_order_id FROM nodaltra_kitchen_tickets WHERE tenant_id=$1 AND location_id=$2 AND ticket_id=$3 FOR UPDATE',
   [context.tenantId,context.locationId,envelope.aggregateId]
  );
  if(!selected.rowCount)throw fail('El ticket no existe en esta sucursal.','KITCHEN_TICKET_NOT_FOUND',404);
  const current=selected.rows[0].status;
  const allowed=transition.froms||[transition.from];
  if(!allowed.includes(current))throw fail('La transición '+current+' → '+transition.to+' no está permitida.','KITCHEN_TRANSITION_INVALID',409);
  const occurredAt=now().toISOString();
  let inventoryReversal = { reversed: 0 };
  if (envelope.commandType === 'kitchen.ticket.cancel') {
   const order = await tx.query(
    'SELECT status FROM nodaltra_orders WHERE tenant_id=$1 AND location_id=$2 AND order_id=$3 FOR UPDATE',
    [context.tenantId,context.locationId,selected.rows[0].source_order_id]
   );
   if (!order.rowCount || !['accepted','preparing'].includes(order.rows[0].status)) {
    throw fail('La orden ya no puede cancelarse en su estado actual.','ORDER_CANCELLATION_INVALID',409);
   }
   inventoryReversal = await reverseOrderInventory(tx,{
    tenantId:context.tenantId,locationId:context.locationId,
    userId:context.userId,orderId:selected.rows[0].source_order_id
   });
   const cancelledOrder = await tx.query(
    "UPDATE nodaltra_orders SET status='cancelled' WHERE tenant_id=$1 AND location_id=$2 AND order_id=$3 AND status=$4",
    [context.tenantId,context.locationId,selected.rows[0].source_order_id,order.rows[0].status]
   );
   if (cancelledOrder.rowCount !== 1) throw fail('La orden cambió durante la cancelación.','ORDER_CANCELLATION_CONFLICT',409);
  }
  const updated=await tx.query(
   'UPDATE nodaltra_kitchen_tickets SET status=$4,updated_at=$5 WHERE tenant_id=$1 AND location_id=$2 AND ticket_id=$3 AND status=$6',
   [context.tenantId,context.locationId,envelope.aggregateId,transition.to,occurredAt,current]
  );
  if(updated.rowCount!==1)throw fail('El ticket cambió durante la transición; vuelve a consultar.','KITCHEN_CONCURRENT_TRANSITION',409);
  await tx.query(
   'INSERT INTO nodaltra_kitchen_ticket_transitions(tenant_id,location_id,ticket_id,from_status,to_status,command_type,actor_id,request_id,occurred_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
   [context.tenantId,context.locationId,envelope.aggregateId,current,transition.to,envelope.commandType,context.userId,envelope.requestId,occurredAt]
  );
  return {result:{ticketId:envelope.aggregateId,status:transition.to,occurredAt,...(envelope.commandType==='kitchen.ticket.cancel'?{orderId:selected.rows[0].source_order_id,inventoryMovementsReversed:inventoryReversal.reversed}:{})},
   eventPayload:{ticketId:envelope.aggregateId,fromStatus:current,status:transition.to,occurredAt,...(envelope.commandType==='kitchen.ticket.cancel'?{orderId:selected.rows[0].source_order_id,inventoryMovementsReversed:inventoryReversal.reversed}:{})}};
 };
}
