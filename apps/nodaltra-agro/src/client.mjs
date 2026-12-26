import "./styles.css";

const root=document.querySelector("#app"),toastNode=document.querySelector("#toast");
const state={user:null,scopes:[],scope:null,tab:"home",data:{},caseDetail:null,intelProposal:null,intelRecordText:"",intelAssessment:null,marketForecast:null,climateResult:null,climateVariable:"T2M"};
const nav=[["home","Resumen"],["intelligence","Inteligencia"],["production","Producción"],["cases","Trámites"],["costs","Costos y pérdidas"],["market","Compras y ventas"],["orders","Pedidos"]];
const states=[["MX-AGS","Aguascalientes"],["MX-BCN","Baja California"],["MX-BCS","Baja California Sur"],["MX-CAM","Campeche"],["MX-CHP","Chiapas"],["MX-CHH","Chihuahua"],["MX-CMX","Ciudad de México"],["MX-COA","Coahuila"],["MX-COL","Colima"],["MX-DUR","Durango"],["MX-GUA","Guanajuato"],["MX-GRO","Guerrero"],["MX-HID","Hidalgo"],["MX-JAL","Jalisco"],["MX-MEX","México"],["MX-MIC","Michoacán"],["MX-MOR","Morelos"],["MX-NAY","Nayarit"],["MX-NLE","Nuevo León"],["MX-OAX","Oaxaca"],["MX-PUE","Puebla"],["MX-QRO","Querétaro"],["MX-ROO","Quintana Roo"],["MX-SLP","San Luis Potosí"],["MX-SIN","Sinaloa"],["MX-SON","Sonora"],["MX-TAB","Tabasco"],["MX-TAM","Tamaulipas"],["MX-TLA","Tlaxcala"],["MX-VER","Veracruz"],["MX-YUC","Yucatán"],["MX-ZAC","Zacatecas"]];
const categories=[["crop","Agrícola"],["livestock","Pecuario"],["dairy","Leche"],["eggs","Huevo"],["honey","Miel"],["aquaculture","Acuícola"],["feed","Forraje"],["processed","Procesado"],["inputs","Insumos"],["other","Otro"]];
const cases=[["government_support","Apoyos públicos"],["water_rights","Agua y concesiones"],["energy","Electricidad / PEUA"],["insurance","Seguro"],["climate_loss","Siniestro climático"],["crop_health","Sanidad vegetal"],["animal_health","Sanidad animal"],["movement_compliance","Movilización"],["finance","Financiamiento"],["commercial","Comercialización"],["input_supply","Insumos"],["labor","Mano de obra"],["security","Seguridad"],["machinery","Maquinaria"],["other","Otro"]];
const $=s=>root.querySelector(s),esc=v=>String(v??"").replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const opts=(a,empty="Selecciona…")=>'<option value="">'+empty+'</option>'+a.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join("");
const fmt=v=>v?new Intl.DateTimeFormat("es-MX",{dateStyle:"medium"}).format(new Date(v)):"—";
const money=(v,c="MXN")=>new Intl.NumberFormat("es-MX",{style:"currency",currency:c}).format(Number(v||0)/100);
const flash=(msg,bad=false)=>{toastNode.textContent=msg;toastNode.className="toast show"+(bad?" error":"");setTimeout(()=>toastNode.className="toast",3500);};
const rows=(headers,data)=>!data.length?'<p class="muted">Todavía no hay registros.</p>':'<div class="table-wrap"><table><thead><tr>'+headers.map(x=>"<th>"+x+"</th>").join("")+'</tr></thead><tbody>'+data.map(r=>"<tr>"+r.map(x=>"<td>"+esc(x??"—")+"</td>").join("")+"</tr>").join("")+"</tbody></table></div>";
function fd(form){return Object.fromEntries(new FormData(form).entries());}
async function api(path,options={},retry=true){
 const h=new Headers(options.headers||{});if(state.scope){h.set("x-nodaltra-tenant-id",state.scope.tenantId);h.set("x-nodaltra-location-id",state.scope.locationId);}
 if(options.body&&!h.has("content-type"))h.set("content-type","application/json");
 let r=await fetch(path,{...options,headers:h,credentials:"same-origin",cache:"no-store"});
 if(r.status===401&&retry&&!path.includes("/auth/login")){const refresh=await fetch("/api/auth/refresh",{method:"POST",credentials:"same-origin"});if(refresh.ok)r=await fetch(path,{...options,headers:h,credentials:"same-origin",cache:"no-store"});}
 const body=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(body.message||body.error||"No se pudo completar la operación.");e.status=r.status;e.body=body;throw e;}return body;
}
async function refreshData(){
 const routes={overview:"/api/agro/overview",units:"/api/agro/units",cycles:"/api/agro/cycles",lots:"/api/agro/lots",cases:"/api/agro/cases",costs:"/api/agro/costs",documents:"/api/agro/documents",offers:"/api/agro/offers",demands:"/api/agro/market/demand",supply:"/api/agro/market/supply",matches:"/api/agro/matches",orders:"/api/agro/orders",workflows:"/api/agro/workflows",intelligenceRules:"/api/agro/intelligence/rules",intelligenceHistory:"/api/agro/intelligence/history",marketCatalog:"/api/agro/intelligence/market-catalog",forecastHistory:"/api/agro/intelligence/forecast-history",climateHistory:"/api/agro/intelligence/climate-history",officialIndicators:"/api/agro/intelligence/official-indicators"};
 const result=await Promise.allSettled(Object.entries(routes).map(async([k,url])=>({k,p:await api(url)})));
 for(const item of result)if(item.status==="fulfilled"){const {k,p}=item.value;state.data[k]=p[k]??p.items??p.overview??p;}
}
function login(message=""){
 root.innerHTML='<main class="auth"><section class="auth-brand"><div class="brand"><span class="mark">N.</span><span><b>NODALTRA</b><small>AGRO · PRODUCTOR WORKBENCH</small></span></div><div><span class="eyebrow">OPERACIÓN AGROPECUARIA</span><h1>Tu producción.<br><em>Todo conectado.</em></h1><p>Producción, trámites, costos, compradores y seguimiento desde un solo espacio.</p></div><small class="foot">MÉXICO · AGRICULTURA Y PECUARIA</small></section><section class="auth-main"><form id="login"><span class="eyebrow">ACCESO SEGURO</span><h2>Iniciar sesión</h2><p class="muted">Utiliza la cuenta invitada por tu organización.</p>'+(message?'<p class="error-note">'+esc(message)+'</p>':'')+'<label>Correo electrónico<input name="email" type="email" autocomplete="username" required></label><label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label><button class="primary full">Entrar <span>→</span></button><small class="hint">El acceso se administra mediante invitaciones y permisos.</small></form></section></main>';
 $("#login").onsubmit=async e=>{e.preventDefault();try{await api("/api/auth/login",{method:"POST",body:JSON.stringify(fd(e.currentTarget))},false);await boot();}catch(err){login(err.message);}};
}
function noScope(){
 root.innerHTML='<main class="empty-screen"><div class="brand"><span class="mark">N.</span><b>NODALTRA AGRO</b></div><section class="panel narrow"><span class="eyebrow">ACCESO PENDIENTE</span><h1>No hay una unidad operativa asignada</h1><p>La cuenta está autenticada, pero no tiene una membresía activa con permisos de Agro. Solicita al propietario de la organización una invitación y una función.</p><button class="secondary" id="logout">Cerrar sesión</button></section></main>';
 $("#logout").onclick=logout;
}
async function logout(){await api("/api/auth/logout",{method:"POST"}).catch(()=>{});state.user=null;state.scope=null;login();}
async function boot(){
 try{
  const me=await api("/api/auth/me");state.user=me.user;state.scopes=me.scopes||[];
  if(!state.scopes.length){noScope();return;}
  const saved=JSON.parse(sessionStorage.getItem("nodaltra.agro.scope")||"null");
  state.scope=state.scopes.find(x=>x.tenantId===saved?.tenantId&&x.locationId===saved?.locationId)||state.scopes[0];
  sessionStorage.setItem("nodaltra.agro.scope",JSON.stringify({tenantId:state.scope.tenantId,locationId:state.scope.locationId}));
  await refreshData();render();
 }catch(e){if(e.status===401)login();else root.innerHTML='<main class="empty-screen"><section class="panel narrow"><h1>No se pudo abrir NODALTRA Agro</h1><p>'+esc(e.message)+'</p><button class="primary" onclick="location.reload()">Reintentar</button></section></main>';}
}
function heading(tag,title,sub){return '<div class="heading"><div><span class="eyebrow">'+tag+'</span><h1>'+title+'</h1><p>'+sub+'</p></div></div>';}
function panel(title,body,kicker=""){return '<section class="panel">'+(kicker?'<span class="eyebrow">'+kicker+'</span>':'')+'<h2>'+title+'</h2>'+body+'</section>';}
function formField(label,name,type="text",extra=""){return '<label>'+label+'<input name="'+name+'" type="'+type+'" '+extra+'></label>';}
function selectField(label,name,options){return '<label>'+label+'<select name="'+name+'">'+opts(options)+'</select></label>';}
function home(){
 const o=state.data.overview||{};
 return heading("CENTRO DE OPERACIONES","Tu actividad, bajo control","Pendientes, producción y oportunidades en una sola vista.")+
 '<div class="stats">'+stat("Unidades productivas",o.productionUnits||0,"Parcelas, ranchos y explotaciones","⌂")+stat("Ciclos activos",o.activeCycles||0,"Agrícolas y pecuarios","↗")+stat("Lotes abiertos",o.openLots||0,"Producción registrada","▦")+stat("Expedientes abiertos",o.openCases||0,"Trámites e incidencias","◎")+'</div>'+
 '<div class="grid two">'+panel("Pendientes",((state.data.cases||[]).slice(0,5).map(c=>'<div class="list-row"><span class="status '+esc(c.priority)+'"></span><div><b>'+esc(c.title)+'</b><small>'+esc(c.caseType)+' · '+esc(c.status)+'</small></div><button class="text-button open-case" data-id="'+esc(c.caseId)+'">Abrir</button></div>').join("")||'<p class="muted">Sin expedientes abiertos.</p>'),"SEGUIMIENTO")+panel("Actividad comercial",'<div class="metric-line"><span>Ofertas publicadas</span><b>'+(o.publishedOffers||0)+'</b></div><div class="metric-line"><span>Demandas abiertas</span><b>'+(o.openDemands||0)+'</b></div><div class="metric-line"><span>Pedidos registrados</span><b>'+((state.data.orders||[]).length)+'</b></div><p class="note">Una oferta se publica después de la verificación de calidad.</p>',"RED COMERCIAL")+'</div>'+
 panel("¿Qué necesitas resolver hoy?",'<div class="shortcut"><p>Abre un expediente para organizar tareas, documentos, plazos y responsables.</p><button class="primary" data-tab="cases">Crear expediente +</button></div>',"CAPTURA UNA SOLA VEZ");
}
function stat(label,value,detail,icon){return '<article class="stat"><span>'+icon+'</span><small>'+label+'</small><b>'+value+'</b><em>'+detail+'</em></article>';}
function production(){
 const unitOpts=(state.data.units||[]).map(x=>[x.productionUnitId,x.name]);
 const cycleOpts=(state.data.cycles||[]).map(x=>[x.productionCycleId,x.productName+" · "+x.startsOn]);
 return heading("PRODUCCIÓN","Unidades, ciclos y lotes","Registra tus explotaciones y vincula cada lote con su origen.")+
 '<div class="grid two">'+panel("Registrar unidad",'<form id="unit-form" class="form-grid">'+formField("Código","code","text",'required maxlength="64"')+formField("Nombre","name","text",'required maxlength="180"')+selectField("Tipo","unitType",[["farm","Parcela agrícola"],["ranch","Rancho"],["greenhouse","Invernadero"],["orchard","Huerta"],["apiary","Apiario"],["dairy","Establo lechero"],["poultry_house","Granja avícola"],["feedlot","Engorda"],["aquaculture_farm","Acuicultura"],["other","Otro"]])+selectField("Estado","stateCode",states)+formField("Municipio","municipalityName")+formField("Latitud","latitude","number",'min="-90" max="90" step="any" placeholder="20.58"')+formField("Longitud","longitude","number",'min="-180" max="180" step="any" placeholder="-100.38"')+formField("Superficie / capacidad","productiveArea","number",'min="0" step="any"')+selectField("Unidad","areaUnit",[["ha","Hectáreas"],["m2","m²"],["acre","Acres"]])+'<button class="primary">Guardar unidad</button></form>')+
 panel("Registrar ciclo",'<form id="cycle-form" class="form-grid">'+selectField("Unidad productiva","productionUnitId",unitOpts)+selectField("Tipo","cycleType",[["crop","Cultivo"],["livestock","Pecuario"],["apiculture","Apicultura"],["aquaculture","Acuicultura"],["mixed","Mixto"],["processing","Procesamiento"]])+selectField("Categoría","productCategory",categories)+formField("Producto / especie","productName","text","required")+formField("Variedad / raza","varietyOrBreed")+formField("Inicio","startsOn","date","required")+formField("Fin estimado","expectedEndsOn","date")+formField("Cantidad esperada","plannedQuantity","number",'min="0" step="any"')+formField("Unidad de medida","quantityUnit","text",'required placeholder="kg, toneladas, cabezas, litros"')+'<button class="primary">Guardar ciclo</button></form>')+'</div>'+
 panel("Registrar lote",'<form id="lot-form" class="form-grid four">'+selectField("Unidad","productionUnitId",unitOpts)+selectField("Ciclo","productionCycleId",cycleOpts)+formField("Código de lote","lotCode","text","required")+formField("Producto","productName","text","required")+selectField("Categoría","productCategory",categories)+formField("Cantidad producida","quantityProduced","number",'min=".001" step="any" required')+formField("Unidad","quantityUnit","text",'required placeholder="kg"')+formField("Precio indicativo (centavos)","indicativePriceMinor","number",'min="0"')+formField("Fecha de producción","producedOn","date")+formField("Cosecha","harvestOn","date")+formField("Vigencia","bestBefore","date")+formField("Municipio","municipalityName")+'<button class="primary">Registrar lote</button></form>',"INVENTARIO PRODUCTIVO")+
 panel("Unidades registradas",rows(["Unidad","Tipo","Ubicación","Superficie","Verificación"],(state.data.units||[]).map(x=>[x.name,x.unitType,(x.municipalityName||"—")+", "+x.stateName,x.productiveArea??"—",x.verificationStatus])))+
 panel("Ciclos y lotes",rows(["Ciclo","Tipo","Inicio","Cantidad esperada","Estado"],(state.data.cycles||[]).map(x=>[x.productName,x.cycleType,fmt(x.startsOn),(x.plannedQuantity??"—")+" "+x.quantityUnit,x.status]))+rows(["Lote","Producto","Disponible","Calidad","Estado"],(state.data.lots||[]).map(x=>[x.lotCode,x.productName,x.quantityAvailable+" "+x.quantityUnit,x.qualityStatus,x.status])));
}

function managedSupplyQuotesPanel(d,canManage){
 if(d.case.workflowCode!=="nodaltra.managed_supply.sourcing")return "";
 const quotes=d.supplierQuotes||[],spec=d.sourcingSpecification,outreach=d.supplierOutreach||[];
 const quoteRows=rows(
  ["Proveedor","RFQ de origen","Producto","Volumen","Precio unitario","Total indicativo","Compatibilidad","Hallazgos","Identidad","Disponibilidad","Confirmación fresca","Decisión"],
  quotes.map(q=>[
   q.supplierName,q.outreachId?((outreach.find(x=>x.outreachId===q.outreachId)||{}).supplierName||"Vinculada"):"Sin RFQ",q.productName,String(q.quantity)+" "+q.quantityUnit,
   money(q.unitPriceMinor,q.currency)+"/"+q.quantityUnit,money(q.estimatedTotalMinor,q.currency),
   q.specificationMatchStatus,(q.specificationFindings||[]).map(f=>f.ruleCode+": "+f.message).join(" · ")||"Sin hallazgos",q.supplierVerificationStatus,(q.availabilityStatus||"unconfirmed")+(q.availabilityQuantity!=null?" · "+q.availabilityQuantity+" "+q.quantityUnit:""),q.availabilityFresh?"Sí · "+fmt(q.availabilityCheckedAt):q.availabilityStatus==="confirmed"?"Vencida · "+fmt(q.availabilityCheckedAt):"No confirmada",q.comparisonStatus
  ])
 );
 const specPanel=spec
  ?panel("Especificación confirmada · v"+spec.version,
    '<div class="spec-grid"><div><small>PRODUCTO</small><b>'+esc(spec.productName)+'</b><small>'+esc(spec.productCategory)+(spec.productCode?" · "+esc(spec.productCode):"")+'</small></div>'+
    '<div><small>VOLUMEN</small><b>'+esc(spec.requestedQuantity)+" "+esc(spec.quantityUnit)+'</b><small>'+esc(spec.allowPartial?"Admite entregas parciales":"Volumen completo")+'</small></div>'+
    '<div><small>DESTINO</small><b>'+esc(spec.destinationDescription)+'</b><small>'+esc(spec.destinationStateCode)+'</small></div>'+
    '<div><small>ENTREGA</small><b>'+esc(fmt(spec.deliveryFrom))+' – '+esc(fmt(spec.deliveryUntil))+'</b><small>'+esc(spec.currency)+'</small></div></div>'+
    '<p class="note">Grado: '+esc(spec.gradeOrStandard||"No especificado")+' · Variedad: '+esc(spec.variety||"No especificada")+' · Empaque: '+esc(spec.packaging||"No especificado")+'</p>'+
    '<p class="note">La especificación quedó confirmada por el comprador. Se bloquea su edición después de recibir la primera cotización para conservar comparabilidad.</p>')
  :canManage?panel("1. Especificación de compra del comprador",'<form id="sourcing-spec-form" class="form-grid four">'+
   selectField("Categoría","productCategory",categories)+
   formField("Producto requerido","productName","text","required")+
   formField("Código de producto (opcional)","productCode")+
   formField("Grado o estándar requerido","gradeOrStandard")+
   formField("Variedad / especificación","variety")+
   formField("Volumen requerido","requestedQuantity","number",'min="0.001" step="any" required')+
   selectField("Unidad de medida","quantityUnit",[["kg","Kilogramos"],["t","Toneladas"],["l","Litros"],["cabezas","Cabezas"],["piezas","Piezas"],["caja","Cajas"],["costal","Costales"],["paca","Pacas"]])+
   selectField("Moneda de compra","currency",[["MXN","MXN"],["USD","USD"]])+
   formField("Presentación / empaque requerido","packaging")+
   selectField("Estado de destino","destinationStateCode",states)+
   formField("Destino / punto de entrega","destinationDescription","text","required")+
   formField("Entrega desde","deliveryFrom","date","required")+
   formField("Entrega hasta","deliveryUntil","date","required")+
   formField("Precio unitario objetivo (moneda de compra)","targetUnitPrice","number",'min="0" step="0.01"')+
   '<label>Permitir volumen parcial<select name="allowPartial"><option value="false">No</option><option value="true">Sí, con revisión</option></select></label>'+
   formField("Requisitos de calidad","qualityRequirements")+
   formField("Documentos requeridos","documentRequirements")+
   '<label class="wide">Notas de compra<textarea name="notes" rows="2"></textarea></label>'+
   '<input type="hidden" name="expectedVersion" value="0">'+
   '<button class="primary">Confirmar especificación →</button></form>'+
   '<p class="note">La confirmación fija producto, volumen, unidad, moneda, destino y ventana logística. No convierte cajas, costales o pacas a kg; los estándares y documentos se comprueban por separado.</p>'):panel("Especificación pendiente","Un usuario con permiso de gestión debe confirmar la solicitud del comprador antes de comparar cotizaciones.");
 const quoteForm=spec&&canManage&& !["resolved","cancelled"].includes(d.case.status)
  ?panel("2. Registrar cotización recibida",'<form id="supplier-quote-form" class="form-grid four">'+
   formField("Proveedor","supplierName","text","required maxlength=\"180\"")+
   selectField("Origen del contacto","sourceType",[["producer_network","Red de productores"],["referral","Referencia"],["direct_outreach","Contacto directo"],["supplier_submission","Proveedor entrante"],["other","Otro"]])+
   formField("Contacto","supplierContact")+
   selectField("RFQ de origen (opcional)","outreachId",outreach.filter(x=>x.status==="sent").map(x=>[x.outreachId,x.supplierName+" · vence "+fmt(x.responseDueAt)]))+
   selectField("Categoría","productCategory",categories)+
   formField("Producto","productName","text","required")+
   formField("Código de producto","productCode")+
   formField("Grado o estándar ofertado","gradeOrStandard")+
   formField("Variedad","variety")+
   formField("Cantidad cotizada","quantity","number",'min="0.001" step="any" required')+
   selectField("Unidad","quantityUnit",[["kg","kg"],["t","toneladas"],["l","litros"],["cabezas","cabezas"],["caja","cajas"],["costal","costales"],["paca","pacas"]])+
   formField("Precio unitario (moneda seleccionada)","unitPrice","number",'min="0.01" step="0.01" required')+
   selectField("Moneda","currency",[["MXN","MXN"],["USD","USD"]])+
   formField("Presentación / empaque","packaging")+
   formField("Cantidad mínima","minimumQuantity","number",'min="0.001" step="any"')+
   formField("Flete separado (pesos)","freight","number",'min="0" step="0.01"')+
   formField("Otros cargos (pesos)","otherCosts","number",'min="0" step="0.01"')+
   formField("Plazo en días","leadTimeDays","number",'min="0" step="1"')+
   formField("Entrega desde","deliveryFrom","date")+
   formField("Entrega hasta","deliveryUntil","date")+
   selectField("¿Entrega en el destino solicitado?","deliveryDestinationConfirmed",[["true","Sí, confirmado"],["false","No / por confirmar"]])+
   formField("Vigencia de precio","quoteValidUntil","date",'required')+
   formField("Referencia HTTPS de cotización","evidenceReference","url")+
   '<label class="wide">Notas y condiciones<textarea name="notes" rows="2"></textarea></label>'+
   '<button class="primary">Guardar cotización</button></form>'+
   '<p class="note">El sistema no convierte cajas, costales o pacas a kg. Flete y cargos se registran aparte. La cotización y el proveedor comienzan como declaraciones pendientes de revisión.</p>'):"";

 const outreachOptions=outreach.map(x=>[x.outreachId,x.supplierName+" · "+x.status+" · v"+x.version]);
 const outreachRows=rows(["Proveedor","Canal","Estado","Especificación","Vence","Enviado","Respuesta","Contacto"],
  outreach.map(x=>[x.supplierName,x.contactChannel,x.status,"v"+x.sourcingSpecVersion,fmt(x.responseDueAt),fmt(x.sentAt),fmt(x.respondedAt),x.supplierContact]));
 const outreachEvents=panel("Bitácora de RFQ",rows(["Proveedor","Evento","Estado anterior","Estado nuevo","Fecha","Detalle"],
  (d.supplierOutreachEvents||[]).map(e=>[
   (outreach.find(x=>x.outreachId===e.outreachId)||{}).supplierName||"Proveedor",
   ({outreach_created:"RFQ preparado",outreach_sent:"Envío confirmado",outreach_responded:"Respuesta recibida",outreach_declined:"Declinó",outreach_no_response:"Sin respuesta",outreach_cancelled:"Cancelado"})[e.eventType]||e.eventType,
   e.beforeStatus||"—",e.afterStatus||"—",fmt(e.occurredAt),e.details?.notes||"Evento registrado"
  ])));
 const outreachForms=spec&&canManage&&!["resolved","cancelled"].includes(d.case.status)
  ?panel("Preparar solicitud de cotización (RFQ)",'<form id="supplier-outreach-form" class="form-grid four">'+
   formField("Proveedor candidato","supplierName","text",'required maxlength="180"')+
   selectField("Canal de contacto","contactChannel",[["email","Correo electrónico"],["phone","Teléfono"],["whatsapp","WhatsApp"],["portal","Portal del proveedor"],["in_person","Presencial"],["other","Otro"]])+
   formField("Correo / teléfono / contacto","supplierContact","text",'required maxlength="240"')+
   formField("Fecha límite de respuesta","responseDueAt","datetime-local","required")+
   '<label class="wide">Resumen de solicitud<textarea name="notes" rows="2" required placeholder="Volumen, calidad, destino, ventana de entrega y fecha de respuesta…"></textarea></label>'+
   '<button class="primary">Guardar RFQ borrador →</button></form>'+
   '<p class="note">El registro queda ligado a la versión exacta de la especificación. NODALTRA no envía el mensaje: el operador lo envía por el canal indicado y después confirma aquí el envío real.</p>'+
   (outreach.length?panel("Registrar resultado de contacto",'<form id="supplier-outreach-transition-form" class="form-grid">'+
    selectField("Contacto RFQ","outreachId",outreachOptions)+
    selectField("Resultado","outreachStatus",[["sent","Confirmar que se envió"],["responded","Respuesta recibida"],["declined","Proveedor declinó"],["no_response","Venció sin respuesta"],["cancelled","Cancelar contacto"]])+
    formField("Referencia HTTPS del mensaje (opcional)","messageReference","url")+
    '<label class="wide">Qué ocurrió / nota de seguimiento<textarea name="transitionNotes" rows="2" required></textarea></label>'+
    '<button class="secondary">Registrar resultado</button></form>'+
    '<p class="note">“Sin respuesta” sólo se permite después de la fecha límite. Para un nuevo intento crea otro RFQ; el historial anterior no se reescribe.</p>'):""))
  :panel("Seguimiento RFQ","Confirma primero la especificación y usa un usuario con permiso de gestión para preparar contactos.");

 const quoteOptions=quotes.map(q=>[q.quoteId,q.supplierName+" · "+q.productName+" · "+(q.availabilityStatus||"sin confirmar")+" · v"+q.version]);
 const verificationForm=canManage&&quotes.length&& !["resolved","cancelled"].includes(d.case.status)
  ?panel("Revisión humana de proveedor",'<form id="supplier-verification-form" class="form-grid">'+
   selectField("Cotización","quoteId",quoteOptions)+
   selectField("Estado de verificación","verificationStatus",[["under_review","En revisión"],["verified","Verificado"],["rejected","Rechazado"]])+
   formField("Referencia HTTPS de evidencia","evidenceReference","url")+
   formField("SHA-256 de evidencia","evidenceSha256","text",'pattern="[A-Fa-f0-9]{64}" maxlength="64"')+
   '<label class="wide">Qué se comprobó<textarea name="verificationNotes" rows="2" required></textarea></label>'+
   '<button class="secondary">Guardar revisión</button></form>'+
   '<p class="note">Para marcar como verificado, el responsable debe registrar evidencia HTTPS con SHA-256 y explicar qué revisó. Una URL por sí sola no prueba autenticidad.</p>'):"";
 const availabilityForm=canManage&&quotes.length&& !["resolved","cancelled"].includes(d.case.status)
  ?panel("Confirmación de disponibilidad del proveedor",'<form id="supplier-availability-form" class="form-grid">'+
   selectField("Cotización","quoteId",quoteOptions)+
   selectField("Resultado de contacto","availabilityStatus",[["confirmed","El proveedor confirma el volumen cotizado"],["unavailable","El proveedor no tiene disponibilidad"]])+
   formField("Cantidad que confirma disponible","availabilityQuantity","number",'min="0.001" step="any"')+
   formField("Referencia HTTPS de evidencia","evidenceReference","url")+
   formField("SHA-256 de evidencia","evidenceSha256","text",'pattern="[A-Fa-f0-9]{64}" maxlength="64"')+
   '<label class="wide">Quién confirmó y qué cantidad/fecha se verificó<textarea name="availabilityNotes" rows="2" required></textarea></label>'+
   '<button class="secondary">Registrar confirmación</button></form>'+
   '<p class="note">La disponibilidad es distinta de la identidad del proveedor. Confirmarla requiere una cantidad suficiente y evidencia HTTPS con SHA-256. La selección se bloquea al cumplir 24 horas y requiere reconfirmación.</p>'):"";
 const decisionForm=canManage&&quotes.length&& !["resolved","cancelled"].includes(d.case.status)
  ?panel("Comparación y aprobación",'<form id="supplier-decision-form" class="form-grid">'+
   selectField("Cotización","quoteId",quoteOptions)+
   selectField("Decisión","comparisonStatus",[["shortlisted","Preseleccionada"],["selected","Seleccionada"],["rejected","Descartada"]])+
   formField("Aprobación escrita del comprador (HTTPS)","buyerApprovalReference","url")+
   '<button class="secondary">Guardar decisión</button></form>'+
   '<p class="note">La selección exige identidad verificada, cotización vigente, disponibilidad confirmada con volumen suficiente y evidencia revisada en las últimas 24 horas, además de la aprobación del comprador. El comprador conserva el contrato y el pago directo.</p>'):"";
 return specPanel+outreachForms+panel("Contactos RFQ",outreachRows)+outreachEvents+panel("Libro de cotizaciones",quoteRows+
  '<p class="note">Total indicativo = cantidad × precio unitario + flete + otros cargos declarados. La compatibilidad se calcula contra la especificación confirmada: producto/código, categoría, unidad, moneda, grado, variedad, empaque, volumen y ventana de entrega. Un estado "requires_review" o "partial" no equivale a aprobación.</p>')+
  panel("Bitácora de cotizaciones",rows(["Proveedor","Evento","Estado anterior","Estado nuevo","Fecha","Nota"],(d.supplierQuoteEvents||[]).map(e=>[
   e.supplierName,
   ({quote_received:"Cotización recibida",supplier_verification_changed:"Identidad revisada",availability_changed:"Disponibilidad actualizada",comparison_status_changed:"Decisión del comprador"})[e.eventType]||e.eventType,
   e.beforeStatus||"—",e.afterStatus||"—",fmt(e.occurredAt),
   e.details?.availabilityNotes||e.details?.notes||"Evento registrado"
  ])))+
  quoteForm+verificationForm+availabilityForm+decisionForm;
}
function casesPage(){
 const canManage=(state.scope.permissions||[]).includes("agro.manage"),d=state.caseDetail;
 const detail=d?'<section class="panel"><div class="panel-head"><h2>'+esc(d.case.title)+'</h2><button class="secondary small" id="close-case">Cerrar</button></div><p class="muted">'+esc(d.case.description||"")+'</p><div class="metric-line"><span>Estado</span><b>'+esc(d.case.status)+'</b></div><h3>Tareas</h3>'+(d.tasks.map(t=>'<div class="task-row"><div><b>'+esc(t.title)+'</b><small>'+esc(t.status)+'</small></div>'+(canManage&& !["completed","waived"].includes(t.status)?'<button class="secondary small complete-task" data-task="'+esc(t.taskId)+'" data-version="'+t.version+'">Completar</button>':'✓')+'</div>').join("")||'<p class="muted">Sin tareas.</p>')+(canManage&& !["resolved","cancelled"].includes(d.case.status)?'<button class="primary" id="resolve-case" '+(d.tasks.some(t=>t.required&& !["completed","waived"].includes(t.status))?"disabled":"")+'>Resolver expediente</button>':'')+'</section>'+managedSupplyQuotesPanel(d,canManage):'';
 const workflows=state.data.workflows||[];
 return heading("GESTIÓN OPERATIVA","Expedientes y abastecimiento","Gestiona trámites, incidencias y operaciones de suministro mediante tareas auditables.")+
 panel("Abrir expediente",'<form id="case-form" class="form-grid four">'+selectField("Tipo","caseType",cases)+formField("Asunto","title","text","required maxlength=\"180\"")+selectField("Prioridad","priority",[["normal","Normal"],["high","Alta"],["critical","Crítica"],["low","Baja"]])+selectField("Flujo de trabajo","workflowCode",workflows.filter(x=>["reference_only","active"].includes(x.status)).map(x=>[x.workflowCode,x.title+" · "+x.status]))+'<label class="wide">Descripción<textarea name="description" rows="2"></textarea></label><button class="primary">Abrir expediente</button></form><p class="note">Managed Supply genera etapas de proveedor, disponibilidad, RFQ, comparación, aprobación y entrega. El comprador contrata y paga directamente al proveedor; NODALTRA no financia ni toma inventario. Los demás flujos preparan tareas de referencia y no sustituyen resoluciones oficiales.</p>')+
 panel("Mis expedientes",rows(["Asunto","Tipo","Estado","Tareas","Acción"],(state.data.cases||[]).map(x=>[x.title,x.caseType,x.status,(x.completedTasks||0)+"/"+(x.taskCount||0),'<button>'])))+caseTable()+detail+
 panel("Flujos operativos y de referencia",workflows.map(x=>'<div class="workflow-row"><b>'+esc(x.title)+'</b><small>'+esc(x.authority)+' · '+esc(x.status)+'</small><p>'+esc(x.limitations)+'</p>'+(x.officialUrl?'<a target="_blank" rel="noreferrer" href="'+esc(x.officialUrl)+'">Fuente oficial ↗</a>':'<small>Flujo interno de NODALTRA; no es un trámite ni una certificación oficial.</small>')+'</div>').join(""));
}
function caseTable(){
 const data=state.data.cases||[];return data.length?'<section class="panel"><div class="table-wrap"><table><thead><tr><th>Asunto</th><th>Tipo</th><th>Estado</th><th>Tareas</th><th></th></tr></thead><tbody>'+data.map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+esc(x.caseType)+'</td><td>'+esc(x.status)+'</td><td>'+(x.completedTasks||0)+'/'+(x.taskCount||0)+'</td><td><button class="text-button open-case" data-id="'+esc(x.caseId)+'">Abrir →</button></td></tr>').join("")+'</tbody></table></div></section>':'<p class="muted">Todavía no hay expedientes.</p>';
}
function costsPage(){
 return heading("CONTROL ECONÓMICO","Costos y pérdidas","Conserva el historial por unidad, ciclo y lote.")+
 panel("Registrar gasto",'<form id="cost-form" class="form-grid four">'+selectField("Concepto","expenseType",[["seed","Semilla"],["fertilizer","Fertilizante"],["crop_protection","Sanidad vegetal"],["feed","Alimentación animal"],["veterinary","Veterinario"],["labor","Mano de obra"],["machinery","Maquinaria"],["fuel","Combustible"],["electricity","Electricidad"],["water","Agua"],["irrigation","Riego"],["packaging","Empaque"],["storage","Almacenamiento"],["transport","Transporte"],["insurance","Seguro"],["finance","Financiamiento"],["repair","Reparación"],["other","Otro"]])+formField("Descripción","description","text","required")+formField("Importe (pesos)","amount","number",'min=".01" step=".01" required')+formField("Fecha","occurredAt","date","required")+selectField("Unidad","productionUnitId",(state.data.units||[]).map(x=>[x.productionUnitId,x.name]))+selectField("Ciclo","productionCycleId",(state.data.cycles||[]).map(x=>[x.productionCycleId,x.productName]))+formField("Proveedor","supplierName")+formField("Factura","invoiceReference")+'<button class="primary">Guardar gasto</button></form>')+
 panel("Registrar pérdida",'<form id="loss-form" class="form-grid four">'+selectField("Lote","productionLotId",(state.data.lots||[]).map(x=>[x.productionLotId,x.lotCode+" · "+x.productName]))+selectField("Tipo","eventType",[["weather","Clima"],["drought","Sequía"],["flood","Inundación"],["pest","Plaga"],["disease","Enfermedad"],["mortality","Mortalidad"],["spoilage","Deterioro"],["storage","Almacenamiento"],["transport","Transporte"],["quality_rejection","Rechazo"],["theft","Robo"],["handling","Manejo"],["other","Otro"]])+formField("Cantidad","quantity","number",'min=".001" step="any" required')+formField("Unidad","quantityUnit","text","required")+formField("Fecha y hora local del evento","occurredAt","datetime-local","required")+formField("Valor estimado (pesos)","estimatedValue","number",'min="0" step=".01"')+formField("Causa","rootCause")+formField("Acción correctiva","correctiveAction")+'<button class="primary">Registrar pérdida</button></form>')+
 panel("Historial de costos",rows(["Fecha","Concepto","Proveedor","Importe"],(state.data.costs||[]).map(x=>[fmt(x.occurredAt),x.description,x.supplierName||"—",money(x.amountMinor,x.currency)])))+
 panel("Registrar documento",'<form id="document-form" class="form-grid four">'+formField("Tipo","documentType","text","required")+formField("Nombre de archivo","fileName","text","required")+formField("Emisor","issuer")+formField("Folio","documentNumber")+formField("Emisión","issuedAt","date")+formField("Vigencia","expiresAt","date")+'<button class="primary">Registrar metadatos</button></form><p class="note">Esta versión no almacena archivos. El motor no marca documentos como verificados sin archivo privado, integridad criptográfica y revisión del emisor.</p>'+rows(["Documento","Tipo","Emisor","Vigencia","Verificación"],(state.data.documents||[]).map(x=>[x.fileName,x.documentType,x.issuer,fmt(x.expiresAt),x.verificationStatus])));
}
function marketPage(){
 const canManage=(state.scope.permissions||[]).includes("agro.manage"),canQuality=(state.scope.permissions||[]).includes("agro.quality.verify");
 const offers=state.data.offers||[],supply=state.data.supply||[],demands=state.data.demands||[],matches=state.data.matches||[];
 const offerRows=offers.length?'<div class="table-wrap"><table><thead><tr><th>Producto</th><th>Disponible</th><th>Precio</th><th>Calidad</th><th>Estado</th><th></th></tr></thead><tbody>'+offers.map(x=>'<tr><td>'+esc(x.productName)+'</td><td>'+esc(x.quantityAvailable??x.quantityOffered)+' '+esc(x.quantityUnit)+'</td><td>'+money(x.priceMinor,x.currency)+'</td><td>'+esc(x.qualityStatus)+'</td><td>'+esc(x.status)+'</td><td>'+(canManage&&x.status==="draft"&&x.qualityStatus==="verified"?'<button class="text-button publish-offer" data-id="'+esc(x.supplyOfferId)+'">Publicar →</button>':"—")+'</td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Todavía no hay ofertas.</p>';
 const demandRows=demands.length?'<div class="table-wrap"><table><thead><tr><th>Producto</th><th>Volumen abierto</th><th>Destino</th><th>Visibilidad</th><th></th></tr></thead><tbody>'+demands.map(x=>'<tr><td>'+esc(x.productName)+'</td><td>'+esc(x.quantityOpen)+' '+esc(x.quantityUnit)+'</td><td>'+esc(x.destinationStateCode)+'</td><td>'+esc(x.visibility)+'</td><td><button class="text-button demand-match" data-id="'+esc(x.demandId)+'">Buscar oferta →</button></td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Todavía no hay demandas.</p>';
 return heading("ABASTECIMIENTO Y VENTA","Mercado agropecuario","Publica lotes, registra necesidades de compra y encuentra oferta compatible.")+
 '<div class="grid two">'+panel("Crear oferta",'<form id="offer-form" class="form-grid">'+selectField("Lote","productionLotId",(state.data.lots||[]).filter(x=>Number(x.quantityAvailable)>0).map(x=>[x.productionLotId,x.lotCode+" · "+x.productName]))+formField("Cantidad ofrecida","quantityOffered","number",'min=".001" step="any" required')+formField("Cantidad mínima","minimumQuantity","number",'min=".001" step="any" required')+formField("Precio unitario (pesos)","price","number",'min="0" step=".01" required')+'<button class="primary">Crear borrador</button></form><p class="note">La oferta requiere una inspección de calidad aprobada antes de publicarse.</p>')+
 panel("Crear demanda",'<form id="demand-form" class="form-grid">'+formField("Producto","productName","text","required")+selectField("Categoría","productCategory",categories)+formField("Cantidad requerida","quantityRequested","number",'min=".001" step="any" required')+formField("Unidad","quantityUnit","text","required")+selectField("Destino","destinationStateCode",states)+formField("Precio objetivo (pesos)","targetPrice","number",'min="0" step=".01"')+selectField("Visibilidad","visibility",[["private","Privada"],["public","Pública"]])+'<button class="primary">Crear demanda</button></form>')+'</div>'+
 (canQuality?panel("Inspección de calidad",'<form id="quality-form" class="form-grid">'+selectField("Lote","productionLotId",(state.data.lots||[]).map(x=>[x.productionLotId,x.lotCode+" · "+x.productName]))+formField("Inspección","checkType","text","required")+selectField("Resultado","status",[["passed","Aprobado"],["conditional","Condicionado"],["failed","Rechazado"]])+formField("Método","method","text","required")+formField("Referencia HTTPS de evidencia","evidenceReference","url","required")+'<button class="primary">Guardar inspección</button></form>'):"")+
 panel("Mis ofertas",offerRows)+panel("Oferta nacional publicada",rows(["Producto","Cantidad","Precio","Ubicación","Calidad"],supply.map(x=>[x.productName,x.quantityAvailable+" "+x.quantityUnit,money(x.priceMinor,x.currency),(x.municipalityName||"—")+", "+x.stateCode,x.qualityStatus])))+
 panel("Mis demandas",demandRows)+panel("Coincidencias",rows(["Producto","Disponible","Precio","Origen","Puntaje"],matches.map(x=>[x.productName,x.quantityAvailable+" "+x.quantityUnit,money(x.priceMinor,x.currency),(x.municipalityName||"—")+", "+x.stateCode,x.matchScore])));
}

const intelTypes=[["auto","Detectar automáticamente"],["production_unit","Unidad productiva"],["production_cycle","Ciclo productivo"],["production_lot","Lote de producción"],["loss","Merma / siniestro"],["cost","Gasto / costo"],["demand","Demanda de compra"],["offer","Oferta de venta"],["case","Trámite / expediente"],["document","Metadatos de documento"]];
function intelligencePage(){
 const proposal=state.intelProposal;
 const report=state.intelAssessment;
 const type=proposal?.entityType||$("#intel-type")?.value||"";
 const findings=(report?.findings||proposal?.findings||[]);
 const ruleList=state.data.intelligenceRules?.rules||[];
 const ruleCounts={total:state.data.intelligenceRules?.total||ruleList.length,enforced:ruleList.filter(x=>x.executionStatus==="enforced").length,advisory:ruleList.filter(x=>x.executionStatus==="advisory").length,planned:ruleList.filter(x=>x.executionStatus==="planned").length};
 const warningHtml=findings.map(f=>'<div class="intel-finding '+(f.severity==="block"?"blocked":f.severity==="review"?"review":"")+'"><b>'+esc(f.ruleCode)+' · '+esc(f.title)+'</b><p>'+esc(f.message)+'</p><small>'+esc(f.severity==="block"?"BLOQUEANTE":f.severity==="review"?"REQUIERE CONFIRMACIÓN":"AVISO")+'</small></div>').join("");
 const accepted=report?.findings?.filter(x=>x.severity==="review")||[];
 return heading("SISTEMA DE INTELIGENCIA","Captura asistida y control de integridad","Describe lo que ocurrió. El motor interpreta, normaliza, contrasta reglas y detiene cualquier registro ambiguo o contradictorio.")+
 panel("1. Describe la operación",'<p class="note">Ejemplos: “Coseché 2 toneladas de maíz el 2026-10-01”, “Tuve una merma de 30 kg por granizo ayer” o “Pagué 3500 pesos de fertilizante”. No escribas contraseñas ni datos bancarios.</p><div class="form-grid"><label class="wide">¿Qué sucedió?<textarea id="intel-text" rows="4" maxlength="3000" placeholder="Escribe como se lo explicarías a un encargado de producción…">'+esc(state.intelText||"")+'</textarea></label><label>Tipo de operación<select id="intel-type">'+opts(intelTypes)+'</select></label><button id="intel-analyze" class="primary">Interpretar descripción →</button></div>')+
 (proposal?panel("2. Interpretación propuesta",'<div class="intel-status">'+esc(proposal.status||"")+' · Motor '+esc(proposal.engineVersion||"")+'</div><p class="note">'+esc(proposal.disclaimer||"Los campos detectados no son datos verificados.")+'</p><label>Registro estructurado (puedes corregirlo o completar los campos faltantes)<textarea id="intel-record" rows="12" spellcheck="false">'+esc(state.intelRecordText||JSON.stringify(proposal.proposedRecord||{},null,2))+'</textarea></label><div class="intel-grid">'+warningHtml+'</div><div class="intel-actions"><button id="intel-evaluate" class="secondary">3. Comprobar reglas y relaciones</button></div>'): "")+
 (report?panel("3. Resultado de validación",'<div class="intel-status">'+esc(report.status)+' · '+(report.evaluatedRuleCount||0)+' reglas evaluadas de '+(report.ruleCatalogCount||ruleCounts.total)+' catalogadas</div><p class="note">La evaluación también contrasta la unidad, el ciclo, el lote y el inventario existente dentro de la organización activa.</p><div class="intel-grid">'+warningHtml+'</div>'+
 (accepted.length?'<div class="intel-accept"><b>Confirmación de avisos</b><p class="note">Marca cada aviso que revisaste. Esto no elimina su trazabilidad ni transforma declaraciones en hechos verificados.</p>'+accepted.map(f=>'<label class="intel-check"><input type="checkbox" data-accept-warning="'+esc(f.ruleCode)+'"> Confirmo que revisé: '+esc(f.title)+'</label>').join("")+'</div>':"")+
 (report.status!=="blocked"?'<div class="intel-actions"><button id="intel-register" class="primary">4. Confirmar y registrar</button></div>':'<p class="intel-stop">Registro detenido. Corrige los hallazgos bloqueantes y vuelve a evaluar.</p>')+
 '<p class="note">El resultado y sus reglas se guardan en un historial auditable. No se conserva el texto original: se conserva su huella SHA-256, la propuesta estructurada y los hallazgos.</p>'): "")+
 panel("Cobertura del motor",'<div class="intel-stats"><div><b>'+ruleCounts.total+'</b><small>reglas catalogadas</small></div><div><b>'+ruleCounts.enforced+'</b><small>controles ejecutados</small></div><div><b>'+ruleCounts.advisory+'</b><small>requieren revisión</small></div><div><b>'+ruleCounts.planned+'</b><small>pendientes de integrar</small></div></div><p class="note">Los controles de identidad, fechas, unidades, geografía, inventario, mermas, costos y flujo comercial están en las operaciones conectadas. El contexto climático histórico está conectado mediante NASA POWER. El módulo de precios sólo evalúa series mensuales homogéneas con 24 meses de entrenamiento y 12 de prueba; no inventa cotizaciones. Los controles pecuarios individuales, sensores, alertas agronómicas y predicción de rendimiento siguen pendientes de integración y validación. La IA determinista no inventa campos y exige confirmación.</p>')+
 (()=>{const catalog=state.data.marketCatalog||[],forecast=state.marketForecast?.evaluation;const options=opts(catalog.map((x,i)=>[String(i),x.productName+" · "+x.marketName+" · "+x.origin+" · "+x.qualityGrade+" ("+x.stateCode+")"]),"Selecciona una serie");
  let result="";
  if(forecast?.status==="insufficient_data")result='<p class="note">Datos insuficientes: '+forecast.observations+' meses; se requieren '+forecast.required+' (24 meses de historia inicial, seis ventanas para seleccionar el modelo y 12 meses reservados; el mínimo depende del horizonte). No se genera pronóstico.</p>';
  else if(forecast?.status==="data_gap")result='<p class="error-note">Serie incompleta. Meses faltantes: '+esc((forecast.missingMonths||[]).join(", "))+'. No se imputan precios.</p>';
  else if(forecast?.status==="experimental"){const m=v=>new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:2}).format(v);
   result='<div class="intel-status">EXPERIMENTAL · '+esc(forecast.method)+' · '+forecast.observations+' meses</div>'+
    '<div class="intel-stats"><div><b>'+m(forecast.holdout.mae)+'</b><small>MAE prueba MXN/kg</small></div><div><b>'+m(forecast.holdout.naiveMae)+'</b><small>MAE baseline</small></div><div><b>'+esc(forecast.holdout.skillVsNaive==null?"—":(forecast.holdout.skillVsNaive*100).toFixed(1)+"%")+'</b><small>mejora vs baseline</small></div><div><b>'+forecast.holdout.months+'</b><small>meses reservados</small></div></div>'+
    rows(["Mes","Estimación","Banda inferior","Banda superior"],forecast.forecast.map(x=>[x.month,m(x.value),m(x.lower),m(x.upper)]))+'<p class="note">'+esc(forecast.warning)+'</p>';
  }
  const source=state.marketForecast?.source;
  return panel("Referencia de mercado y pronóstico experimental",'<p class="note">Cotizaciones mayoristas de frutas y hortalizas del SNIIM Querétaro normalizadas a MXN/kg. No equivalen al precio medio rural ni a una oferta firme al productor. Las cotizaciones pecuarias, leche y huevo no entran en este modelo; requieren series y unidades propias.</p>'+
   '<div class="form-grid"><label class="wide">Producto / mercado<select id="market-series">'+options+'</select></label>'+
   selectField("Horizonte","market-horizon",[[1,"1 mes"],[3,"3 meses"],[6,"6 meses"],[12,"12 meses"]])+
   '<button id="market-forecast-run" class="primary">Evaluar serie y estimar →</button></div>'+
   (catalog.length?"":'<p class="note">No hay histórico mensual homogéneo de frutas y hortalizas para SNIIM Querétaro. Debe cargarse evidencia histórica verificable; no se inventan datos.</p>')+
   result+(source?'<p class="note">Fuente: <a href="'+esc(source.sourceUrl||"#")+'" target="_blank" rel="noopener">'+esc(source.sourceName)+'</a></p>':""));
 })()+
  (()=>{const units=(state.data.units||[]).filter(x=>x.latitude!=null&&x.longitude!=null),result=state.climateResult;
   const unitOptions='<option value="">Selecciona una unidad con coordenadas</option>'+units.map(x=>'<option value="'+esc(x.productionUnitId)+'" '+(result?.unit?.productionUnitId===x.productionUnitId?'selected':'')+'>'+esc(x.name+" · "+x.stateCode)+'</option>').join("");
   const parameters=result?.parameters||[],selected=parameters.find(x=>x.code===state.climateVariable)||parameters[0];
   const latestRows=parameters.map(p=>[p.title,p.latest?.month||"—",p.latest?Number(p.latest.value).toFixed(2)+" "+p.units:"—",
    p.latest?.normal==null?"—":Number(p.latest.normal).toFixed(2)+" "+p.units,
    p.latest?.anomaly==null?"—":(p.latest.anomaly>0?"+":"")+Number(p.latest.anomaly).toFixed(2)+" "+p.units,p.latest?.normalYears??0]);
   const trendRows=(selected?.recent||[]).map(x=>[x.month,Number(x.value).toFixed(2)+" "+selected.units,
    x.normal==null?"—":Number(x.normal).toFixed(2)+" "+selected.units,
    x.anomaly==null?"—":(x.anomaly>0?"+":"")+Number(x.anomaly).toFixed(2)+" "+selected.units]);
   const parameterOptions='<option value="">Selecciona variable</option>'+parameters.map(p=>'<option value="'+esc(p.code)+'" '+(p.code===selected?.code?'selected':'')+'>'+esc(p.title)+'</option>').join("");
   return panel("Indicadores oficiales de contexto · SIAP / INEGI",rows(
   ["Fuente","Indicador","Valor","Geografía","Periodo","Publicación","Base / nota","URL oficial"],
   (state.data.officialIndicators?.indicators||[]).map(x=>[
    x.sourceName,x.indicatorName,
    (Number(x.value).toLocaleString("es-MX",{maximumFractionDigits:3})+" "+x.unit),
    x.geographyLabel,fmt(x.periodEnd),
    x.publishedAt?fmt(x.publishedAt):"No informada",
    x.referenceBase||x.notes||"—",x.sourceUrl
   ])
  ))+
  panel("Contexto climático histórico · NASA POWER",
    '<p class="note">Al consultar, NODALTRA enviará la latitud y longitud de la unidad seleccionada a la API pública de NASA POWER. La consulta queda registrada sin copiar las coordenadas a la bitácora. Las anomalías comparan cada mes con el promedio del mismo mes entre 1991 y 2020; no es un pronóstico meteorológico ni una alerta agronómica.</p>'+
    '<div class="form-grid"><label class="wide">Unidad productiva<select id="climate-unit">'+unitOptions+'</select></label>'+
     '<label class="wide"><input id="climate-consent" type="checkbox"> Autorizo enviar las coordenadas de esta unidad a NASA POWER para consultar el contexto climático.</label>'+
    '<button id="climate-load" class="primary" '+(units.length?"":"disabled") +'>Consultar contexto climático →</button></div>'+
    (units.length?"":'<p class="note">No hay unidades con coordenadas. Agrégalas en Producción mediante los campos de latitud y longitud.</p>')+
    (result?'<div class="intel-status">'+esc(result.unit.name)+' · NASA POWER · Referencia 1991–2020 · Histórico hasta 2025</div>'+
     rows(["Variable","Último mes","Valor","Normal del mes","Anomalía","Años base"],latestRows)+
     '<label>Detalle de variable<select id="climate-param">'+parameterOptions+'</select></label>'+
     rows(["Mes","Valor observado","Normal del mes","Anomalía"],trendRows)+
     '<p class="note">'+esc(result.disclaimer)+'</p><p class="note"><a href="'+esc(result.sourceUrl)+'" target="_blank" rel="noopener">Documentación NASA POWER</a></p>':""));
  })()+
 panel("Bitácora de consultas climáticas",rows(["Unidad","Evento","Proveedor","HTTP","Política de consentimiento","Fecha"],(state.data.climateHistory?.events||[]).map(x=>[x.productionUnitName||"Unidad ya no disponible",({consent_granted:"Consentimiento registrado",succeeded:"Consulta exitosa",provider_error:"Error del proveedor",invalid_response:"Respuesta inválida"})[x.eventType]||x.eventType,x.provider,x.providerHttpStatus??"—",x.consentVersion,fmt(x.createdAt)])))+
 panel("Historial de pronósticos",rows(["Producto","Mercado","Estado","Modelo","Meses","Fecha"],(state.data.forecastHistory?.runs||[]).map(x=>[x.productCode,x.marketCode,x.status,x.model||"—",x.observations,fmt(x.createdAt)])))+
 panel("Historial de validaciones",rows(["Operación","Estado","Motor","Fecha"],(state.data.intelligenceHistory?.runs||[]).map(x=>[x.operation,x.status,x.engineVersion,fmt(x.createdAt)])));
}

function ordersPage(){
 return heading("OPERACIÓN COMERCIAL","Pedidos y entregas","Seguimiento del pedido, confirmación de entrega y recepción.")+
 panel("Pedidos",rows(["Pedido","Rol","Producto","Cantidad","Total","Estado","Fecha"],(state.data.orders||[]).map(x=>[x.orderId,x.isBuyer?"Comprador":"Vendedor",x.item?.productName||x.item?.title,x.quantity,money(x.totalMinor,x.currency),x.status,fmt(x.createdAt)])))+
 panel("Estados de operación",'<div class="steps"><span>Solicitado</span><span>Aceptado</span><span>Preparado / despachado</span><span>Entregado</span><span>Recepción confirmada</span></div><p class="note">La recepción confirma inventario vendido. La cobranza bancaria, CFDI, conciliación y dispersión a productores no están integradas en esta versión.</p>');
}
function render(){
 const views={home,intelligence:intelligencePage,production,cases:casesPage,costs:costsPage,market:marketPage,orders:ordersPage};
 root.innerHTML='<div class="shell"><aside class="sidebar"><div class="brand"><span class="mark">N.</span><span><b>NODALTRA</b><small>AGRO OPERATIONS</small></span></div><div class="profile"><span class="avatar">'+esc((state.user?.displayName||state.user?.email||"P").slice(0,1).toUpperCase())+'</span><div><b>'+esc(state.user?.displayName||state.user?.email)+'</b><small>'+esc(state.scope.tenantName)+'</small></div></div><nav>'+nav.map(([id,label])=>'<button data-tab="'+id+'" class="'+(state.tab===id?"active":"")+'">'+label+'</button>').join("")+'</nav><div class="side-bottom"><span><i class="online-dot"></i>Espacio seguro</span><button id="logout" class="logout">Cerrar sesión</button></div></aside><main class="workspace"><header class="topbar"><div><span class="eyebrow">PRODUCTOR WORKBENCH</span><b>'+esc(state.scope.locationName)+'</b></div><div class="scope-select"><select id="scope">'+state.scopes.map((x,i)=>'<option value="'+i+'" '+(x===state.scope?"selected":"")+'>'+esc(x.tenantName)+" · "+esc(x.locationName)+'</option>').join("")+'</select></div><button id="refresh" class="secondary small">Actualizar ↻</button></header><section class="page">'+(views[state.tab]||home)()+'</section></main></div>';
 root.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{state.tab=b.dataset.tab;state.caseDetail=null;render();});
 $("#logout").onclick=logout;
 $("#scope").onchange=async e=>{state.scope=state.scopes[Number(e.target.value)];sessionStorage.setItem("nodaltra.agro.scope",JSON.stringify({tenantId:state.scope.tenantId,locationId:state.scope.locationId}));state.caseDetail=null;state.marketForecast=null;state.climateResult=null;await refreshData();render();};
 $("#refresh").onclick=async()=>{await refreshData();render();flash("Información actualizada.");};
 bindForms();
   $("#climate-load")?.addEventListener("click",async()=>{
   try{const unitId=$("#climate-unit").value;if(!unitId)throw new Error("Selecciona una unidad productiva.");
    if(!$("#climate-consent")?.checked)throw new Error("Autoriza el envío de coordenadas a NASA POWER para continuar.");
     state.climateResult=await api("/api/agro/intelligence/climate/"+encodeURIComponent(unitId),{method:"POST",body:JSON.stringify({externalProviderConsent:true})});
    state.climateVariable="T2M";await refreshData();render();flash("Contexto climático histórico cargado.");
   }catch(e){flash(e.message,true);}
  });
  $("#climate-param")?.addEventListener("change",e=>{state.climateVariable=e.target.value;render();});
$("#market-forecast-run")?.addEventListener("click",async()=>{
  try{const index=Number($("#market-series").value),selected=(state.data.marketCatalog||[])[index];
   if(!Number.isInteger(index)||!selected)throw new Error("Selecciona una serie de mercado.");
   const result=await api("/api/agro/intelligence/market-forecast",{method:"POST",body:JSON.stringify({...selected,horizon:Number($("#market-horizon").value)})});
   state.marketForecast=result;await refreshData();render();
   flash(result.evaluation.status==="experimental"?"Evaluación experimental guardada.":"Datos insuficientes o incompletos; resultado auditado.",result.evaluation.status!=="experimental");
  }catch(e){flash(e.message,true);}
 });
 $("#intel-analyze")?.addEventListener("click",async()=>{
  try{
   state.intelText=$("#intel-text").value;
   const targetType=$("#intel-type").value;
   const result=await api("/api/agro/intelligence/interpret",{method:"POST",body:JSON.stringify({text:state.intelText,...(targetType!=="auto"?{targetType}:{})})});
   state.intelProposal=result;state.intelAssessment=null;
   state.intelRecordText=JSON.stringify(result.proposedRecord||{},null,2);
   render();flash("Interpretación generada. Revisa cada campo antes de continuar.");
  }catch(e){if(e.body){state.intelProposal=e.body;state.intelRecordText=JSON.stringify(e.body.proposedRecord||{},null,2);render();}flash(e.message,true);}
 });
 $("#intel-evaluate")?.addEventListener("click",async()=>{
  try{
   const record=JSON.parse($("#intel-record").value);
   const entityType=state.intelProposal?.entityType;
   if(!entityType)throw new Error("Selecciona un tipo de operación y vuelve a interpretar.");
   const result=await api("/api/agro/intelligence/evaluate",{method:"POST",body:JSON.stringify({entityType,record})});
   state.intelRecordText=JSON.stringify(record,null,2);state.intelAssessment=result.assessment;render();
   flash(result.assessment.status==="blocked"?"Se detectaron errores que impiden guardar.":"Evaluación terminada.");
  }catch(e){
   if(e.body?.assessment){state.intelAssessment=e.body.assessment;state.intelRecordText=$("#intel-record")?.value||state.intelRecordText;render();}
   flash(e.message,true);
  }
 });
 $("#intel-register")?.addEventListener("click",async()=>{
  try{
   const record=JSON.parse($("#intel-record").value);
   if(!record.idempotencyKey)record.idempotencyKey=crypto.randomUUID();
   state.intelRecordText=JSON.stringify(record,null,2);
   $("#intel-record").value=state.intelRecordText;
   const acceptedWarnings=[...root.querySelectorAll("[data-accept-warning]:checked")].map(x=>x.dataset.acceptWarning);
   const result=await api("/api/agro/intelligence/register",{method:"POST",body:JSON.stringify({entityType:state.intelProposal?.entityType,record,confirm:true,acceptedWarnings})});
   state.intelProposal=null;state.intelAssessment=null;state.intelRecordText="";state.intelText="";
   await refreshData();render();flash(result.message||"Registro guardado.");
  }catch(e){
   if(e.body?.findings){state.intelAssessment={status:e.body.status,findings:e.body.findings,appliedRules:state.data.intelligenceRules?.total||52};render();}
   flash(e.message,true);
  }
 });
 root.querySelectorAll(".open-case").forEach(b=>b.onclick=async()=>{try{state.caseDetail=await api("/api/agro/cases/"+b.dataset.id);render();}catch(e){flash(e.message,true);}});
 $("#close-case")?.addEventListener("click",()=>{state.caseDetail=null;render();});
 root.querySelectorAll(".complete-task").forEach(b=>b.onclick=async()=>{try{await api("/api/agro/cases/"+state.caseDetail.case.caseId+"/tasks/"+b.dataset.task,{method:"PATCH",body:JSON.stringify({status:"completed",expectedVersion:Number(b.dataset.version)})});state.caseDetail=await api("/api/agro/cases/"+state.caseDetail.case.caseId);await refreshData();render();flash("Tarea completada.");}catch(e){flash(e.message,true);}});
 $("#resolve-case")?.addEventListener("click",async()=>{try{await api("/api/agro/cases/"+state.caseDetail.case.caseId,{method:"PATCH",body:JSON.stringify({status:"resolved",expectedVersion:state.caseDetail.case.version})});state.caseDetail=null;await refreshData();render();flash("Expediente resuelto.");}catch(e){flash(e.message,true);}});
 root.querySelectorAll(".demand-match").forEach(b=>b.onclick=async()=>{try{const r=await api("/api/agro/demands/"+b.dataset.id+"/match",{method:"POST",body:"{}"});await refreshData();render();flash("Coincidencias: "+r.matchesCreated);}catch(e){flash(e.message,true);}});
 root.querySelectorAll(".publish-offer").forEach(b=>b.onclick=async()=>{try{await api("/api/agro/offers/"+b.dataset.id+"/publish",{method:"POST",body:"{}"});await refreshData();render();flash("Oferta publicada.");}catch(e){flash(e.message,true);}});
}
function bind(id,fn){
 const form=$("#"+id);if(!form)return;
 form.dataset.idempotencyKey=form.dataset.idempotencyKey||crypto.randomUUID();
 form.addEventListener("input",()=>{form.dataset.idempotencyKey=crypto.randomUUID();});
 form.onsubmit=async e=>{
  e.preventDefault();const b=form.querySelector("button");b.disabled=true;
  const data=fd(form);data.idempotencyKey=data.idempotencyKey||form.dataset.idempotencyKey;
  try{await fn(data);await refreshData();render();flash("Registro validado y guardado.");}
  catch(err){b.disabled=false;flash(err.message,true);}
 };
}
async function registerWithIntelligence(entityType,record){
 if(!record.idempotencyKey)record.idempotencyKey=crypto.randomUUID();
 const evaluated=await api("/api/agro/intelligence/evaluate",{method:"POST",body:JSON.stringify({entityType,record})});
 const assessment=evaluated.assessment;
 if(assessment.status==="blocked"){
  const messages=(assessment.findings||[]).filter(x=>x.severity==="block").map(x=>x.ruleCode+": "+x.message);
  throw new Error("Registro bloqueado por el motor de integridad. "+messages.join(" "));
 }
 const warnings=(assessment.findings||[]).filter(x=>x.severity==="review");
 const acceptedWarnings=warnings.map(x=>x.ruleCode);
 if(warnings.length&&!window.confirm("El motor detectó avisos que requieren revisión:\n\n"+warnings.map(x=>x.ruleCode+" · "+x.message).join("\n\n")+"\n\n¿Confirmas que revisaste estos avisos y que los datos declarados son correctos?")){
  throw new Error("Registro cancelado. No se guardó ningún dato.");
 }
 return api("/api/agro/intelligence/register",{method:"POST",body:JSON.stringify({entityType,record,confirm:true,acceptedWarnings})});
}
function bindForms(){
 bind("unit-form",async f=>{
  const st=states.find(x=>x[0]===f.stateCode);if(!st)throw new Error("Selecciona un estado válido.");
  f.stateName=st[1];
  if(f.productiveArea==="")f.productiveArea=null;else f.productiveArea=Number(f.productiveArea);
  return registerWithIntelligence("production_unit",f);
 });
 bind("cycle-form",async f=>{
  if(f.plannedQuantity==="")f.plannedQuantity=null;else f.plannedQuantity=Number(f.plannedQuantity);
  if(f.expectedEndsOn==="")f.expectedEndsOn=null;
  
  return registerWithIntelligence("production_cycle",f);
 });
 bind("lot-form",async f=>{
  const unit=(state.data.units||[]).find(x=>x.productionUnitId===f.productionUnitId);if(!unit)throw new Error("Selecciona una unidad válida.");
  f.stateCode=unit.stateCode;f.municipalityCode=unit.municipalityCode||null;f.municipalityName=unit.municipalityName||null;
  f.quantityProduced=Number(f.quantityProduced);f.indicativePriceMinor=f.indicativePriceMinor?Number(f.indicativePriceMinor):null;
  for(const k of ["productionCycleId","producedOn","harvestOn","bestBefore"])if(!f[k])delete f[k];
  
  return registerWithIntelligence("production_lot",f);
 });


 bind("sourcing-spec-form",async f=>{
  const caseId=state.caseDetail?.case?.caseId;
  if(!caseId)throw new Error("Abre primero un expediente Managed Supply.");
  f.requestedQuantity=Number(f.requestedQuantity);
  f.allowPartial=f.allowPartial==="true";
  f.expectedVersion=Number(f.expectedVersion||0);
  f.targetUnitPriceMinor=f.targetUnitPrice?Math.round(Number(f.targetUnitPrice)*100):null;
  delete f.targetUnitPrice;
  f.confirm=true;
  await api("/api/agro/cases/"+caseId+"/sourcing-specification",{method:"PUT",body:JSON.stringify(f)});
  state.caseDetail=await api("/api/agro/cases/"+caseId);
 });

  bind("supplier-outreach-form",async f=>{
  const caseId=state.caseDetail?.case?.caseId;
  if(!caseId)throw new Error("Abre primero un expediente Managed Supply.");
  const due=new Date(f.responseDueAt);
  if(Number.isNaN(due.valueOf())||due<=new Date())throw new Error("La fecha límite debe estar en el futuro.");
  f.responseDueAt=due.toISOString();
  f.idempotencyKey="rfq-"+crypto.randomUUID();
  await api("/api/agro/cases/"+caseId+"/supplier-outreach",{method:"POST",body:JSON.stringify(f)});
  state.caseDetail=await api("/api/agro/cases/"+caseId);
 });
 bind("supplier-outreach-transition-form",async f=>{
  const caseId=state.caseDetail?.case?.caseId;
  const outreach=(state.caseDetail?.supplierOutreach||[]).find(x=>x.outreachId===f.outreachId);
  if(!caseId||!outreach)throw new Error("Selecciona un contacto RFQ del expediente.");
  f.expectedVersion=outreach.version;
  if(!f.messageReference)delete f.messageReference;
  await api("/api/agro/cases/"+caseId+"/supplier-outreach/"+outreach.outreachId+"/transition",{method:"POST",body:JSON.stringify(f)});
  state.caseDetail=await api("/api/agro/cases/"+caseId);
 });
bind("supplier-quote-form",async f=>{
  const caseId=state.caseDetail?.case?.caseId;
  if(!caseId)throw new Error("Abre primero un expediente Managed Supply.");
  f.quantity=Number(f.quantity);
  if(!f.outreachId)delete f.outreachId;
  f.unitPriceMinor=Math.round(Number(f.unitPrice)*100);delete f.unitPrice;
  f.productCategory=f.productCategory||"other";
  f.deliveryDestinationConfirmed=f.deliveryDestinationConfirmed==="true";
  f.freightMinor=f.freight?Math.round(Number(f.freight)*100):null;delete f.freight;
  f.otherCostsMinor=f.otherCosts?Math.round(Number(f.otherCosts)*100):null;delete f.otherCosts;
  f.minimumQuantity=f.minimumQuantity?Number(f.minimumQuantity):null;
  f.leadTimeDays=f.leadTimeDays===""?null:Number(f.leadTimeDays);
  f.currency=f.currency||"MXN";f.sourceType=f.sourceType||"direct_outreach";
  f.evidence=f.evidenceReference?[{kind:"supplier_quote",reference:f.evidenceReference}]:[];
  delete f.evidenceReference;
  const result=await api("/api/agro/cases/"+caseId+"/supplier-quotes",{method:"POST",body:JSON.stringify(f)});
  state.caseDetail=await api("/api/agro/cases/"+caseId);
  return result;
 });
 bind("supplier-verification-form",async f=>{
  const caseId=state.caseDetail?.case?.caseId;
  const quote=(state.caseDetail?.supplierQuotes||[]).find(q=>q.quoteId===f.quoteId);
  if(!caseId||!quote)throw new Error("Selecciona una cotización del expediente.");
  f.expectedVersion=quote.version;
  f.evidence=f.evidenceReference?[{kind:"supplier_verification",reference:f.evidenceReference,sha256:f.evidenceSha256||null}]:[];
  delete f.evidenceReference;delete f.evidenceSha256;
  await api("/api/agro/cases/"+caseId+"/supplier-quotes/"+quote.quoteId+"/verification",{method:"POST",body:JSON.stringify(f)});
  state.caseDetail=await api("/api/agro/cases/"+caseId);
 });
 bind("supplier-availability-form",async f=>{
  const caseId=state.caseDetail?.case?.caseId;
  const quote=(state.caseDetail?.supplierQuotes||[]).find(q=>q.quoteId===f.quoteId);
  if(!caseId||!quote)throw new Error("Selecciona una cotización del expediente.");
  f.expectedVersion=quote.version;
  f.availabilityQuantity=f.availabilityStatus==="confirmed"?Number(f.availabilityQuantity):null;
  f.evidence=f.evidenceReference?[{kind:"availability_confirmation",reference:f.evidenceReference,sha256:f.evidenceSha256||null}]:[];
  delete f.evidenceReference;delete f.evidenceSha256;
  await api("/api/agro/cases/"+caseId+"/supplier-quotes/"+quote.quoteId+"/availability",{method:"POST",body:JSON.stringify(f)});
  state.caseDetail=await api("/api/agro/cases/"+caseId);
 });
 bind("supplier-decision-form",async f=>{
  const caseId=state.caseDetail?.case?.caseId;
  const quote=(state.caseDetail?.supplierQuotes||[]).find(q=>q.quoteId===f.quoteId);
  if(!caseId||!quote)throw new Error("Selecciona una cotización del expediente.");
  f.expectedVersion=quote.version;
  if(!f.buyerApprovalReference)delete f.buyerApprovalReference;
  await api("/api/agro/cases/"+caseId+"/supplier-quotes/"+quote.quoteId+"/decision",{method:"POST",body:JSON.stringify(f)});
  state.caseDetail=await api("/api/agro/cases/"+caseId);
 });
 bind("case-form",async f=>{
  if(!f.workflowCode)delete f.workflowCode;
  return registerWithIntelligence("case",f);
 });
 bind("cost-form",async f=>{
  f.amountMinor=Math.round(Number(f.amount)*100);delete f.amount;
  
  for(const k of ["productionUnitId","productionCycleId","supplierName","invoiceReference"])if(!f[k])delete f[k];
  return registerWithIntelligence("cost",f);
 });
 bind("loss-form",async f=>{
  f.quantity=Number(f.quantity);f.estimatedValueMinor=f.estimatedValue?Math.round(Number(f.estimatedValue)*100):null;
  delete f.estimatedValue;f.currency="MXN";
  if(!f.occurredAt)throw new Error("Indica la fecha y hora real de la merma. No se asignará la fecha actual automáticamente.");
  const occurredAt=new Date(f.occurredAt);
  if(Number.isNaN(occurredAt.valueOf()))throw new Error("La fecha y hora de la merma no son válidas.");
  f.occurredAt=occurredAt.toISOString();
  return registerWithIntelligence("loss",f);
 });
 bind("document-form",async f=>{
  if(f.storageRef)throw new Error("El almacenamiento privado aún no está conectado. Registra solo los metadatos y conserva el archivo en un repositorio privado externo.");
  f.storageMode="not_attached";delete f.storageRef;
  return registerWithIntelligence("document",f);
 });
 bind("offer-form",async f=>{
  f.quantityOffered=Number(f.quantityOffered);f.minimumQuantity=Number(f.minimumQuantity);
  f.priceMinor=Math.round(Number(f.price)*100);delete f.price;f.currency="MXN";
  return registerWithIntelligence("offer",f);
 });
 bind("demand-form",async f=>{
  f.quantityRequested=Number(f.quantityRequested);f.targetPriceMinor=f.targetPrice?Math.round(Number(f.targetPrice)*100):null;
  delete f.targetPrice;f.currency="MXN";
  return registerWithIntelligence("demand",f);
 });
 bind("quality-form",async f=>{
  const evidenceReference=f.evidenceReference;delete f.evidenceReference;
  if(!evidenceReference)throw new Error("Adjunta o registra una referencia HTTPS de evidencia de inspección.");
  f.method=f.method||"Inspección visual documentada";
  f.evidence=[{kind:"inspection_evidence",reference:evidenceReference}];
  f.results={declaredByInspector:true};
  return registerWithIntelligence("quality_check",f);
 });
}
boot();
