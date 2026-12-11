import { randomUUID } from 'node:crypto';

function invalid(message,code='INVALID_ORDER',status=422){
 const error=new Error(message);error.code=code;error.status=status;return error;
}

/** Server-priced order.submit handler. Catalog ingestion is a separate trusted process. */
export function createOrderSubmitHandler({ now=()=>new Date() }={}){
 return async function submitOrder(tx,{context,envelope}){
  const items=envelope.payload?.items;
  if(!Array.isArray(items)||items.length<1||items.length>50)throw invalid('El pedido debe incluir entre 1 y 50 productos.');
  const seen=new Set();
  for(const item of items){
   if(!item||typeof item.productId!=='string'||!item.productId.trim()||!Number.isSafeInteger(item.quantity)||item.quantity<1||item.quantity>99)throw invalid('Cada producto requiere productId y quantity entero entre 1 y 99.');
   if(seen.has(item.productId))throw invalid('No repitas productos en el pedido; consolida sus cantidades.');
   seen.add(item.productId);
  }
  const channel=envelope.payload?.channel||'pos';
  const orderType=envelope.payload?.orderType||'dine_in';
  const tableReference=typeof envelope.payload?.tableReference==='string'?envelope.payload.tableReference.trim():'';
  const notes=typeof envelope.payload?.notes==='string'?envelope.payload.notes.trim():'';
  if(!['pos','menu_qr','waiter'].includes(channel))throw invalid('El canal de pedido no es válido.','INVALID_ORDER_CHANNEL');
  if(!['dine_in','pickup','delivery'].includes(orderType))throw invalid('El tipo de servicio no es válido.','INVALID_ORDER_TYPE');
  if(tableReference.length>80||notes.length>500)throw invalid('La referencia o la nota supera la longitud permitida.','INVALID_ORDER_DETAILS');
  const lines=[];let currency=null,total=0;
  for(let index=0;index<items.length;index++){
   const item=items[index];
   const result=await tx.query("SELECT item_id,name,price_minor,currency,catalog_version,station FROM nodaltra_catalog_items WHERE tenant_id=$1 AND location_id=$2 AND item_id=$3 AND status='active' FOR SHARE",[context.tenantId,context.locationId,item.productId]);
   if(!result.rowCount)throw invalid('Uno de los productos ya no está disponible en el catálogo.','CATALOG_ITEM_UNAVAILABLE',409);
   const catalog=result.rows[0],price=Number(catalog.price_minor);
   if(!Number.isSafeInteger(price)||price<0)throw invalid('El precio del catálogo no es válido.','CATALOG_PRICE_INVALID',409);
   if(currency&&currency!==catalog.currency)throw invalid('El catálogo contiene monedas incompatibles.','CATALOG_CURRENCY_MISMATCH',409);
   currency=catalog.currency;
   const lineTotal=price*item.quantity;
   if(!Number.isSafeInteger(lineTotal)||!Number.isSafeInteger(total+lineTotal))throw invalid('El total del pedido excede el límite permitido.');
   total+=lineTotal;
   lines.push({lineNumber:index+1,itemId:catalog.item_id,quantity:item.quantity,itemName:catalog.name,unitPriceMinor:price,lineTotalMinor:lineTotal,currency:catalog.currency,catalogVersion:catalog.catalog_version,station:catalog.station||'bar'});
  }
  const createdAt=now().toISOString();
  const snapshot={schemaVersion:1,currency,lines:lines.map(({lineNumber,itemId,quantity,itemName,unitPriceMinor,lineTotalMinor,catalogVersion})=>({lineNumber,itemId,quantity,itemName,unitPriceMinor,lineTotalMinor,catalogVersion}))};
  await tx.query("INSERT INTO nodaltra_orders(tenant_id,location_id,order_id,status,currency,subtotal_minor,total_minor,catalog_snapshot,created_by,device_id,created_at,channel,order_type,table_reference,customer_note) VALUES($1,$2,$3,'received',$4,$5,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13)",[context.tenantId,context.locationId,envelope.aggregateId,currency,total,JSON.stringify(snapshot),context.userId,envelope.deviceId,createdAt,channel,orderType,tableReference||null,notes||null]);
  for(const line of lines){
   await tx.query('INSERT INTO nodaltra_order_lines(tenant_id,location_id,order_id,line_number,item_id,quantity,item_name_snapshot,unit_price_minor,line_total_minor,currency,catalog_version,station) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[context.tenantId,context.locationId,envelope.aggregateId,line.lineNumber,line.itemId,line.quantity,line.itemName,line.unitPriceMinor,line.lineTotalMinor,line.currency,line.catalogVersion,line.station]);
  }
  return {result:{orderId:envelope.aggregateId,status:'received',channel,orderType,tableReference:tableReference||null,currency,subtotalMinor:total,totalMinor:total,lineCount:lines.length},eventPayload:{orderId:envelope.aggregateId,status:'received',channel,orderType,tableReference:tableReference||null,currency,totalMinor:total,snapshot}};
 };
}
