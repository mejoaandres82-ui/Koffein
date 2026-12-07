import { floCafeProcurementReasonMarker } from "../adapters/supply-read-adapter.mjs";
import {
  createSupplier, createSupplierItem, buildReorderProposal, createPurchaseOrder,
  approvePurchaseOrder, markPurchaseOrderOrdered, receivePurchaseOrder,
  recordSupplierReturn, claimStockPosting, markStockPostingSucceeded,
  markStockPostingUnknown, resolveUnknownStockPosting, requeueBlockedStockPosting
} from "../procurement/procurement-domain.mjs";

const STORE_KEY = "koffein-os.procurement.demo.v2";
const supplies = {
  coffee: { supplyId:"demo-supply-coffee", itemLabel:"Café verde de ejemplo", purchaseUnit:"KG", baseUnit:"G", conversionNumerator:1000, conversionDenominator:1, defaultUnitCostMinor:18000 },
  milk: { supplyId:"demo-supply-milk", itemLabel:"Leche entera de ejemplo", purchaseUnit:"L", baseUnit:"ML", conversionNumerator:1000, conversionDenominator:1, defaultUnitCostMinor:2800 },
  cups: { supplyId:"demo-supply-cups", itemLabel:"Vasos de papel de ejemplo", purchaseUnit:"PACK", baseUnit:"UNIT", conversionNumerator:50, conversionDenominator:1, defaultUnitCostMinor:15000 }
};
const titles = {
  overview:"Resumen de abastecimiento", suppliers:"Proveedores", orders:"Órdenes de compra",
  receipts:"Recepciones", outbox:"Conciliación de inventario"
};
let state = loadState();
let selectedOrderId = state.orders[0]?.purchaseOrderId || null;

function loadState() {
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : [],
        supplierItems: Array.isArray(parsed.supplierItems) ? parsed.supplierItems : [],
        reorderProposals: Array.isArray(parsed.reorderProposals) ? parsed.reorderProposals : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        outbox: Array.isArray(parsed.outbox) ? parsed.outbox : [],
        receipts: Array.isArray(parsed.receipts) ? parsed.receipts : [],
        sequence: Number.isSafeInteger(parsed.sequence) && parsed.sequence > 0 ? parsed.sequence : 1
      };
    }
  } catch { /* use fresh demo seed when storage is unavailable */ }
  const suppliers = [
    createSupplier({supplierId:"demo-supplier-roastery",name:"Tostador de demostración",currency:"MXN",leadTimeDays:2,paymentTerms:"SIMULACIÓN · 7 días",dataLabel:"SIMULATION"}),
    createSupplier({supplierId:"demo-supplier-packaging",name:"Empaques de demostración",currency:"MXN",leadTimeDays:3,paymentTerms:"SIMULACIÓN · contado",dataLabel:"SIMULATION"}),
    createSupplier({supplierId:"demo-supplier-dairy",name:"Lácteos de demostración",currency:"MXN",leadTimeDays:1,paymentTerms:"SIMULACIÓN · contado",dataLabel:"SIMULATION"})
  ];
  const supplierItems = [
    createSupplierItem({
      supplierItemId:"demo-item-coffee",supplyId:supplies.coffee.supplyId,supplierSku:"DEMO-COFFEE-KG",
      itemLabel:supplies.coffee.itemLabel,purchaseUnit:supplies.coffee.purchaseUnit,baseUnit:supplies.coffee.baseUnit,
      conversionNumerator:supplies.coffee.conversionNumerator,conversionDenominator:supplies.coffee.conversionDenominator,
      packSizeMilli:1000,minimumOrderQuantityMilli:2000,quotedUnitCostMinor:18000,currency:"MXN",
      priceEffectiveAt:now(),quoteReference:"COTIZACIÓN SINTÉTICA",dataLabel:"SIMULATION"
    },suppliers[0]),
    createSupplierItem({
      supplierItemId:"demo-item-cups",supplyId:supplies.cups.supplyId,supplierSku:"DEMO-CUPS-PACK",
      itemLabel:supplies.cups.itemLabel,purchaseUnit:supplies.cups.purchaseUnit,baseUnit:supplies.cups.baseUnit,
      conversionNumerator:supplies.cups.conversionNumerator,conversionDenominator:supplies.cups.conversionDenominator,
      packSizeMilli:1000,minimumOrderQuantityMilli:1000,quotedUnitCostMinor:15000,currency:"MXN",
      priceEffectiveAt:now(),quoteReference:"COTIZACIÓN SINTÉTICA",dataLabel:"SIMULATION"
    },suppliers[1]),
    createSupplierItem({
      supplierItemId:"demo-item-milk",supplyId:supplies.milk.supplyId,supplierSku:"DEMO-MILK-L",
      itemLabel:supplies.milk.itemLabel,purchaseUnit:supplies.milk.purchaseUnit,baseUnit:supplies.milk.baseUnit,
      conversionNumerator:supplies.milk.conversionNumerator,conversionDenominator:supplies.milk.conversionDenominator,
      packSizeMilli:1000,minimumOrderQuantityMilli:2000,quotedUnitCostMinor:2800,currency:"MXN",
      priceEffectiveAt:now(),quoteReference:"COTIZACIÓN SINTÉTICA",dataLabel:"SIMULATION"
    },suppliers[2])
  ];
  const seed = {
    suppliers, supplierItems, reorderProposals:[],
    orders: [], outbox: [], receipts: [], sequence: 1
  };
  try { localStorage.setItem(STORE_KEY, JSON.stringify(seed)); } catch { /* session-only mode */ }
  return seed;
}
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch { toast("Almacenamiento local no disponible: los cambios viven solo en esta sesión."); }
}
function money(minor, currency="MXN") {
  return new Intl.NumberFormat("es-MX",{style:"currency",currency}).format((minor||0)/100);
}
function time(value) {
  return new Date(value).toLocaleString("es-MX",{dateStyle:"short",timeStyle:"short"});
}
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function toast(message) {
  const el=document.querySelector("#toast"); el.textContent=message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2800);
}
function now() { return new Date().toISOString(); }
function nextId(prefix) { return prefix + "-" + String(state.sequence++).padStart(4,"0"); }
function supplierName(id) { return state.suppliers.find(x=>x.supplierId===id)?.name || "Proveedor desconocido"; }
function poLabel(po) { return po.purchaseOrderId.toUpperCase(); }
function statusBadge(status) {
  const cls = ["RECEIVED","POSTED"].includes(status)?"success":
    ["NEEDS_RECONCILIATION","BLOCKED","FAILED_FINAL","CANCELLED"].includes(status)?"danger":"pending";
  return '<span class="badge '+cls+'">'+esc(status.replaceAll("_"," "))+'</span>';
}
function table(headers, rows) {
  if (!rows.length) return '<div class="empty-state">Todavía no hay registros en esta vista.</div>';
  return '<table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join("")+'</tr></thead><tbody>'+
    rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
}
function activeOrders() { return state.orders.filter(o=>!["RECEIVED","CANCELLED"].includes(o.status)); }
function renderMetrics() {
  document.querySelector("#metric-suppliers").textContent=state.suppliers.length;
  document.querySelector("#metric-open").textContent=activeOrders().length;
  document.querySelector("#metric-receipts").textContent=state.receipts.length;
  document.querySelector("#metric-outbox").textContent=state.outbox.filter(e=>e.status!=="POSTED").length;
}
function renderSupplierOptions() {
  const options=state.suppliers.filter(s=>s.active).map(s=>'<option value="'+esc(s.supplierId)+'">'+esc(s.name)+'</option>').join("");
  document.querySelector("#po-supplier").innerHTML=options||'<option value="">Agrega un proveedor primero</option>';
  document.querySelector("#supplier-item-supplier").innerHTML=options||'<option value="">Agrega un proveedor primero</option>';
  renderPOItemOptions();
  renderSupplierSupplyOptions();
  renderReorderItemOptions();
}
function renderSupplierSupplyOptions() {
  document.querySelector("#supplier-item-supply").innerHTML=Object.entries(supplies).map(([key,s])=>'<option value="'+key+'">'+esc(s.itemLabel)+' · '+s.purchaseUnit+'</option>').join("");
}
function renderPOItemOptions() {
  const supplierId=document.querySelector("#po-supplier").value;
  const items=state.supplierItems.filter(item=>item.active && item.supplierId===supplierId);
  document.querySelector("#po-supply").innerHTML=items.map(item=>'<option value="'+esc(item.supplierItemId)+'">'+esc(item.itemLabel)+' · '+esc(item.purchaseUnit)+'</option>').join("")||'<option value="">No hay artículos para este proveedor</option>';
  updateSupplyHint();
}
function updateSupplyHint() {
  const item=state.supplierItems.find(x=>x.supplierItemId===document.querySelector("#po-supply").value);
  document.querySelector("#po-unit-hint").textContent=item
    ? 'Unidad de compra: '+item.purchaseUnit+' → unidad base: '+item.baseUnit+' · empaque '+(item.packSizeMilli/1000)+' · MOQ '+(item.minimumOrderQuantityMilli/1000)+' · cotización '+money(item.quotedUnitCostMinor,item.currency)
    : "Selecciona un artículo de proveedor.";
  const cost=document.querySelector('#po-form [name="unitCost"]');
  if(item && !cost.dataset.manual) cost.value=(item.quotedUnitCostMinor/100).toFixed(2);
}
function renderSuppliers() {
  document.querySelector("#supplier-list").innerHTML=state.suppliers.map(s=>
    '<div class="supplier-card"><strong>'+esc(s.name)+'</strong><small>'+esc(s.currency)+' · lead time '+s.leadTimeDays+' días · '+esc(s.paymentTerms)+'</small><small>SIMULATION / '+(s.active?"ACTIVO":"INACTIVO")+'</small></div>'
  ).join("")||'<div class="empty-state">Sin proveedores.</div>';
}
function renderSupplierItems() {
  const rows=state.supplierItems.map(item=>[
    esc(item.supplierSku)+'<small>'+esc(item.itemLabel)+'</small>',
    esc(supplierName(item.supplierId)),
    (item.packSizeMilli/1000)+' '+esc(item.purchaseUnit),
    'MOQ '+(item.minimumOrderQuantityMilli/1000),
    money(item.quotedUnitCostMinor,item.currency)
  ]);
  document.querySelector("#supplier-item-list").innerHTML=table(["SKU / ARTÍCULO","PROVEEDOR","EMPAQUE","MÍNIMO","COTIZACIÓN"],rows);
}
function renderReorderItemOptions() {
  document.querySelector("#reorder-item").innerHTML=state.supplierItems.filter(x=>x.active).map(item=>
    '<option value="'+esc(item.supplierItemId)+'">'+esc(item.itemLabel)+' · '+esc(supplierName(item.supplierId))+' · '+esc(item.purchaseUnit)+'</option>'
  ).join("")||'<option value="">Crea un artículo de proveedor primero</option>';
  updateReorderContext();
}
function updateReorderContext() {
  const item=state.supplierItems.find(x=>x.supplierItemId===document.querySelector("#reorder-item").value);
  const supplier=state.suppliers.find(x=>x.supplierId===item?.supplierId);
  document.querySelector("#reorder-context").textContent=item && supplier
    ? 'Stock y consumo en '+item.baseUnit+' · compra en '+item.purchaseUnit+' · plazo de entrega: '+supplier.leadTimeDays+' días · empaque: '+(item.packSizeMilli/1000)+' '+item.purchaseUnit+' · MOQ: '+(item.minimumOrderQuantityMilli/1000)+' '+item.purchaseUnit
    : "El plazo de entrega proviene de la ficha del proveedor.";
}
function renderReorderResult(proposalRecord) {
  const target=document.querySelector("#reorder-result");
  if(!proposalRecord) { target.textContent="La propuesta calcula demanda durante lead time + seguridad y redondea a empaque y MOQ. No envía una orden."; return; }
  const proposal=proposalRecord.proposal;
  const item=state.supplierItems.find(x=>x.supplierItemId===proposal.supplierItemId);
  if(!proposal || !item) { target.textContent="No hay propuesta seleccionada."; return; }
  const status=proposal.status==="SUGGESTED"?"Propuesta sugerida":"No se requiere compra";
  target.innerHTML='<div class="detail-grid"><div class="detail-tile"><small>RESULTADO</small><strong>'+esc(status)+'</strong></div><div class="detail-tile"><small>CANTIDAD</small><strong>'+(proposal.recommendedOrderQuantityMilli/1000)+' '+esc(item.purchaseUnit)+'</strong></div><div class="detail-tile"><small>COSTO ESTIMADO</small><strong>'+money(proposal.estimatedCostMinor,proposal.currency)+'</strong></div></div>'+
    '<p class="warning-note">DEMO / SIMULATION. Requiere aprobación humana. No se envía ni confirma ninguna compra.</p>'+
    (proposal.status==="SUGGESTED"?'<button class="table-action" data-reorder-action="prepare" data-proposal="'+esc(proposalRecord.proposalId)+'">Preparar borrador de compra →</button>':"");
}
function renderOrderRows(target, recent=false) {
  const orders=[...state.orders].reverse().slice(0,recent?5:100);
  const rows=orders.map(po=>[
    '<button class="table-action" data-open-order="'+esc(po.purchaseOrderId)+'">'+esc(poLabel(po))+'</button>',
    esc(supplierName(po.supplierId)),
    statusBadge(po.status),
    money(po.subtotalMinor,po.currency),
    '<small>'+time(po.createdAt)+'</small>'
  ]);
  document.querySelector(target).innerHTML=table(["ORDEN","PROVEEDOR","ESTADO","TOTAL","CREADA"],rows);
}
function renderOrderOptions() {
  const eligible=state.orders.filter(o=>["ORDERED","PARTIALLY_RECEIVED"].includes(o.status));
  document.querySelector("#receipt-po").innerHTML=eligible.map(o=>'<option value="'+esc(o.purchaseOrderId)+'">'+esc(poLabel(o))+' · '+esc(supplierName(o.supplierId))+'</option>').join("")||'<option value="">No hay órdenes por recibir</option>';
  renderReceiptLineOptions();
}
function renderReceiptLineOptions() {
  const order=state.orders.find(o=>o.purchaseOrderId===document.querySelector("#receipt-po").value);
  const lines=(order?.lines||[]).filter(l=>l.receivedQuantityMilli<l.orderedQuantityMilli);
  document.querySelector("#receipt-line").innerHTML=lines.map(l=>'<option value="'+esc(l.lineId)+'">'+esc(l.itemLabel)+' · restante '+(l.orderedQuantityMilli-l.receivedQuantityMilli)/1000+' '+esc(l.purchaseUnit)+'</option>').join("")||'<option value="">Sin cantidades pendientes</option>';
  updateReceiptMax();
}
function renderReturnOptions() {
  const eligible=state.orders.filter(order=>
    ["PARTIALLY_RECEIVED","RECEIVED"].includes(order.status) &&
    order.lines.some(line=>(line.receivedQuantityMilli-(line.returnedQuantityMilli||0))>0)
  );
  document.querySelector("#return-po").innerHTML=eligible.map(order=>
    '<option value="'+esc(order.purchaseOrderId)+'">'+esc(poLabel(order))+' · '+esc(supplierName(order.supplierId))+'</option>'
  ).join("")||'<option value="">No hay órdenes con cantidades disponibles para devolver</option>';
  renderReturnLineOptions();
}
function renderReturnLineOptions() {
  const order=state.orders.find(item=>item.purchaseOrderId===document.querySelector("#return-po").value);
  const lines=(order?.lines||[]).filter(line=>(line.receivedQuantityMilli-(line.returnedQuantityMilli||0))>0);
  document.querySelector("#return-line").innerHTML=lines.map(line=>
    '<option value="'+esc(line.lineId)+'">'+esc(line.itemLabel)+' · disponible '+((line.receivedQuantityMilli-(line.returnedQuantityMilli||0))/1000)+' '+esc(line.purchaseUnit)+'</option>'
  ).join("")||'<option value="">Sin cantidades disponibles</option>';
  updateReturnMax();
}
function updateReturnMax() {
  const order=state.orders.find(item=>item.purchaseOrderId===document.querySelector("#return-po").value);
  const line=order?.lines.find(item=>item.lineId===document.querySelector("#return-line").value);
  const input=document.querySelector("#return-quantity");
  if(line) {
    input.max=((line.receivedQuantityMilli-(line.returnedQuantityMilli||0))/1000).toString();
    if(Number(input.value)>Number(input.max)) input.value=input.max;
  }
}
function updateReceiptMax() {
  const order=state.orders.find(o=>o.purchaseOrderId===document.querySelector("#receipt-po").value);
  const line=order?.lines.find(l=>l.lineId===document.querySelector("#receipt-line").value);
  const input=document.querySelector("#receipt-quantity");
  if(line) {
    input.max=((line.orderedQuantityMilli-line.receivedQuantityMilli)/1000).toString();
    if(Number(input.value)>Number(input.max)) input.value=input.max;
  }
}
function renderReceipts() {
  const rows=[...state.receipts].reverse().map(r=>[
    esc(r.receiptId.toUpperCase()),
    esc(r.purchaseOrderId.toUpperCase()),
    esc(r.receivedBy),
    '<small>'+time(r.receivedAt)+'</small>',
    r.lines.map(l=>esc(l.itemLabel)+': '+(l.purchaseQuantityMilli/1000)+' '+esc(l.purchaseUnit)).join("<br>")
  ]);
  document.querySelector("#receipt-list").innerHTML=table(["RECEPCIÓN","ORDEN","RESPONSABLE","FECHA","CANTIDADES"],rows);
}
function renderReturns() {
  const rows=state.orders.flatMap(order=>(order.returns||[]).map(item=>[
    esc(item.returnId.toUpperCase()),
    esc(poLabel(order)),
    esc(supplierName(order.supplierId)),
    '<small>'+time(item.returnedAt)+'</small>',
    money(item.creditTotalMinor,item.currency),
    item.supplierDocumentReference?esc(item.supplierDocumentReference):'<small>Sin referencia</small>',
    item.lines.map(line=>esc(line.reason)+' · '+(line.purchaseQuantityMilli/1000)+' '+esc(line.purchaseUnit)).join("<br>")
  ])).reverse();
  document.querySelector("#return-list").innerHTML=table(["DEVOLUCIÓN","ORDEN","PROVEEDOR","FECHA","CRÉDITO ESTIMADO","REFERENCIA","MOTIVO / CANTIDAD"],rows);
}
function renderOutbox() {
  const rows=[...state.outbox].reverse().map(e=>[
    esc(e.eventId), esc(e.supplyId),
    esc(e.movementType||"PURCHASE_RECEIPT")+' / '+esc(e.inventoryDirection||"INCREASE"),
    (e.quantityMilli/1000)+' '+esc(e.unit), money(e.totalCostMinor,e.currency),
    '<code class="reason-marker">'+esc(floCafeProcurementReasonMarker(e.idempotencyKey))+'</code>',
    statusBadge(e.status),
    e.status==="PENDING"
      ? '<button class="table-action" data-outbox-action="post" data-event="'+esc(e.eventId)+'">Simular publicación</button><button class="table-action" data-outbox-action="timeout" data-event="'+esc(e.eventId)+'">Simular timeout</button>'
      : e.status==="NEEDS_RECONCILIATION"
      ? '<button class="table-action" data-outbox-action="found" data-event="'+esc(e.eventId)+'">Encontrado en FloCafe</button><button class="table-action" data-outbox-action="absent" data-event="'+esc(e.eventId)+'">Confirmar ausente</button>'
      : e.status==="BLOCKED"
      ? '<small>'+esc(e.blockedCode||"BLOCKED")+' · '+esc(e.blockedReason||"")+'</small><button class="table-action" data-outbox-action="requeue" data-event="'+esc(e.eventId)+'">Simular reapertura autorizada</button>'
      : '<small>'+esc(e.remoteMovementId||e.reconciledAs||"")+'</small>'
  ]);
  document.querySelector("#outbox-list").innerHTML=table(["EVENTO","INSUMO","MOVIMIENTO","CANTIDAD BASE","COSTO","RAZÓN EXACTA PARA FLOCAFE","ESTADO","ACCIÓN"],rows);
}
function renderOrderDetail() {
  const po=state.orders.find(o=>o.purchaseOrderId===selectedOrderId);
  const target=document.querySelector("#order-detail");
  document.querySelector("#selected-po-status").textContent=po?po.status:"Sin selección";
  if(!po) { target.textContent="Selecciona una orden de la tabla."; return; }
  const lines=po.lines.map(l=>
    '<tr><td>'+esc(l.itemLabel)+'</td><td>'+l.orderedQuantityMilli/1000+' '+esc(l.purchaseUnit)+'</td><td>'+l.receivedQuantityMilli/1000+' '+esc(l.purchaseUnit)+'</td><td>'+money(l.unitCostMinor,po.currency)+'</td></tr>'
  ).join("");
  let action="";
  if(po.status==="DRAFT") action='<button class="primary-button" data-po-action="approve" data-po="'+esc(po.purchaseOrderId)+'">Aprobar orden</button>';
  else if(po.status==="APPROVED") action='<button class="primary-button" data-po-action="order" data-po="'+esc(po.purchaseOrderId)+'">Marcar como enviada</button>';
  else if(["ORDERED","PARTIALLY_RECEIVED"].includes(po.status)) action='<button class="table-action" data-view="receipts">Registrar recepción →</button>';
  target.innerHTML=
    '<div class="detail-grid"><div class="detail-tile"><small>PROVEEDOR</small><strong>'+esc(supplierName(po.supplierId))+'</strong></div><div class="detail-tile"><small>TOTAL</small><strong>'+money(po.subtotalMinor,po.currency)+'</strong></div><div class="detail-tile"><small>ESTADO</small><strong>'+esc(po.status)+'</strong></div></div>'+
    '<div class="table-wrap"><table><thead><tr><th>INSUMO</th><th>ORDENADO</th><th>RECIBIDO</th><th>COSTO / UNIDAD</th></tr></thead><tbody>'+lines+'</tbody></table></div>'+
    '<div class="detail-actions">'+action+'</div><p class="warning-note">Datos sintéticos. La recepción solo genera un evento local pendiente; no modifica el inventario real.</p>';
}
function render() {
  renderMetrics(); renderSupplierOptions(); renderSuppliers(); renderSupplierItems(); renderReorderItemOptions();
  renderOrderRows("#order-list"); renderOrderRows("#recent-orders",true);
  renderOrderOptions(); renderReceipts(); renderReturnOptions(); renderReturns(); renderOutbox(); renderOrderDetail();
  renderReorderResult(state.reorderProposals?.[0] || null);
}
function setView(name) {
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+name));
  document.querySelectorAll(".nav-item").forEach(v=>v.classList.toggle("active",v.dataset.view===name));
  document.querySelector("#view-title").textContent=titles[name]||titles.overview;
}
function formData(form) { return Object.fromEntries(new FormData(form).entries()); }
function commitOrder(next) {
  const index=state.orders.findIndex(o=>o.purchaseOrderId===next.purchaseOrderId);
  if(index<0) state.orders.push(next); else state.orders[index]=next;
}
document.addEventListener("click",event=>{
  const nav=event.target.closest("[data-view]");
  if(nav) { setView(nav.dataset.view); return; }
  const open=event.target.closest("[data-open-order]");
  if(open) { selectedOrderId=open.dataset.openOrder; renderOrderDetail(); return; }
  const poAction=event.target.closest("[data-po-action]");
  if(poAction) {
    const order=state.orders.find(o=>o.purchaseOrderId===poAction.dataset.po);
    if(!order) return;
    if(poAction.dataset.poAction==="approve") {
      commitOrder(approvePurchaseOrder(order,{actorId:"demo-owner",at:now()}));
    } else if(poAction.dataset.poAction==="order") {
      commitOrder(markPurchaseOrderOrdered(order,{actorId:"demo-owner",at:now(),externalReference:"DEMO-"+order.purchaseOrderId}));
    }
    persist(); render(); toast("Estado de orden actualizado.");
    return;
  }
  const reorderAction=event.target.closest("[data-reorder-action]");
  if(reorderAction) {
    const record=state.reorderProposals.find(x=>x.proposalId===reorderAction.dataset.proposal);
    const proposal=record?.proposal;
    const item=state.supplierItems.find(x=>x.supplierItemId===proposal?.supplierItemId);
    if(!record || !item || proposal.status!=="SUGGESTED" || proposal.requiresApproval!==true || proposal.autoSubmit!==false) {
      toast("La propuesta no está disponible para preparar un borrador.");
      return;
    }
    document.querySelector("#po-supplier").value=item.supplierId;
    renderPOItemOptions();
    document.querySelector("#po-supply").value=item.supplierItemId;
    updateSupplyHint();
    document.querySelector("#po-form [name=quantity]").value=(proposal.recommendedOrderQuantityMilli/1000).toString();
    document.querySelector("#po-form [name=unitCost]").value=(item.quotedUnitCostMinor/100).toFixed(2);
    document.querySelector("#po-form [name=unitCost]").dataset.manual="1";
    setView("orders");
    toast("Borrador preparado. Revisa y crea la orden; no se envió al proveedor.");
    return;
  }
  const outbox=event.target.closest("[data-outbox-action]");
  if(outbox) {
    const index=state.outbox.findIndex(x=>x.eventId===outbox.dataset.event);
    if(index<0) return;
    let item=state.outbox[index]; const at=now();
    if(outbox.dataset.outboxAction==="post") {
      item=claimStockPosting(item,{workerId:"demo-sync-worker",at});
      item=markStockPostingSucceeded(item,{remoteMovementId:"DEMO-FLO-"+String(state.sequence++).padStart(5,"0"),at});
    } else if(outbox.dataset.outboxAction==="timeout") {
      item=claimStockPosting(item,{workerId:"demo-sync-worker",at});
      item=markStockPostingUnknown(item,{at,reason:"Timeout simulado después del envío; resultado desconocido."});
    } else if(outbox.dataset.outboxAction==="found") {
      item=resolveUnknownStockPosting(item,{actorId:"demo-manager",at,remoteMovementId:"DEMO-FLO-RECONCILED-"+String(state.sequence++).padStart(4,"0")});
    } else if(outbox.dataset.outboxAction==="absent") {
      item=resolveUnknownStockPosting(item,{actorId:"demo-manager",at,confirmedAbsent:true});
    } else if(outbox.dataset.outboxAction==="requeue") {
      item=requeueBlockedStockPosting(item,{
        actorId:"demo-manager",
        at,
        reason:"Reapertura manual simulada tras corregir la causa del bloqueo."
      });
    }
    state.outbox[index]=item; persist(); render(); toast("Evento de inventario actualizado en simulación.");
  }
});
document.querySelector("#supplier-form").addEventListener("submit",event=>{
  event.preventDefault();
  try {
    const d=formData(event.currentTarget);
    const supplier=createSupplier({
      supplierId:nextId("demo-supplier"),name:d.name,currency:d.currency,
      leadTimeDays:Number(d.leadTimeDays),paymentTerms:d.paymentTerms||"NOT_CONFIGURED",
      dataLabel:"SIMULATION"
    });
    state.suppliers.push(supplier); persist(); event.currentTarget.reset(); render();
    toast("Proveedor sintético agregado.");
  } catch(error) { toast(error.message||"No se pudo agregar el proveedor."); }
});
document.querySelector("#po-supplier").addEventListener("change",()=>{
  document.querySelector("#po-form [name=unitCost]").dataset.manual="";
  renderPOItemOptions();
});
document.querySelector("#po-supply").addEventListener("change",()=>{
  document.querySelector("#po-form [name=unitCost]").dataset.manual="";
  updateSupplyHint();
});
document.querySelector("#supplier-item-supply").addEventListener("change",()=>{
  const supply=supplies[document.querySelector("#supplier-item-supply").value];
  const form=document.querySelector("#supplier-item-form");
  if(supply) {
    form.querySelector('[name="packSize"]').value="1";
    form.querySelector('[name="minimumOrder"]').value="1";
    form.querySelector('[name="quotedUnitCost"]').value=(supply.defaultUnitCostMinor/100).toFixed(2);
  }
});
document.querySelector("#reorder-item").addEventListener("change",updateReorderContext);
document.querySelector("#receipt-po").addEventListener("change",renderReceiptLineOptions);
document.querySelector("#receipt-line").addEventListener("change",updateReceiptMax);
document.querySelector("#return-po").addEventListener("change",renderReturnLineOptions);
document.querySelector("#return-line").addEventListener("change",updateReturnMax);
document.querySelector("#po-form [name=unitCost]").addEventListener("input",event=>{event.target.dataset.manual="1";});

document.querySelector("#supplier-item-form").addEventListener("submit",event=>{
  event.preventDefault();
  try {
    const d=formData(event.currentTarget);
    const supplier=state.suppliers.find(x=>x.supplierId===d.supplierId);
    const supply=supplies[d.supplyKey];
    if(!supplier || !supply) throw new Error("Selecciona un proveedor e insumo válidos.");
    const item=createSupplierItem({
      supplierItemId:nextId("demo-item"),
      supplyId:supply.supplyId,
      supplierSku:d.supplierSku,
      itemLabel:supply.itemLabel,
      purchaseUnit:supply.purchaseUnit,
      baseUnit:supply.baseUnit,
      conversionNumerator:supply.conversionNumerator,
      conversionDenominator:supply.conversionDenominator,
      packSizeMilli:Math.round(Number(d.packSize)*1000),
      minimumOrderQuantityMilli:Math.round(Number(d.minimumOrder)*1000),
      quotedUnitCostMinor:Math.round(Number(d.quotedUnitCost)*100),
      currency:supplier.currency,
      priceEffectiveAt:now(),
      quoteReference:"COTIZACIÓN SINTÉTICA",
      dataLabel:"SIMULATION"
    },supplier);
    state.supplierItems.push(item);
    persist(); event.currentTarget.reset(); render();
    toast("Artículo de proveedor sintético agregado.");
  } catch(error) {
    toast(error.message||"No se pudo guardar el artículo de proveedor.");
  }
});

document.querySelector("#reorder-form").addEventListener("submit",event=>{
  event.preventDefault();
  try {
    const d=formData(event.currentTarget);
    const item=state.supplierItems.find(x=>x.supplierItemId===d.supplierItemId);
    const supplier=state.suppliers.find(x=>x.supplierId===item?.supplierId);
    if(!item || !supplier) throw new Error("Selecciona un artículo de proveedor válido.");
    const proposal=buildReorderProposal({
      supplierItem:item,
      onHandQuantityMilli:Math.round(Number(d.onHand)*1000),
      averageDailyConsumptionMilli:Math.round(Number(d.dailyConsumption)*1000),
      minimumStockMilli:Math.round(Number(d.minimumStock)*1000),
      leadTimeDays:supplier.leadTimeDays,
      safetyDays:Number(d.safetyDays),
      dataLabel:"SIMULATION"
    });
    const record={proposalId:nextId("demo-reorder"),createdAt:now(),proposal};
    state.reorderProposals.unshift(record);
    persist();
    renderReorderResult(record);
    toast(proposal.status==="SUGGESTED"?"Propuesta calculada; requiere aprobación humana.":"Existencia suficiente para el horizonte configurado.");
  } catch(error) {
    toast(error.message||"No se pudo calcular el reabastecimiento.");
  }
});

document.querySelector("#po-form").addEventListener("submit",event=>{
  event.preventDefault();
  try {
    const d=formData(event.currentTarget);
    const supplier=state.suppliers.find(x=>x.supplierId===d.supplierId);
    const item=state.supplierItems.find(x=>x.supplierItemId===d.supplierItemId);
    if(!supplier || !item || item.supplierId!==supplier.supplierId) {
      throw new Error("El artículo debe pertenecer al proveedor seleccionado.");
    }
    const quantityMilli=Math.round(Number(d.quantity)*1000);
    const unitCostMinor=Math.round(Number(d.unitCost)*100);
    const po=createPurchaseOrder({
      purchaseOrderId:nextId("demo-po"),
      supplierId:supplier.supplierId,
      currency:supplier.currency,
      createdAt:now(),
      createdBy:"demo-manager",
      dataLabel:"SIMULATION",
      lines:[{
        lineId:nextId("demo-line"),
        supplyId:item.supplyId,
        itemLabel:item.itemLabel,
        supplierSku:item.supplierSku,
        purchaseUnit:item.purchaseUnit,
        baseUnit:item.baseUnit,
        conversionNumerator:item.conversionNumerator,
        conversionDenominator:item.conversionDenominator,
        packSizeMilli:item.packSizeMilli,
        orderedQuantityMilli:quantityMilli,
        unitCostMinor,
        minimumOrderQuantityMilli:item.minimumOrderQuantityMilli
      }]
    },supplier);
    state.orders.push(po);
    selectedOrderId=po.purchaseOrderId;
    persist();
    event.currentTarget.reset();
    document.querySelector("#po-form [name=quantity]").value="2";
    document.querySelector("#po-form [name=unitCost]").dataset.manual="";
    render();
    toast("Orden creada como borrador. Requiere aprobación y envío manual.");
  } catch(error) {
    toast(error.message||"No se pudo crear la orden.");
  }
});
document.querySelector("#receipt-form").addEventListener("submit",event=>{
  event.preventDefault();
  try {
    const d=formData(event.currentTarget);
    const po=state.orders.find(x=>x.purchaseOrderId===d.purchaseOrderId);
    const result=receivePurchaseOrder(po,{
      receiptId:nextId("demo-receipt"),receivedAt:now(),
      lines:[{lineId:d.lineId,quantityMilli:Math.round(Number(d.quantity)*1000)}]
    },{actorId:d.actorId});
    commitOrder(result.purchaseOrder);
    state.receipts.push({
      receiptId:result.receipt.receiptId,purchaseOrderId:result.receipt.purchaseOrderId,
      receivedBy:result.receipt.receivedBy,receivedAt:result.receipt.receivedAt,
      lines:result.receipt.lines.map(line=>{
        const original=po.lines.find(x=>x.lineId===line.lineId);
        return {...line,itemLabel:original.itemLabel,purchaseUnit:original.purchaseUnit};
      })
    });
    state.outbox.push(...result.stockPostingEvents);
    selectedOrderId=po.purchaseOrderId; persist(); render();
    toast("Recepción registrada; "+result.stockPostingEvents.length+" evento(s) pendientes de conciliación.");
  } catch(error) { toast(error.message||"No se pudo registrar la recepción."); }
});

document.querySelector("#return-form").addEventListener("submit",event=>{
  event.preventDefault();
  try {
    const d=formData(event.currentTarget);
    const order=state.orders.find(item=>item.purchaseOrderId===d.purchaseOrderId);
    if(!order) throw new Error("Selecciona una orden válida.");
    const result=recordSupplierReturn(order,{
      returnId:nextId("demo-return"),
      returnedAt:now(),
      supplierDocumentReference:d.supplierDocumentReference || null,
      lines:[{
        lineId:d.lineId,
        quantityMilli:Math.round(Number(d.quantity)*1000),
        reason:d.reason
      }]
    },{actorId:d.actorId});
    commitOrder(result.purchaseOrder);
    state.outbox.push(...result.stockPostingEvents);
    selectedOrderId=order.purchaseOrderId;
    persist(); event.currentTarget.reset(); render();
    toast("Devolución registrada. Crédito estimado "+money(result.supplierReturn.creditTotalMinor,result.supplierReturn.currency)+". Evento de disminución pendiente de conciliación.");
  } catch(error) {
    toast(error.message||"No se pudo registrar la devolución.");
  }
});
render();
document.querySelector("#receipt-form").addEventListener("reset",updateReceiptMax);
