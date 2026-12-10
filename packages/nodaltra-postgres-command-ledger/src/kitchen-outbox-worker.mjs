import { runOutboxWorker } from './outbox-publisher.mjs';
import { consumeOrderAcceptedEvent } from './kitchen-ticket-consumer.mjs';

/** Internal database consumer. It only claims order.accept events; unrelated topics remain untouched. */
export async function deliverKitchenOutboxEvent(pool,{context,event,topic}){
 if(topic!=='order.accept') {
  const error=new Error('No existe un consumidor de cocina para este topic.');error.code='KITCHEN_TOPIC_UNSUPPORTED';error.status=422;throw error;
 }
 return consumeOrderAcceptedEvent(pool,{context,event});
}

/** Supervised worker loop for the order-accepted → KDS projection. */
export function runKitchenOutboxWorker(pool,{context,...options}={}){
 if(!context?.tenantId||!context?.locationId)throw new TypeError('El worker requiere tenant y sucursal explícitos.');
 return runOutboxWorker(pool,{
  context,topics:['order.accept'],
  deliver:(event,metadata)=>deliverKitchenOutboxEvent(pool,{context,event,topic:metadata.topic}),
  ...options
 });
}
