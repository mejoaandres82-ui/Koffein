import { initializeAuth } from './auth-ui.mjs';

const $ = selector => document.querySelector(selector);
const board = $('#kds-board');
const state = { filter: 'active', tickets: [], incomingOrders: [], deviceId: '', busy: new Set(), timer: null };
const labels = { queued: 'EN COLA', preparing: 'PREPARANDO', ready: 'LISTO', served: 'ENTREGADO', cancelled: 'CANCELADO' };
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const time = value => value ? new Intl.DateTimeFormat('es-MX',{hour:'2-digit',minute:'2-digit'}).format(new Date(value)) : '—';
const money = (minor,currency='MXN') => new Intl.NumberFormat('es-MX',{style:'currency',currency,maximumFractionDigits:2}).format(Number(minor||0)/100);
const ageMinutes = value => Math.max(0,Math.floor((Date.now()-Date.parse(value))/60000));
const ageLabel = value => { const n=ageMinutes(value); return n < 1 ? 'AHORA' : n < 60 ? n+' MIN' : Math.floor(n/60)+' H '+String(n%60).padStart(2,'0')+' M'; };
const toast = (message,error=false) => { const node=$('#kds-toast');node.textContent=message;node.classList.toggle('error',error);node.classList.add('show');window.clearTimeout(toast.timer);toast.timer=window.setTimeout(()=>node.classList.remove('show'),3200); };
const request = async (url,options={}) => {
  const response = await fetch(url,{credentials:'same-origin',cache:'no-store',...options,headers:{...(window.KOFFEIN_AUTH_HEADERS||{}),...(options.headers||{})}});
  const body = await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(body.message||body.error||'No se pudo completar la solicitud.');
  return body;
};
function render(){
  const active=state.tickets.filter(t=>['queued','preparing','ready'].includes(t.status));
  const count=status=>state.tickets.filter(t=>t.status===status).length;
  $('#stat-queued').textContent=count('queued');$('#stat-preparing').textContent=count('preparing');$('#stat-ready').textContent=count('ready');
  $('#stat-incoming').textContent=state.incomingOrders.length;
  $('#kds-incoming-count').textContent=state.incomingOrders.length;
  $('#count-active').textContent=active.length;$('#count-queued').textContent=count('queued');$('#count-preparing').textContent=count('preparing');$('#count-ready').textContent=count('ready');
  const shown=state.tickets.filter(t=>state.filter==='active'?['queued','preparing','ready'].includes(t.status):t.status===state.filter);
  if(!shown.length){board.innerHTML='<div class="kds-empty">No hay tickets en esta vista. La cola se actualizará automáticamente.</div>';return;}
  board.innerHTML=shown.map(ticket=>{
    const busy=state.busy.has(ticket.ticketId);
    const action=ticket.status==='queued'?['kitchen.ticket.start','Iniciar preparación']:ticket.status==='preparing'?['kitchen.ticket.ready','Marcar listo']:ticket.status==='ready'?['kitchen.ticket.serve','Confirmar entrega']:null;
    return `<article class="kds-ticket" data-status="${escapeHtml(ticket.status)}">
      <header class="kds-ticket-head"><div><strong>${escapeHtml(ticket.orderId)}</strong><small>ACEPTADO ${time(ticket.acceptedAt)} · ${escapeHtml(ticket.ticketId.slice(0,8))}</small></div><span class="kds-age">${ageLabel(ticket.acceptedAt)}</span></header>
      <div class="kds-ticket-lines">${(ticket.lines||[]).map(line=>`<div class="kds-line"><span class="kds-qty">${escapeHtml(line.quantity)}×</span><div><strong>${escapeHtml(line.name)}</strong><small>Partida ${escapeHtml(line.lineNumber)}</small></div></div>`).join('')}</div>
      <footer class="kds-ticket-foot"><span class="kds-state">${labels[ticket.status]||escapeHtml(ticket.status)}</span>${action?`<button type="button" data-ticket-action="${action[0]}" data-ticket-id="${escapeHtml(ticket.ticketId)}" ${busy||!state.deviceId?'disabled':''}>${busy?'Guardando…':action[1]}</button>`:''}</footer>
    </article>`;
  }).join('');
}
function renderIncoming(){
  const root=$('#kds-incoming-grid');
  if(!state.incomingOrders.length){root.innerHTML='<div class="kds-empty">No hay pedidos nuevos esperando aceptación o proyección.</div>';return;}
  root.innerHTML=state.incomingOrders.map(order=>{
    const waiting=order.status==='accepted';
    const busy=state.busy.has('order:'+order.orderId);
    const lines=(order.lines||[]).map(line=>'<div><span>'+escapeHtml(line.quantity)+'×</span><strong>'+escapeHtml(line.name)+'</strong></div>').join('');
    const footer=waiting?'<span class="kds-waiting">Esperando proyección del evento</span>':'<button type="button" data-order-accept="'+escapeHtml(order.orderId)+'" '+(busy||!state.deviceId?'disabled':'')+'>'+(busy?'Aceptando…':'Aceptar y enviar a cocina')+'</button>';
    return '<article class="kds-incoming-card"><header><div><strong>'+escapeHtml(order.orderId)+'</strong><small>'+(waiting?'ACEPTADO · ESPERANDO WORKER':'RECIBIDO')+' · '+time(order.createdAt)+'</small></div><b>'+money(order.totalMinor,order.currency||'MXN')+'</b></header><div class="kds-incoming-lines">'+lines+'</div><footer>'+footer+'</footer></article>';
  }).join('');
}
async function refresh(){
  try{
    const results=await Promise.all([request('/api/kitchen/tickets'),request('/api/kitchen/incoming-orders')]);
    state.tickets=Array.isArray(results[0].tickets)?results[0].tickets:[];
    state.incomingOrders=Array.isArray(results[1].incomingOrders)?results[1].incomingOrders:[];
    $('#kds-sync').textContent='Sincronizado · '+time(new Date().toISOString());$('#kds-sync').className='kds-sync ok';
    render();renderIncoming();
  }catch(error){
    $('#kds-sync').textContent='Sin conexión';$('#kds-sync').className='kds-sync error';
    if(error.message.includes('AUTHENTICATION_REQUIRED')) { $('#kds-sync').textContent='Sesión expirada'; }
    board.innerHTML='<div class="kds-empty">'+escapeHtml(error.message)+'<br><br>Comprueba la sesión y la conexión PostgreSQL del servidor.</div>';
    $('#kds-incoming-grid').innerHTML='<div class="kds-empty">Cola de recepción no disponible.</div>'; 
  }
}
async function acceptIncomingOrder(orderId){
  if(!state.deviceId){toast('Vincula primero un dispositivo registrado.',true);return;}
  const order=state.incomingOrders.find(item=>item.orderId===orderId);if(!order||order.status!=='received')return;
  const key='order:'+orderId;state.busy.add(key);renderIncoming();
  const envelope={schemaVersion:1,requestId:crypto.randomUUID(),deviceId:state.deviceId,aggregateType:'order',aggregateId:orderId,expectedVersion:Number(order.aggregateVersion||0),commandType:'order.accept',occurredAt:new Date().toISOString(),payload:{}};
  try{
    const result=await request('/api/commands',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(envelope)});
    if(result.outcome!=='accepted')toast('El pedido cambió de versión. Se actualizó la cola; vuelve a intentar.',true);
    else toast('Pedido aceptado. Esperando que el worker lo proyecte a cocina.');
  }catch(error){toast(error.message,true);}
  finally{state.busy.delete(key);await refresh();}
}
async function sendTransition(ticketId,commandType){
  if(!state.deviceId){toast('Vincula primero un dispositivo registrado.',true);return;}
  const ticket=state.tickets.find(item=>item.ticketId===ticketId);if(!ticket)return;
  state.busy.add(ticketId);render();
  const envelope={schemaVersion:1,requestId:crypto.randomUUID(),deviceId:state.deviceId,aggregateType:'kitchen_ticket',aggregateId:ticket.ticketId,expectedVersion:Number(ticket.aggregateVersion||0),commandType,occurredAt:new Date().toISOString(),payload:{}};
  try{
    const result=await request('/api/commands',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(envelope)});
    if(result.outcome!=='accepted'){toast('Conflicto de versión. Se actualizó la cola; vuelve a intentar.',true);}
    else toast(labels[result.data?.status]||'Estado actualizado.');
  }catch(error){toast(error.message,true);}
  finally{state.busy.delete(ticketId);await refresh();}
}
$('#kds-incoming-grid').addEventListener('click',event=>{
  const button=event.target.closest('[data-order-accept]');if(button)acceptIncomingOrder(button.dataset.orderAccept);
});
$('#kds-board').addEventListener('click',event=>{
  const button=event.target.closest('[data-ticket-action]');if(button)sendTransition(button.dataset.ticketId,button.dataset.ticketAction);
});
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{
  state.filter=button.dataset.filter;document.querySelectorAll('[data-filter]').forEach(item=>item.classList.toggle('active',item===button));render();
}));
$('#kds-refresh').addEventListener('click',refresh);
$('#kds-use-device').addEventListener('click',()=>{
  const deviceId=$('#kds-device-id').value.trim();
  if(!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(deviceId)){toast('Introduce un ID de dispositivo válido.',true);return;}
  state.deviceId=deviceId;localStorage.setItem('nodaltra-kds-device-id',deviceId);
  $('#kds-device-status').textContent='ID configurado. El servidor verificará que la terminal esté registrada y activa al enviar el primer comando.';
  toast('Terminal configurada; validación de servidor pendiente.');render();
});
$('#kds-new-device').addEventListener('click',()=>{
  const deviceId='kds-'+crypto.randomUUID().slice(0,8);
  $('#kds-device-id').value=deviceId;state.deviceId='';localStorage.setItem('nodaltra-kds-device-id',deviceId);
  $('#kds-device-status').textContent='Nuevo ID generado. Regístralo con una cuenta propietaria o usa un ID que ya esté registrado.';
  render();
});
$('#kds-device-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const input=$('#kds-device-id');const deviceId=input.value.trim();const status=$('#kds-device-status');
  if(!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(deviceId)){status.textContent='Formato de ID inválido.';return;}
  try{
    const result=await request('/api/devices/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId})});
    state.deviceId=deviceId;localStorage.setItem('nodaltra-kds-device-id',deviceId);
    status.textContent=result.alreadyRegistered?'Terminal existente vinculado.':'Terminal registrado y vinculado.';
    toast('Terminal listo para enviar comandos.');
    render();
  }catch(error){status.textContent=error.message+' Si tu rol no administra dispositivos, solicita al propietario que lo registre.';toast(error.message,true);}
});
function tick(){ $('#kds-clock').textContent=new Intl.DateTimeFormat('es-MX',{hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date()); }
try{
  const auth=await request('/api/auth/bootstrap-status');
  if(!auth.authRequired) throw new Error('Autenticación obligatoria no está activada. El KDS conectado permanece bloqueado por seguridad.');
  await initializeAuth();
  const saved=localStorage.getItem('nodaltra-kds-device-id')||('kds-'+crypto.randomUUID().slice(0,8));
  state.deviceId=saved;$('#kds-device-id').value=saved;localStorage.setItem('nodaltra-kds-device-id',saved);$('#kds-device-status').textContent='ID local cargado. El servidor verificará que la terminal esté registrada y activa al enviar comandos.';
  const identity=await request('/api/auth/me');
  const activeScope=identity.scopes?.find(scope=>scope.tenantId===window.KOFFEIN_AUTH_HEADERS?.['x-tenant-id']&&scope.locationId===window.KOFFEIN_AUTH_HEADERS?.['x-location-id']);
  $('#kds-location-label').textContent=activeScope?.locationName||'Sucursal autenticada';
  await refresh();
  state.timer=window.setInterval(refresh,8000);
}catch(error){
  $('#kds-sync').textContent='Bloqueado';$('#kds-sync').className='kds-sync error';
  board.innerHTML='<div class="kds-empty">'+escapeHtml(error.message)+'</div>';
}
tick();window.setInterval(tick,1000);
window.addEventListener('beforeunload',()=>window.clearInterval(state.timer));
