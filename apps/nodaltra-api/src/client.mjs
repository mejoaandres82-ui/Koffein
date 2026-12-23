import "./styles.css";

const root=document.querySelector("#app");
const toastNode=document.querySelector("#toast");
const state={user:null,scopes:[],scope:null,tab:"overview",deviceId:"",inviteUrl:"",businessModels:[],businessProfile:null,enabledModules:[],municipalityCode:"",agroMatches:[],agroLots:[],agroHerds:[],toastTimer:null,pollTimer:null};
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=(n,c="MXN")=>new Intl.NumberFormat("es-MX",{style:"currency",currency:c,maximumFractionDigits:2}).format(Number(n||0)/100);
const wholeMoney=n=>new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:0}).format(Number(n||0));
const periodDate=v=>v?new Intl.DateTimeFormat("es-MX",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(v)):"—";
const date=v=>v?new Intl.DateTimeFormat("es-MX",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(v)):"—";
const statusLabel=v=>({received:"Recibido",accepted:"Aceptado",queued:"En cola",preparing:"Preparando",ready:"Listo",served:"Entregado",cancelled:"Cancelado"}[v]||v);
const toast=(msg,error=false)=>{toastNode.textContent=msg;toastNode.classList.toggle("is-error",error);toastNode.classList.add("is-visible");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>toastNode.classList.remove("is-visible"),3300);};

async function api(path,options={},retry=true){
 const headers=new Headers(options.headers||{});
 if(state.scope){headers.set("x-nodaltra-tenant-id",state.scope.tenantId);headers.set("x-nodaltra-location-id",state.scope.locationId);}
 if(options.body&&!headers.has("content-type"))headers.set("content-type","application/json");
 let response=await fetch(path,{...options,headers,credentials:"same-origin",cache:"no-store"});
 if(response.status===401&&retry&&path!=="/api/auth/refresh"&&path!=="/api/auth/login"){
  const refreshed=await fetch("/api/auth/refresh",{method:"POST",credentials:"same-origin",cache:"no-store"});
  if(refreshed.ok)response=await fetch(path,{...options,headers,credentials:"same-origin",cache:"no-store"});
 }
 const body=await response.json().catch(()=>({}));
 if(!response.ok){const e=new Error(body.message||body.error||"No se pudo completar la solicitud.");e.code=body.error;e.status=response.status;throw e;}
 return body;
}

function pendingInvitation(){
 const params=new URLSearchParams(location.hash.startsWith("#")?location.hash.slice(1):"");
 const token=params.get("token"),tenantId=params.get("tenantId"),locationId=params.get("locationId");
 return token&&tenantId&&locationId?{token,tenantId,locationId}:null;
}

async function acceptPendingInvitation(){
 const invitation=pendingInvitation();if(!invitation)return false;
 const result=await api("/api/members/invitations/accept",{method:"POST",body:JSON.stringify(invitation)},false);
 state.scopes=result.scopes||[];
 history.replaceState(null,"",location.pathname+location.search);
 toast("Invitación aceptada. Ya tienes acceso a la organización.");
 return true;
}

function showLogin(message=""){
 root.innerHTML='<main class="auth-layout"><section class="auth-aside"><div class="brand brand-large"><span class="brand-mark">N.</span><span><strong>NODALTRA</strong><small>OPERATIONS SYSTEM</small></span></div><div class="auth-copy"><span class="eyebrow">SISTEMAS QUE TRABAJAN CONTIGO</span><h1>La operación,<br><em>bajo control.</em></h1><p>Una sola vista para pedidos, cocina, catálogo y operación diaria.</p></div><small class="auth-foot">QUERÉTARO · MÉXICO</small></section><section class="auth-main"><form id="login-form" class="auth-card"><span class="eyebrow">ACCESO SEGURO</span><h2>Iniciar sesión</h2><p class="muted">'+(pendingInvitation()?"Has recibido una invitación. Inicia sesión con el correo invitado confirmado.":"Ingresa con la cuenta de tu organización.")+'</p>'+(message?'<p class="form-error">'+esc(message)+'</p>':'')+'<label>Correo electrónico<input name="email" type="email" autocomplete="username" maxlength="254" required></label><label>Contraseña<input name="password" type="password" autocomplete="current-password" maxlength="128" required></label><button class="button primary full" type="submit">Entrar <span>→</span></button><small class="form-note">Cookies HttpOnly · Permisos validados en PostgreSQL</small></form></section></main>';
}

function showBootstrap(){
 root.innerHTML='<main class="setup-layout"><div class="brand brand-large"><span class="brand-mark">N.</span><span><strong>NODALTRA</strong><small>FIRST ORGANIZATION SETUP</small></span></div><form id="bootstrap-form" class="setup-card"><span class="eyebrow">CONFIGURACIÓN DE UNA SOLA VEZ</span><h1>Crear el primer espacio</h1><p class="muted">La cuenta actual será el propietario inicial. Este secreto no se almacena en el navegador.</p><label>Secreto de inicialización<input name="bootstrapToken" type="password" autocomplete="off" required></label><label>Organización<input name="tenantName" maxlength="160" placeholder="Nombre del negocio" required></label><label>Primera sucursal<input name="locationName" maxlength="160" placeholder="Sucursal principal" required></label><button class="button primary full" type="submit">Inicializar organización</button></form></main>';
}

function showNoAccess(bootstrapRequired){
 root.innerHTML='<main class="no-access"><div class="no-access-card"><span class="eyebrow">ACCESO PENDIENTE</span><h1>'+(bootstrapRequired?"Falta inicializar la organización.":"No tienes una sucursal asignada.")+'</h1><p>'+(bootstrapRequired?"La cuenta inició sesión, pero no hay propietario inicial o falta el secreto de bootstrap.":"Solicita al propietario que asigne una membresía y permisos para una sucursal.")+'</p><button class="button secondary" data-action="logout">Cerrar sesión</button></div></main>';
}

function chooseScope(){
 let saved=null;try{saved=JSON.parse(localStorage.getItem("nodaltra-active-scope")||"null");}catch{}
 state.scope=state.scopes.find(s=>s.tenantId===saved?.tenantId&&s.locationId===saved?.locationId)||state.scopes[0]||null;
 if(state.scope)localStorage.setItem("nodaltra-active-scope",JSON.stringify({tenantId:state.scope.tenantId,locationId:state.scope.locationId}));
 state.deviceId=localStorage.getItem("nodaltra-device-id")||("kds-"+crypto.randomUUID().slice(0,8));
 localStorage.setItem("nodaltra-device-id",state.deviceId);
}

function renderShell(){
 const options=state.scopes.map((s,i)=>'<option value="'+i+'" '+(s===state.scope?"selected":"")+'>'+esc(s.tenantName)+" · "+esc(s.locationName)+'</option>').join("");
 const enabled=new Set(state.enabledModules||[]);
 const groups=[
  {label:"DASHBOARDS",items:[["overview","◫","Analytics"]]},
  {label:"TEAMS & INSIGHTS",items:[...(state.scope?.permissions?.includes("operations.read")?[["agro","◉","Agro intelligence"]]:[]),...(enabled.has("agro_marketplace")?[["agro-network","◆","Market network"]]:[]),...(enabled.has("orders_basic")?[["orders","▤","Orders"]]:[]),...(enabled.has("kitchen_kds")?[["kitchen","⌁","Kitchen"]]:[]),...(enabled.has("catalog_basic")?[["catalog","▦","Catalog"]]:[]),...(enabled.has("inventory_ingredient_ledger")?[["inventory","◈","Inventory"]]:[]),...(enabled.has("identity_access")?[["devices","⌘","Terminals"]]:[])]},
  {label:"SETTINGS",items:[...(state.scope?.permissions?.includes("team.manage")&&enabled.has("identity_access")?[["team","♙","People & culture"]]:[]),...(state.scope?.permissions?.includes("platform.organization.manage")?[["organization","⚙","Organization"]]:[])]}
 ];
 if(!groups.some(group=>group.items.some(item=>item[0]===state.tab)))state.tab="overview";
 const navMarkup=groups.filter(group=>group.items.length).map(group=>'<section class="nav-group"><span class="sidebar-label">'+group.label+'</span><div class="side-nav">'+group.items.map(item=>'<button class="nav-entry '+(state.tab===item[0]?"active":"")+'" data-tab="'+item[0]+'" type="button"><span class="nav-icon">'+item[1]+'</span><span class="nav-copy">'+item[2]+'</span></button>').join("")+'</div></section>').join("");
 const tabs=[["overview","Overview"]];
 if(enabled.has("orders_basic"))tabs.push(["orders","Orders"]);
 if(state.scope?.permissions?.includes("operations.read"))tabs.push(["agro","Agro intelligence"]);
 if(enabled.has("agro_marketplace"))tabs.push(["agro-network","Market network"]);
 if(enabled.has("inventory_ingredient_ledger")||enabled.has("catalog_basic"))tabs.push([enabled.has("inventory_ingredient_ledger")?"inventory":"catalog","Performance"]);
 const tabMarkup=tabs.map(item=>'<button class="top-tab '+(state.tab===item[0]?"active":"")+'" data-tab="'+item[0]+'" type="button">'+item[1]+'</button>').join("");
 const initials=(state.user.displayName||state.user.email||"N").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
 root.innerHTML=`<div class="app-shell"><aside class="sidebar">
  <a class="brand" href="/" aria-label="NODALTRA inicio"><span class="brand-mark">N.</span><span><strong>NODALTRA</strong><small>OPERATIONS SYSTEM</small></span></a>
  <div class="workspace-switch"><span class="eyebrow">WORKSPACE</span><strong>${esc(state.scope?.tenantName||"Organización")}</strong><small><i></i>${esc(state.scope?.locationName||"Sucursal")}</small></div>
  <nav class="nav-groups" aria-label="Navegación principal">${navMarkup}</nav>
  <div class="sidebar-bottom"><div class="runtime-state"><i></i><span><strong>Edge runtime</strong><small>POSTGRESQL · LIVE</small></span></div>
   <div class="sidebar-profile"><span class="avatar">${esc(initials)}</span><span><strong>${esc(state.user.displayName||"Usuario")}</strong><small>${esc(state.user.email||"")}</small></span><button data-action="logout" title="Cerrar sesión" aria-label="Cerrar sesión">↗</button></div>
  </div></aside>
  <section class="workspace"><header class="topbar"><div class="topbar-left">
   <div class="breadcrumbs"><span>Dashboards</span><b>›</b><span>Analytics</span><b>›</b><strong id="breadcrumb-current">${state.tab==="overview"?"Overview":state.tab[0].toUpperCase()+state.tab.slice(1)}</strong></div>
   <nav class="top-tabs" aria-label="Vistas">${tabMarkup}</nav></div>
   <div class="topbar-actions"><label class="global-search"><span>⌕</span><input id="global-search" type="search" placeholder="Global search…" aria-label="Buscar módulos"><kbd>⌘ K</kbd></label>
    <label class="scope-control"><span>LOCATION</span><select id="scope-select" aria-label="Organización y sucursal">${options}</select></label>
    <button class="utility-button" data-action="refresh" type="button" title="Actualizar datos" aria-label="Actualizar datos">↻</button>
    <div class="user"><div class="avatar">${esc(initials)}</div><div><strong>${esc(state.user.displayName||"Usuario")}</strong><small>${esc(state.user.email||"")}</small></div><button data-action="logout" class="logout" title="Cerrar sesión" aria-label="Cerrar sesión">↗</button></div>
   </div></header><main id="page" class="page"><div class="loading"><span class="spinner"></span> Cargando espacio operativo…</div></main>
   <footer class="footer"><span>NODALTRA / OPERATIONS</span><span id="updated-at">Sincronizando</span></footer></section></div>`;
}

function businessModelModuleMarkup(model){
 if(!model)return '<p class="empty">Selecciona un giro para revisar sus módulos.</p>';
 return '<div class="panel-list">'+model.modules.map(module=>{
  const status=module.status==="implemented"?"ready":module.status==="partial"?"received":"cancelled";
  const label=module.status==="implemented"?"Disponible":module.status==="partial"?"Parcial":"Planeado";
  return '<article class="device-row"><div><strong>'+esc(module.name)+'</strong><small>'+esc(module.limitation||"Disponible en el perfil seleccionado.")+'</small></div><span class="status '+status+'">'+label+'</span></article>';
 }).join("")+'</div>';
}
function updateBusinessModelModulePreview(){
 const industry=$("#business-model-industry")?.value;
 const model=state.businessModels.find(item=>item.code===industry);
 const preview=$("#business-model-module-preview");
 const description=$("#business-model-description");
 if(preview)preview.innerHTML=businessModelModuleMarkup(model);
 if(description)description.textContent=model?.description||"Selecciona un giro para ver la configuración base.";
 if(model?.defaultSettings){
  const channelSelect=$("#business-model-channels");
  if(channelSelect){
   const defaults=new Set(model.defaultSettings.channels||[]);
   [...channelSelect.options].forEach(option=>{option.selected=defaults.has(option.value);});
  }
  const inventorySelect=$("#business-model-inventory-mode");
  if(inventorySelect)inventorySelect.value=model.defaultSettings.inventoryMode||"none";
 }
}

function heading(kicker,title,description,action=""){return '<div class="page-heading"><div><span class="eyebrow">'+kicker+'</span><h1>'+title+'</h1><p>'+description+'</p></div>'+action+'</div>';}
function stat(label,value,detail,glyph){return '<article class="stat"><div><span>'+label+'</span><b>'+glyph+'</b></div><strong>'+value+'</strong><small>'+detail+'</small></article>';}
function linesHtml(lines){return '<div class="lines">'+(lines||[]).map(l=>'<div><span>'+Number(l.quantity)+'×</span><strong>'+esc(l.name)+'</strong></div>').join("")+'</div>';}

function orderCard(o,incoming=false){
 const button=incoming&&o.status==="received"?'<button class="button primary small" data-accept="'+esc(o.orderId)+'" data-version="'+Number(o.aggregateVersion||0)+'">Aceptar pedido</button>':"";
 return '<article class="order-card"><header><div><strong>'+esc(o.orderId)+'</strong><small>'+date(o.createdAt)+'</small></div><span class="status '+esc(o.status)+'">'+statusLabel(o.status)+'</span></header>'+linesHtml(o.lines)+'<footer><strong>'+(o.totalMinor!==undefined?money(o.totalMinor,o.currency):"")+'</strong>'+button+'</footer></article>';
}

function ticketCard(t){
 const act=t.status==="queued"?["kitchen.ticket.start","Iniciar"]:t.status==="preparing"?["kitchen.ticket.ready","Marcar listo"]:t.status==="ready"?["kitchen.ticket.serve","Entregar"]:null;
 const button=act?'<button class="button secondary small" data-ticket="'+esc(t.ticketId)+'" data-command="'+act[0]+'" data-version="'+Number(t.aggregateVersion||0)+'">'+act[1]+' →</button>':"";
 return '<article class="ticket-card"><header><div><span class="eyebrow">ORDEN</span><strong>'+esc(t.orderId)+'</strong></div><span class="status '+esc(t.status)+'">'+statusLabel(t.status)+'</span></header>'+linesHtml(t.lines)+'<footer><small>Recibido '+date(t.acceptedAt)+'</small>'+button+'</footer></article>';
}


function dashboardStat(label,value,detail,glyph){
 return '<article class="dash-stat"><div><span>'+esc(label)+'</span><b>'+glyph+'</b></div><strong>'+esc(value)+'</strong><small><i></i>'+esc(detail)+'</small></article>';
}
function dashboardChart(title,description,stages){
 const values=stages.map(item=>Math.max(0,Number(item.value)||0)),maximum=Math.max(1,...values);
 const left=44,top=18,width=820,height=202,xStep=stages.length>1?width/(stages.length-1):0;
 const points=values.map((value,index)=>({x:left+index*xStep,y:top+height-(value/maximum)*height,value}));
 const line=points.map((p,i)=>(i?"L":"M")+p.x.toFixed(1)+" "+p.y.toFixed(1)).join(" ");
 const area=line+" L "+(left+width)+" "+(top+height)+" L "+left+" "+(top+height)+" Z";
 const grid=[0,1,2,3,4].map(index=>{const y=top+(height/4)*index,tick=Math.round(maximum*(1-index/4));return '<line x1="'+left+'" y1="'+y+'" x2="'+(left+width)+'" y2="'+y+'" class="chart-grid"/><text x="0" y="'+(y+4)+'" class="chart-tick">'+tick+'</text>';}).join("");
 const labels=stages.map((item,index)=>{const p=points[index];return '<text x="'+p.x+'" y="'+(top+height+28)+'" class="chart-label">'+esc(item.label)+'</text><circle cx="'+p.x+'" cy="'+p.y+'" r="4.5" class="chart-point"/><text x="'+p.x+'" y="'+(p.y-12)+'" class="chart-value">'+p.value+'</text>';}).join("");
 return '<section class="analysis-panel"><div class="analysis-head"><div><span class="eyebrow">LIVE ANALYSIS</span><h2>'+esc(title)+'</h2><p>'+esc(description)+'</p></div><span class="period-pill"><i></i> Estado actual</span></div><div class="analysis-legend"><span><i class="legend-primary"></i> Volumen registrado</span><span><i class="legend-secondary"></i> Por etapa</span></div><div class="chart-wrap"><svg class="analysis-chart" viewBox="0 0 900 280" role="img" aria-label="'+esc(title)+'">'+grid+'<defs><linearGradient id="analysis-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#c18f7c" stop-opacity=".3"/><stop offset="100%" stop-color="#c18f7c" stop-opacity="0"/></linearGradient></defs><path d="'+area+'" class="chart-area"/><path d="'+line+'" class="chart-line"/>'+labels+'</svg></div></section>';
}
function dashboardDonut(active,partial,planned){
 const total=active+partial+planned||1,activeStop=active/total*100,partialStop=(active+partial)/total*100;
 return '<div class="donut-layout"><div class="donut-chart" style="--active-stop:'+activeStop+'%;--partial-stop:'+partialStop+'%"><div><strong>'+(active+partial+planned)+'</strong><small>módulos</small></div></div><div class="donut-legend"><div><i class="legend-primary"></i><span>Disponibles</span><strong>'+active+'</strong></div><div><i class="legend-partial"></i><span>Parciales</span><strong>'+partial+'</strong></div><div><i class="legend-muted"></i><span>Planeados</span><strong>'+planned+'</strong></div></div></div>';
}
function dashboardProgress(stages){
 const maximum=Math.max(1,...stages.map(item=>Number(item.value)||0));
 return '<div class="dashboard-progress">'+stages.map(item=>{const value=Math.max(0,Number(item.value)||0);return '<div class="progress-row"><div><span>'+esc(item.label)+'</span><strong>'+value+'</strong></div><div class="progress-track"><i style="width:'+Math.round(value/maximum*100)+'%"></i></div></div>';}).join("")+'</div>';
}
function moduleRows(modules,enabled){
 const active=new Set(enabled||[]);
 return modules.filter(module=>active.has(module.code)).map(module=>{
  const partial=module.status==="partial";
  return '<article class="device-row"><div><strong>'+esc(module.name)+'</strong><small>'+esc(module.limitation||"Capacidad habilitada para este perfil.")+'</small></div><span class="status '+(partial?"received":"ready")+'">'+(partial?"Parcial":"Disponible")+'</span></article>';
 }).join("")||'<p class="empty">No hay módulos habilitados en esta categoría.</p>';
}
function renderProfileDashboard(){
 const profile=state.businessProfile,all=profile?.modules||[],enabled=profile?.enabledModules||[];
 const active=all.filter(module=>enabled.includes(module.code)&&module.status==="implemented").length;
 const partial=all.filter(module=>enabled.includes(module.code)&&module.status==="partial").length;
 const planned=profile?.plannedModules||[],settings=profile?.settings||{};
 const stages=[{label:"Disponibles",value:active},{label:"Parciales",value:partial},{label:"Roadmap",value:planned.length}];
 const channels=(settings.channels||[]).map(value=>({counter:"Mostrador",table_service:"Servicio en mesa",pickup:"Recoger",delivery:"Entrega",wholesale:"Mayoreo"}[value]||value));
 const inventoryMode={ingredients:"Ingredientes / insumos",none:"Sin inventario operativo",goods:"Mercancía",mixed:"Mixto"}[settings.inventoryMode]||settings.inventoryMode||"Sin definir";
 return heading("DASHBOARDS / ANALYTICS","Business overview","Indicadores reales del perfil y las capacidades habilitadas para esta organización.",'<button class="button secondary" data-action="refresh">↻ Actualizar</button>')+
  '<section class="dash-stats">'+dashboardStat("Módulos activos",active,"Capacidades disponibles","◈")+dashboardStat("Implementación parcial",partial,"Capacidades con alcance limitado","◒")+dashboardStat("En roadmap",planned.length,"Pendientes de implementación","↗")+dashboardStat("Revisión actual","R"+Number(profile?.revision||1),"Versión del perfil empresarial","▦")+'</section>'+
  dashboardChart("Capability distribution","Estado actual del registro de capacidades; no representa una serie histórica.",stages)+
  '<section class="dashboard-bottom">'+
   '<article class="dashboard-panel"><header><div><span class="eyebrow">01 / ENABLED MODULES</span><h2>Módulos habilitados</h2></div><span class="panel-total">'+enabled.length+'</span></header><div class="panel-list">'+moduleRows(all,enabled)+'</div></article>'+
   '<article class="dashboard-panel"><header><div><span class="eyebrow">02 / NEXT EVOLUTION</span><h2>Product roadmap</h2></div><span class="panel-total">'+planned.length+'</span></header><div class="roadmap-list">'+(planned.map((item,index)=>'<div class="roadmap-row"><span>'+String(index+1).padStart(2,"0")+'</span><strong>'+esc(item)+'</strong><i>Planeado</i></div>').join("")||'<p class="empty">No hay capacidades en roadmap para este perfil.</p>')+'</div></article>'+
   '<article class="dashboard-panel"><header><div><span class="eyebrow">03 / BUSINESS PROFILE</span><h2>Configuración</h2></div><span class="panel-total">R'+Number(profile?.revision||1)+'</span></header><div class="profile-facts"><div><span>Giro</span><strong>'+esc(profile?.industryName||profile?.industryCode||"—")+'</strong></div><div><span>Estructura</span><strong>'+esc(profile?.organizationStructure||"—")+'</strong></div><div><span>Canales</span><strong>'+esc(channels.join(" · ")||"Sin configurar")+'</strong></div><div><span>Inventario</span><strong>'+esc(inventoryMode)+'</strong></div><div><span>Moneda / zona</span><strong>'+esc((settings.currencyCode||"MXN")+" · "+(settings.timeZone||"America/Mexico_City"))+'</strong></div></div><div class="profile-donut">'+dashboardDonut(active,partial,planned.length)+'</div></article>'+
  '</section>';
}
function renderOperationsDashboard(data){
 const tickets=data.tickets||[],incoming=data.incomingOrders||[];
 const queued=tickets.filter(item=>item.status==="queued").length,preparing=tickets.filter(item=>item.status==="preparing").length,ready=tickets.filter(item=>item.status==="ready").length;
 const waiting=incoming.filter(item=>item.status==="received").length,accepted=incoming.filter(item=>item.status==="accepted").length;
 const stages=[{label:"Por aceptar",value:waiting},{label:"En cola",value:queued},{label:"Preparando",value:preparing},{label:"Listos",value:ready}];
 const profile=state.businessProfile,enabled=profile?.enabledModules||[],modules=profile?.modules||[];
 const active=modules.filter(module=>enabled.includes(module.code)&&module.status==="implemented").length;
 const partial=modules.filter(module=>enabled.includes(module.code)&&module.status==="partial").length,planned=(profile?.plannedModules||[]).length;
 const shortcuts=[...(enabled.includes("catalog_basic")?[["catalog","Catálogo"]]:[]),...(enabled.includes("inventory_ingredient_ledger")?[["inventory","Inventario"]]:[])].map(item=>'<button data-tab="'+item[0]+'">'+item[1]+' <span>↗</span></button>').join("");
 $("#updated-at").textContent="Actualizado "+date(new Date().toISOString());
 return heading("DASHBOARDS / ANALYTICS","Operational overview","Pedidos y producción de esta sucursal · datos recibidos desde el runtime.",'<button class="button secondary" data-action="refresh">↻ Actualizar</button>')+
  '<section class="dash-stats">'+dashboardStat("Por aceptar",waiting,"Pedidos recibidos","＋")+dashboardStat("En cola",queued,"Esperando preparación","◷")+dashboardStat("Preparando",preparing,"Tickets en producción","⌁")+dashboardStat("Listos",ready,"Pendientes de entrega","✓")+'</section>'+
  dashboardChart("Order flow analysis","Carga actual por etapa de recepción y cocina; se actualiza automáticamente.",stages)+
  '<section class="dashboard-bottom">'+
   '<article class="dashboard-panel"><header><div><span class="eyebrow">01 / INCOMING</span><h2>Pedidos entrantes</h2></div><button class="text-link" data-tab="orders">Ver pedidos →</button></header><div class="panel-list">'+(incoming.slice(0,4).map(item=>orderCard(item,true)).join("")||'<p class="empty">No hay pedidos pendientes.</p>')+'</div></article>'+
   '<article class="dashboard-panel"><header><div><span class="eyebrow">02 / PRODUCTION</span><h2>Flujo de cocina</h2></div><button class="text-link" data-tab="kitchen">Abrir cocina →</button></header><div class="flow-summary"><div class="flow-total"><strong>'+tickets.length+'</strong><span>tickets registrados</span></div>'+dashboardProgress([{label:"En cola",value:queued},{label:"Preparando",value:preparing},{label:"Listos",value:ready}])+'<div class="flow-foot"><span>Entrantes aceptados</span><strong>'+accepted+'</strong></div></div></article>'+
   '<article class="dashboard-panel"><header><div><span class="eyebrow">03 / PLATFORM HEALTH</span><h2>Modelo operativo</h2></div><span class="live-pill"><i></i> Live</span></header><div class="module-summary">'+dashboardDonut(active,partial,planned)+'</div><div class="module-shortcuts">'+shortcuts+'</div></article>'+
  '</section>';
}

function renderAgroNetwork({units=[],lots=[],offers=[],demands=[],herds=[],canProduce=false,canBuy=false}){
 const unitOptions=units.map(x=>'<option value="'+esc(x.productionUnitId)+'">'+esc(x.name)+' · '+esc(x.municipalityName||x.stateName)+'</option>').join("");
 const lotOptions=lots.filter(x=>Number(x.quantityAvailable)>0).map(x=>'<option value="'+esc(x.productionLotId)+'">'+esc(x.lotCode)+' · '+esc(x.productName)+' · '+esc(x.quantityAvailable)+' '+esc(x.quantityUnit)+'</option>').join("");
 const offerCards=offers.map(x=>'<article class="list-card"><div><strong>'+esc(x.productName)+'</strong><small>'+esc(x.quantityAvailable)+' '+esc(x.quantityUnit)+' disponibles · '+esc(x.municipalityName||x.stateCode)+' · calidad '+esc(x.qualityStatus)+'</small></div><b>'+money(x.priceMinor,x.currency)+' / '+esc(x.quantityUnit)+'</b></article>').join("");
 const demandCards=demands.map(x=>'<article class="list-card"><div><strong>'+esc(x.productName)+'</strong><small>'+esc(x.quantityRequested)+' '+esc(x.quantityUnit)+' · destino '+esc(x.destinationMunicipalityName||x.destinationStateCode)+' · '+esc(x.status)+'</small></div><button class="button secondary" data-agro-match-demand="'+esc(x.demandId)+'" type="button">Buscar oferta</button><div id="agro-matches-'+esc(x.demandId)+'" class="match-results"></div></article>').join("");
 const lotCards=lots.map(lot=>'<article class="panel agro-lot-panel"><header><div><span class="eyebrow">LOTE · '+esc(lot.lotCode)+'</span><h2>'+esc(lot.productName)+'</h2><p class="muted">'+esc(lot.quantityAvailable)+' '+esc(lot.quantityUnit)+' disponibles · '+esc(lot.quantityLost||"0")+' '+esc(lot.quantityUnit)+' mermados · calidad '+esc(lot.qualityStatus||"sin clasificar")+'</p></div><span class="pill">'+esc(lot.status)+'</span></header><div class="columns"><form class="device-form agro-loss-form" data-lot-id="'+esc(lot.productionLotId)+'"><h3>Registrar merma</h3><label>Tipo de pérdida<select name="eventType"><option value="weather">Clima</option><option value="drought">Sequía</option><option value="flood">Inundación</option><option value="pest">Plaga</option><option value="disease">Enfermedad</option><option value="mortality">Mortalidad</option><option value="spoilage">Descomposición</option><option value="storage">Almacenamiento</option><option value="transport">Transporte</option><option value="quality_rejection">Rechazo de calidad</option><option value="theft">Robo</option><option value="handling">Manejo</option><option value="other">Otro</option></select></label><div class="form-grid"><label>Cantidad perdida<input name="quantity" inputmode="decimal" min="0.000001" step="0.000001" required></label><label>Valor estimado MXN<input name="estimatedValueMxn" type="number" min="0" step="0.01" placeholder="Opcional"></label></div><label>Causa raíz<input name="rootCause" maxlength="500" required placeholder="Qué provocó la pérdida"></label><label>Acción correctiva<input name="correctiveAction" maxlength="500" placeholder="Qué evitará que vuelva a ocurrir"></label><button class="button secondary" type="submit">Guardar merma</button></form><form class="device-form agro-quality-form" data-lot-id="'+esc(lot.productionLotId)+'"><h3>Control de calidad</h3><div class="form-grid"><label>Resultado<select name="status"><option value="passed">Aprobado</option><option value="failed">Rechazado</option><option value="conditional">Condicional</option><option value="pending">Pendiente</option></select></label><label>Tipo de control<input name="checkType" maxlength="80" required placeholder="Visual, peso, laboratorio, sanitario"></label></div><label>Método<input name="method" maxlength="180" placeholder="Criterio o procedimiento"></label><label>Notas / evidencia<input name="notes" maxlength="1000" placeholder="Folio, referencia o hallazgos"></label><button class="button secondary" type="submit">Registrar calidad</button></form></div><button class="text-link" data-agro-trace="'+esc(lot.productionLotId)+'" type="button">Ver trazabilidad del lote →</button><div id="agro-trace-'+esc(lot.productionLotId)+'" class="match-results"></div></article>').join("");
 
 const herdOptions=herds.map(h=>'<option value="'+esc(h.herdBatchId)+'">'+esc(h.batchCode)+' · '+esc(h.animalCount)+' cabezas</option>').join("");
 const herdCards=herds.map(h=>{
  const id=esc(h.herdBatchId),count=Number(h.animalCount)||0;
  return '<article class="panel agro-herd-panel"><header><div><span class="eyebrow">HATO · '+esc(h.batchCode)+'</span><h2>'+esc(h.speciesName)+'</h2><p class="muted">'+count+' cabezas · '+esc(h.breedOrLine||"sin raza")+' · peso promedio '+esc(h.averageLiveWeightKg||"sin pesaje")+' kg</p></div><span class="pill">'+esc(h.status)+'</span></header>'+
   '<form class="device-form agro-animal-form" data-herd-id="'+id+'"><h3>Identificación individual</h3><div class="form-grid"><label>Código / arete<input name="animalCode" maxlength="100" required placeholder="SINIIGA o interno"></label><label>Sexo<select name="sex"><option value="unknown">No identificado</option><option value="female">Hembra</option><option value="male">Macho</option></select></label></div><div class="form-grid"><label>Autoridad<select name="tagAuthority"><option value="siniiga">SINIIGA</option><option value="producer_internal">Interno del productor</option><option value="other">Otro</option></select></label><label>Referencia oficial<input name="officialTagReference" maxlength="120"></label></div><div class="form-grid"><label>Estado de evidencia<select name="tagEvidenceStatus"><option value="not_verified">No verificado</option><option value="evidence_recorded">Evidencia capturada</option><option value="under_review">En revisión</option><option value="rejected">Rechazado</option></select></label><label>Peso actual kg<input name="currentWeightKg" type="number" min="0.001" step="0.001"></label></div><button class="button secondary" type="submit">Registrar animal</button></form>'+
   '<form class="device-form agro-herd-event-form" data-herd-id="'+id+'"><div class="form-grid"><label>Tipo de registro<select name="eventFamily"><option value="health">Sanidad / mortalidad</option><option value="feed">Alimentación</option><option value="weight">Pesaje</option><option value="reproduction">Reproducción</option><option value="movement">Movimiento</option></select></label><label>Evento / alimento<select name="eventType"><optgroup label="Sanidad"><option value="vaccination">Vacunación</option><option value="deworming">Desparasitación</option><option value="veterinary_visit">Visita veterinaria</option><option value="diagnosis">Diagnóstico</option><option value="treatment">Tratamiento</option><option value="morbidity">Morbilidad</option><option value="mortality">Mortalidad</option><option value="quarantine">Cuarentena</option><option value="release">Liberación</option><option value="outbreak">Brote</option><option value="testing">Pruebas</option></optgroup><optgroup label="Alimentación"><option value="Forraje">Forraje</option><option value="Concentrado">Concentrado</option><option value="Alfalfa">Alfalfa</option><option value="Sales minerales">Sales minerales</option></optgroup><optgroup label="Reproducción"><option value="service">Servicio</option><option value="artificial_insemination">Inseminación artificial</option><option value="pregnancy_check">Gestación</option><option value="birth">Nacimiento</option><option value="abortion">Aborto</option><option value="weaning">Destete</option><option value="dry_off">Secado</option></optgroup><optgroup label="Movimientos"><option value="transfer">Transferencia</option><option value="sale">Venta</option><option value="slaughter">Sacrificio</option><option value="dispatch">Despacho</option><option value="return">Retorno</option><option value="quarantine_move">Movimiento a cuarentena</option><option value="pasture_change">Cambio de potrero</option></optgroup><option value="other">Otro</option></select></label></div><div class="form-grid"><label>Cabezas / muestra<input name="count" type="number" min="1" max="'+count+'" value="1" step="1" required></label><label>Cantidad / peso promedio<input name="quantity" inputmode="decimal" placeholder="kg / peso promedio"></label></div><div class="form-grid"><label>Unidad<select name="quantityUnit"><option value="kg">kg</option><option value="ton">ton</option><option value="l">l</option><option value="g">g</option><option value="unit">unidad</option><option value="bale">paca</option><option value="sack">saco</option></select></label><label>Costo total MXN<input name="costMxn" type="number" min="0" step="0.01"></label></div><div class="form-grid"><label>Severidad<input name="severity" maxlength="20" placeholder="low / medium / high"></label><label>Hato destino<select name="destinationHerdBatchId"><option value="">No aplica</option>'+herdOptions.replace('value="'+id+'"','value="" disabled')+'</select></label></div><label>Diagnóstico / método / notas<input name="notes" maxlength="1200"></label><label>Referencia SINIIGA / REEMO<input name="siniigaReference" maxlength="120"></label><button class="button secondary" type="submit">Guardar evento pecuario</button><p class="muted">Captura de evidencia; no equivale a validación del sistema oficial.</p></form><button class="text-link" data-herd-animals="'+id+'" type="button">Ver animales identificados →</button><div id="herd-animals-'+id+'" class="match-results"></div><button class="text-link" data-herd-events="'+id+'" type="button">Ver historial del hato →</button><div id="herd-events-'+id+'" class="match-results"></div></article>';
 }).join("");
 const herdForm=canProduce?'<section class="panel"><header><div><span class="eyebrow">PECUARIA · ALTA DE HATO</span><h2>Registrar hato</h2></div></header><form id="agro-herd-form" class="device-form"><div class="form-grid"><label>Unidad productiva<select name="productionUnitId" required>'+unitOptions+'</select></label><label>Código de hato<input name="batchCode" maxlength="100" required placeholder="BOV-ENGORDA-001"></label></div><div class="form-grid"><label>Especie<input name="speciesName" maxlength="120" required placeholder="Bovino"></label><label>Raza / línea<input name="breedOrLine" maxlength="120"></label></div><div class="form-grid"><label>Finalidad<select name="productionPurpose"><option value="meat">Carne</option><option value="dairy">Leche</option><option value="breeding">Reproducción</option><option value="eggs">Huevo</option><option value="wool">Lana</option><option value="honey">Miel</option><option value="mixed">Mixta</option><option value="other">Otra</option></select></label><label>Cabezas iniciales<input name="animalCount" type="number" min="1" step="1" required></label></div><div class="form-grid"><label>Peso promedio kg<input name="averageLiveWeightKg" type="number" min="0.001" step="0.001"></label><label>Fecha de alta<input name="startedOn" type="date"></label></div><button class="button primary" type="submit" '+(!units.length?'disabled':'')+'>Crear hato →</button></form></section>' : "";
const unitForm=canProduce?'<section class="panel"><header><div><span class="eyebrow">01 / ORIGEN PRODUCTIVO</span><h2>Registrar unidad productiva</h2></div></header><form id="agro-unit-form" class="device-form"><div class="form-grid"><label>Código<input name="code" maxlength="64" placeholder="FINCA-001" required></label><label>Nombre<input name="name" maxlength="180" placeholder="Unidad productiva" required></label></div><label>Tipo<select name="unitType"><option value="farm">Finca agrícola</option><option value="ranch">Rancho pecuario</option><option value="greenhouse">Invernadero</option><option value="orchard">Huerta</option><option value="apiary">Apiario</option><option value="dairy">Establo lechero</option><option value="poultry_house">Granja avícola</option><option value="feedlot">Engorda</option><option value="aquaculture_farm">Acuacultura</option><option value="cooperative_center">Centro de acopio</option><option value="packing_house">Empacadora</option><option value="cold_storage">Cámara fría</option><option value="warehouse">Almacén</option></select></label><div class="form-grid"><label>Estado<input value="Querétaro" disabled></label><label>Municipio<input name="municipalityName" value="Querétaro" maxlength="120"></label></div><input type="hidden" name="stateCode" value="MX-QRO"><input type="hidden" name="stateName" value="Querétaro"><input type="hidden" name="municipalityCode" value="22-014"><button class="button primary" type="submit">Guardar unidad →</button></form></section>' : "";
 const lotForm=canProduce?'<section class="panel"><header><div><span class="eyebrow">02 / PRODUCCIÓN</span><h2>Registrar lote</h2></div></header><form id="agro-lot-form" class="device-form"><label>Unidad productiva<select name="productionUnitId" required>'+(unitOptions||'<option value="">Primero registra una unidad</option>')+'</select></label><div class="form-grid"><label>Código de lote<input name="lotCode" maxlength="100" placeholder="COSECHA-2026-01" required></label><label>Categoría<select name="productCategory"><option value="crop">Cultivo</option><option value="livestock">Ganado / carne</option><option value="dairy">Leche</option><option value="eggs">Huevo</option><option value="honey">Miel</option><option value="aquaculture">Acuacultura</option><option value="processed">Procesado</option><option value="feed">Alimento animal</option></select></label></div><label>Producto<input name="productName" maxlength="180" placeholder="Tomate saladette" required></label><div class="form-grid"><label>Código de producto<input name="productCode" maxlength="80" placeholder="TOM-SAL"></label><label>Especie / variedad<input name="speciesName" maxlength="120" placeholder="Variedad o especie"></label></div><div class="form-grid"><label>Cantidad producida<input name="quantityProduced" inputmode="decimal" placeholder="2500" required></label><label>Unidad<select name="quantityUnit"><option value="kg">Kilogramos</option><option value="ton">Toneladas</option><option value="l">Litros</option><option value="unit">Piezas</option><option value="cabezas">Cabezas</option><option value="docena">Docenas</option></select></label></div><div class="form-grid"><label>Cosecha / producción<input name="harvestOn" type="date"></label><label>Consumo preferente<input name="bestBefore" type="date"></label></div><button class="button primary" type="submit" '+(!units.length?"disabled":"")+'>Crear lote trazable →</button></form></section>' : "";
 const offerForm=canProduce?'<section class="panel"><header><div><span class="eyebrow">03 / COMERCIALIZACIÓN</span><h2>Publicar oferta</h2></div></header><form id="agro-offer-form" class="device-form"><label>Lote disponible<select name="productionLotId" required>'+(lotOptions||'<option value="">Primero registra un lote</option>')+'</select></label><div class="form-grid"><label>Cantidad ofertada<input name="quantity" inputmode="decimal" placeholder="500" required></label><label>Compra mínima<input name="minimumQuantity" inputmode="decimal" value="10" required></label></div><div class="form-grid"><label>Precio por unidad (MXN)<input name="priceMxn" type="number" min="0" step="0.01" placeholder="25.00" required></label><label>Entrega desde<input name="deliveryFrom" type="date"></label></div><input type="hidden" name="currency" value="MXN"><button class="button primary" type="submit" '+(!lots.length?"disabled":"")+'>Crear oferta B2B →</button><p class="muted">La oferta queda vinculada al lote; el volumen ofertado no puede duplicarse.</p></form></section>' : "";
 const demandForm=canBuy?'<section class="panel"><header><div><span class="eyebrow">01 / ABASTECIMIENTO</span><h2>Publicar necesidad de compra</h2></div></header><form id="agro-demand-form" class="device-form"><div class="form-grid"><label>Producto<input name="productName" maxlength="180" placeholder="Tomate saladette" required></label><label>Categoría<select name="productCategory"><option value="crop">Cultivo</option><option value="livestock">Ganado / carne</option><option value="dairy">Leche</option><option value="eggs">Huevo</option><option value="honey">Miel</option><option value="aquaculture">Acuacultura</option><option value="processed">Procesado</option><option value="inputs">Insumos</option><option value="feed">Alimento animal</option></select></label></div><div class="form-grid"><label>Cantidad requerida<input name="quantity" inputmode="decimal" placeholder="1000" required></label><label>Unidad<select name="quantityUnit"><option value="kg">Kilogramos</option><option value="ton">Toneladas</option><option value="l">Litros</option><option value="unit">Piezas</option><option value="cabezas">Cabezas</option></select></label></div><div class="form-grid"><label>Precio objetivo por unidad (MXN)<input name="targetPriceMxn" type="number" min="0" step="0.01" placeholder="20.00"></label><label>Municipio destino<input name="destinationMunicipalityName" value="Querétaro" maxlength="120"></label></div><input type="hidden" name="destinationStateCode" value="MX-QRO"><input type="hidden" name="destinationMunicipalityCode" value="22-014"><input type="hidden" name="currency" value="MXN"><input type="hidden" name="visibility" value="public"><button class="button primary" type="submit">Publicar demanda →</button></form></section>' : "";
 return heading("RED DE ABASTECIMIENTO","Mercado agroalimentario","Conecta producción disponible con necesidades reales de compradores. Cada oferta parte de un lote y cada pedido reserva existencias.")+
  '<section class="stats">'+stat("Unidades productivas",units.length,"Productores y centros de acopio","◈")+stat("Lotes disponibles",lots.filter(x=>Number(x.quantityAvailable)>0).length,"Volumen trazable","◎")+stat("Ofertas activas",offers.length,"Productos publicados","↗")+stat("Demandas abiertas",demands.length,"Necesidades de compra","◆")+'</section>'+
  '<section class="columns">'+unitForm+lotForm+demandForm+'</section>'+
  '<section class="panel"><header><div><span class="eyebrow">MERMA, CALIDAD Y TRAZABILIDAD</span><h2>Control operativo por lote</h2><p class="muted">Pérdidas con causa raíz, acción correctiva e inspecciones vinculadas a la trazabilidad.</p></div><b>'+lots.length+'</b></header><div class="panel-list">'+(lotCards||'<p class="empty">Registra un lote para activar sus controles.</p>')+'</div></section>'+
  herdForm+'<section class="panel"><header><div><span class="eyebrow">PECUARIA · OPERACIÓN DIARIA</span><h2>Hatos y registros operativos</h2><p class="muted">Sanidad, alimentación, peso, reproducción y movimientos.</p></div><b>'+herds.length+'</b></header><div class="panel-list">'+(herdCards||'<p class="empty">Registra un hato para activar los controles.</p>')+'</div></section>'+
  '<section class="columns">'+offerForm+'<div class="panel"><header><div><span class="eyebrow">MERCADO ABIERTO</span><h2>Oferta disponible</h2><p class="muted">Precio, unidad, origen y calidad.</p></div><button class="button secondary" data-action="refresh" type="button">↻ Actualizar</button></header><div class="panel-list">'+(offerCards||'<p class="empty">Todavía no hay ofertas publicadas.</p>')+'</div></div></section>'+
  '<section class="panel"><header><div><span class="eyebrow">TABLERO DE DEMANDA</span><h2>Necesidades de compradores</h2><p class="muted">Busca coincidencias por producto, unidad, precio, zona y entrega.</p></div><b>'+demands.length+'</b></header><div class="panel-list">'+(demandCards||'<p class="empty">No hay demandas visibles.</p>')+'</div></section>';
}
async function loadAgroNetworkTab(page){
 const canProduce=state.enabledModules.includes("agro_production"),canBuy=state.enabledModules.includes("agro_marketplace");
 const [u,l,o,d,h]=await Promise.all([
  canProduce?api("/api/agro/network/production-units"):Promise.resolve({productionUnits:[]}),
  canProduce?api("/api/agro/network/lots"):Promise.resolve({lots:[]}),
  canBuy?api("/api/agro/network/offers?state=MX-QRO"):Promise.resolve({offers:[]}),
  canBuy?api("/api/agro/network/demand"):Promise.resolve({demands:[]}),
  canProduce?api("/api/agro/network/herds"):Promise.resolve({herds:[]})
 ]);
  state.agroLots=l.lots||[];
  state.agroHerds=h.herds||[];
 page.innerHTML=renderAgroNetwork({units:u.productionUnits||[],lots:l.lots||[],offers:o.offers||[],demands:d.demands||[],herds:h.herds||[],canProduce,canBuy});
 $("#updated-at").textContent="Red Agro · "+new Date().toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"});
}

async function loadTab(){
 const page=$("#page");if(!page)return;page.innerHTML='<div class="loading"><span class="spinner"></span> Actualizando datos…</div>';
 try{
  if(!state.businessProfile&&state.tab!=="organization"){
   page.innerHTML=heading("CONFIGURACIÓN PENDIENTE","Tu espacio necesita un perfil","El propietario de la organización debe seleccionar el giro y la estructura operativa.")+'<section class="panel"><p class="muted">Hasta que exista un modelo de negocio configurado, NODALTRA mantendrá bloqueadas las funciones operativas.</p>'+(state.scope?.permissions?.includes("platform.organization.manage")?'<button class="button primary" data-tab="organization">Configurar organización →</button>':'<p class="empty">Solicita al propietario que complete la configuración de Organización.</p>')+'</section>';
   return;
  }
  if(state.tab==="overview"&&!state.enabledModules.includes("kitchen_kds")){
   page.innerHTML=renderProfileDashboard();
   $("#updated-at").textContent="Perfil sincronizado · revisión R"+Number(state.businessProfile?.revision||1);
   return;
  }
  if(state.tab==="kitchen"&&!state.enabledModules.includes("kitchen_kds")){
   page.innerHTML=heading("MÓDULO NO DISPONIBLE","Cocina y KDS","Este perfil de negocio no tiene habilitada la operación de cocina.")+'<section class="panel"><p class="muted">Cambia el modelo de negocio desde Organización o selecciona un perfil que incluya cocina.</p></section>';
   return;
  }
  if(state.tab==="overview"||state.tab==="kitchen"){
   const data=await api("/api/kitchen/overview"),tickets=data.tickets||[],incoming=data.incomingOrders||[];
   $("#updated-at").textContent="Actualizado "+date(new Date().toISOString());
   if(state.tab==="overview"){
    page.innerHTML=renderOperationsDashboard(data);
   }else{
    page.innerHTML=heading("PRODUCCIÓN","Cocina","Acepta órdenes y avanza los tickets con trazabilidad.",'<button class="button secondary" data-action="refresh">↻ Actualizar</button>')+'<section class="columns kitchen"><div><header class="section-head"><div><span class="eyebrow">01 / RECEPCIÓN</span><h2>Por aceptar</h2></div><b>'+incoming.length+'</b></header><div class="panel-list">'+(incoming.map(x=>orderCard(x,true)).join("")||'<p class="empty">Bandeja vacía.</p>')+'</div></div><div><header class="section-head"><div><span class="eyebrow">02 / PRODUCCIÓN</span><h2>Tickets</h2></div><b>'+tickets.length+'</b></header><div class="panel-list">'+(tickets.map(ticketCard).join("")||'<p class="empty">No hay tickets.</p>')+'</div></div></section>';
   }
  }else if(state.tab==="orders"){
   const data=await Promise.all([api("/api/orders/recent"),api("/api/catalog/items")]),orders=data[0].orders||[],items=data[1].items||[];
   page.innerHTML=heading("VENTA Y RECEPCIÓN","Pedidos","El servidor calcula importes con el catálogo activo.")+'<section class="columns"><div class="panel"><header><div><span class="eyebrow">NUEVA ORDEN</span><h2>Agregar productos</h2></div><span class="pill">Precio de servidor</span></header><div class="product-picks">'+(items.map(i=>'<label><span><strong>'+esc(i.name)+'</strong><small>'+money(i.priceMinor,i.currency)+'</small></span><input data-qty="'+esc(i.productId)+'" type="number" min="0" max="99" value="0"></label>').join("")||'<p class="empty">No hay productos sincronizados.</p>')+'</div><footer><button class="button primary" data-action="submit-order" '+(!items.length?"disabled":"")+'>Crear orden →</button></footer></div><div class="panel"><header><div><span class="eyebrow">HISTORIAL</span><h2>Órdenes recientes</h2></div><b>'+orders.length+'</b></header><div class="panel-list">'+(orders.slice(0,35).map(x=>orderCard(x,false)).join("")||'<p class="empty">Aún no hay órdenes.</p>')+'</div></div></section>';
  }else if(state.tab==="inventory"){
   const [inventory,catalog]=await Promise.all([api("/api/inventory/overview"),api("/api/catalog/items")]);
   const items=inventory.items||[],movements=inventory.recentMovements||[],products=catalog.items||[];
   const ingredientOptions=items.map(i=>'<option value="'+esc(i.ingredientId)+'">'+esc(i.name)+' · '+esc(i.baseUnit)+'</option>').join("");
   const productOptions=products.map(i=>'<option value="'+esc(i.productId)+'">'+esc(i.name)+'</option>').join("");
   const rows=items.map(i=>'<tr><td><strong>'+esc(i.name)+'</strong><small>'+esc(i.sku)+'</small></td><td>'+esc(i.quantity)+' '+esc(i.baseUnit)+(i.lowStock?' <span class="status cancelled">Reponer</span>':'')+'</td><td>'+money(i.averageUnitCostMinor||0)+'</td><td>'+date(i.updatedAt)+'</td></tr>').join("");
   const movementRows=movements.map(m=>'<tr><td>'+esc(({receipt:"Recepción",adjustment:"Ajuste",waste:"Merma",order_consumption:"Consumo por orden",reversal:"Reversión"}[m.movementType]||m.movementType))+'</td><td>'+esc(m.ingredientName||m.ingredientId)+'</td><td class="'+(String(m.quantityDelta).startsWith("-")?"danger-text":"")+'">'+esc(m.quantityDelta)+'</td><td>'+date(m.occurredAt)+'</td></tr>').join("");
   page.innerHTML=heading("CONTROL DE EXISTENCIAS","Inventario","Existencias, recetas y consumo automático al aceptar pedidos.",'<button class="button secondary" data-action="refresh">↻ Actualizar</button>')+
    '<section class="stats">'+stat("Ingredientes",items.length,"Insumos registrados","◈")+stat("Por reponer",items.filter(i=>i.lowStock).length,"Debajo del punto mínimo","!")+stat("Movimientos",movements.length,"Últimos registros","↕")+'</section>'+
    '<section class="columns"><div class="panel"><header><div><span class="eyebrow">01 / INSUMOS</span><h2>Registrar ingrediente</h2></div></header><form id="inventory-item-form" class="device-form"><label>SKU<input name="sku" maxlength="80" placeholder="CAFE-ARABICA" required></label><label>Nombre<input name="name" maxlength="160" placeholder="Café en grano" required></label><label>Unidad base<select name="baseUnit"><option value="g">Gramos (g)</option><option value="ml">Mililitros (ml)</option><option value="unit">Piezas (unit)</option></select></label><label>Punto de reposición<input name="reorderPoint" inputmode="decimal" value="0" placeholder="Cantidad mínima"></label><button class="button primary" type="submit">Crear ingrediente</button></form></div>'+
    '<div class="panel"><header><div><span class="eyebrow">02 / ENTRADAS Y AJUSTES</span><h2>Registrar movimiento</h2></div></header><form id="inventory-movement-form" class="device-form"><label>Ingrediente<select name="ingredientId" required>'+(ingredientOptions||'<option value="">Primero crea un ingrediente</option>')+'</select></label><div class="form-grid"><label>Tipo<select name="movementType"><option value="receipt">Recepción</option><option value="adjustment">Ajuste</option><option value="waste">Merma</option></select></label><label>Dirección<select name="direction"><option value="in">Entrada</option><option value="out">Salida</option></select></label></div><div class="form-grid"><label>Cantidad<input name="quantity" inputmode="decimal" placeholder="1000" required></label><label>Costo unitario (centavos MXN)<input name="unitCostMinor" inputmode="decimal" value="0"></label></div><label>Nota<input name="note" maxlength="500" placeholder="Compra, conteo físico…"></label><input type="hidden" name="idempotencyKey" value="'+crypto.randomUUID()+'"><button class="button primary" type="submit" '+(!items.length?"disabled":"")+' >Guardar movimiento</button></form></div></section>'+
    '<section class="panel"><header><div><span class="eyebrow">03 / RECETAS</span><h2>Consumo por producto</h2></div></header><form id="inventory-recipe-form" class="device-form"><label>Producto del catálogo<select name="productId" required>'+(productOptions||'<option value="">No hay productos en catálogo</option>')+'</select></label><div id="recipe-lines"><div class="form-grid" data-recipe-line><label>Ingrediente<select data-recipe-ingredient required>'+(ingredientOptions||'<option value="">No hay ingredientes</option>')+'</select></label><label>Cantidad por producto<input data-recipe-quantity inputmode="decimal" placeholder="18" required></label></div></div><div class="device-actions"><button class="button secondary" type="button" data-action="add-recipe-line" '+(!items.length?"disabled":"")+' >＋ Agregar ingrediente</button><button class="button primary" type="submit" '+(!items.length||!products.length?"disabled":"")+' >Guardar receta</button></div><p class="muted">Al aceptar una orden, el sistema descuenta estas cantidades de forma atómica. Usa siempre la unidad base del ingrediente.</p></form></section>'+
    '<section class="columns"><div class="panel"><header><div><span class="eyebrow">SALDOS ACTUALES</span><h2>Existencias</h2></div><b>'+items.length+'</b></header><div class="table-wrap"><table><thead><tr><th>Ingrediente</th><th>Saldo</th><th>Costo unitario</th><th>Actualizado</th></tr></thead><tbody>'+(rows||'<tr><td colspan="4" class="empty">Todavía no hay ingredientes.</td></tr>')+'</tbody></table></div></div><div class="panel"><header><div><span class="eyebrow">TRAZABILIDAD</span><h2>Movimientos recientes</h2></div><b>'+movements.length+'</b></header><div class="table-wrap"><table><thead><tr><th>Tipo</th><th>Ingrediente</th><th>Cantidad</th><th>Fecha</th></tr></thead><tbody>'+(movementRows||'<tr><td colspan="4" class="empty">Sin movimientos.</td></tr>')+'</tbody></table></div></div></section>';
  }else if(state.tab==="agro"){
    const query=new URLSearchParams({state:"MX-QRO"});
    if(state.municipalityCode)query.set("municipality",state.municipalityCode);
    const data=await api("/api/agro/livestock?"+query.toString());
    const production=data.production||[],indicators=data.priceIndicators||[];
    const municipalities=data.municipalities||[],marketQuotes=data.marketReferenceQuotes||[];
    const stateValue=data.summary?.stateLivestockProductionValueMxn;
    const nationalValue=data.summary?.nationalLivestockProductionValueMxn;
    const municipalityOptions='<option value="">Todos los municipios · Querétaro</option>'+municipalities.map(item=>'<option value="'+esc(item.municipality_code)+'" '+(item.municipality_code===state.municipalityCode?"selected":"")+'>'+esc(item.municipality_label)+' · '+esc(item.municipality_code)+'</option>').join("");
    const municipalRows=production.filter(row=>row.geography_code==="MX-QRO"&&row.municipality_code===state.municipalityCode);
    const municipalTableRows=municipalRows.map(row=>'<tr><td><strong>'+esc(row.product_name)+'</strong><small>'+esc(row.species_name)+' · '+esc(row.production_stage)+'</small></td><td>'+new Intl.NumberFormat("es-MX",{maximumFractionDigits:2}).format(Number(row.volume||0))+' '+esc(row.volume_unit||"")+'</td><td>'+(row.average_price_mxn===null||row.average_price_mxn===undefined?"—":new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:2}).format(Number(row.average_price_mxn)))+' '+esc(row.price_unit||"")+'</td><td>'+wholeMoney(row.production_value_mxn)+'</td></tr>').join("");
    const municipalityPanel='<section class="panel"><header><div><span class="eyebrow">DESGLOSE TERRITORIAL · SIAP</span><h2>Producción por municipio</h2><p class="muted">Cierre anual municipal 2006–2025 · unidades originales.</p></div><span class="pill">'+municipalities.length+' municipios</span></header><label for="agro-municipality">Municipio de Querétaro</label><select id="agro-municipality" class="scope-select">'+municipalityOptions+'</select><div class="table-wrap"><table><thead><tr><th>Especie / producto</th><th>Producción</th><th>Precio medio rural</th><th>Valor</th></tr></thead><tbody>'+(state.municipalityCode?(municipalTableRows||'<tr><td colspan="4" class="empty">No hay observaciones para el municipio seleccionado.</td></tr>'):'<tr><td colspan="4" class="empty">'+(municipalities.length?'Selecciona un municipio para consultar su cierre anual.':'La serie municipal aún no se ha importado. La carga SIAP está automatizada y se registra por checksum.')+'</td></tr>')+'</tbody></table></div></section>';
    const quoteRows=marketQuotes.map(row=>'<tr><td><strong>'+esc(row.product_name)+'</strong><small>'+esc(row.market_name)+' · '+esc(row.origin||"Origen no especificado")+'</small></td><td>'+periodDate(row.observed_on)+'</td><td>'+esc(row.presentation)+' · '+esc(row.presentation_quantity)+' '+esc(row.presentation_unit)+'</td><td>'+new Intl.NumberFormat("es-MX",{style:"currency",currency:row.currency_code||"MXN",maximumFractionDigits:2}).format(Number(row.price_min))+' – '+new Intl.NumberFormat("es-MX",{style:"currency",currency:row.currency_code||"MXN",maximumFractionDigits:2}).format(Number(row.price_max))+'</td></tr>').join("");
    const marketQuotesPanel='<section class="panel"><header><div><span class="eyebrow">REFERENCIAS DE MERCADO · SNIIM</span><h2>Precios observados en mercados</h2><p class="muted">Cada cotización conserva mercado, fecha, origen y presentación.</p></div><span class="pill">'+marketQuotes.length+' observaciones</span></header><div class="table-wrap"><table><thead><tr><th>Producto / mercado</th><th>Fecha</th><th>Presentación</th><th>Rango publicado</th></tr></thead><tbody>'+(quoteRows||'<tr><td colspan="4" class="empty">No hay cotizaciones pecuarias SNIIM importadas para Querétaro. No se muestran precios estimados.</td></tr>')+'</tbody></table></div><p class="muted">SNIIM refleja precios de oferta al público; no equivale al precio medio rural SIAP ni acredita una transacción. <a href="https://www.economia-sniim.gob.mx/Nuevo/" target="_blank" rel="noopener noreferrer">Consultar SNIIM oficial ↗</a></p></section>';
    const lastRun=data.ingestion?.latestRun||null;
    const ingestionLabel=lastRun?.status==="succeeded"?"Última importación "+periodDate(lastRun.completed_at):lastRun?.status==="failed"?"Última importación fallida · "+esc(lastRun.error_summary||"sin detalle"):"Sin importación municipal registrada";
    const stateShare=Number(nationalValue)>0&&Number(stateValue)>0?(Number(stateValue)/Number(nationalValue))*100:null;
    const labels={
     beef_carcass:"Carne bovina en canal",poultry_carcass:"Carne de ave en canal",
     pork_carcass:"Carne porcina en canal",bovine_milk:"Leche bovina",
     table_eggs:"Huevo de gallina",lamb_carcass:"Carne ovina en canal",
     honey:"Miel de abeja",goat_carcass:"Carne caprina en canal",
     turkey_carcass:"Carne de pavo en canal",caprine_milk:"Leche caprina"
    };
    const nationalVolumes=production.filter(row=>row.geography_code==="MX"&&row.source_code==="SIAP_IVF");
    const closureRows=production.filter(row=>row.geography_code==="MX"&&row.source_code==="SIAP_PECUARIO_CLOSURE_2025");
    const annualRows=closureRows.map(row=>{
     const stageLabels={live_weight:"En pie",carcass:"Carne en canal",milk:"Leche",eggs:"Huevo",honey:"Miel",wax:"Cera",wool:"Lana"};
     return '<tr><td><strong>'+esc(row.product_name)+'</strong><small>'+esc(row.species_name)+' · '+esc(stageLabels[row.production_stage]||row.production_stage)+'</small></td><td>'+new Intl.NumberFormat("es-MX",{maximumFractionDigits:1}).format(Number(row.volume||0))+' '+esc(row.volume_unit||"")+'</td><td>'+ (row.average_price_mxn===null?"—":new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:2}).format(Number(row.average_price_mxn)))+' '+esc(row.price_unit||"")+'</td><td>'+wholeMoney(row.production_value_mxn)+'</td></tr>';
    }).join("");
    const volumeRows=nationalVolumes.map(row=>'<tr><td><strong>'+esc(labels[row.product_code]||row.product_name)+'</strong><small>'+esc(row.species_name)+' · '+periodDate(row.period_end)+'</small></td><td>'+new Intl.NumberFormat("es-MX",{maximumFractionDigits:1}).format(Number(row.volume||0))+' '+esc(row.volume_unit||"")+'</td><td class="'+(Number(row.annual_change_pct)<0?"danger-text":"")+'">'+(row.annual_change_pct===null?"—":((Number(row.annual_change_pct)>0?"+":"")+Number(row.annual_change_pct).toFixed(2)+"%"))+'</td></tr>').join("");
    const priceNames={
     "inpc.pecuarios":"Pecuarios · INPC general","inpc.egg":"Huevo · consumidor","inpc.chicken":"Pollo · consumidor",
     "inpc.pork":"Carne de cerdo · consumidor","inpc.beef":"Carne de res · consumidor","inpc.milk":"Leche · consumidor",
     "inpp.primary_activities":"Actividades primarias · INPP","inpp.poultry":"Aves · productor",
     "inpp.eggs":"Huevo · productor","inpp.poultry_carcass":"Carne de ave en canal · productor",
     "inpp.pork_carcass":"Carne de porcino en canal · productor","inpp.live_hogs":"Ganado porcino · productor"
    };
    const relevantPrices=indicators.filter(row=>priceNames[row.indicator_code]).sort((a,b)=>String(b.period_end).localeCompare(String(a.period_end)));
    const priceRows=relevantPrices.map(row=>{
     const value=Number(row.value),basis=row.variation_basis==="monthly_pct"?"mensual":row.variation_basis==="annual_pct"?"anual":"nivel";
     const producer=String(row.indicator_code).startsWith("inpp.");
     return '<tr><td><strong>'+esc(priceNames[row.indicator_code])+'</strong><small>'+esc(row.source_code)+' · '+periodDate(row.period_end)+'</small></td><td class="'+(value<0?"danger-text":"")+'">'+(value>0?"+":"")+value.toFixed(2)+' '+esc(row.unit)+'</td><td><span class="status '+(producer?"received":"ready")+'">'+(producer?"Productor":"Consumidor")+'</span></td><td>'+basis+'</td></tr>';
    }).join("");
    const qroBeef=indicators.find(row=>row.indicator_code==="siap.qro.beef.absolute_change");
    const qroBeefBase=indicators.find(row=>row.indicator_code==="siap.qro.beef.previous_year_volume");
    const qroBeefGrowth=indicators.find(row=>row.indicator_code==="siap.qro.beef.growth");
    const qroPoultry=indicators.find(row=>row.indicator_code==="siap.qro.poultry_value_share");
    const qroBeefIndexShare=indicators.find(row=>row.indicator_code==="siap.qro.bovine_carcass_contribution");
    const qroBeefIndexPoints=indicators.find(row=>row.indicator_code==="siap.qro.bovine_carcass_contribution"&&row.variation_basis==="index_points");
    const livestockIndex=indicators.find(row=>row.indicator_code==="siap.ivf.livestock.seasonally_adjusted"&&row.variation_basis==="level");
    const livestockIndexYoY=indicators.find(row=>row.indicator_code==="siap.ivf.livestock.seasonally_adjusted"&&row.variation_basis==="annual_pct");
    const livestockContribution=indicators.find(row=>row.indicator_code==="siap.ivf.livestock.annual_contribution");
    const livestockStructure=indicators.find(row=>row.indicator_code==="siap.ivf.livestock.share");
    const q1Milk=indicators.find(row=>row.indicator_code==="siap.q1.bovine_milk");
    const q1MilkChange=indicators.find(row=>row.indicator_code==="siap.q1.bovine_milk.annual_change");
    const q1Eggs=indicators.find(row=>row.indicator_code==="siap.q1.eggs");
    const q1EggsChange=indicators.find(row=>row.indicator_code==="siap.q1.eggs.annual_change");
    const q1PoultryVolume=indicators.find(row=>row.indicator_code==="siap.q1.poultry_top7_volume");
    const q1PoultryShare=indicators.find(row=>row.indicator_code==="siap.q1.poultry_top7_share");
    const q1Summary='<section class="stats">'+
     stat("Leche bovina · Q1 2026",new Intl.NumberFormat("es-MX",{maximumFractionDigits:1}).format(Number(q1Milk?.value||0))+" M l","+"+Number(q1MilkChange?.value||0).toFixed(1)+"% anual","◌")+
     stat("Huevo · Q1 2026",new Intl.NumberFormat("es-MX").format(Number(q1Eggs?.value||0))+" t","+"+Number(q1EggsChange?.value||0).toFixed(1)+"% anual","◎")+
     stat("Carne de ave · Top 7 estados",new Intl.NumberFormat("es-MX").format(Number(q1PoultryVolume?.value||0))+" t",Number(q1PoultryShare?.value||0).toFixed(0)+"% del total nacional","↗")+
     '</section>';
    const qroSignals='<section class="columns"><article class="panel"><header><div><span class="eyebrow">QUERÉTARO · BOVINO</span><h2>Expansión de carne de res</h2></div><span class="pill">Febrero 2026</span></header><strong class="big-number">+'+new Intl.NumberFormat("es-MX").format(Number(qroBeef?.value||0))+' t</strong><p class="muted">Producción adicional frente a febrero de 2025. Base: '+new Intl.NumberFormat("es-MX").format(Number(qroBeefBase?.value||0))+' t · Variación publicada: '+Number(qroBeefGrowth?.value||0)+'% anual.</p><small class="muted">Dato SIAP reportado; no se reconstruye ni presenta un volumen total no publicado por separado.</small></article><article class="panel"><header><div><span class="eyebrow">QUERÉTARO · AVES</span><h2>Participación nacional</h2></div><span class="pill">Diciembre 2025</span></header><strong class="big-number">'+Number(qroPoultry?.value||0).toFixed(1)+'%</strong><p class="muted">Participación en el valor nacional mensual de carne de ave en canal. No equivale a participación del volumen anual.</p></article><article class="panel"><header><div><span class="eyebrow">QUERÉTARO · BOVINO</span><h2>Contribución al crecimiento</h2></div><span class="pill">IVF · diciembre 2025</span></header><strong class="big-number">'+Number(qroBeefIndexShare?.value||0).toFixed(1)+'%</strong><p class="muted">'+Number(qroBeefIndexPoints?.value||0).toFixed(1)+' puntos del índice de incidencia de carne bovina en canal se atribuyeron a Querétaro. No es participación de volumen ni valor comercial.</p></article></section>';
    page.innerHTML=heading("INTELIGENCIA DE MERCADO","Agro / producción pecuaria","Producción, valor económico y presión de precios · SIAP / INEGI.",'<button class="button secondary" data-action="refresh">↻ Actualizar</button>')+
     municipalityPanel+
     '<section class="stats">'+stat("Valor pecuario Querétaro",wholeMoney(stateValue),"SIACON 2025 · MXN nominales","◈")+stat("Valor pecuario nacional",wholeMoney(nationalValue),"SIACON 2025 · MXN nominales","◎")+stat("Participación de Querétaro",stateShare===null?"—":stateShare.toFixed(2)+"%","Del valor pecuario nacional","↗")+'</section>'+
     qroSignals+
     q1Summary+
     '<section class="stats">'+stat("IVF pecuario",Number(livestockIndex?.value||0).toFixed(1)+" puntos","+"+Number(livestockIndexYoY?.value||0).toFixed(1)+"% anual · desestacionalizado","◈")+stat("Contribución pecuaria",Number(livestockContribution?.value||0).toFixed(1)+" puntos","Al cambio anual del IVF agropecuario","↗")+stat("Estructura del IVF",Number(livestockStructure?.value||0).toFixed(1)+"%","Participación pecuaria · diciembre 2025","◎")+'</section>'
     '<section class="panel"><header><div><span class="eyebrow">CIERRE ANUAL · NACIONAL</span><h2>Producción, precio medio rural y valor</h2><p class="muted">Cierre SIAP 2025. Se conserva separada cada etapa y producto; la carne en canal no debe sumarse al ganado en pie.</p></div><span class="pill">SIAP · 2025</span></header><div class="table-wrap"><table><thead><tr><th>Especie / producto</th><th>Volumen anual</th><th>Precio medio</th><th>Valor de producción</th></tr></thead><tbody>'+(annualRows||'<tr><td colspan="4" class="empty">No hay datos del cierre anual.</td></tr>')+'</tbody></table></div><p class="muted">Los valores en MXN están convertidos desde miles de pesos. La cifra total SIACON no incluye el valor del ganado vivo; evita sumar ganado en pie y carne en canal para no duplicar animales entre etapas.</p></section>'+
     '<section class="panel"><header><div><span class="eyebrow">VOLUMEN FÍSICO · NACIONAL</span><h2>Variación mensual por especie y producto</h2><p class="muted">Diciembre de 2025 frente al mismo mes de 2024 · los volúmenes mensuales no son cierres anuales.</p></div><span class="pill">SIAP · IVF</span></header><div class="table-wrap"><table><thead><tr><th>Producto</th><th>Volumen mensual</th><th>Variación anual</th></tr></thead><tbody>'+(volumeRows||'<tr><td colspan="3" class="empty">No hay observaciones de producción.</td></tr>')+'</tbody></table></div></section>'+
     '<section class="panel"><header><div><span class="eyebrow">PRECIOS · CADENA PECUARIA</span><h2>Consumidor vs productor</h2><p class="muted">Se mantienen separados INPC e INPP; las variaciones corresponden a periodos distintos.</p></div></header><div class="table-wrap"><table><thead><tr><th>Indicador</th><th>Variación / nivel</th><th>Etapa</th><th>Base</th></tr></thead><tbody>'+(priceRows||'<tr><td colspan="4" class="empty">No hay observaciones de precios.</td></tr>')+'</tbody></table></div></section>'+
     marketQuotesPanel+
     '<section class="panel"><header><div><span class="eyebrow">METODOLOGÍA</span><h2>Cómo interpretar estos datos</h2></div></header><div class="panel-list"><p class="muted">Carne en canal, peso vivo, leche, huevo, miel e inventario tienen unidades y periodos diferentes. El INPC mide precios al consumidor; el INPP mide precios al productor; ninguno equivale automáticamente al precio medio rural de un productor concreto.</p><p class="muted">Corte de producción más reciente: '+esc(data.asOf?.latestProductionPeriod||"—")+'. Corte de indicadores: '+esc(data.asOf?.latestPriceIndicatorPeriod||"—")+'. '+esc(ingestionLabel)+'.</p></div></section>';
    $("#updated-at").textContent="SIAP / INEGI · Corte "+(data.asOf?.latestProductionPeriod||"—");
}else if(state.tab==="agro-network"){
   if(!state.enabledModules.includes("agro_marketplace")){
    page.innerHTML=heading("MÓDULO NO DISPONIBLE","Red de mercado","El perfil no tiene habilitado el mercado agroalimentario.");return;
   }
   await loadAgroNetworkTab(page);
  }else if(state.tab==="team"){
   const [roleData,inviteData,memberData]=await Promise.all([api("/api/members/roles"),api("/api/members/invitations"),api("/api/members")]);
   const roles=roleData.roles||[],invitations=inviteData.invitations||[],members=memberData.members||[];
   const canManageTenant=state.scope?.permissions?.includes("platform.organization.manage");
   const scopeOptions='<option value="location">Solo esta sucursal</option>'+(canManageTenant?'<option value="tenant">Toda la organización</option>':"");
   const roleOptions=roles.map(r=>'<option value="'+esc(r.roleId)+'">'+esc(r.name)+' · '+esc(r.code)+'</option>').join("");
   const memberRows=members.map(m=>'<tr><td><strong>'+esc(m.display_name||m.email||m.user_id)+'</strong><small>'+esc(m.email||"")+' · '+esc((m.roles||[]).join(", "))+'</small></td><td><span class="status '+(m.status==="active"?"ready":"cancelled")+'">'+(m.status==="active"?"Activo":"Suspendido")+'</span></td><td>'+(canManageTenant&&m.status==="active"&&m.user_id!==state.user.userId?'<button class="text-link danger" data-suspend-member="'+esc(m.membership_id)+'">Suspender</button>':"")+'</td></tr>').join("");
   const now=Date.now();
   const inviteRows=invitations.map(i=>{
    const status=i.acceptedAt?"Aceptada":i.revokedAt?"Revocada":new Date(i.expiresAt).getTime()<=now?"Expirada":"Pendiente";
    const active=status==="Pendiente";
    const role=roles.find(r=>r.roleId===i.roleId);
    const canRevoke=active&&(canManageTenant||(i.scopeType==="location"&&i.scopeId===state.scope.locationId));
    return '<tr><td><strong>'+esc(i.email)+'</strong><small>'+esc(role?.name||i.roleId)+'</small></td><td>'+esc(i.scopeType==="tenant"?"Toda la organización":"Sucursal: "+i.scopeId)+'</td><td><span class="status '+(active?"received":status==="Aceptada"?"ready":"cancelled")+'">'+status+'</span></td><td>'+date(i.expiresAt)+'</td><td>'+(canRevoke?'<button class="text-link danger" data-revoke-invitation="'+esc(i.invitationId)+'">Revocar</button>':"")+'</td></tr>';
   }).join("");
   page.innerHTML=heading("ACCESO Y COLABORACIÓN","Equipo","Invita usuarios con permisos limitados y alcance definido.")+
    '<section class="columns"><div class="panel"><header><div><span class="eyebrow">NUEVA INVITACIÓN</span><h2>Agregar colaborador</h2></div></header><form id="invitation-form" class="device-form"><label>Correo electrónico<input name="email" type="email" maxlength="254" placeholder="persona@negocio.com" required></label><label>Rol<select name="roleId" required>'+(roleOptions||'<option value="">No hay roles configurados</option>')+'</select></label><label>Alcance<select name="scopeType">'+scopeOptions+'</select></label><button class="button primary" type="submit" '+(!roles.length?"disabled":"")+' >Crear invitación →</button><p class="muted">La invitación dura 7 días, solo puede usarse una vez y exige iniciar sesión con el correo invitado confirmado.</p></form></div><div class="panel"><header><div><span class="eyebrow">COMPARTIR ENLACE</span><h2>Invitación generada</h2></div></header><div class="device-form">'+(state.inviteUrl?'<label>Enlace de un solo uso<input id="invite-url" readonly value="'+esc(state.inviteUrl)+'"></label><button class="button secondary" data-action="copy-invitation" type="button">Copiar enlace</button>':'<p class="empty">Todavía no has generado una invitación.</p>')+'</div></div></section>'+
    '<section class="panel"><header><div><span class="eyebrow">PERSONAL CON ACCESO</span><h2>Miembros</h2></div><b>'+members.length+'</b></header><div class="table-wrap"><table><thead><tr><th>Cuenta / Roles</th><th>Estado</th><th></th></tr></thead><tbody>'+(memberRows||'<tr><td colspan="3" class="empty">Todavía no hay miembros.</td></tr>')+'</tbody></table></div><p class="muted">Suspender bloquea el acceso a toda la organización. Solo el propietario puede hacerlo; el último propietario activo está protegido.</p></section>'+
    '<section class="panel"><header><div><span class="eyebrow">CONTROL DE ACCESO</span><h2>Invitaciones</h2></div><b>'+invitations.length+'</b></header><div class="table-wrap"><table><thead><tr><th>Persona / Rol</th><th>Alcance</th><th>Estado</th><th>Vence</th><th></th></tr></thead><tbody>'+(inviteRows||'<tr><td colspan="5" class="empty">No hay invitaciones.</td></tr>')+'</tbody></table></div></section>';
  }else if(state.tab==="organization"){
   const data=await api("/api/platform/business-model-profile");
   state.businessModels=data.models||[];
   const current=data.profile?.profile||null;
   const settings=current?.settings||{currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["counter","pickup"],inventoryMode:"ingredients"};
   const industryOptions=state.businessModels.map(model=>'<option value="'+esc(model.code)+'" '+(current?.industryCode===model.code?"selected":"")+'>'+esc(model.name)+'</option>').join("");
   const structures=state.businessModels[0]?.organizationStructures||[];
   const structureOptions=structures.map(structure=>'<option value="'+esc(structure.code)+'" '+((current?.organizationStructure||"single_location")===structure.code?"selected":"")+' '+(structure.status==="planned"?"disabled":"")+'>'+esc(structure.name)+(structure.status==="partial"?" · Parcial":structure.status==="planned"?" · Próximamente":"")+'</option>').join("");
   const channels=[["counter","Mostrador"],["table_service","Servicio en mesa"],["pickup","Recoger"],["delivery","Entrega"],["wholesale","Mayoreo"]];
   const channelOptions=channels.map(([code,label])=>'<option value="'+code+'" '+((settings.channels||[]).includes(code)?"selected":"")+'>'+label+'</option>').join("");
   const profileStatus=data.configured?'<span class="pill">Configurado · revisión '+Number(data.revision)+'</span>':'<span class="pill">Pendiente de configurar</span>';
   page.innerHTML=heading("PLATAFORMA / CONFIGURACIÓN","Modelo de negocio","Define el giro y el alcance operativo de esta organización.",'<button class="button secondary" data-action="refresh">↻ Actualizar</button>')+
    '<section class="panel"><header><div><span class="eyebrow">PERFIL DE OPERACIÓN</span><h2>Configuración empresarial</h2></div>'+profileStatus+'</header>'+
    (!data.configured?'<p class="muted">Esta organización todavía no tiene un perfil asignado. La selección no modifica pedidos históricos ni crea tablas específicas: define una configuración versionada para habilitar la evolución modular.</p>':'<p class="muted">Último cambio: '+date(data.profile.updatedAt)+'. Cada actualización crea una revisión auditable.</p>')+
    '<form id="business-model-form" class="device-form"><input type="hidden" name="expectedRevision" value="'+Number(data.revision)+'">'+
    '<div class="form-grid"><label>Giro del negocio<select id="business-model-industry" name="industryCode" required><option value="">Selecciona un giro</option>'+industryOptions+'</select></label><label>Estructura organizacional<select name="organizationStructure" required>'+structureOptions+'</select></label></div>'+
    '<p id="business-model-description" class="muted">'+esc(state.businessModels.find(model=>model.code===current?.industryCode)?.description||"Selecciona un giro para ver la configuración base.")+'</p>'+
    '<div class="form-grid"><label>Moneda ISO<input name="currencyCode" value="'+esc(settings.currencyCode||"MXN")+'" maxlength="3" pattern="[A-Z]{3}" required></label><label>Zona horaria<input name="timeZone" value="'+esc(settings.timeZone||"America/Mexico_City")+'" maxlength="80" required></label></div>'+
    '<div class="form-grid"><label>Canales comerciales<select id="business-model-channels" name="channels" multiple size="5" required>'+channelOptions+'</select><small class="muted">Puedes seleccionar más de un canal con Ctrl o Cmd.</small></label><label>Tipo de inventario<select id="business-model-inventory-mode" name="inventoryMode"><option value="ingredients" '+(settings.inventoryMode==="ingredients"?"selected":"")+'>Ingredientes / insumos</option><option value="none" '+(settings.inventoryMode==="none"?"selected":"")+'>Sin inventario operativo</option><option value="goods" disabled>Mercancía · Próximamente</option><option value="mixed" disabled>Mixto · Próximamente</option></select><small class="muted">El control actual cubre ingredientes y recetas. Mercancía y operación mixta se habilitarán cuando sus ledgers estén implementados.</small></label></div>'+
    '<div class="device-actions"><button class="button primary" type="submit">Guardar modelo · Crear revisión</button><span class="muted">Revisión esperada: '+Number(data.revision)+'</span></div></form></section>'+
    '<section class="panel"><header><div><span class="eyebrow">CAPACIDADES Y DISPONIBILIDAD</span><h2>Módulos del perfil seleccionado</h2></div></header><div id="business-model-module-preview">'+businessModelModuleMarkup(state.businessModels.find(model=>model.code===current?.industryCode))+'</div>'+
    '<p class="muted">Los módulos planeados se muestran como roadmap, pero el servidor rechaza su activación hasta que su API, permisos, persistencia y pruebas estén implementados. Franquicias y grupos multiempresa aún no se habilitan.</p></section>';
}else if(state.tab==="catalog"){
   const canManage=state.scope?.permissions?.includes("catalog.manage");
   const data=canManage?await api("/api/catalog/manage"):await api("/api/catalog/items");
   const items=data.items||[],mode=data.sourceMode||"external";
   const sourceLabel=mode==="manual"?"Administrado en NODALTRA":"Sincronizado desde integración";
   const editor=canManage?(mode==="manual"?
    '<section class="panel"><header><div><span class="eyebrow">ALTA DE PRODUCTO</span><h2>Agregar al catálogo</h2></div><span class="pill">Origen interno</span></header><form id="catalog-item-form" class="device-form"><div class="form-grid"><label>Nombre<input name="name" maxlength="180" required placeholder="Ej. Espresso doble"></label><label>Precio en pesos<input name="price" type="number" min="0" max="90000000000" step="0.01" required placeholder="48.00"></label><label>Moneda<select name="currency"><option value="MXN">MXN</option><option value="USD">USD</option></select></label><label>Disponibilidad<select name="status"><option value="active">Activo</option><option value="inactive">Inactivo</option></select></label></div><button class="button primary" type="submit">Guardar producto →</button></form></section>'
    :'<section class="panel"><header><div><span class="eyebrow">CONTROL DE ORIGEN</span><h2>Integración externa activa</h2></div></header><div class="device-form"><p>Los productos y precios llegan desde el sistema conectado. Al cambiar a administración interna, las nuevas sincronizaciones externas quedarán bloqueadas para esta sucursal.</p><button class="button primary" data-action="catalog-takeover">Administrar catálogo en NODALTRA</button></div></section>'):"";
   const rows=items.map(i=>'<tr><td><strong>'+esc(i.name)+'</strong><small>'+esc(i.productId)+'</small></td><td>'+money(i.priceMinor,i.currency)+'</td><td><span class="status '+(i.status==="active"?"ready":"cancelled")+'">'+(i.status==="active"?"Activo":"Inactivo")+'</span></td><td>'+esc(i.catalogVersion)+'</td><td>'+(canManage&&mode==="manual"?'<button class="text-link" data-catalog-edit="'+esc(i.productId)+'" data-name="'+esc(i.name)+'" data-price="'+Number(i.priceMinor)+'" data-currency="'+esc(i.currency)+'" data-status="'+esc(i.status)+'" data-catalog-version="'+esc(i.catalogVersion)+'">Editar</button>':"")+'</td></tr>').join("");
   page.innerHTML=heading("PRODUCTOS","Catálogo","Productos, precios y disponibilidad · "+sourceLabel)+(editor)+'<section class="panel"><header><div><span class="eyebrow">CATÁLOGO DE LA SUCURSAL</span><h2>Productos registrados</h2></div><b>'+items.length+'</b></header><div class="table-wrap"><table><thead><tr><th>Producto</th><th>Precio</th><th>Estado</th><th>Versión</th><th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="5" class="empty">Todavía no hay productos.</td></tr>')+'</tbody></table></div></section>';
  }else{
   const data=await api("/api/devices"),devices=data.devices||[];
   page.innerHTML=heading("EQUIPO","Terminales","Autoriza las terminales que pueden enviar comandos.")+'<section class="columns"><div class="panel"><header><div><span class="eyebrow">ESTE DISPOSITIVO</span><h2>Identidad de terminal</h2></div></header><div class="device-form"><label>Identificador<input id="device-id" maxlength="80" value="'+esc(state.deviceId)+'"></label><div class="device-actions"><button class="button primary" data-action="register-device">Registrar nueva</button><button class="button secondary" data-action="use-device">Usar terminal autorizada</button></div><p class="muted">El identificador no concede permisos por sí solo. El servidor valida su estado en cada comando.</p></div></div><div class="panel"><header><div><span class="eyebrow">REGISTRO DE SUCURSAL</span><h2>Terminales autorizadas</h2></div><b>'+devices.length+'</b></header><div class="panel-list">'+(devices.map(d=>'<div class="device-row"><div><strong>'+esc(d.deviceId)+'</strong><small>Alta '+date(d.registeredAt)+'</small></div><span class="status '+(d.status==="active"?"ready":"cancelled")+'">'+(d.status==="active"?"Activo":"Revocado")+'</span>'+(d.status==="active"?'<button class="text-link danger" data-revoke="'+esc(d.deviceId)+'">Revocar</button>':"")+'</div>').join("")||'<p class="empty">No hay terminales.</p>')+'</div></div></section>';
  }
 }catch(error){page.innerHTML='<div class="error-panel"><span class="eyebrow">NO SE PUDO CARGAR</span><h2>'+esc(error.message)+'</h2><button class="button secondary" data-action="refresh">Reintentar</button></div>';}
 finally {
  if(state.pollTimer)clearInterval(state.pollTimer);
  if(state.tab==="overview"||state.tab==="kitchen"){
   state.pollTimer=setInterval(()=>{if(document.visibilityState==="visible")void loadTab();},8000);
  }
 }
}

async function submitOrder(){
 const items=$$("[data-qty]").map(input=>({productId:input.dataset.qty,quantity:Number(input.value)})).filter(i=>Number.isInteger(i.quantity)&&i.quantity>0);
 if(!items.length){toast("Selecciona al menos un producto.",true);return;}
 if(!state.deviceId){toast("Registra primero esta terminal.",true);state.tab="devices";renderShell();await loadTab();return;}
 try{
  const r=await api("/api/commands",{method:"POST",body:JSON.stringify({schemaVersion:1,requestId:crypto.randomUUID(),deviceId:state.deviceId,aggregateType:"order",aggregateId:crypto.randomUUID(),expectedVersion:0,commandType:"order.submit",occurredAt:new Date().toISOString(),payload:{items}})});
  toast("Orden registrada · "+money(r.data?.totalMinor,r.data?.currency||"MXN"));await loadTab();
 }catch(e){toast(e.message,true);}
}

async function acceptOrder(button){
 button.disabled=true;
 try{
  const r=await api("/api/commands",{method:"POST",body:JSON.stringify({schemaVersion:1,requestId:crypto.randomUUID(),deviceId:state.deviceId,aggregateType:"order",aggregateId:button.dataset.accept,expectedVersion:Number(button.dataset.version),commandType:"order.accept",occurredAt:new Date().toISOString(),payload:{}})});
  toast(r.outcome==="accepted"?"Pedido aceptado; esperando su proyección a cocina.":"El pedido cambió de versión.");await loadTab();
 }catch(e){toast(e.message,true);button.disabled=false;}
}

async function transitionTicket(button){
 button.disabled=true;
 try{
  const r=await api("/api/commands",{method:"POST",body:JSON.stringify({schemaVersion:1,requestId:crypto.randomUUID(),deviceId:state.deviceId,aggregateType:"kitchen_ticket",aggregateId:button.dataset.ticket,expectedVersion:Number(button.dataset.version),commandType:button.dataset.command,occurredAt:new Date().toISOString(),payload:{}})});
  toast(r.outcome==="accepted"?"Estado actualizado.":"Conflicto de versión.");await loadTab();
 }catch(e){toast(e.message,true);button.disabled=false;}
}

async function logout(){
 if(state.pollTimer)clearInterval(state.pollTimer);
 try{await api("/api/auth/logout",{method:"POST"},false);}catch{}
 state.user=null;state.scopes=[];state.scope=null;state.inviteUrl="";localStorage.removeItem("nodaltra-active-scope");showLogin();
}

root.addEventListener("submit",async event=>{
 if(event.target.id==="login-form"){
  event.preventDefault();const form=new FormData(event.target);
  try{
   const r=await api("/api/auth/login",{method:"POST",body:JSON.stringify({email:form.get("email"),password:form.get("password")})},false);
   state.user=r.user;state.scopes=r.scopes||[];
   if(pendingInvitation()){
    try{await acceptPendingInvitation();if(!state.scopes.length)throw new Error("La invitación se aceptó pero no devolvió una sucursal activa.");await enterWorkspace();return;}
    catch(inviteError){showLogin(inviteError.message);return;}
   }
   const status=await api("/api/auth/bootstrap-status",{},false);
   if(!state.scopes.length&&status.bootstrapRequired&&status.bootstrapAvailable){showBootstrap();return;}
   if(!state.scopes.length){showNoAccess(status.bootstrapRequired);return;}
   await enterWorkspace();
  }catch(e){showLogin(e.message);}
 }
 if(event.target.id==="bootstrap-form"){
  event.preventDefault();const body=Object.fromEntries(new FormData(event.target).entries());
  try{
   await api("/api/platform/bootstrap",{method:"POST",body:JSON.stringify(body)});
   const identity=await api("/api/auth/me");state.user=identity.user;state.scopes=identity.scopes||[];
   if(!state.scopes.length)throw new Error("La inicialización terminó pero no devolvió una sucursal autorizada.");
   await enterWorkspace("organization");toast("Organización inicializada.");
  }catch(e){toast(e.message,true);}
 }
 if(event.target.id==="business-model-form"){
   event.preventDefault();const form=event.target,values=new FormData(form);
   const body={
    expectedRevision:Number(values.get("expectedRevision")),
    industryCode:values.get("industryCode"),
    organizationStructure:values.get("organizationStructure"),
    settings:{
     currencyCode:String(values.get("currencyCode")||"").trim().toUpperCase(),
     timeZone:String(values.get("timeZone")||"").trim(),
     channels:values.getAll("channels"),
     inventoryMode:values.get("inventoryMode")
    }
   };
   try{
    const result=await api("/api/platform/business-model-profile",{method:"POST",body:JSON.stringify(body)});
    toast("Modelo guardado · revisión "+result.revision+".");
    await enterWorkspace("organization");
   }catch(e){toast(e.message,true);if(e.status===409)await loadTab();}
  }
  if(event.target.id==="catalog-item-form"){
  event.preventDefault();const values=Object.fromEntries(new FormData(event.target).entries());
  const price=Number(values.price);
  if(!Number.isFinite(price)||price<0||Math.round(price*100)>Number.MAX_SAFE_INTEGER){toast("Precio inválido.",true);return;}
  try{await api("/api/catalog/items",{method:"POST",body:JSON.stringify({name:values.name,priceMinor:Math.round(price*100),currency:values.currency,status:values.status})});toast("Producto guardado.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 if(event.target.id==="invitation-form"){
  event.preventDefault();const body=Object.fromEntries(new FormData(event.target).entries());
  try{
   const result=await api("/api/members/invitations",{method:"POST",body:JSON.stringify(body)});
   state.inviteUrl=result.invitation.inviteUrl;toast("Invitación creada. Comparte el enlace de un solo uso.");await loadTab();
  }catch(e){toast(e.message,true);}
 }
 if(event.target.id==="agro-unit-form"){
  event.preventDefault();const body=Object.fromEntries(new FormData(event.target).entries());
  try{await api("/api/agro/network/production-units",{method:"POST",body:JSON.stringify(body)});toast("Unidad productiva creada.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 if(event.target.id==="agro-lot-form"){
  event.preventDefault();const body=Object.fromEntries(new FormData(event.target).entries());
  try{await api("/api/agro/network/lots",{method:"POST",body:JSON.stringify(body)});toast("Lote registrado con trazabilidad.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 if(event.target.id==="agro-herd-form"){
  event.preventDefault();
  const v=Object.fromEntries(new FormData(event.target).entries());
  const body={productionUnitId:v.productionUnitId,batchCode:v.batchCode,speciesName:v.speciesName,speciesCode:v.speciesName.toLowerCase().includes("bovin")?"BOVINE":v.speciesName.toLowerCase().includes("porc")?"SWINE":v.speciesName.toLowerCase().includes("ov")?"OVINE":null,breedOrLine:v.breedOrLine,productionPurpose:v.productionPurpose,animalCount:Number(v.animalCount),averageLiveWeightKg:v.averageLiveWeightKg===""?null:Number(v.averageLiveWeightKg),startedOn:v.startedOn||null};
  try{await api("/api/agro/network/herds",{method:"POST",body:JSON.stringify(body)});toast("Hato registrado.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 if(event.target.matches(".agro-animal-form")){
  event.preventDefault();
  const form=event.target,v=Object.fromEntries(new FormData(form).entries()),herdId=form.dataset.herdId;
  const weight=v.currentWeightKg===""?null:Number(v.currentWeightKg);
  if(weight!==null&&(!Number.isFinite(weight)||weight<=0)){toast("El peso individual debe ser mayor que cero.",true);return;}
  const body={animalCode:v.animalCode,sex:v.sex,tagAuthority:v.tagAuthority,officialTagReference:v.officialTagReference||null,tagEvidenceStatus:v.tagEvidenceStatus,currentWeightKg:weight};
  try{
   await api("/api/agro/network/herds/"+encodeURIComponent(herdId)+"/animals",{method:"POST",body:JSON.stringify(body)});
   toast("Identificación individual guardada. Su validez oficial queda pendiente de revisión documental.");
   await loadTab();
  }catch(e){toast(e.message,true);}
 }
 if(event.target.matches(".agro-herd-event-form")){
  event.preventDefault();
  const form=event.target,v=Object.fromEntries(new FormData(form).entries()),herdId=form.dataset.herdId;
  const family=v.eventFamily,key=crypto.randomUUID(),count=Number(v.count||1),quantity=v.quantity===""?null:Number(v.quantity);
  if(!Number.isSafeInteger(count)||count<1){toast("El número de cabezas debe ser un entero mayor que cero.",true);return;}
  let path="",body={idempotencyKey:key,notes:v.notes||undefined};
  if(family==="health"){
   path="health";body={...body,eventType:v.eventType,animalsAffected:count,severity:v.severity||"unknown",diagnosis:v.notes||undefined,withdrawalDays:0};
  }else if(family==="feed"){
   path="feed";
   if(quantity===null||!Number.isFinite(quantity)||quantity<=0){toast("Captura una cantidad de alimento válida.",true);return;}
   const cost=v.costMxn===""?null:Number(v.costMxn);
   if(cost!==null&&(!Number.isFinite(cost)||cost<0||cost*100>Number.MAX_SAFE_INTEGER)){toast("Costo de alimento inválido.",true);return;}
   body={...body,feedType:v.eventType,ingredientOrProduct:v.notes||undefined,quantity,quantityUnit:v.quantityUnit,costMinor:cost===null?null:Math.round(cost*100),currency:"MXN"};
  }else if(family==="weight"){
   path="weights";
   if(quantity===null||!Number.isFinite(quantity)||quantity<=0){toast("Captura el peso promedio válido.",true);return;}
   body={...body,animalsSampled:count,averageWeightKg:quantity,method:v.notes||"Captura operativa"};
  }else if(family==="reproduction"){
   path="reproduction";body={...body,eventType:v.eventType,animalsInvolved:count,offspringCount:quantity===null?null:quantity,eventOutcome:v.notes||undefined};
  }else if(family==="movement"){
   path="movements";body={...body,movementType:v.eventType,animalsMoved:count,destinationHerdBatchId:v.destinationHerdBatchId||null,externalDocumentStatus:v.siniigaReference?"evidence_recorded":"not_connected",siniigaReference:v.siniigaReference||undefined,documentEvidence:v.siniigaReference?[{reference:v.siniigaReference,source:"manual"}]:[]};
  }else{toast("Tipo de registro pecuario no válido.",true);return;}
  try{
   const result=await api("/api/agro/network/herds/"+encodeURIComponent(herdId)+"/"+path,{method:"POST",body:JSON.stringify(body)});
   toast(result.replayed?"El evento ya existía; no se duplicó.":"Evento pecuario registrado.");
   await loadTab();
  }catch(e){toast(e.message,true);}
 }
 if(event.target.id==="agro-offer-form"){
  event.preventDefault();const v=Object.fromEntries(new FormData(event.target).entries()),price=Number(v.priceMxn);
  if(!Number.isFinite(price)||price<0||Math.round(price*100)>Number.MAX_SAFE_INTEGER){toast("Precio inválido.",true);return;}
  const body={productionLotId:v.productionLotId,quantity:v.quantity,minimumQuantity:v.minimumQuantity,priceMinor:Math.round(price*100),currency:"MXN",deliveryFrom:v.deliveryFrom||null,publish:true};
  try{await api("/api/agro/network/offers",{method:"POST",body:JSON.stringify(body)});toast("Oferta publicada en la red B2B.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 if(event.target.id==="agro-demand-form"){
  event.preventDefault();const v=Object.fromEntries(new FormData(event.target).entries()),price=Number(v.targetPriceMxn);
  const body={productName:v.productName,productCategory:v.productCategory,quantity:v.quantity,quantityUnit:v.quantityUnit,targetPriceMinor:v.targetPriceMxn===""?null:Math.round(price*100),currency:"MXN",destinationStateCode:"MX-QRO",destinationMunicipalityCode:"22-014",destinationMunicipalityName:v.destinationMunicipalityName,visibility:"public"};
  try{await api("/api/agro/network/demand",{method:"POST",body:JSON.stringify(body)});toast("Necesidad publicada.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 if(event.target.matches(".agro-loss-form")){
  event.preventDefault();
  const form=event.target,values=Object.fromEntries(new FormData(form).entries()),lotId=form.dataset.lotId;
  const lot=state.agroLots.find(x=>x.productionLotId===lotId);
  if(!lot){toast("No se pudo validar el lote.",true);return;}
  const estimated=values.estimatedValueMxn===""?null:Number(values.estimatedValueMxn);
  if(estimated!==null&&(!Number.isFinite(estimated)||estimated<0||estimated*100>Number.MAX_SAFE_INTEGER)){toast("Valor estimado inválido.",true);return;}
  const body={eventType:values.eventType,quantity:values.quantity,quantityUnit:lot.quantityUnit,rootCause:values.rootCause,correctiveAction:values.correctiveAction,estimatedValueMinor:estimated===null?null:Math.round(estimated*100),currency:"MXN",idempotencyKey:crypto.randomUUID()};
  try{
   const result=await api("/api/agro/network/lots/"+encodeURIComponent(lotId)+"/losses",{method:"POST",body:JSON.stringify(body)});
   toast(result.loss?.replayed?"Esta merma ya se había registrado; no se duplicó.":"Merma registrada y existencias actualizadas.");
   await loadTab();
  }catch(e){toast(e.message,true);}
 }
 if(event.target.matches(".agro-quality-form")){
  event.preventDefault();
  const form=event.target,values=Object.fromEntries(new FormData(form).entries()),lotId=form.dataset.lotId;
  const body={status:values.status,checkType:values.checkType,method:values.method,notes:values.notes,results:{capturedIn:"NODALTRA Agro"},evidence:[]};
  try{
   await api("/api/agro/network/lots/"+encodeURIComponent(lotId)+"/quality-checks",{method:"POST",body:JSON.stringify(body)});
   toast("Control de calidad guardado en la trazabilidad del lote.");
   await loadTab();
  }catch(e){toast(e.message,true);}
 }
 if(event.target.id==="inventory-item-form"){
  event.preventDefault();const body=Object.fromEntries(new FormData(event.target).entries());
  try{await api("/api/inventory/items",{method:"POST",body:JSON.stringify(body)});toast("Ingrediente creado.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 if(event.target.id==="inventory-movement-form"){
  event.preventDefault();const form=event.target,values=Object.fromEntries(new FormData(form).entries());
  try{
   const result=await api("/api/inventory/movements",{method:"POST",body:JSON.stringify(values)});
   toast(result.movement?.replayed?"Movimiento ya registrado; no se duplicó.":"Movimiento guardado.");
   form.reset();form.elements.idempotencyKey.value=crypto.randomUUID();await loadTab();
  }catch(e){toast(e.message,true);}
 }
 if(event.target.id==="inventory-recipe-form"){
  event.preventDefault();const form=event.target;
  const components=[...form.querySelectorAll("[data-recipe-line]")].map(row=>({
   ingredientId:row.querySelector("[data-recipe-ingredient]").value,
   quantity:row.querySelector("[data-recipe-quantity]").value.trim()
  })).filter(x=>x.ingredientId&&x.quantity);
  try{
   await api("/api/inventory/recipes",{method:"POST",body:JSON.stringify({productId:form.elements.productId.value,components})});
   toast("Receta guardada. El consumo se aplicará al aceptar pedidos.");await loadTab();
  }catch(e){toast(e.message,true);}
 }
});

root.addEventListener("click",async event=>{
 const traceButton=event.target.closest("[data-agro-trace]");
 if(traceButton){
  const lotId=traceButton.dataset.agroTrace;
  try{
   const result=await api("/api/agro/network/lots/"+encodeURIComponent(lotId)+"/traceability");
   const target=$("#agro-trace-"+lotId);
   if(target)target.innerHTML=(result.events||[]).map(item=>'<article class="list-card"><div><strong>'+esc(item.eventType)+'</strong><small>'+date(item.occurredAt)+' · secuencia '+esc(item.sequence)+'</small><small>'+esc(JSON.stringify(item.details||{}))+'</small></div><span class="pill">'+esc((item.eventHash||"").slice(0,12))+'</span></article>').join("")||'<p class="empty">Este lote aún no tiene eventos.</p>';
  }catch(e){toast(e.message,true);}
  return;
 }
 const herdAnimalsButton=event.target.closest("[data-herd-animals]");
 if(herdAnimalsButton){
  const herdId=herdAnimalsButton.dataset.herdAnimals;
  try{
   const result=await api("/api/agro/network/herds/"+encodeURIComponent(herdId)+"/animals");
   const target=$("#herd-animals-"+herdId);
   if(target)target.innerHTML=(result.animals||[]).map(animal=>'<article class="list-card"><div><strong>'+esc(animal.animalCode)+'</strong><small>'+esc(animal.sex)+' · '+esc(animal.tagAuthority)+' · '+esc(animal.tagEvidenceStatus)+'</small><small>Identificador: '+esc(animal.officialTagReference||"Sin referencia oficial")+' · '+esc(animal.status)+'</small></div><b>'+esc(animal.currentWeightKg||"—")+' kg</b></article>').join("")||'<p class="empty">No hay animales individuales identificados en este hato.</p>';
  }catch(e){toast(e.message,true);}
  return;
 }
 const herdEventsButton=event.target.closest("[data-herd-events]");
 if(herdEventsButton){
  const herdId=herdEventsButton.dataset.herdEvents;
  try{
   const result=await api("/api/agro/network/herds/"+encodeURIComponent(herdId)+"/events");
   const target=$("#herd-events-"+herdId);
   if(target)target.innerHTML=(result.events||[]).map(item=>'<article class="list-card"><div><strong>'+esc(item.category)+' · '+esc(item.event_type)+'</strong><small>'+date(item.event_at)+' · '+esc(JSON.stringify(item.details||{}))+'</small></div></article>').join("")||'<p class="empty">Sin eventos registrados para este hato.</p>';
  }catch(e){toast(e.message,true);}
  return;
 }
 const matchButton=event.target.closest("[data-agro-match-demand]");
 if(matchButton){
  const demandId=matchButton.dataset.agroMatchDemand;
  try{
   const result=await api("/api/agro/network/demand/"+encodeURIComponent(demandId)+"/matches");
   const target=$("#agro-matches-"+demandId);
   if(target)target.innerHTML=(result.matches||[]).map(match=>'<article class="list-card"><div><strong>'+esc(match.productName)+'</strong><small>'+esc(match.quantityAvailable)+' '+esc(match.quantityUnit)+' · '+esc(match.stateCode)+' · coincidencia '+Number(match.matchScore).toFixed(0)+'/100</small><small>'+esc(match.scoreBreakdown?JSON.stringify(match.scoreBreakdown):"")+'</small></div><b>'+money(match.priceMinor,match.currency)+'</b><button class="button primary" data-agro-order-match="'+esc(match.matchId)+'" type="button">Solicitar lote</button></article>').join("")||'<p class="empty">No se encontraron ofertas compatibles.</p>';
  }catch(e){toast(e.message,true);}
  return;
 }
 const orderButton=event.target.closest("[data-agro-order-match]");
 if(orderButton){
  try{await api("/api/agro/network/matches/"+encodeURIComponent(orderButton.dataset.agroOrderMatch)+"/order",{method:"POST",body:JSON.stringify({idempotencyKey:crypto.randomUUID()})});toast("Pedido B2B creado y existencias reservadas.");await loadTab();}
  catch(e){toast(e.message,true);}
  return;
 }
 const tab=event.target.closest("[data-tab]");
 if(tab){state.tab=tab.dataset.tab;$("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===state.tab));const crumb=$("#breadcrumb-current");if(crumb)crumb.textContent=tab.textContent.trim();await loadTab();return;}
 const action=event.target.closest("[data-action]");
 if(action){
  if(action.dataset.action==="logout")await logout();
  else if(action.dataset.action==="refresh")await loadTab();
  else if(action.dataset.action==="copy-invitation"){
   try{await navigator.clipboard.writeText(state.inviteUrl);toast("Enlace copiado.");}
   catch{const field=$("#invite-url");if(field){field.select();document.execCommand("copy");toast("Enlace copiado.");}else toast("No se pudo copiar el enlace.",true);}
  }
  else if(action.dataset.action==="add-recipe-line"){
   const lines=$("#recipe-lines"),first=lines?.querySelector("[data-recipe-line]");
   if(lines&&first&&lines.children.length<100){const clone=first.cloneNode(true);clone.querySelector("select").value="";clone.querySelector("input").value="";lines.append(clone);}
   else toast("La receta admite hasta 100 ingredientes.",true);
  }
  else if(action.dataset.action==="catalog-takeover"){
   if(confirm("¿Tomar control de este catálogo? Las sincronizaciones externas quedarán bloqueadas para esta sucursal.")){
    try{await api("/api/catalog/source-mode",{method:"POST",body:JSON.stringify({sourceMode:"manual"})});toast("Catálogo bajo administración de NODALTRA.");await loadTab();}
    catch(e){toast(e.message,true);}
   }
  }
  else if(action.dataset.action==="submit-order")await submitOrder();
  else if(action.dataset.action==="use-device"){
   const id=$("#device-id")?.value.trim()||"";
   if(!/^[A-Za-z0-9][A-Za-z0-9._:-]{2,79}$/.test(id)){toast("ID de terminal inválido.",true);return;}
   state.deviceId=id;localStorage.setItem("nodaltra-device-id",id);
   toast("Se usará esta terminal. El servidor verificará que esté autorizada.");
  }
  else if(action.dataset.action==="register-device"){
   const id=$("#device-id")?.value.trim()||"";
   if(!/^[A-Za-z0-9][A-Za-z0-9._:-]{2,79}$/.test(id)){toast("ID de terminal inválido.",true);return;}
   try{await api("/api/devices/register",{method:"POST",body:JSON.stringify({deviceId:id})});state.deviceId=id;localStorage.setItem("nodaltra-device-id",id);toast("Terminal registrada.");await loadTab();}
   catch(e){toast(e.message,true);}
  }
 }
 const editCatalog=event.target.closest("[data-catalog-edit]");
 if(editCatalog){
  const name=prompt("Nombre del producto",editCatalog.dataset.name);if(name===null)return;
  const priceText=prompt("Precio en pesos",String(Number(editCatalog.dataset.price)/100));if(priceText===null)return;
  const price=Number(priceText);
  if(!name.trim()||!Number.isFinite(price)||price<0||Math.round(price*100)>Number.MAX_SAFE_INTEGER){toast("Nombre o precio inválido.",true);return;}
  const status=confirm("¿Mantener el producto activo? Aceptar = activo; Cancelar = inactivo.")?"active":"inactive";
  try{await api("/api/catalog/items/"+encodeURIComponent(editCatalog.dataset.catalogEdit),{method:"PUT",body:JSON.stringify({name:name.trim(),priceMinor:Math.round(price*100),currency:editCatalog.dataset.currency,status,expectedCatalogVersion:editCatalog.dataset.catalogVersion})});toast("Producto actualizado.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 const accept=event.target.closest("[data-accept]");if(accept)await acceptOrder(accept);
 const ticket=event.target.closest("[data-ticket]");if(ticket)await transitionTicket(ticket);
 const suspendMemberButton=event.target.closest("[data-suspend-member]");
 if(suspendMemberButton&&confirm("¿Suspender a este miembro en toda la organización? Perderá acceso a todas las sucursales.")){
  try{await api("/api/members/"+encodeURIComponent(suspendMemberButton.dataset.suspendMember)+"/suspend",{method:"POST"});toast("Miembro suspendido.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 const revokeInvitationButton=event.target.closest("[data-revoke-invitation]");
 if(revokeInvitationButton&&confirm("¿Revocar esta invitación? El enlace dejará de funcionar.")){
  try{await api("/api/members/invitations/"+encodeURIComponent(revokeInvitationButton.dataset.revokeInvitation)+"/revoke",{method:"POST"});toast("Invitación revocada.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
 const revoke=event.target.closest("[data-revoke]");
 if(revoke&&confirm("¿Revocar esta terminal?")){
  try{await api("/api/devices/"+encodeURIComponent(revoke.dataset.revoke)+"/revoke",{method:"POST"});toast("Terminal revocada.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
});


root.addEventListener("input",event=>{
 if(event.target.id!=="global-search")return;
 const query=event.target.value.trim().toLocaleLowerCase("es-MX");
 $(".nav-entry").forEach(item=>{item.hidden=Boolean(query)&&!item.textContent.toLocaleLowerCase("es-MX").includes(query);});
 $(".nav-group").forEach(group=>{group.hidden=!group.querySelector(".nav-entry:not([hidden])");});
});
document.addEventListener("keydown",event=>{
 if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="k"){event.preventDefault();$("#global-search")?.focus();}
 if(event.key==="Escape"&&document.activeElement?.id==="global-search"){
  const input=$("#global-search");input.value="";input.dispatchEvent(new Event("input",{bubbles:true}));input.blur();
 }
});
root.addEventListener("change",async event=>{
 if(event.target.id==="agro-municipality"){
  state.municipalityCode=event.target.value||"";
  await loadTab();
  return;
 }
 if(event.target.id==="business-model-industry")updateBusinessModelModulePreview();
 if(event.target.closest("#inventory-movement-form")){
  const form=event.target.closest("#inventory-movement-form"),type=form.elements.movementType.value;
  if(event.target.name==="movementType"||event.target.name==="direction"){
   if(type==="receipt")form.elements.direction.value="in";
   else if(type==="waste")form.elements.direction.value="out";
  }
 }
 if(event.target.id==="scope-select"){
  state.scope=state.scopes[Number(event.target.value)];state.inviteUrl="";
  localStorage.setItem("nodaltra-active-scope",JSON.stringify({tenantId:state.scope.tenantId,locationId:state.scope.locationId}));
  await enterWorkspace(state.tab);
 }
});

async function enterWorkspace(preferredTab=null){
 if(!state.scopes.length){showNoAccess(false);return;}
 chooseScope();
 const data=await api("/api/platform/business-model-profile");
 state.businessModels=data.models||[];
 state.businessProfile=data.profile?.profile?{...data.profile.profile,revision:Number(data.revision)}:null;
 state.enabledModules=state.businessProfile?.enabledModules||[];
 const canManage=state.scope?.permissions?.includes("platform.organization.manage");
 if(!data.configured){
  state.tab=canManage?"organization":"overview";
 }else{
  state.tab=preferredTab||state.tab||"overview";
  const needed={orders:"orders_basic",kitchen:"kitchen_kds",catalog:"catalog_basic",inventory:"inventory_ingredient_ledger"};
  const required=needed[state.tab];
  if(required&&!state.enabledModules.includes(required))state.tab="overview";
  if(state.tab==="team"&&!state.scope?.permissions?.includes("team.manage"))state.tab="overview";
  if(state.tab==="organization"&&!canManage)state.tab="overview";
   if(state.tab==="agro"&&!state.scope?.permissions?.includes("operations.read"))state.tab="overview";
  if(state.tab==="agro-network"&&!state.enabledModules.includes("agro_marketplace"))state.tab="overview";
 }
 renderShell();
 await loadTab();
}

async function start(){
 showLogin();
 try{
  const identity=await api("/api/auth/me");
  state.user=identity.user;state.scopes=identity.scopes||[];
  if(pendingInvitation()){
   try{await acceptPendingInvitation();if(!state.scopes.length)throw new Error("La invitación se aceptó pero no devolvió una sucursal activa.");await enterWorkspace();return;}
   catch(inviteError){showLogin(inviteError.message);return;}
  }
  if(state.scopes.length){await enterWorkspace();return;}
  const status=await api("/api/auth/bootstrap-status",{},false);
  if(status.bootstrapRequired&&status.bootstrapAvailable){showBootstrap();return;}
  showNoAccess(status.bootstrapRequired);
 }catch(error){
  if(error.status===401){showLogin();return;}
  toast(error.message||"Servicio temporalmente no disponible.",true);
 }
}
root.addEventListener("click",event=>{if(event.target.closest('[data-action="retry"]'))start();});
void start();