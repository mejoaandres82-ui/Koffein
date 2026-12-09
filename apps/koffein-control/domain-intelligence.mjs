import {createHash} from 'node:crypto';
const DEFINITIONS=[
 ['orders','service','order.created','order.updated','order.removed'],
 ['products','catalog','product.created','product.updated','product.removed'],
 ['ingredients','catalog','ingredient.created','ingredient.updated','ingredient.removed'],
 ['recipes','recipes','recipe.created','recipe.versioned','recipe.removed'],
 ['suppliers','purchases','supplier.created','supplier.updated','supplier.removed'],
 ['purchaseOrders','purchases','purchase_order.created','purchase_order.updated','purchase_order.removed'],
 ['stockMovements','inventory','inventory.movement_recorded',null,null],
 ['cashMovements','cash','cash.movement_recorded',null,null],
 ['wasteRecords','inventory','inventory.wasted',null,null]
];
export const DOMAIN_EVENT_CATALOG=Object.freeze(DEFINITIONS.map(([collection,domain,...events])=>Object.freeze({collection,domain,events:Object.freeze(events.filter(Boolean))})));
const hash=value=>createHash('sha256').update(value).digest('hex');
const stable=value=>Array.isArray(value)?'['+value.map(stable).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stable(value[key])).join(',')+'}':JSON.stringify(value);
const keyOf=(item,index)=>String(item?.id??item?.productId??item?.ingredientId??index);
const indexById=items=>new Map((Array.isArray(items)?items:[]).map((item,index)=>[keyOf(item,index),item]));
function classify(spec,before,after){
 if(!before&&after)return spec[2];
 if(before&&!after)return spec[4]||null;
 if(!before||!after||stable(before)===stable(after))return null;
 if(spec[0]==='orders'){
  if(before.paymentState!=='captured'&&after.paymentState==='captured')return 'payment.recorded';
  if(before.ticketState!=='ready'&&after.ticketState==='ready')return 'order.ready';
  if(!['served','completed'].includes(before.state)&&['served','completed'].includes(after.state))return 'order.delivered';
 }
 if(spec[0]==='purchaseOrders'&&before.status!==after.status){
  if(['ordered','approved'].includes(after.status))return 'purchase_order.approved';
  if(['received','partially_received'].includes(after.status))return 'purchase_order.received';
 }
 if(spec[0]==='recipes')return 'recipe.versioned';
 return spec[3]||null;
}
export function deriveWorkspaceEvents(previous,next,workspaceVersion,occurredAt=new Date().toISOString()){
 const events=[];
 for(const spec of DEFINITIONS){
  const before=indexById(previous?.[spec[0]]),after=indexById(next?.[spec[0]]);
  for(const key of new Set([...before.keys(),...after.keys()])){
   const eventType=classify(spec,before.get(key),after.get(key));if(!eventType)continue;
   const domain=eventType==='payment.recorded'?'cash':spec[1];
   events.push({eventType,domain,entityType:spec[0],entityFingerprint:hash(spec[0]+':'+key),workspaceVersion,source:'workspace_snapshot',demo:Boolean(next?.demo),occurredAt});
  }
 }
 const oldShift=previous?.cashShift||null,newShift=next?.cashShift||null;
 if(!oldShift&&newShift)events.push({eventType:'cash.opened',domain:'cash',entityType:'cashShift',entityFingerprint:hash('cashShift:'+keyOf(newShift,'active')),workspaceVersion,source:'workspace_snapshot',demo:Boolean(next?.demo),occurredAt});
 if(oldShift&&!newShift)events.push({eventType:'cash.closed',domain:'cash',entityType:'cashShift',entityFingerprint:hash('cashShift:'+keyOf(oldShift,'active')),workspaceVersion,source:'workspace_snapshot',demo:Boolean(next?.demo),occurredAt});
 return events;
}
export function buildBusinessIntelligence({schemaTables=[],eventCounts=[],workspace=null,projectionState=null}={}){
 const counts=new Map(eventCounts.map(row=>[row.eventType,Number(row.count)||0])),fields=new Set(Object.keys(workspace||{}));
 const domains=['service','catalog','inventory','purchases','recipes','cash'];
 const collections={service:['orders'],catalog:['products','ingredients','suppliers'],inventory:['stockMovements','wasteRecords','ingredients'],purchases:['purchaseOrders','suppliers'],recipes:['recipes','products','ingredients'],cash:['cashShift','cashShifts','cashMovements']};
 const eventTypes={
  service:['order.created','order.updated','order.ready','order.delivered','order.removed'],
  catalog:['product.created','product.updated','product.removed','ingredient.created','ingredient.updated','ingredient.removed'],
  inventory:['inventory.movement_recorded','inventory.wasted'],
  purchases:['supplier.created','supplier.updated','supplier.removed','purchase_order.created','purchase_order.updated','purchase_order.approved','purchase_order.received','purchase_order.removed'],
  recipes:['recipe.created','recipe.versioned','recipe.removed'],
  cash:['payment.recorded','cash.opened','cash.closed','cash.movement_recorded']
 };
 const coverage=domains.map(domain=>{
  const events=eventTypes[domain].map(eventType=>({eventType,count:counts.get(eventType)||0}));
  const missingCollections=collections[domain].filter(field=>!fields.has(field));
  const observedEvents=events.filter(event=>event.count>0).length;
  return {domain,collections:collections[domain],missingCollections,events,observedEvents,status:missingCollections.length?'incomplete':observedEvents?'observed':'no_activity'};
 });
 const tableNames=new Set(schemaTables.map(table=>table.name)),snapshotBacked=tableNames.has('workspace_snapshots'),eventLedger=tableNames.has('domain_events');
 const normalizedTables=['menu_categories','menu_items','ingredients','recipes','recipe_versions','recipe_components','suppliers','purchase_orders','purchase_order_lines','orders','order_lines','payments','stock_movements','waste_records','cash_shifts','cash_movements','audit_logs'].filter(name=>tableNames.has(name));
 const findings=[];
 if(!workspace)findings.push({severity:'warning',code:'WORKSPACE_NOT_INITIALIZED',message:'Todavía no existe un snapshot operativo para esta sucursal.'});
 if(workspace?.demo)findings.push({severity:'info',code:'DEMO_WORKSPACE',message:'El snapshot está marcado como demostración; sus eventos no representan actividad comercial real.'});
 if(snapshotBacked&&!projectionState)findings.push({severity:'warning',code:'SNAPSHOT_ONLY_PERSISTENCE',message:'El workspace aún no tiene una proyección relacional confirmada.'});
 if(snapshotBacked&&projectionState)findings.push({severity:'info',code:'SNAPSHOT_COMPATIBILITY_MODE',message:'El snapshot conserva compatibilidad con la UI y se sincroniza transaccionalmente con el modelo relacional normalizado.'});
 if(!eventLedger)findings.push({severity:'warning',code:'DOMAIN_EVENT_LEDGER_MISSING',message:'No existe un ledger de eventos de dominio.'});
 if(projectionState)findings.push({severity:'info',code:'NORMALIZED_DOMAIN_PROJECTION_ACTIVE',message:'El workspace se proyecta transaccionalmente a tablas relacionales de catálogo, recetas, compras, pedidos, inventario, pagos de demostración, caja y auditoría.'});
 return {generatedAt:new Date().toISOString(),sourceMode:workspace?.demo?'demo':workspace?'workspace':'uninitialized',persistence:{snapshotBacked,eventLedger,normalizedProjection:Boolean(projectionState),normalizedTables,projectionWorkspaceVersion:projectionState?.workspaceVersion??null,tableNames:[...tableNames].sort()},coverage,totals:{eventTypes:Object.values(eventTypes).flat().length,observedEventTypes:[...counts.values()].filter(count=>count>0).length,recordedEvents:[...counts.values()].reduce((sum,count)=>sum+count,0)},findings};
}
