import { readBackupFile } from './backup.mjs';
import { initializeAuth } from './auth-ui.mjs';

await initializeAuth();

/* Koffein Control MVP — local demo runtime.
 * Every record is marked demo and remains on this browser/device.
 * No gateway, tax calculation, remote API, or hardware integration is present.
 */
(() => {
  'use strict';

  const DB_NAME = 'koffein-control-local';
  const DB_VERSION = 1;
  const STORE_NAME = 'workspace';
  const STATE_KEY = 'primary';
  const LS_KEY = 'koffein-control-local-v1';
  const BRANCH_ID = 'branch-queretaro-demo';
  const ACTOR_ID = 'operator-demo';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const id = prefix => `${prefix}-${(crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`).replaceAll('-', '').slice(0, 12)}`;
  const now = () => new Date().toISOString();
  const money = minor => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 }).format((Number(minor) || 0) / 100);
  const number = (value, digits = 2) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: digits }).format(Number(value) || 0);
  const dateTime = value => value ? new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' }).format(new Date(value)) : '—';
  const shortTime = value => value ? new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : '—';
  const clone = value => typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));

  const productCatalog = [
    { id:'espresso', name:'Espresso doble', category:'Café', priceMinor:4200, station:'bar', recipeId:'recipe-espresso' },
    { id:'americano', name:'Americano', category:'Café', priceMinor:4900, station:'bar', recipeId:'recipe-americano' },
    { id:'latte', name:'Latte', category:'Café', priceMinor:6400, station:'bar', recipeId:'recipe-latte' },
    { id:'coldbrew', name:'Cold Brew', category:'Café frío', priceMinor:6900, station:'bar', recipeId:'recipe-coldbrew' },
    { id:'matcha', name:'Matcha latte', category:'Otras bebidas', priceMinor:7600, station:'bar', recipeId:'recipe-matcha' },
    { id:'chai', name:'Chai latte', category:'Otras bebidas', priceMinor:7200, station:'bar', recipeId:'recipe-chai' },
    { id:'bagel', name:'Bagel de la casa', category:'Alimentos', priceMinor:8900, station:'kitchen', recipeId:'recipe-bagel' },
    { id:'cookie', name:'Galleta de temporada', category:'Panadería', priceMinor:4800, station:'kitchen', recipeId:'recipe-cookie' },
    { id:'brownie', name:'Brownie', category:'Panadería', priceMinor:5600, station:'kitchen', recipeId:'recipe-brownie' }
  ];

  function seedState() {
    const stamp = now();
    const ingredients = [
      { id:'ing-beans', name:'Café espresso (grano)', category:'Café', unit:'g', stock:8400, minimum:1800, unitCostMinor:62, status:'pending' },
      { id:'ing-milk', name:'Leche entera', category:'Lácteos', unit:'L', stock:7.5, minimum:3, unitCostMinor:2850, status:'pending' },
      { id:'ing-oat', name:'Bebida de avena', category:'Alternativas', unit:'L', stock:2.2, minimum:2.5, unitCostMinor:5200, status:'pending' },
      { id:'ing-matcha', name:'Matcha', category:'Té', unit:'g', stock:210, minimum:120, unitCostMinor:185, status:'pending' },
      { id:'ing-chai', name:'Concentrado chai', category:'Té', unit:'ml', stock:850, minimum:300, unitCostMinor:8, status:'pending' },
      { id:'ing-cups', name:'Vaso para bebidas', category:'Empaque', unit:'pza', stock:38, minimum:45, unitCostMinor:390, status:'pending' },
      { id:'ing-bagel', name:'Bagel', category:'Panadería', unit:'pza', stock:14, minimum:8, unitCostMinor:2400, status:'pending' },
      { id:'ing-cookie', name:'Galleta', category:'Panadería', unit:'pza', stock:18, minimum:8, unitCostMinor:1900, status:'pending' },
      { id:'ing-brownie', name:'Brownie listo', category:'Panadería', unit:'pza', stock:10, minimum:5, unitCostMinor:2600, status:'pending' },
      { id:'ing-syrup', name:'Jarabe simple', category:'Barra', unit:'ml', stock:900, minimum:250, unitCostMinor:3, status:'pending' }
    ];
    const recipes = [
      { id:'recipe-espresso', productId:'espresso', name:'Espresso doble', version:1, lines:[['ing-beans',18],['ing-cups',1]] },
      { id:'recipe-americano', productId:'americano', name:'Americano', version:1, lines:[['ing-beans',18],['ing-cups',1]] },
      { id:'recipe-latte', productId:'latte', name:'Latte', version:1, lines:[['ing-beans',18],['ing-milk',.22],['ing-cups',1]] },
      { id:'recipe-coldbrew', productId:'coldbrew', name:'Cold Brew', version:1, lines:[['ing-beans',22],['ing-cups',1]] },
      { id:'recipe-matcha', productId:'matcha', name:'Matcha latte', version:1, lines:[['ing-matcha',3],['ing-milk',.22],['ing-cups',1]] },
      { id:'recipe-chai', productId:'chai', name:'Chai latte', version:1, lines:[['ing-chai',35],['ing-milk',.2],['ing-cups',1]] },
      { id:'recipe-bagel', productId:'bagel', name:'Bagel de la casa', version:1, lines:[['ing-bagel',1]] },
      { id:'recipe-cookie', productId:'cookie', name:'Galleta de temporada', version:1, lines:[['ing-cookie',1]] },
      { id:'recipe-brownie', productId:'brownie', name:'Brownie', version:1, lines:[['ing-brownie',1]] }
    ];
    const suppliers = [
      { id:'sup-dairy-demo', name:'Lácteos del Centro · demo', contact:'Proveedor de ejemplo', phone:'', status:'pending_review' },
      { id:'sup-pack-demo', name:'Empaques Querétaro · demo', contact:'Proveedor de ejemplo', phone:'', status:'pending_review' },
      { id:'sup-coffee-demo', name:'Insumos de barra · demo', contact:'Proveedor de ejemplo', phone:'', status:'pending_review' }
    ];
    const orders = [
      { id:'KX-DEMO-104', table:'MESA 02', orderType:'dine_in', channel:'pos', state:'in_preparation', paymentState:'pending', createdAt:new Date(Date.now()-11*60000).toISOString(), totalMinor:19200, lines:[{ id:'l-104-1',productId:'latte',name:'Latte',quantity:2,unitPriceMinor:6400,lineTotalMinor:12800,station:'bar'},{id:'l-104-2',productId:'cookie',name:'Galleta de temporada',quantity:1,unitPriceMinor:4800,lineTotalMinor:4800,station:'kitchen'}], ticketState:'preparing', demo:true },
      { id:'KX-DEMO-105', table:'PARA LLEVAR', orderType:'pickup', channel:'pos', state:'ready', paymentState:'pending', createdAt:new Date(Date.now()-6*60000).toISOString(), totalMinor:11800, lines:[{id:'l-105-1',productId:'matcha',name:'Matcha latte',quantity:1,unitPriceMinor:7600,lineTotalMinor:7600,station:'bar'},{id:'l-105-2',productId:'cookie',name:'Galleta de temporada',quantity:1,unitPriceMinor:4200,lineTotalMinor:4200,station:'kitchen'}], ticketState:'ready', demo:true },
      { id:'KX-DEMO-103', table:'MESA 01', orderType:'dine_in', channel:'pos', state:'completed', paymentState:'captured', createdAt:new Date(Date.now()-72*60000).toISOString(), totalMinor:13200, lines:[{id:'l-103-1',productId:'americano',name:'Americano',quantity:1,unitPriceMinor:4900,lineTotalMinor:4900,station:'bar'},{id:'l-103-2',productId:'bagel',name:'Bagel de la casa',quantity:1,unitPriceMinor:8300,lineTotalMinor:8300,station:'kitchen'}], ticketState:'served', demo:true }
    ];
    const purchaseOrders = [
      { id:'OC-DEMO-021', supplierId:'sup-dairy-demo', status:'ordered', createdAt:new Date(Date.now()-86400000).toISOString(), expectedAt:new Date(Date.now()+86400000).toISOString(), lines:[{id:'pol-021-1',ingredientId:'ing-milk',description:'Leche entera',orderedQuantity:8,receivedQuantity:0,rejectedQuantity:0,purchaseUnitId:'L',unitPriceMinor:2850,lineTotalMinor:22800}], totalMinor:22800, demo:true }
    ];
    return {
      schemaVersion:1, branchId:BRANCH_ID, branchName:'Koffein · Sucursal demo', demo:true,
      ingredients, suppliers, recipes, products:productCatalog.map(p=>({...p})), orders, purchaseOrders,
      stockMovements:[], cashMovements:[], cashShift:null, cashShifts:[], wasteRecords:[], audit:[
        {id:'audit-seed-1',at:stamp,actor:'Sistema demo',action:'Workspace de demostración inicializado',details:'Se cargaron registros ficticios. No representan operaciones reales.'}
      ], recentSales:[14800,19200,12400,21300,17600,13200,19200]
    };
  }

  let state = null;
  let cart = [];
  let currentView = 'resumen';
  let storageMode = 'loading';
  let db = null;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB no disponible'));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('No se pudo abrir IndexedDB'));
    });
  }
  function idbRead(database) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).get(STATE_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }
  function idbWrite(database, value) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('No se pudo guardar'));
      tx.onabort = () => reject(tx.error || new Error('Guardado cancelado'));
    });
  }
  let workspaceVersion = 0;
  let sqliteMode = false;
  let browserOnlyMode = false;

  async function cacheLocalState() {
    if (db) {
      try { await idbWrite(db, state); return; }
      catch (error) { console.warn('IndexedDB cache failed', error); }
    }
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
    catch (error) { console.warn('localStorage cache failed', error); }
  }

  async function saveWorkspaceToSqlite() {
    const response = await fetch('/api/workspace', {
      method:'PUT',
      headers:{'content-type':'application/json',...(window.KOFFEIN_AUTH_HEADERS||{})},
      cache:'no-store',
      body:JSON.stringify({
        branchId:state.branchId, branchName:state.branchName,
        expectedVersion:workspaceVersion, state
      })
    });
    const result = await response.json().catch(()=>({}));
    if (response.status === 409) {
      throw new Error('Otra sesión modificó el workspace. Se rechazó este cambio para no sobrescribir datos; recarga Control y vuelve a intentarlo.');
    }
    if (!response.ok) throw new Error(result.message || 'SQLite no pudo guardar el workspace.');
    workspaceVersion = result.version;
    return result;
  }

  async function loadState() {
    let localState = null;
    try {
      db = await openDatabase();
      const stored = await idbRead(db);
      if (stored && stored.schemaVersion === 1) localState = stored;
    } catch (error) {
      try {
        const stored = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
        if (stored && stored.schemaVersion === 1) localState = stored;
      } catch (_) {}
    }

    try {
      const query = new URLSearchParams({branchId:BRANCH_ID,branchName:'Koffein · Sucursal demo'});
      const response = await fetch(`/api/workspace?${query}`, {cache:'no-store',headers:window.KOFFEIN_AUTH_HEADERS||{}});
      if (!response.ok) throw new Error('SQLite local no disponible.');
      const remote = await response.json();
      sqliteMode = true;
      browserOnlyMode = false;
      workspaceVersion = remote.version;
      if (remote.state && remote.state.schemaVersion === 1) {
        state = remote.state;
      } else {
        state = localState || seedState();
        await saveWorkspaceToSqlite();
      }
      await cacheLocalState();
      storageMode = 'SQLite local';
    } catch (error) {
      state = localState || seedState();
      sqliteMode = false;
      browserOnlyMode = true;
      storageMode = 'Solo lectura · SQLite desconectado';
      toast('No se pudo conectar con la base local. Puedes consultar la última copia, pero las operaciones están bloqueadas para evitar datos divergentes.', 'error');
    }
    $('#storage-status').textContent = storageMode;
    render();
  }

  async function persist() {
    if (sqliteMode) {
      await saveWorkspaceToSqlite();
      await cacheLocalState();
      $('#storage-status').textContent = 'SQLite local · guardado';
      return;
    }
    if (browserOnlyMode) {
      throw new Error('SQLite local está desconectado. La operación no se guardó; inicia el servidor local y recarga Control.');
    }
    throw new Error('No hay un almacenamiento operativo disponible.');
  }
  async function commit(action, details, mutate, successMessage) {
    const previous = state;
    const draft = clone(state);
    mutate(draft);
    draft.audit.unshift({ id:id('audit'), at:now(), actor:'Operador demo', action, details:details || 'Acción en entorno de demostración.' });
    draft.audit = draft.audit.slice(0, 250);
    state = draft;
    try { await persist(); }
    catch (error) { state = previous; throw error; }
    render();
    if (successMessage) toast(successMessage);
  }

  function toast(message, type = 'success') {
    const node = document.createElement('div');
    node.className = `toast ${type === 'error' ? 'error' : ''}`;
    node.textContent = message;
    $('#toast-region').append(node);
    setTimeout(() => node.remove(), 3800);
  }
  function statusPill(label, tone = 'neutral') { return `<span class="status ${tone}">${escapeHtml(label)}</span>`; }
  function button(label, action, idValue, style = 'small') { return `<button class="button ${style}" data-action="${escapeHtml(action)}" data-id="${escapeHtml(idValue || '')}">${label}</button>`; }
  function pageHead(kicker, title, subtitle, actions = '') {
    return `<div class="page-head"><div><div class="page-kicker">${kicker}</div><h1>${title}</h1><p>${subtitle}</p></div><div class="head-actions">${actions}</div></div>`;
  }
  function auditCountToday() { const today = new Date().toDateString(); return state.audit.filter(item => new Date(item.at).toDateString() === today).length; }
  function lowStockItems() { return state.ingredients.filter(item => Number(item.stock) <= Number(item.minimum)); }
  function openOrders() { return state.orders.filter(order => !['completed','cancelled'].includes(order.state)); }
  function pendingPurchases() { return state.purchaseOrders.filter(po => !['received','cancelled'].includes(po.status)); }
  function orderStateLabel(value) { return ({accepted:'Aceptado',in_preparation:'En preparación',ready:'Listo',served:'Entregado',completed:'Cerrado',cancelled:'Cancelado'})[value] || value; }
  function poStateLabel(value) { return ({draft:'Borrador',submitted:'Enviada a aprobación',approved:'Aprobada',ordered:'Orden emitida',partially_received:'Recepción parcial',received:'Recibida',cancelled:'Cancelada'})[value] || value; }
  function poTone(value) { return value === 'received' ? 'green' : ['approved','ordered','submitted','partially_received'].includes(value) ? 'warning' : 'neutral'; }
  function orderTone(value) { return value === 'ready' || value === 'completed' ? 'green' : value === 'in_preparation' ? 'warning' : 'neutral'; }
  function lineStation(line) { return line.station === 'kitchen' ? 'COCINA' : 'BARRA'; }

  function render() {
    if (!state) return;
    const viewNames = {resumen:'RESUMEN',servicio:'SERVICIO / POS',cocina:'BARRA & COCINA',inventario:'INVENTARIO',compras:'COMPRAS',recetas:'RECETAS & COSTOS',caja:'CAJA',auditoria:'AUDITORÍA',manual:'MANUAL OPERATIVO'};
    $('#breadcrumb-current').textContent = viewNames[currentView] || 'RESUMEN';
    $$('.nav-link').forEach(link => link.classList.toggle('active', link.dataset.view === currentView));
    $('#nav-kitchen-count').textContent = state.orders.filter(o => !['completed','cancelled','served'].includes(o.state)).length;
    $('#nav-stock-alert').style.display = lowStockItems().length ? 'block' : 'none';
    const renderers = {resumen:renderOverview,servicio:renderService,cocina:renderKitchen,inventario:renderInventory,compras:renderPurchases,recetas:renderRecipes,caja:renderCash,auditoria:renderAudit,manual:renderManual};
    $('#view-root').innerHTML = (renderers[currentView] || renderOverview)();
    bindViewEvents();
  }

  function renderOverview() {
    const closedToday = state.orders.filter(o => o.state === 'completed' && o.paymentState === 'captured' && new Date(o.createdAt).toDateString() === new Date().toDateString());
    const sales = closedToday.reduce((sum, order) => sum + order.totalMinor, 0);
    const open = openOrders();
    const low = lowStockItems();
    const pending = pendingPurchases();
    const bars = state.recentSales || [12000,15000,11000,18000,14000,19000,16000];
    const max = Math.max(...bars, 1);
    const days = ['L','M','M','J','V','S','D'];
    return `${pageHead('CONTROL DE OPERACIÓN · HOY', 'El turno, bajo control.', 'Vista general de la sucursal. Indicadores alimentados por los registros locales de demostración.', `${button('Abrir POS →','go-service','','primary')}${button('Registrar merma','waste','','ghost')}`)}
      <div class="grid metric-grid">
        <article class="metric-card"><div class="metric-top"><span>VENTA CERRADA HOY</span><span>↗</span></div><div class="metric-number">${money(sales)}</div><div class="metric-foot">${closedToday.length} cuentas demo pagadas</div></article>
        <article class="metric-card"><div class="metric-top"><span>ÓRDENES ACTIVAS</span><span>⌁</span></div><div class="metric-number">${String(open.length).padStart(2,'0')}</div><div class="metric-foot"><em>${open.filter(o=>o.state==='ready').length} listas</em> · ${open.filter(o=>o.state==='in_preparation').length} en preparación</div></article>
        <article class="metric-card"><div class="metric-top"><span>INSUMOS EN ALERTA</span><span>!</span></div><div class="metric-number">${String(low.length).padStart(2,'0')}</div><div class="metric-foot">De ${state.ingredients.length} insumos en catálogo demo</div></article>
        <article class="metric-card"><div class="metric-top"><span>COMPRAS PENDIENTES</span><span>⇄</span></div><div class="metric-number">${String(pending.length).padStart(2,'0')}</div><div class="metric-foot">${pending.reduce((s,p)=>s+p.totalMinor,0) ? money(pending.reduce((s,p)=>s+p.totalMinor,0))+' comprometidos' : 'Sin órdenes abiertas'}</div></article>
      </div>
      <div class="grid overview-grid">
        <section class="panel"><div class="panel-head"><div><h2>Ritmo de ventas</h2><p>Serie ilustrativa del workspace demo · no es reporte contable</p></div><span class="tiny-label">ÚLTIMOS 7 DÍAS</span></div><div class="chart-bars">${bars.map((value,index)=>`<div class="chart-col"><i style="height:${Math.max(5,(value/max)*100)}%"></i><span>${days[index]}</span></div>`).join('')}</div><div class="chart-caption"><span>Actividad de muestra</span><span class="mono">MXN · valores ficticios</span></div></section>
        <section class="panel"><div class="panel-head"><div><h2>Atención operativa</h2><p>Prioridades para el equipo</p></div><span class="tiny-label">${low.length+pending.length+open.length} EVENTOS</span></div><div class="alert-list">
          ${low.length ? low.slice(0,3).map(item=>`<div class="alert-item"><span class="alert-symbol red">!</span><div class="alert-copy"><strong>${escapeHtml(item.name)}</strong><small>${number(item.stock)} ${escapeHtml(item.unit)} disponibles · mínimo ${number(item.minimum)} ${escapeHtml(item.unit)}</small><a href="#inventario" data-action="go-inventory">Revisar inventario →</a></div></div>`).join('') : `<div class="alert-item"><span class="alert-symbol green">✓</span><div class="alert-copy"><strong>Sin faltantes críticos</strong><small>Todos los artículos están por encima del mínimo demo.</small></div></div>`}
          ${pending.length ? `<div class="alert-item"><span class="alert-symbol">⇄</span><div class="alert-copy"><strong>${pending.length} compra(s) por recibir</strong><small>Hay abastecimiento abierto que necesita seguimiento.</small><a href="#compras" data-action="go-purchases">Abrir compras →</a></div></div>` : ''}
          ${open.length ? `<div class="alert-item"><span class="alert-symbol green">⌁</span><div class="alert-copy"><strong>${open.length} órdenes en curso</strong><small>Revisa los tickets y confirma la entrega en barra/cocina.</small><a href="#cocina" data-action="go-kitchen">Abrir KDS →</a></div></div>` : ''}
        </div></section>
      </div>
      <div class="grid lower-grid">
        <section class="table-panel"><div class="table-title"><h2>Actividad de servicio</h2><button class="button small ghost" data-action="go-service">Ver POS →</button></div>${renderOrdersTable(state.orders.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,5),false)}</section>
        <section class="panel"><div class="panel-head"><div><h2>Registro reciente</h2><p>Últimos eventos trazables</p></div><span class="tiny-label">${auditCountToday()} HOY</span></div><div class="audit-list">${state.audit.slice(0,4).map(item=>`<div class="audit-row" style="grid-template-columns:70px 1fr"><div class="audit-time">${shortTime(item.at)}</div><div class="audit-description"><strong>${escapeHtml(item.action)}</strong><small>${escapeHtml(item.details)}</small></div></div>`).join('')}</div></section>
      </div>`;
  }

  function renderOrdersTable(orders, actions = true) {
    if (!orders.length) return '<div class="empty-state">Todavía no hay órdenes registradas.</div>';
    return `<div class="table-wrap"><table><thead><tr><th>ORDEN</th><th>ORIGEN / MESA</th><th>ESTADO</th><th>TOTAL DEMO</th>${actions?'<th></th>':''}</tr></thead><tbody>${orders.map(order=>`<tr><td><span class="cell-main">${escapeHtml(order.id)}</span><span class="cell-sub">${dateTime(order.createdAt)}</span></td><td>${escapeHtml(order.table || (order.orderType==='pickup'?'Para llevar':'Mostrador'))}<span class="cell-sub">${order.channel==='menu_qr'?'QR':'POS demo'}</span></td><td>${statusPill(orderStateLabel(order.state),orderTone(order.state))}</td><td class="mono">${money(order.totalMinor)}</td>${actions?`<td>${order.state==='ready'?button('Entregar','serve',order.id):order.paymentState!=='captured' && order.state!=='cancelled'?button('Cobrar demo','pay',order.id):button('Detalle','detail',order.id,'ghost small')}</td>`:''}</tr>`).join('')}</tbody></table></div>`;
  }

  function renderService() {
    const grouped = [...new Set(state.products.map(p=>p.category))];
    return `${pageHead('PUNTO DE VENTA · SERVICIO', 'Cada pedido, en su sitio.', 'Crea órdenes de demostración para mesa, mostrador o para llevar.', `${button('Ver órdenes activas','go-orders','','ghost')}`)}
      <div class="service-layout"><div>
        <div class="toolbar"><input id="product-search" class="search-field" placeholder="Buscar en catálogo demo…" aria-label="Buscar producto"/><select id="product-category"><option value="all">Todas las categorías</option>${grouped.map(group=>`<option>${escapeHtml(group)}</option>`).join('')}</select></div>
        <div class="product-grid" id="product-grid">${renderProductTiles()}</div>
      </div>
      <section class="panel cart-panel"><div class="panel-head"><div><h2>Nueva orden</h2><p>Carrito de prueba · precios ficticios</p></div><span class="tiny-label">POS / DEMO</span></div>
        <div class="field" style="margin-bottom:12px"><label for="order-table">MESA / REFERENCIA</label><input id="order-table" placeholder="Ej. Mesa 04 o Mostrador" value="MOSTRADOR"/></div>
        <div class="field" style="margin-bottom:14px"><label for="order-type">TIPO DE SERVICIO</label><select id="order-type"><option value="dine_in">Consumo en local</option><option value="pickup">Para llevar</option></select></div>
        <div class="cart-lines" id="cart-lines">${renderCart()}</div>
        <div class="cart-total"><span>Total demo</span><strong>${money(cart.reduce((sum,line)=>sum+line.quantity*line.priceMinor,0))}</strong></div>
        <button class="button primary" style="width:100%" id="create-order" ${cart.length?'':'disabled'}>Crear orden de prueba →</button>
        <p class="muted" style="font-size:9px;line-height:1.5;margin:10px 0 0">Crear una orden solo afecta a este navegador. No envía tickets a impresoras ni genera un cobro real.</p>
      </section></div>
      <div class="section-heading" id="orders-heading"><h2>Órdenes recientes</h2><small>${state.orders.length} REGISTROS DEMO</small></div><section class="table-panel">${renderOrdersTable(state.orders.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),true)}</section>`;
  }
  function renderProductTiles() {
    const search = ($('#product-search')?.value || '').trim().toLowerCase();
    const category = $('#product-category')?.value || 'all';
    return state.products.filter(p=>(category==='all'||p.category===category)&&(!search||p.name.toLowerCase().includes(search))).map(product=>`<button class="product-tile" data-action="add-cart" data-id="${escapeHtml(product.id)}"><span class="product-code">${escapeHtml(product.category.toUpperCase())}</span><strong>${escapeHtml(product.name)}</strong><small>Agregar a la orden</small><span class="product-price">${money(product.priceMinor)}</span></button>`).join('') || '<div class="empty-state">No hay coincidencias en el catálogo.</div>';
  }
  function renderCart() {
    if (!cart.length) return '<div class="empty-state">Selecciona un producto para iniciar la orden.</div>';
    return cart.map(line=>`<div class="cart-line"><div><strong>${escapeHtml(line.name)}</strong><small>${money(line.priceMinor)} c/u</small></div><div class="qty-controls"><button data-action="cart-dec" data-id="${escapeHtml(line.productId)}" aria-label="Restar">−</button><span class="mono">${line.quantity}</span><button data-action="cart-inc" data-id="${escapeHtml(line.productId)}" aria-label="Sumar">+</button></div></div>`).join('');
  }

  function renderKitchen() {
    const open = state.orders.filter(order=>!['completed','cancelled','served'].includes(order.state));
    const groups = [
      { key:'queued', label:'EN COLA', tone:'neutral' },
      { key:'preparing', label:'EN PREPARACIÓN', tone:'warning' },
      { key:'ready', label:'LISTO PARA ENTREGAR', tone:'green' }
    ];
    return `${pageHead('KITCHEN DISPLAY SYSTEM · KDS', 'La preparación tiene ritmo.', 'Tablero operativo de tickets. Cambia el estado al ritmo real de barra y cocina.', `${button('Ir a POS →','go-service','','primary')}`)}
      <div class="callout"><strong>DEMO:</strong> Los tickets y tiempos son ilustrativos. Este tablero todavía no se comunica con una pantalla KDS física, impresoras o una red LAN.</div>
      <div class="kitchen-board">${groups.map(group=>{
        const orders = open.filter(order=>order.ticketState===group.key);
        return `<section class="kitchen-column"><div class="kitchen-column-head"><span>${group.label}</span>${statusPill(`${orders.length} TICKETS`,group.tone)}</div>${orders.length?orders.map(order=>`<article class="ticket"><div class="ticket-top"><strong>${escapeHtml(order.id)}</strong><span>${shortTime(order.createdAt)}</span></div><h3>${escapeHtml(order.table || 'Mostrador')}</h3><div class="ticket-lines">${order.lines.map(line=>`${line.quantity} × ${escapeHtml(line.name)} <span class="muted">· ${lineStation(line)}</span>`).join('<br>')}</div><div class="ticket-foot"><small>${order.orderType==='pickup'?'PARA LLEVAR':'EN LOCAL'}</small>${group.key==='queued'?button('Iniciar','ticket-start',order.id):group.key==='preparing'?button('Marcar listo','ticket-ready',order.id,'primary small'):button('Entregar','serve',order.id,'primary small')}</div></article>`).join(''):'<div class="empty-state">Sin tickets en esta etapa.</div>'}</section>`;
      }).join('')}</div>
      <div class="section-heading"><h2>Historial del servicio</h2><small>ÓRDENES CERRADAS / CANCELADAS</small></div><section class="table-panel">${renderOrdersTable(state.orders.filter(o=>['completed','cancelled'].includes(o.state)).slice(0,8),false)}</section>`;
  }

  function renderInventory() {
    const movements = state.stockMovements.slice(0,12);
    return `${pageHead('CONTROL DE INSUMOS · STOCK LEDGER', 'Lo que entra y sale, queda escrito.', 'Inventario de demostración por unidad base. Cada ajuste genera un movimiento trazable.', `${button('Registrar entrada','stock-in','','primary')}${button('Registrar merma','waste','','ghost')}`)}
      <div class="callout"><strong>REGLA:</strong> No edites saldos históricos. Las entradas, mermas y ajustes deben registrarse como movimientos con cantidad, motivo y responsable. Valores de inventario ficticios hasta hacer conteo físico.</div>
      <div class="toolbar"><input class="search-field" id="stock-search" placeholder="Buscar insumo…"/><select id="stock-filter"><option value="all">Todos los estados</option><option value="low">En mínimo o debajo</option><option value="ok">Por encima del mínimo</option></select></div>
      <div class="grid stock-grid" id="stock-grid">${renderStockCards()}</div>
      <div class="section-heading"><h2>Libro de movimientos</h2><small>${state.stockMovements.length} EVENTOS</small></div><section class="table-panel">${renderMovementTable(movements)}</section>`;
  }
  function renderStockCards() {
    const search = ($('#stock-search')?.value || '').toLowerCase();
    const filter = $('#stock-filter')?.value || 'all';
    return state.ingredients.filter(item=>item.name.toLowerCase().includes(search)).filter(item=>filter==='all'||(filter==='low'?item.stock<=item.minimum:item.stock>item.minimum)).map(item=>{
      const ratio = item.minimum > 0 ? Math.min(100,item.stock/(item.minimum*2)*100) : 100;
      const low = item.stock <= item.minimum;
      return `<article class="stock-card"><div class="stock-card-top"><span class="tiny-label">${escapeHtml(item.category.toUpperCase())}</span>${statusPill(low?'REORDEN':'EN RANGO',low?'danger':'green')}</div><strong>${escapeHtml(item.name)}</strong><small>UNIDAD BASE · ${escapeHtml(item.unit)}</small><div class="stock-quantity">${number(item.stock)} <span class="muted" style="font-size:11px">${escapeHtml(item.unit)}</span></div><div class="stock-bar"><i class="${low?'low':''}" style="width:${ratio}%"></i></div><small style="display:block;margin-top:6px">Mínimo ${number(item.minimum)} ${escapeHtml(item.unit)} · Costo demo ${money(item.unitCostMinor)}/${escapeHtml(item.unit)}</small><button class="button small ghost" data-action="stock-in" data-id="${escapeHtml(item.id)}">Registrar entrada</button> <button class="button small ghost" data-action="waste-one" data-id="${escapeHtml(item.id)}">Merma</button></article>`;
    }).join('') || '<div class="empty-state">No hay insumos con ese filtro.</div>';
  }
  function renderMovementTable(movements) {
    if (!movements.length) return '<div class="empty-state">Aún no hay movimientos. Registra una recepción o merma de prueba.</div>';
    return `<div class="table-wrap"><table><thead><tr><th>FECHA</th><th>INSUMO</th><th>MOVIMIENTO</th><th>CANTIDAD</th><th>MOTIVO / ORIGEN</th></tr></thead><tbody>${movements.map(move=>{const ing=state.ingredients.find(i=>i.id===move.ingredientId);return `<tr><td>${dateTime(move.occurredAt)}</td><td class="cell-main">${escapeHtml(ing?.name||'Insumo')}</td><td>${escapeHtml(move.type)}</td><td class="mono" style="color:${move.direction==='in'?'var(--mint)':'var(--red)'}">${move.direction==='in'?'+':'−'}${number(move.quantity)} ${escapeHtml(ing?.unit||'')}</td><td>${escapeHtml(move.reason||'—')}<span class="cell-sub">${escapeHtml(move.actor||'Operador demo')} · ${escapeHtml(move.id)}</span></td></tr>`;}).join('')}</tbody></table></div>`;
  }

  function renderPurchases() {
    return `${pageHead('ABASTECIMIENTO · PROCUREMENT', 'Comprar también es controlar.', 'Gestiona proveedores demo, órdenes y recepciones parciales. El stock solo cambia al contabilizar una recepción aceptada.', `${button('Nuevo proveedor','new-supplier','','ghost')}${button('Crear orden de compra','new-po','','primary')}`)}
      <div class="callout"><strong>POR VALIDAR:</strong> Los proveedores, precios, impuestos, presentaciones y unidades son ficticios. La recepción registra únicamente cantidades aceptadas y crea el movimiento correspondiente en el ledger local.</div>
      <div class="section-heading"><h2>Órdenes de compra</h2><small>${state.purchaseOrders.length} ÓRDENES DEMO</small></div>
      <section class="table-panel">${renderPurchaseTable()}</section>
      <div class="section-heading"><h2>Directorio de proveedores</h2><small>${state.suppliers.length} REGISTROS · NO VERIFICADOS</small></div>
      <section class="table-panel">${renderSupplierTable()}</section>`;
  }
  function renderPurchaseTable() {
    if (!state.purchaseOrders.length) return '<div class="empty-state">Todavía no hay órdenes de compra.</div>';
    return `<div class="table-wrap"><table><thead><tr><th>ORDEN</th><th>PROVEEDOR</th><th>ESTADO</th><th>IMPORTE DEMO</th><th>ENTREGA</th><th>ACCIÓN</th></tr></thead><tbody>${state.purchaseOrders.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(po=>{const supplier=state.suppliers.find(s=>s.id===po.supplierId);const canReceive=['ordered','partially_received'].includes(po.status);return `<tr><td class="cell-main">${escapeHtml(po.id)}<span class="cell-sub">${dateTime(po.createdAt)}</span></td><td>${escapeHtml(supplier?.name||'Proveedor eliminado')}</td><td>${statusPill(poStateLabel(po.status),poTone(po.status))}</td><td class="mono">${money(po.totalMinor)}</td><td>${po.expectedAt?dateTime(po.expectedAt):'Sin fecha'}</td><td>${canReceive?button('Recibir','receive-po',po.id):po.status==='draft'?button('Aprobar','approve-po',po.id):'<span class="muted">—</span>'}</td></tr>`;}).join('')}</tbody></table></div>`;
  }
  function renderSupplierTable() {
    if (!state.suppliers.length) return '<div class="empty-state">Agrega un proveedor para empezar.</div>';
    return `<div class="table-wrap"><table><thead><tr><th>PROVEEDOR</th><th>CONTACTO</th><th>ESTADO</th><th>ÓRDENES ABIERTAS</th></tr></thead><tbody>${state.suppliers.map(s=>`<tr><td class="cell-main">${escapeHtml(s.name)}<span class="cell-sub">${escapeHtml(s.id)}</span></td><td>${escapeHtml(s.contact||'—')}${s.phone?`<span class="cell-sub">${escapeHtml(s.phone)}</span>`:''}</td><td>${statusPill(s.status==='active'?'Activo':'Pendiente de validar',s.status==='active'?'green':'warning')}</td><td>${state.purchaseOrders.filter(po=>po.supplierId===s.id&&!['received','cancelled'].includes(po.status)).length}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function ingredientCost(recipe) {
    return recipe.lines.reduce((total,[ingredientId,quantity])=>{
      const ingredient = state.ingredients.find(item=>item.id===ingredientId);
      return total + (ingredient ? ingredient.unitCostMinor * quantity : 0);
    },0);
  }
  function renderRecipes() {
    return `${pageHead('INGENIERÍA DE PRODUCTO · COSTEO', 'Una receta tiene memoria.', 'Recetas de ejemplo y costo teórico por porción. Cambiar una receta en producción debe crear una nueva versión aprobada.', `${button('Exportar costos','export-backup','','ghost')}`)}
      <div class="callout"><strong>IMPORTANTE:</strong> Las cantidades y costos son datos ilustrativos; no son recetas de Koffein ni deben utilizarse para preparar bebidas, declarar alérgenos o fijar precios reales.</div>
      <div class="grid recipe-grid">${state.recipes.filter(recipe=>recipe.lines.some(([,qty])=>qty>0)).map(recipe=>{
        const product=state.products.find(p=>p.id===recipe.productId);
        const cost=ingredientCost(recipe);
        const lines=recipe.lines.filter(([,qty])=>qty>0).map(([ingredientId,qty])=>{const ing=state.ingredients.find(item=>item.id===ingredientId);return `${number(qty)} ${ing?.unit||''} · ${escapeHtml(ing?.name||'Insumo')}`;});
        return `<article class="recipe-card"><div class="stock-card-top"><span class="tiny-label">${escapeHtml(product?.category.toUpperCase()||'PRODUCTO')}</span>${statusPill(`V${recipe.version} · DEMO`,'warning')}</div><h3>${escapeHtml(recipe.name)}</h3><p>Versión demostrativa sin aprobación operativa.</p><div class="recipe-cost">${money(cost)}</div><small class="muted">Costo estimado por porción</small><div class="recipe-lines">${lines.join('<br>')}</div><div style="margin-top:12px">${button('Ver desglose','recipe-detail',recipe.id,'ghost small')}</div></article>`;
      }).join('')}</div>`;
  }

  function cashExpected() {
    if (!state.cashShift) return 0;
    return state.cashShift.openingMinor + state.cashMovements.filter(m=>m.shiftId===state.cashShift.id).reduce((total,m)=>total+(m.direction==='in'?m.amountMinor:-m.amountMinor),0);
  }
  function renderCash() {
    const shift=state.cashShift;
    const expected=cashExpected();
    return `${pageHead('TESORERÍA · CAJA', 'La caja debe cuadrar.', 'Control de turno, entradas, retiros y arqueo. Los movimientos son simulados: no se conecta una terminal ni se recibe efectivo real.', `${shift?button('Registrar movimiento','cash-movement','','primary'):button('Abrir turno demo','open-shift','','primary')}`)}
      <div class="callout"><strong>CAJA DEMO:</strong> Ningún cobro de esta versión representa dinero recibido. El POS genera únicamente estados y reportes de prueba.</div>
      <div class="grid metric-grid"><article class="metric-card"><div class="metric-top"><span>ESTADO DEL TURNO</span><span>◷</span></div><div class="metric-number" style="font-size:20px">${shift?'ABIERTO':'CERRADO'}</div><div class="metric-foot">${shift?`Inicio ${dateTime(shift.openedAt)}`:'No hay turno demo activo'}</div></article><article class="metric-card"><div class="metric-top"><span>FONDO INICIAL</span></div><div class="metric-number">${money(shift?.openingMinor||0)}</div><div class="metric-foot">Declarado al abrir</div></article><article class="metric-card"><div class="metric-top"><span>EFECTIVO ESPERADO</span></div><div class="metric-number">${money(shift?expected:0)}</div><div class="metric-foot">Fondo + entradas − retiros</div></article><article class="metric-card"><div class="metric-top"><span>MOVIMIENTOS</span></div><div class="metric-number">${state.cashMovements.filter(m=>m.shiftId===shift?.id).length}</div><div class="metric-foot">En el turno actual</div></article></div>
      ${shift?`<section class="panel"><div class="panel-head"><div><h2>Turno ${escapeHtml(shift.id)}</h2><p>Abierto por ${escapeHtml(shift.openedBy)} · ${dateTime(shift.openedAt)}</p></div>${statusPill('ABIERTO','green')}</div><div class="head-actions">${button('Cerrar y hacer arqueo','close-shift',shift.id,'primary')}</div></section>`:'<section class="panel"><div class="empty-state">Abre un turno de prueba para registrar fondo, entradas, retiros y arqueo.</div></section>'}
      <div class="section-heading"><h2>Movimientos de caja</h2><small>${state.cashMovements.length} REGISTROS</small></div><section class="table-panel">${renderCashMovements()}</section>
      <div class="section-heading"><h2>Turnos cerrados</h2><small>${state.cashShifts?.length||0} CORTES DEMO</small></div><section class="table-panel">${renderClosedShifts()}</section>`;
  }
  function renderClosedShifts() {
    const shifts=state.cashShifts||[];
    if(!shifts.length) return '<div class="empty-state">No hay cortes cerrados en este workspace demo.</div>';
    return `<div class="table-wrap"><table><thead><tr><th>TURNO</th><th>APERTURA</th><th>CIERRE</th><th>ESPERADO</th><th>CONTADO</th><th>DIFERENCIA</th></tr></thead><tbody>${shifts.slice(0,12).map(shift=>`<tr><td class="cell-main">${escapeHtml(shift.id)}</td><td>${dateTime(shift.openedAt)}</td><td>${dateTime(shift.closedAt)}</td><td class="mono">${money(shift.expectedMinor)}</td><td class="mono">${money(shift.countedMinor)}</td><td class="mono" style="color:${shift.varianceMinor===0?'var(--mint)':'var(--amber)'}">${money(shift.varianceMinor)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function renderCashMovements() {
    const rows=state.cashMovements.slice(0,20);
    if(!rows.length) return '<div class="empty-state">Todavía no hay movimientos de caja.</div>';
    return `<div class="table-wrap"><table><thead><tr><th>FECHA</th><th>TIPO</th><th>CONCEPTO</th><th>IMPORTE DEMO</th><th>TURNO</th></tr></thead><tbody>${rows.map(m=>`<tr><td>${dateTime(m.at)}</td><td>${m.direction==='in'?'Entrada':'Retiro'}</td><td>${escapeHtml(m.reason)}</td><td class="mono" style="color:${m.direction==='in'?'var(--mint)':'var(--red)'}">${m.direction==='in'?'+':'−'}${money(m.amountMinor)}</td><td>${escapeHtml(m.shiftId)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function renderAudit() {
    return `${pageHead('TRAZABILIDAD · AUDIT LOG', 'Nada importante debería desaparecer.', 'Bitácora local de acciones ejecutadas en este dispositivo. No es aún una auditoría protegida en servidor.', `${button('Exportar respaldo','export-backup','','primary')}`)}
      <div class="callout"><strong>LÍMITE DE SEGURIDAD:</strong> Este prototipo usa un único perfil local y no impide que una persona con acceso al navegador manipule los datos. Para producción se requiere autenticación, permisos server-side y almacenamiento de auditoría protegido.</div>
      <section class="panel"><div class="panel-head"><div><h2>Eventos registrados</h2><p>Actor, fecha, acción y contexto</p></div><span class="tiny-label">${state.audit.length} EVENTOS</span></div><div class="audit-list">${state.audit.map(item=>`<div class="audit-row"><div class="audit-time">${dateTime(item.at)}</div><div class="audit-description"><strong>${escapeHtml(item.action)}</strong><small>${escapeHtml(item.details)}<br>Actor: ${escapeHtml(item.actor)}</small></div>${statusPill('LOCAL','neutral')}</div>`).join('')}</div></section>`;
  }

  function renderManual() {
    const procedures = [
      ['01','Apertura de sucursal','Verificar equipo y canales; iniciar sesión individual; registrar fondo de caja autorizado; revisar faltantes y compras por recibir.','La apertura debe conservar usuario, hora y saldo inicial.'],
      ['02','Preparación y calibración','Consultar receta vigente, confirmar ingredientes y registrar desviaciones. Nunca cambiar gramajes durante el turno sin autorización.','Toda modificación de receta debe publicarse como una nueva versión.'],
      ['03','Recepción de proveedor','Comparar artículos, unidad, cantidad y costo contra la orden; inspeccionar integridad y registrar diferencias.','La recepción parcial mantiene pendiente el saldo no recibido.'],
      ['04','Conteo y ajuste','Contar físicamente, comparar con el ledger, investigar diferencias y solicitar aprobación del ajuste.','Nunca editar directamente el saldo histórico.'],
      ['05','Merma y desperdicio','Registrar insumo, cantidad, unidad, motivo, responsable y evidencia cuando proceda.','El movimiento de salida debe quedar vinculado al evento de merma.'],
      ['06','Pedido de mesa o mostrador','Validar tipo de servicio, capturar líneas, confirmar envío y generar tickets por estación.','La orden solo se considera aceptada tras confirmación del sistema.'],
      ['07','Cobro y devolución','Verificar importe, método, autorización del pago y referencia. Registrar reversiones sin borrar movimientos previos.','En este MVP todos los cobros son simulados.'],
      ['08','Corte y cierre','Contar efectivo por denominación, comparar con esperado, explicar diferencias y cerrar el turno con usuario identificado.','Diferencias no deben corregirse alterando la venta.'],
      ['09','Caída de Internet','Continuar solo con el modo local autorizado. Registrar incidentes y reconciliar la cola al recuperar conexión.','Este prototipo permanece local; todavía no hay cola remota.'],
      ['10','Cierre de equipos','Aplicar únicamente las instrucciones aprobadas por fabricante y responsable operativo; registrar limpieza y excepciones.','No inferir químicos, concentraciones ni controles sanitarios.']
    ];
    return `${pageHead('KNOWLEDGE BASE · SOP', 'La operación se vuelve repetible.', 'Biblioteca inicial de procedimientos. Plantillas de trabajo: requieren revisión y aprobación de Koffein antes de usarse como manual oficial.', `${button('Exportar eventos','export-backup','','ghost')}`)}
      <div class="callout"><strong>DOCUMENTO BORRADOR:</strong> No sustituye capacitación, fichas técnicas, procedimientos sanitarios, política fiscal ni instrucciones del fabricante. Parámetros y responsables siguen pendientes de aprobación.</div>
      <div class="grid manual-grid">${procedures.map(([n,title,body,check])=>`<article class="manual-card"><div class="page-kicker">SOP-${n}</div><h3>${title}</h3><p>${body}</p><ul><li>${check}</li><li>Registrar responsable, fecha y evidencia.</li><li>Escalar cualquier diferencia fuera de tolerancia aprobada.</li></ul></article>`).join('')}</div>`;
  }

  function bindViewEvents() {
    $('#product-search')?.addEventListener('input',()=>{$('#product-grid').innerHTML=renderProductTiles();});
    $('#product-category')?.addEventListener('change',()=>{$('#product-grid').innerHTML=renderProductTiles();});
    $('#stock-search')?.addEventListener('input',()=>{$('#stock-grid').innerHTML=renderStockCards();});
    $('#stock-filter')?.addEventListener('change',()=>{$('#stock-grid').innerHTML=renderStockCards();});
    $('#create-order')?.addEventListener('click',createOrder);
  }

  function go(view) {
    currentView = view;
    cart = view === 'servicio' ? cart : cart;
    render();
    $('#sidebar').classList.remove('open');
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function addCart(productId, delta = 1) {
    const product=state.products.find(p=>p.id===productId);
    if(!product) return;
    const existing=cart.find(line=>line.productId===productId);
    if(existing) existing.quantity+=delta;
    else if(delta>0) cart.push({productId:product.id,name:product.name,priceMinor:product.priceMinor,quantity:1,station:product.station});
    cart=cart.filter(line=>line.quantity>0);
    $('#product-grid') && ($('#product-grid').innerHTML=renderProductTiles());
    $('#cart-lines') && ($('#cart-lines').innerHTML=renderCart());
    const total=$('.cart-total strong'); if(total) total.textContent=money(cart.reduce((sum,line)=>sum+line.quantity*line.priceMinor,0));
    const create=$('#create-order'); if(create) create.disabled=!cart.length;
  }
  async function createOrder() {
    if(!cart.length) return toast('Agrega al menos un producto.', 'error');
    const orderId=`KX-${String(Date.now()).slice(-6)}`;
    const orderLines=cart.map(line=>{const recipe=state.recipes.find(item=>item.productId===line.productId);return {id:id('line'),productId:line.productId,name:line.name,quantity:line.quantity,unitPriceMinor:line.priceMinor,lineTotalMinor:line.quantity*line.priceMinor,station:line.station,recipeId:recipe?.id||null,recipeVersion:recipe?.version??null};});
    const totalMinor=orderLines.reduce((sum,line)=>sum+line.lineTotalMinor,0);
    const table=$('#order-table')?.value.trim() || 'MOSTRADOR';
    const orderType=$('#order-type')?.value || 'dine_in';
    cart=[];
    await commit('Orden demo creada',`${orderId} · ${table} · ${orderLines.length} líneas · ${money(totalMinor)} (importe ficticio).`,draft=>{
      draft.orders.unshift({id:orderId,table,orderType,channel:'pos',state:'accepted',paymentState:'pending',createdAt:now(),totalMinor,lines:orderLines,ticketState:'queued',demo:true,idempotencyKey:id('idem')});
    },'Orden de prueba creada y enviada a la cola demo.');
  }

  function getIngredient(idValue) { return state.ingredients.find(item=>item.id===idValue); }
  function stockMove(ingredientId, direction, quantity, type, reason, sourceId) {
    const ing=getIngredient(ingredientId);
    if(!ing) throw new Error('No se encontró el insumo.');
    const amount=Number(quantity);
    if(!Number.isFinite(amount)||amount<=0) throw new Error('La cantidad debe ser mayor a cero.');
    if(direction==='out' && ing.stock<amount) throw new Error(`Stock insuficiente de ${ing.name}. Disponible: ${number(ing.stock)} ${ing.unit}.`);
    ing.stock=Number((ing.stock+(direction==='in'?amount:-amount)).toFixed(4));
    state.stockMovements.unshift({id:id('mov'),ingredientId,direction,quantity:amount,type,reason,sourceId:sourceId||'manual-demo',occurredAt:now(),actor:'Operador demo',idempotencyKey:id('idem')});
  }

  const modal = $('#modal');
  let modalSubmit = null;
  function fieldMarkup(field) {
    const required=field.required===false?'':'required';
    const value=field.value ?? '';
    const label=`<label for="field-${escapeHtml(field.name)}">${escapeHtml(field.label.toUpperCase())}</label>`;
    if(field.type==='select') return `<div class="field ${field.full?'full':''}">${label}<select id="field-${escapeHtml(field.name)}" name="${escapeHtml(field.name)}" ${required}>${(field.options||[]).map(opt=>`<option value="${escapeHtml(opt.value)}" ${String(value)===String(opt.value)?'selected':''}>${escapeHtml(opt.label)}</option>`).join('')}</select>${field.hint?`<small>${escapeHtml(field.hint)}</small>`:''}</div>`;
    if(field.type==='textarea') return `<div class="field ${field.full?'full':''}">${label}<textarea id="field-${escapeHtml(field.name)}" name="${escapeHtml(field.name)}" ${required} placeholder="${escapeHtml(field.placeholder||'')}">${escapeHtml(value)}</textarea>${field.hint?`<small>${escapeHtml(field.hint)}</small>`:''}</div>`;
    return `<div class="field ${field.full?'full':''}">${label}<input id="field-${escapeHtml(field.name)}" name="${escapeHtml(field.name)}" type="${field.type||'text'}" value="${escapeHtml(value)}" ${required} ${field.min!==undefined?`min="${field.min}"`:''} ${field.step?`step="${field.step}"`:''} placeholder="${escapeHtml(field.placeholder||'')}"/>${field.hint?`<small>${escapeHtml(field.hint)}</small>`:''}</div>`;
  }
  function openModal({title,kicker='ACCIÓN LOCAL',fields=[],submitText='Guardar',onSubmit}) {
    $('#modal-title').textContent=title;
    $('#modal-kicker').textContent=kicker;
    $('#modal-fields').innerHTML=`<div class="field-grid">${fields.map(fieldMarkup).join('')}</div>`;
    $('#modal-submit').textContent=submitText;
    modalSubmit=onSubmit;
    modal.showModal();
    setTimeout(()=>$('#modal-fields input, #modal-fields select, #modal-fields textarea')?.focus(),40);
  }
  function closeModal(){modal.close();modalSubmit=null;$('#modal-form').reset();}
  $('#modal-close').addEventListener('click',closeModal);
  $('#modal-cancel').addEventListener('click',closeModal);
  $('#modal').addEventListener('click',event=>{if(event.target===modal) closeModal();});
  $('#modal-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(!modalSubmit) return;
    const formData=new FormData(event.currentTarget);
    const values=Object.fromEntries(formData.entries());
    try { await modalSubmit(values); closeModal(); }
    catch(error) { toast(error.message||'No se pudo completar la acción.', 'error'); }
  });

  function openStockIn(ingredientId='') {
    const options=state.ingredients.map(item=>({value:item.id,label:`${item.name} (${item.unit})`}));
    openModal({title:'Registrar entrada de insumo',kicker:'INVENTARIO · MOVIMIENTO ENTRANTE',submitText:'Registrar entrada demo',fields:[
      {name:'ingredientId',label:'Insumo',type:'select',options,value:ingredientId||options[0]?.value},
      {name:'quantity',label:'Cantidad recibida',type:'number',min:'0.001',step:'0.001',value:'1'},
      {name:'reason',label:'Motivo / referencia',placeholder:'Ej. Recepción de proveedor, compra demo',full:true}
    ],onSubmit:async values=>{
      const qty=Number(values.quantity); if(!values.reason.trim()) throw new Error('Escribe el motivo del movimiento.');
      await commit('Entrada de inventario registrada',`${getIngredient(values.ingredientId)?.name}: +${number(qty)} · ${values.reason} (demo).`,draft=>stockMove(values.ingredientId,'in',qty,'Entrada manual demo',values.reason,id('receipt')), 'Entrada registrada en el ledger local.');
    }});
  }
  function openWaste(ingredientId='') {
    const options=state.ingredients.map(item=>({value:item.id,label:`${item.name} (${item.unit})`}));
    openModal({title:'Registrar merma',kicker:'INVENTARIO · SALIDA AUDITABLE',submitText:'Registrar merma demo',fields:[
      {name:'ingredientId',label:'Insumo',type:'select',options,value:ingredientId||options[0]?.value},
      {name:'quantity',label:'Cantidad',type:'number',min:'0.001',step:'0.001',value:'1'},
      {name:'reason',label:'Causa',type:'select',options:[{value:'Caducidad',label:'Caducidad'},{value:'Preparación fallida',label:'Preparación fallida'},{value:'Derrame',label:'Derrame'},{value:'Daño de proveedor',label:'Daño de proveedor'},{value:'Otro',label:'Otro'}]},
      {name:'notes',label:'Observaciones',type:'textarea',required:false,full:true,placeholder:'Describe lo ocurrido…'}
    ],onSubmit:async values=>{
      const qty=Number(values.quantity); const ing=getIngredient(values.ingredientId);
      if(!ing||qty<=0) throw new Error('Selecciona un insumo y una cantidad válida.');
      await commit('Merma registrada',`${ing.name}: −${number(qty)} ${ing.unit} · ${values.reason}. ${values.notes||''}`,draft=>{
        stockMove(values.ingredientId,'out',qty,'Merma',`${values.reason}${values.notes?': '+values.notes:''}`,id('waste'));
        draft.wasteRecords.unshift({id:id('waste'),ingredientId:values.ingredientId,quantity:qty,reason:values.reason,notes:values.notes,at:now(),actor:'Operador demo'});
      },'Merma registrada y descontada del stock demo.');
    }});
  }
  function newSupplier() {
    openModal({title:'Nuevo proveedor',kicker:'DIRECTORIO · DATOS POR VALIDAR',submitText:'Guardar proveedor demo',fields:[
      {name:'name',label:'Nombre comercial',placeholder:'Nombre del proveedor'},
      {name:'contact',label:'Persona de contacto',placeholder:'Nombre de contacto',required:false},
      {name:'phone',label:'Teléfono / WhatsApp',placeholder:'Dato pendiente de confirmar',required:false},
      {name:'notes',label:'Notas',type:'textarea',full:true,required:false,placeholder:'Condiciones, referencias o datos por validar…'}
    ],onSubmit:async values=>{
      if(!values.name.trim()) throw new Error('El nombre es obligatorio.');
      await commit('Proveedor demo creado',`${values.name} · pendiente de validación.`,draft=>draft.suppliers.unshift({id:id('supplier'),name:values.name.trim(),contact:values.contact.trim(),phone:values.phone.trim(),notes:values.notes,status:'pending_review'}),'Proveedor agregado al directorio local.');
    }});
  }
  function newPurchaseOrder() {
    if(!state.suppliers.length) return toast('Agrega un proveedor primero.', 'error');
    const suppliers=state.suppliers.map(s=>({value:s.id,label:s.name}));
    const ingredients=state.ingredients.map(i=>({value:i.id,label:`${i.name} (${i.unit})`}));
    openModal({title:'Crear orden de compra',kicker:'ABASTECIMIENTO · ORDEN DEMO',submitText:'Crear orden',fields:[
      {name:'supplierId',label:'Proveedor',type:'select',options:suppliers,value:suppliers[0].value},
      {name:'ingredientId',label:'Insumo',type:'select',options:ingredients,value:ingredients[0].value},
      {name:'quantity',label:'Cantidad solicitada',type:'number',min:'0.001',step:'0.001',value:'5'},
      {name:'unitPrice',label:'Precio por unidad (MXN)',type:'number',min:'0.01',step:'0.01',value:'28.50',hint:'Importe ilustrativo, no es una cotización real.'},
      {name:'expectedAt',label:'Fecha esperada',type:'date',required:false},
      {name:'notes',label:'Notas de compra',type:'textarea',full:true,required:false}
    ],onSubmit:async values=>{
      const qty=Number(values.quantity), price=Math.round(Number(values.unitPrice)*100); if(qty<=0||price<0||!Number.isFinite(price)) throw new Error('Revisa la cantidad y el precio.');
      const ing=getIngredient(values.ingredientId); const total=Math.round(qty*price);
      await commit('Orden de compra demo creada',`Nueva OC para ${state.suppliers.find(s=>s.id===values.supplierId)?.name}: ${number(qty)} ${ing.unit} de ${ing.name} · ${money(total)} ficticios.`,draft=>draft.purchaseOrders.unshift({id:id('OC'),supplierId:values.supplierId,status:'draft',createdAt:now(),expectedAt:values.expectedAt?new Date(`${values.expectedAt}T12:00:00`).toISOString():null,notes:values.notes,lines:[{id:id('pol'),ingredientId:ing.id,description:ing.name,orderedQuantity:qty,receivedQuantity:0,rejectedQuantity:0,purchaseUnitId:ing.unit,unitPriceMinor:price,lineTotalMinor:total}],totalMinor:total,demo:true,idempotencyKey:id('idem')}),'Orden de compra creada en borrador.');
    }});
  }
  async function approvePurchase(idValue) {
    await commit('Orden de compra aprobada (demo)',`${idValue} aprobada y marcada como emitida.`,draft=>{
      const po=draft.purchaseOrders.find(item=>item.id===idValue); if(!po||po.status!=='draft') throw new Error('La orden ya no está en borrador.');
      po.status='ordered'; po.orderedAt=now(); po.approvedAt=now(); po.approvedBy='Operador demo';
    },'Orden marcada como emitida.');
  }
  function receivePurchase(idValue) {
    const po=state.purchaseOrders.find(item=>item.id===idValue); if(!po) return;
    const line=po.lines[0]; const ing=getIngredient(line.ingredientId); const outstanding=Number(line.orderedQuantity)-Number(line.receivedQuantity||0)-Number(line.rejectedQuantity||0);
    if(outstanding<=0) return toast('Esta orden ya no tiene saldo pendiente.', 'error');
    openModal({title:`Recibir ${po.id}`,kicker:'RECEPCIÓN · PUEDE SER PARCIAL',submitText:'Contabilizar recepción demo',fields:[
      {name:'accepted',label:`Cantidad aceptada (${ing.unit})`,type:'number',min:'0',step:'0.001',value:String(outstanding)},
      {name:'rejected',label:`Cantidad rechazada (${ing.unit})`,type:'number',min:'0',step:'0.001',value:'0'},
      {name:'reason',label:'Motivo del rechazo / observaciones',type:'textarea',required:false,full:true,placeholder:'Obligatorio si existe cantidad rechazada.'}
    ],onSubmit:async values=>{
      const accepted=Number(values.accepted), rejected=Number(values.rejected);
      if(!Number.isFinite(accepted)||!Number.isFinite(rejected)||accepted<0||rejected<0||accepted+rejected<=0||accepted+rejected>outstanding+0.00001) throw new Error(`La suma debe ser mayor a cero y no superar ${number(outstanding)} ${ing.unit}.`);
      if(rejected>0&&!values.reason.trim()) throw new Error('Explica por qué se rechaza esa cantidad.');
      const receiptId=id('GR');
      await commit('Recepción de compra contabilizada',`${po.id}: ${number(accepted)} ${ing.unit} aceptadas, ${number(rejected)} rechazadas.`,draft=>{
        const target=draft.purchaseOrders.find(item=>item.id===idValue); const targetLine=target.lines[0];
        if(accepted>0) stockMove(ing.id,'in',accepted,'Recepción de compra',`Recepción ${receiptId} · ${target.id}`,receiptId);
        targetLine.receivedQuantity=Number((Number(targetLine.receivedQuantity||0)+accepted).toFixed(4));
        targetLine.rejectedQuantity=Number((Number(targetLine.rejectedQuantity||0)+rejected).toFixed(4));
        target.lastReceipt={id:receiptId,at:now(),accepted,rejected,reason:values.reason};
        const processed=targetLine.receivedQuantity+targetLine.rejectedQuantity;
        target.status=processed>=Number(targetLine.orderedQuantity)-0.00001?'received':'partially_received';
      },'Recepción registrada. El stock solo aumentó por la cantidad aceptada.');
    }});
  }
  function recipeDetail(idValue) {
    const recipe=state.recipes.find(item=>item.id===idValue); if(!recipe) return;
    const product=state.products.find(p=>p.id===recipe.productId); const cost=ingredientCost(recipe);
    const lines=recipe.lines.filter(([,qty])=>qty>0).map(([ingredientId,qty])=>{const ing=getIngredient(ingredientId);return `<tr><td>${escapeHtml(ing?.name||'')}</td><td class="mono">${number(qty)} ${escapeHtml(ing?.unit||'')}</td><td class="mono">${money(Math.round((ing?.unitCostMinor||0)*qty))}</td></tr>`;}).join('');
    openModal({title:recipe.name,kicker:`RECETA DEMO · VERSIÓN ${recipe.version}`,submitText:'Cerrar desglose',fields:[
      {name:'summary',label:'Producto vinculado',value:product?.name||'Producto',required:false},
      {name:'cost',label:'Costo teórico por porción (MXN)',value:(cost/100).toFixed(2),required:false},
      {name:'notes',label:'Desglose de ingredientes',type:'textarea',value:recipe.lines.filter(([,qty])=>qty>0).map(([ingredientId,qty])=>{const ing=getIngredient(ingredientId);return `${number(qty)} ${ing?.unit||''} · ${ing?.name||''} — ${money(Math.round((ing?.unitCostMinor||0)*qty))}`;}).join('\n'),required:false,full:true}
    ],onSubmit:async()=>{}});
  }
  function openShift() {
    if(state.cashShift) return toast('Ya hay un turno abierto.', 'error');
    openModal({title:'Abrir turno demo',kicker:'CAJA · FONDO INICIAL',submitText:'Abrir turno',fields:[
      {name:'opening',label:'Fondo inicial (MXN)',type:'number',min:'0',step:'0.01',value:'1000'},
      {name:'notes',label:'Observaciones',type:'textarea',required:false,full:true}
    ],onSubmit:async values=>{
      const opening=Math.round(Number(values.opening)*100); if(!Number.isFinite(opening)||opening<0) throw new Error('Ingresa un fondo válido.');
      await commit('Turno de caja demo abierto',`Fondo inicial ${money(opening)}. ${values.notes||''}`,draft=>{draft.cashShift={id:id('SHIFT'),openedAt:now(),openedBy:'Operador demo',openingMinor:opening,notes:values.notes,status:'open'};},'Turno de prueba abierto.');
    }});
  }
  function cashMovement() {
    if(!state.cashShift) return toast('Abre un turno antes de registrar movimientos.', 'error');
    openModal({title:'Movimiento de caja',kicker:'CAJA · ENTRADA / RETIRO',submitText:'Registrar movimiento demo',fields:[
      {name:'direction',label:'Tipo de movimiento',type:'select',options:[{value:'in',label:'Entrada de efectivo'},{value:'out',label:'Retiro de efectivo'}]},
      {name:'amount',label:'Importe (MXN)',type:'number',min:'0.01',step:'0.01',value:'100'},
      {name:'reason',label:'Concepto',placeholder:'Ej. Fondo adicional / retiro autorizado',full:true}
    ],onSubmit:async values=>{
      const amount=Math.round(Number(values.amount)*100); if(!Number.isFinite(amount)||amount<=0||!values.reason.trim()) throw new Error('Completa importe y concepto.');
      if(values.direction==='out'&&amount>cashExpected()) throw new Error('El retiro supera el efectivo esperado.');
      await commit('Movimiento de caja demo',`${values.direction==='in'?'Entrada':'Retiro'} de ${money(amount)} · ${values.reason}.`,draft=>draft.cashMovements.unshift({id:id('cash'),shiftId:draft.cashShift.id,direction:values.direction,amountMinor:amount,reason:values.reason,at:now()}),'Movimiento registrado en caja demo.');
    }});
  }
  function closeShift() {
    const expected=cashExpected();
    openModal({title:'Cerrar turno y hacer arqueo',kicker:'CAJA · CONCILIACIÓN',submitText:'Cerrar turno demo',fields:[
      {name:'expected',label:'Efectivo esperado (MXN)',value:(expected/100).toFixed(2),required:false,hint:'Calculado por el sistema: fondo + entradas − retiros.'},
      {name:'counted',label:'Efectivo contado (MXN)',type:'number',min:'0',step:'0.01',value:(expected/100).toFixed(2)},
      {name:'reason',label:'Notas / diferencia',type:'textarea',required:false,full:true}
    ],onSubmit:async values=>{
      const counted=Math.round(Number(values.counted)*100); if(!Number.isFinite(counted)||counted<0) throw new Error('Ingresa una cantidad contada válida.');
      const variance=counted-expected;
      await commit('Turno de caja demo cerrado',`Esperado ${money(expected)} · contado ${money(counted)} · diferencia ${money(variance)}. ${values.reason||''}`,draft=>{draft.cashShift.closedAt=now();draft.cashShift.closedBy='Operador demo';draft.cashShift.countedMinor=counted;draft.cashShift.expectedMinor=expected;draft.cashShift.varianceMinor=variance;draft.cashShift.status='closed';draft.cashShifts.unshift(clone(draft.cashShift));draft.cashShift=null;},`Turno cerrado. Diferencia de arqueo: ${money(variance)}.`);
    }});
  }

  function consumeOrderRecipes(order) {
    if (order.stockConsumedAt || state.stockMovements.some(move => move.type === 'Consumo de receta' && move.sourceId === order.id)) {
      throw new Error('El consumo de esta orden ya fue registrado. No se duplicará.');
    }
    const required = new Map();
    for (const line of order.lines) {
      const recipe = state.recipes.find(item => item.productId === line.productId && (line.recipeVersion == null || item.version === line.recipeVersion));
      if (!recipe) throw new Error(`La versión de receta vinculada a ${line.name} no está disponible. No se iniciará el ticket ni se consumirá stock con una receta distinta.`);
      for (const [ingredientId, perServing] of recipe.lines) {
        const amount = Number(perServing) * Number(line.quantity);
        if (amount > 0) required.set(ingredientId, (required.get(ingredientId) || 0) + amount);
      }
    }
    for (const [ingredientId, amount] of required) {
      const ing = getIngredient(ingredientId);
      if (!ing || ing.stock < amount) throw new Error(`No se puede iniciar la orden: ${ing?.name || ingredientId} requiere ${number(amount)} ${ing?.unit || ''} y solo hay ${number(ing?.stock || 0)}.`);
    }
    for (const [ingredientId, amount] of required) {
      stockMove(ingredientId, 'out', amount, 'Consumo de receta', `Pedido ${order.id}`, order.id);
    }
    order.stockConsumedAt = now();
  }
  async function ticketAction(orderId, nextState) {
    await commit('Estado de ticket actualizado',`${orderId}: ticket ${nextState}.`,draft=>{
      const order=draft.orders.find(item=>item.id===orderId); if(!order) throw new Error('No se encontró la orden.');
      if (nextState === 'preparing') consumeOrderRecipes(order);
      order.ticketState=nextState; order.state=nextState==='preparing'?'in_preparation':nextState==='ready'?'ready':nextState==='served'?'served':order.state; order.updatedAt=now();
    },nextState==='ready'?'Ticket marcado como listo.':'Preparación iniciada; insumos demo consumidos una sola vez.');
  }
  async function serveOrder(orderId) {
    await commit('Orden marcada como entregada',`${orderId} · confirmación demo de entrega.`,draft=>{
      const order=draft.orders.find(item=>item.id===orderId); if(!order||order.state!=='ready') throw new Error('Solo puedes entregar una orden marcada como lista.');
      order.state=order.paymentState==='captured'?'completed':'served'; order.ticketState='served'; order.servedAt=now();
    },'Orden marcada como entregada.');
  }
  async function payOrder(orderId) {
    const order=state.orders.find(item=>item.id===orderId); if(!order) return;
    if(order.paymentState==='captured') return toast('La orden ya está marcada como pagada en la demo.');
    openModal({title:`Cobro demo · ${order.id}`,kicker:'POS · SIN PASARELA DE PAGO',submitText:'Simular cobro',fields:[
      {name:'amount',label:'Importe a simular (MXN)',value:(order.totalMinor/100).toFixed(2),required:false},
      {name:'method',label:'Método',type:'select',options:[{value:'cash',label:'Efectivo demo'},{value:'card',label:'Tarjeta demo'},{value:'transfer',label:'Transferencia demo'}]},
      {name:'reference',label:'Referencia de prueba',placeholder:'Opcional',required:false}
    ],onSubmit:async values=>{
      const amount=Math.round(Number(values.amount)*100); if(amount!==order.totalMinor) throw new Error('El importe debe coincidir con el total calculado por la orden.');
      await commit('Pago de demostración registrado',`${order.id} · ${money(amount)} · ${values.method} (simulado).`,draft=>{
        const target=draft.orders.find(item=>item.id===orderId); target.paymentState='captured'; target.paymentMethod=`${values.method}_demo`; target.paymentReference=values.reference; target.paidAt=now();
        if(target.state==='served') target.state='completed';
      },'Cobro simulado registrado; no se movió dinero real.');
    }});
  }
  async function orderDetail(orderId) {
    const order=state.orders.find(item=>item.id===orderId); if(!order) return;
    openModal({title:order.id,kicker:'ORDEN · DETALLE DEMO',submitText:'Cerrar detalle',fields:[
      {name:'table',label:'Mesa / referencia',value:order.table||'Mostrador',required:false},
      {name:'state',label:'Estado de servicio',value:orderStateLabel(order.state),required:false},
      {name:'payment',label:'Estado de pago',value:order.paymentState==='captured'?'Simulado / capturado':'Pendiente',required:false},
      {name:'lines',label:'Líneas',type:'textarea',value:order.lines.map(line=>`${line.quantity} × ${line.name} — ${money(line.lineTotalMinor)}`).join('\n'),full:true,required:false}
    ],onSubmit:async()=>{}});
  }

  document.addEventListener('click', async event => {
    const nav=event.target.closest('[data-view]');
    if(nav){go(nav.dataset.view);return;}
    const target=event.target.closest('[data-action]');
    if(!target)return;
    const action=target.dataset.action, value=target.dataset.id;
    try {
      switch(action){
        case 'go-service': go('servicio');break;
        case 'go-orders': go('servicio');setTimeout(()=>$('#orders-heading')?.scrollIntoView({behavior:'smooth'}),60);break;
        case 'go-kitchen': go('cocina');break;
        case 'go-inventory': go('inventario');break;
        case 'go-purchases': go('compras');break;
        case 'add-cart': addCart(value,1);break;
        case 'cart-inc': addCart(value,1);break;
        case 'cart-dec': addCart(value,-1);break;
        case 'ticket-start': await ticketAction(value,'preparing');break;
        case 'ticket-ready': await ticketAction(value,'ready');break;
        case 'serve': await serveOrder(value);break;
        case 'pay': await payOrder(value);break;
        case 'detail': orderDetail(value);break;
        case 'export-backup': exportBackup();break;
        case 'stock-in': openStockIn(value);break;
        case 'waste': openWaste();break;
        case 'waste-one': openWaste(value);break;
        case 'new-supplier': newSupplier();break;
        case 'new-po': newPurchaseOrder();break;
        case 'approve-po': await approvePurchase(value);break;
        case 'receive-po': receivePurchase(value);break;
        case 'recipe-detail': recipeDetail(value);break;
        case 'open-shift': openShift();break;
        case 'cash-movement': cashMovement();break;
        case 'close-shift': closeShift();break;
        default: break;
      }
    } catch(error){toast(error.message||'No se pudo completar la acción.','error');}
  });

  $('#mobile-menu').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));
  $('#export-button').addEventListener('click',exportBackup);
  $('#import-button').addEventListener('click',()=>$('#import-file').click());
  $('#import-file').addEventListener('change',event=>{
    const file=event.currentTarget.files?.[0];
    if(file) chooseBackupFile(file);
  });
  $('#help-button').addEventListener('click',()=>openModal({title:'Koffein Control · MVP 0.1',kicker:'ACERCA DEL PROTOTIPO',submitText:'Entendido',fields:[
    {name:'scope',label:'Qué puedes probar',type:'textarea',value:'POS demo · órdenes · tablero KDS · inventario y movimientos · mermas · proveedores · órdenes de compra y recepciones parciales · recetas/costos ilustrativos · caja simulada · auditoría local · exportación de respaldo.',required:false,full:true},
    {name:'limits',label:'Qué no está conectado',type:'textarea',value:'No hay autenticación real, backend, sincronización remota, pagos, SAT/CFDI, impresoras, KDS físico ni conexión al catálogo real de Koffein. Todo dato es demostrativo y queda en este navegador.',required:false,full:true}
  ],onSubmit:async()=>{}}));
  $('#demo-reset').addEventListener('click',async()=>{
    if(!window.confirm('¿Restablecer el entorno de demostración? Se borrarán los cambios locales de este navegador.')) return;
    const previous=state;state=seedState();cart=[];
    try { await persist(); render(); toast('Workspace demo restablecido en SQLite.'); }
    catch(error) { state=previous; render(); toast(error.message||'No se pudo restablecer el workspace.','error'); }
  });

  async function importBackupFile(file) {
    const restored = await readBackupFile(file);
    const confirmation = window.confirm('El respaldo reemplazará todos los datos locales de este navegador. Antes de continuar, exporta el estado actual si necesitas conservarlo. ¿Restaurar este respaldo?');
    if (!confirmation) return false;
    const previous = state;
    state = restored;
    cart = [];
    try {
      await persist();
      render();
      toast('Respaldo restaurado en SQLite local.');
      return true;
    } catch (error) {
      state = previous;
      throw error;
    }
  }

  async function chooseBackupFile(file) {
    try { await importBackupFile(file); }
    catch (error) { toast(error.message || 'No se pudo restaurar el respaldo.', 'error'); }
    finally { $('#import-file').value = ''; }
  }
  function exportBackup() {
    const payload={format:'koffein-control-local-backup',version:1,exportedAt:now(),warning:'Datos locales de demostración. No usar como respaldo contable o fiscal.',state};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`koffein-control-demo-${new Date().toISOString().slice(0,10)}.json`;document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);toast('Respaldo demo exportado.');
  }

  function updateClock(){
    $('#clock').textContent=new Intl.DateTimeFormat('es-MX',{hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date());
  }
  updateClock();setInterval(updateClock,1000);
  if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(error=>console.warn('Service worker unavailable',error));
  loadState();
})();
