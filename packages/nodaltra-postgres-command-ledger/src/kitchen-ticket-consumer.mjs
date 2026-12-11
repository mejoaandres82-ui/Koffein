import {consumeEventOnce} from './consumer-inbox.mjs';

/**
 * Projects order.accepted into one immutable-snapshot kitchen ticket.
 * The Inbox receipt and ticket + line inserts share one PostgreSQL transaction.
 */
export async function consumeOrderAcceptedEvent(pool,{context,event}) {
 if (!event || event.eventType!=='order.accept' || event.aggregateType!=='order' ||
     event.payload?.status!=='accepted' || typeof event.payload?.orderId!=='string') {
  const error=new Error('Evento order.accepted inválido.'); error.code='INVALID_ORDER_ACCEPTED_EVENT'; error.status=422; throw error;
 }
 return consumeEventOnce(pool,{
  context,consumerName:'kitchen.order-accepted',eventId:event.eventId,event,
  handle:async(tx,payload,scope)=>{
   const order=await tx.query(
    "SELECT order_id,status,created_at FROM nodaltra_orders WHERE tenant_id=$1 AND location_id=$2 AND order_id=$3 FOR SHARE",
    [scope.tenantId,scope.locationId,payload.payload.orderId]
   );
   if(!order.rowCount || order.rows[0].status!=='accepted') {
    const error=new Error('El pedido no existe o no está aceptado.'); error.code='ORDER_NOT_ACCEPTED'; error.status=409; throw error;
   }
   const lines=await tx.query(
    'SELECT line_number,item_id,quantity,item_name_snapshot,station FROM nodaltra_order_lines WHERE tenant_id=$1 AND location_id=$2 AND order_id=$3 ORDER BY line_number',
    [scope.tenantId,scope.locationId,payload.payload.orderId]
   );
   if(!lines.rowCount) { const error=new Error('El pedido aceptado no contiene partidas.'); error.code='ORDER_LINES_MISSING'; error.status=409; throw error; }
   await tx.query(
    "INSERT INTO nodaltra_kitchen_tickets(tenant_id,location_id,ticket_id,source_order_id,status,accepted_at) VALUES($1,$2,$3,$4,'queued',$5)",
    [scope.tenantId,scope.locationId,payload.eventId,payload.payload.orderId,payload.payload.acceptedAt]
   );
   for(const line of lines.rows) await tx.query(
    'INSERT INTO nodaltra_kitchen_ticket_lines(tenant_id,location_id,ticket_id,line_number,item_id,quantity,item_name_snapshot,station) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    [scope.tenantId,scope.locationId,payload.eventId,line.line_number,line.item_id,line.quantity,line.item_name_snapshot,line.station||'bar']
   );
   return {ticketId:payload.eventId,orderId:payload.payload.orderId,status:'queued',lineCount:lines.rowCount};
  }
 });
}
