import "./styles.css";

const root=document.querySelector("#app");
const toastNode=document.querySelector("#toast");
const state={user:null,scopes:[],scope:null,tab:"overview",deviceId:"",toastTimer:null,pollTimer:null};
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=(n,c="MXN")=>new Intl.NumberFormat("es-MX",{style:"currency",currency:c,maximumFractionDigits:2}).format(Number(n||0)/100);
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

function showLogin(message=""){
 root.innerHTML='<main class="auth-layout"><section class="auth-aside"><div class="brand brand-large"><span class="brand-mark">N.</span><span><strong>NODALTRA</strong><small>OPERATIONS SYSTEM</small></span></div><div class="auth-copy"><span class="eyebrow">SISTEMAS QUE TRABAJAN CONTIGO</span><h1>La operación,<br><em>bajo control.</em></h1><p>Una sola vista para pedidos, cocina, catálogo y operación diaria.</p></div><small class="auth-foot">QUERÉTARO · MÉXICO</small></section><section class="auth-main"><form id="login-form" class="auth-card"><span class="eyebrow">ACCESO SEGURO</span><h2>Iniciar sesión</h2><p class="muted">Ingresa con la cuenta de tu organización.</p>'+(message?'<p class="form-error">'+esc(message)+'</p>':'')+'<label>Correo electrónico<input name="email" type="email" autocomplete="username" maxlength="254" required></label><label>Contraseña<input name="password" type="password" autocomplete="current-password" maxlength="128" required></label><button class="button primary full" type="submit">Entrar <span>→</span></button><small class="form-note">Cookies HttpOnly · Permisos validados en PostgreSQL</small></form></section></main>';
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
 const options=state.scopes.map((s,i)=>'<option value="'+i+'" '+(s===state.scope?"selected":"")+'>'+esc(s.tenantName)+" · "+esc(s.locationName)+"</option>").join("");
 const nav=[["overview","◫","Resumen"],["orders","≡","Pedidos"],["kitchen","⌁","Cocina"],["catalog","▦","Catálogo"],["devices","⌘","Terminales"]];
 root.innerHTML='<div class="app-shell"><aside class="sidebar"><a class="brand" href="/"><span class="brand-mark">N.</span><span><strong>NODALTRA</strong><small>OPERATIONS SYSTEM</small></span></a><span class="sidebar-label">ESPACIO DE TRABAJO</span><nav class="side-nav">'+nav.map(n=>'<button data-tab="'+n[0]+'" class="'+(state.tab===n[0]?"active":"")+'"><span>'+n[1]+'</span>'+n[2]+'</button>').join("")+'</nav><div class="sidebar-bottom"><span><i></i> API operativa</span><small>EDGE RUNTIME · POSTGRESQL</small></div></aside><section class="workspace"><header class="topbar"><div class="location"><span class="eyebrow">ORGANIZACIÓN / SUCURSAL</span><select id="scope-select">'+options+'</select></div><div class="user"><div class="avatar">'+esc((state.user.displayName||state.user.email||"N").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase())+'</div><div><strong>'+esc(state.user.displayName||"Usuario")+'</strong><small>'+esc(state.user.email||"")+'</small></div><button data-action="logout" class="logout" title="Cerrar sesión">↗</button></div></header><main id="page" class="page"><div class="loading">Cargando operación…</div></main><footer class="footer"><span>NODALTRA / OPERATIONS</span><span id="updated-at">Sincronizando</span></footer></section></div>';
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

async function loadTab(){
 const page=$("#page");if(!page)return;page.innerHTML='<div class="loading"><span class="spinner"></span> Actualizando datos…</div>';
 try{
  if(state.tab==="overview"||state.tab==="kitchen"){
   const data=await api("/api/kitchen/overview"),tickets=data.tickets||[],incoming=data.incomingOrders||[];
   $("#updated-at").textContent="Actualizado "+date(new Date().toISOString());
   if(state.tab==="overview"){
    const active=tickets.filter(t=>["queued","preparing","ready"].includes(t.status));
    page.innerHTML=heading("OPERACIÓN EN TIEMPO REAL","Resumen","La actividad de esta sucursal, en una sola vista.",'<button class="button secondary" data-action="refresh">↻ Actualizar</button>')+
     '<section class="stats">'+stat("Por aceptar",incoming.filter(x=>x.status==="received").length,"Pedidos entrantes","＋")+stat("En cola",tickets.filter(x=>x.status==="queued").length,"Esperando preparación","◷")+stat("Preparando",tickets.filter(x=>x.status==="preparing").length,"En producción","⌁")+stat("Listos",tickets.filter(x=>x.status==="ready").length,"Pendientes de entrega","✓")+'</section><section class="columns"><div class="panel"><header><div><span class="eyebrow">RECEPCIÓN</span><h2>Pedidos entrantes</h2></div><button data-tab="orders" class="text-link">Ver pedidos →</button></header><div class="panel-list">'+(incoming.slice(0,4).map(x=>orderCard(x,true)).join("")||'<p class="empty">No hay pedidos por aceptar.</p>')+'</div></div><div class="panel"><header><div><span class="eyebrow">PRODUCCIÓN</span><h2>Tickets activos</h2></div><button data-tab="kitchen" class="text-link">Abrir cocina →</button></header><div class="panel-list">'+(active.slice(0,4).map(ticketCard).join("")||'<p class="empty">No hay tickets activos.</p>')+'</div></div></section>';
   }else{
    page.innerHTML=heading("PRODUCCIÓN","Cocina","Acepta órdenes y avanza los tickets con trazabilidad.",'<button class="button secondary" data-action="refresh">↻ Actualizar</button>')+'<section class="columns kitchen"><div><header class="section-head"><div><span class="eyebrow">01 / RECEPCIÓN</span><h2>Por aceptar</h2></div><b>'+incoming.length+'</b></header><div class="panel-list">'+(incoming.map(x=>orderCard(x,true)).join("")||'<p class="empty">Bandeja vacía.</p>')+'</div></div><div><header class="section-head"><div><span class="eyebrow">02 / PRODUCCIÓN</span><h2>Tickets</h2></div><b>'+tickets.length+'</b></header><div class="panel-list">'+(tickets.map(ticketCard).join("")||'<p class="empty">No hay tickets.</p>')+'</div></div></section>';
   }
  }else if(state.tab==="orders"){
   const data=await Promise.all([api("/api/orders/recent"),api("/api/catalog/items")]),orders=data[0].orders||[],items=data[1].items||[];
   page.innerHTML=heading("VENTA Y RECEPCIÓN","Pedidos","El servidor calcula importes con el catálogo activo.")+'<section class="columns"><div class="panel"><header><div><span class="eyebrow">NUEVA ORDEN</span><h2>Agregar productos</h2></div><span class="pill">Precio de servidor</span></header><div class="product-picks">'+(items.map(i=>'<label><span><strong>'+esc(i.name)+'</strong><small>'+money(i.priceMinor,i.currency)+'</small></span><input data-qty="'+esc(i.productId)+'" type="number" min="0" max="99" value="0"></label>').join("")||'<p class="empty">No hay productos sincronizados.</p>')+'</div><footer><button class="button primary" data-action="submit-order" '+(!items.length?"disabled":"")+'>Crear orden →</button></footer></div><div class="panel"><header><div><span class="eyebrow">HISTORIAL</span><h2>Órdenes recientes</h2></div><b>'+orders.length+'</b></header><div class="panel-list">'+(orders.slice(0,35).map(x=>orderCard(x,false)).join("")||'<p class="empty">Aún no hay órdenes.</p>')+'</div></div></section>';
  }else if(state.tab==="catalog"){
   const data=await api("/api/catalog/items"),items=data.items||[];
   page.innerHTML=heading("PRODUCTOS","Catálogo","Lectura sincronizada desde el sistema de origen.")+'<section class="panel"><header><div><span class="eyebrow">CATÁLOGO ACTIVO</span><h2>Productos disponibles</h2></div><b>'+items.length+'</b></header><div class="table-wrap"><table><thead><tr><th>Producto</th><th>Precio</th><th>Versión</th><th>Moneda</th></tr></thead><tbody>'+(items.map(i=>'<tr><td><strong>'+esc(i.name)+'</strong><small>'+esc(i.productId)+'</small></td><td>'+money(i.priceMinor,i.currency)+'</td><td>'+esc(i.catalogVersion)+'</td><td>'+esc(i.currency)+'</td></tr>').join("")||'<tr><td colspan="4" class="empty">No hay productos activos.</td></tr>')+'</tbody></table></div></section>';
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
 state.user=null;state.scopes=[];state.scope=null;localStorage.removeItem("nodaltra-active-scope");showLogin();
}

root.addEventListener("submit",async event=>{
 if(event.target.id==="login-form"){
  event.preventDefault();const form=new FormData(event.target);
  try{
   const r=await api("/api/auth/login",{method:"POST",body:JSON.stringify({email:form.get("email"),password:form.get("password")})},false);
   state.user=r.user;state.scopes=r.scopes||[];
   const status=await api("/api/auth/bootstrap-status",{},false);
   if(!state.scopes.length&&status.bootstrapRequired&&status.bootstrapAvailable){showBootstrap();return;}
   if(!state.scopes.length){showNoAccess(status.bootstrapRequired);return;}
   chooseScope();renderShell();await loadTab();
  }catch(e){showLogin(e.message);}
 }
 if(event.target.id==="bootstrap-form"){
  event.preventDefault();const body=Object.fromEntries(new FormData(event.target).entries());
  try{
   await api("/api/platform/bootstrap",{method:"POST",body:JSON.stringify(body)});
   const identity=await api("/api/auth/me");state.user=identity.user;state.scopes=identity.scopes||[];
   if(!state.scopes.length)throw new Error("La inicialización terminó pero no devolvió una sucursal autorizada.");
   chooseScope();renderShell();await loadTab();toast("Organización inicializada.");
  }catch(e){toast(e.message,true);}
 }
});

root.addEventListener("click",async event=>{
 const tab=event.target.closest("[data-tab]");
 if(tab){state.tab=tab.dataset.tab;$$("[data-tab]").forEach(b=>b.classList.toggle("active",b===tab));await loadTab();return;}
 const action=event.target.closest("[data-action]");
 if(action){
  if(action.dataset.action==="logout")await logout();
  else if(action.dataset.action==="refresh")await loadTab();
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
 const accept=event.target.closest("[data-accept]");if(accept)await acceptOrder(accept);
 const ticket=event.target.closest("[data-ticket]");if(ticket)await transitionTicket(ticket);
 const revoke=event.target.closest("[data-revoke]");
 if(revoke&&confirm("¿Revocar esta terminal?")){
  try{await api("/api/devices/"+encodeURIComponent(revoke.dataset.revoke)+"/revoke",{method:"POST"});toast("Terminal revocada.");await loadTab();}
  catch(e){toast(e.message,true);}
 }
});

root.addEventListener("change",async event=>{
 if(event.target.id==="scope-select"){
  state.scope=state.scopes[Number(event.target.value)];
  localStorage.setItem("nodaltra-active-scope",JSON.stringify({tenantId:state.scope.tenantId,locationId:state.scope.locationId}));
  await loadTab();
 }
});

async function start(){
 showLogin();
 try{
  const identity=await api("/api/auth/me");
  state.user=identity.user;state.scopes=identity.scopes||[];
  if(state.scopes.length){chooseScope();renderShell();await loadTab();return;}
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