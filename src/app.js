import { products, segments, categories } from './menu-data.js';
import { mountProductModel, productPosterUrl } from './product-models.js';

const $ = (selector) => document.querySelector(selector);
const state = { segment: 'Bebidas', category: 'Todo', search: '', selection: readSelection() };
const storageKey = 'koffein-selection-v12';

function readSelection() {
  try { return JSON.parse(localStorage.getItem(storageKey) || '{}'); }
  catch (_) { return {}; }
}
function saveSelection() {
  try { localStorage.setItem(storageKey, JSON.stringify(state.selection)); } catch (_) {}
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function formatMoney(value) {
  return new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(value);
}
function getSegment() { return segments.find(item => item.id === state.segment) || segments[0]; }
function getProduct(id) { return products.find(item => item.id === id); }
function priceText(product) {
  if (product.priceRange) return product.priceRange;
  if (product.status === 'conflict' || product.price == null) return 'Por confirmar';
  return formatMoney(product.price);
}
function priceCaption(product) {
  if (product.priceRange) return 'RANGO PUBLICADO · VARIACIONES';
  if (product.status === 'conflict') return 'DOS PRECIOS EN CARTA';
  if (product.price == null) return 'PRECIO NO LEGIBLE';
  return 'TRANSCRITO · VALIDAR VIGENCIA';
}
function applyPhoto(element, product) {
  if (!element || !product) return;
  if (element.querySelector('model-viewer')) element.replaceChildren();
  const poster = productPosterUrl(product);
  element.style.backgroundImage = 'url("' + poster + '")';
  element.style.backgroundSize = 'cover';
  element.style.backgroundPosition = 'center';
  element.dataset.productId = product.id;
  element.setAttribute('aria-label', 'Render 3D conceptual de ' + product.name);
  element.classList.add('has-unique-product-render');
}
function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove('is-visible'), 2500);
}
function renderSegments() {
  document.querySelectorAll('[data-segment]').forEach(button => {
    const active = button.dataset.segment === state.segment;
    button.classList.toggle('is-active',active);
    button.setAttribute('aria-pressed',String(active));
  });
}
function renderFilters() {
  const filters = ['Todo',...(categories[state.segment] || [])];
  $('#categoryFilters').innerHTML = filters.map(item =>
    '<button class="filter-chip '+(state.category===item?'is-active':'')+'" data-category="'+escapeHtml(item)+'" aria-pressed="'+(state.category===item)+'">'+escapeHtml(item)+'</button>'
  ).join('');
}
function filteredProducts() {
  const query = state.search.trim().toLocaleLowerCase('es-MX');
  return products.filter(product => {
    if (product.segment !== state.segment) return false;
    if (state.category !== 'Todo' && product.category !== state.category) return false;
    if (!query) return true;
    const haystack = [product.name,product.category,product.description,...product.ingredients].join(' ').toLocaleLowerCase('es-MX');
    return haystack.includes(query);
  });
}
function renderHero() {
  const segment = getSegment();
  $('#heroEyebrow').textContent = segment.eyebrow.toUpperCase();
  $('#heroTitle').innerHTML = segment.title.replace(' para',' para<br>').replace('Llévate el origen','Llévate el origen').replace('Pequeños detalles','Pequeños detalles').replace('.', '.');
  const title = $('#heroTitle');
  if (state.segment === 'Bebidas') title.innerHTML = 'Un ritual para<br><em>cada momento.</em>';
  if (state.segment === 'Alimentos') title.innerHTML = 'Hecho para<br><em>acompañar.</em>';
  if (state.segment === 'Café en grano') title.innerHTML = 'Llévate el origen<br><em>a casa.</em>';
  if (state.segment === 'Extras') title.innerHTML = 'Tu manera de<br><em>disfrutar.</em>';
  $('#heroIntro').textContent = segment.intro;
  const first = products.find(product => product.segment === state.segment) || products[0];
  applyPhoto($('#heroArt'),first);
  mountProductModel($('#heroArt'), first).catch(() => {});
  const originProduct = products.find(product => product.segment === 'Café en grano') || first;
  applyPhoto($('#storyArt'),originProduct);
}
function renderMenu() {
  const items = filteredProducts();
  $('#resultCount').textContent = items.length + ' PRODUCTOS';
  $('#activeFilterLabel').textContent = state.category === 'Todo' ? 'MOSTRANDO TODA LA CARTA' : 'CATEGORÍA · '+state.category.toUpperCase();
  $('#menuTitle').innerHTML = state.search ? 'Resultados para <em>tu búsqueda.</em>' : 'Encuentra tu <em>favorito.</em>';
  $('#emptyState').hidden = items.length !== 0;
  $('#productGrid').innerHTML = items.map((product,index) => {
    const priceMeta = product.status === 'conflict' || product.price == null ? '<small>'+priceCaption(product)+'</small>' : '<small>'+priceCaption(product)+'</small>';
    return '<article class="product-card" style="--card-index:'+Math.min(index,12)+'" data-product="'+product.id+'">'+
      '<button class="card-visual" type="button" data-action="detail" data-id="'+product.id+'" aria-label="Ver detalles de '+escapeHtml(product.name)+'">'+
      '<span class="visual-tag">'+escapeHtml(product.category)+'</span></button>'+
      '<div class="card-content"><div class="card-topline"><span>'+escapeHtml(product.segment)+'</span><span class="status-chip">'+(product.status==='conflict'?'VALIDAR':product.priceRange?'TIENDA':product.price==null?'POR CONFIRMAR':'CARTA')+'</span></div>'+
      '<h3>'+escapeHtml(product.name)+'</h3><p>'+escapeHtml(product.description)+'</p>'+
      '<div class="card-bottom"><div class="price-block"><strong>'+escapeHtml(priceText(product))+'</strong>'+priceMeta+'</div>'+
      '<button class="card-open" type="button" data-action="detail" data-id="'+product.id+'" aria-label="Abrir '+escapeHtml(product.name)+'">↗</button></div></div></article>';
  }).join('');
  document.querySelectorAll('.card-visual').forEach((el,index) => {
    const product = getProduct(el.closest('[data-product]').dataset.product);
    applyPhoto(el,product);
  });
}
function renderAll() {
  renderSegments();
  renderFilters();
  renderHero();
  renderMenu();
}
function openProduct(id) {
  const product = getProduct(id);
  if (!product) return;
  applyPhoto($('#modalArt'),product);
  mountProductModel($('#modalArt'), product).catch(() => {});
  const ingredients = product.ingredients.length ? '<div class="ingredient-list">'+product.ingredients.map(item=>'<span>'+escapeHtml(item)+'</span>').join('')+'</div>' : '';
  const priceAudit = product.pricesMentioned.length ? '<p class="modal-note">La transcripción contiene estos precios: '+product.pricesMentioned.map(formatMoney).join(' y ')+'. No se eligió uno para evitar publicar un dato incorrecto.</p>' : '';
  const note = product.note ? '<p class="modal-note">'+escapeHtml(product.note)+'</p>' : '';
  const story = product.story ? '<section class="product-story"><div class="eyebrow">DEL ORIGEN A LA TAZA</div><p>'+escapeHtml(product.story)+'</p></section>' : '';
  const sourceStatus = product.status === 'range' ? 'Precio visible en la tienda oficial. Confirma la variación en el sitio.' : 'Precio transcrito; vigencia y disponibilidad pendientes de validación.';
  const action = product.url
    ? '<a class="button button-gold" href="'+escapeHtml(product.url)+'" target="_blank" rel="noreferrer">Ver en tienda ↗</a>'
    : '<button class="button button-gold" data-action="add" data-id="'+product.id+'">Añadir a mi selección <span>＋</span></button>';
  $('#modalContent').innerHTML =
    '<div class="eyebrow">'+escapeHtml(product.category)+' <b></b> KOFFEIN</div>'+
    '<h2 id="modalTitle">'+escapeHtml(product.name)+'</h2>'+
    '<p class="modal-description">'+escapeHtml(product.description)+'</p>'+
    '<div class="modal-price">'+escapeHtml(priceText(product))+'<small>'+escapeHtml(priceCaption(product))+'</small></div>'+
    ingredients+story+priceAudit+note+
    '<p class="modal-description">La capa de aprendizaje es opcional: pregunta en barra por el origen, la preparación o los ingredientes confirmados de este producto.</p>'+
    '<p class="modal-note">'+escapeHtml(sourceStatus)+' Esta vista es un prototipo; todavía no envía pedidos a WooCommerce.</p>'+
    '<div class="modal-actions">'+action+'<button class="text-link" data-action="close-product">Seguir explorando</button></div>';
  $('#productBackdrop').hidden = false;
  document.body.classList.add('is-locked');
  $('#closeProduct').focus();
}
function closeProduct() {
  $('#productBackdrop').hidden = true;
  document.body.classList.remove('is-locked');
}
function addToSelection(id) {
  const product = getProduct(id);
  if (!product) return;
  state.selection[id] = (state.selection[id] || 0) + 1;
  saveSelection();
  renderCart();
  showToast(product.name+' añadido a tu selección');
  closeProduct();
}
function adjustQuantity(id,change) {
  const next = (state.selection[id] || 0) + change;
  if (next <= 0) delete state.selection[id];
  else state.selection[id] = next;
  saveSelection();
  renderCart();
}
function renderCart() {
  const entries = Object.entries(state.selection).filter(([id,quantity])=>getProduct(id)&&quantity>0);
  const count = entries.reduce((sum,[,quantity])=>sum+quantity,0);
  $('#cartCount').textContent = count;
  $('#cartItems').innerHTML = entries.length ? entries.map(([id,quantity]) => {
    const product = getProduct(id);
    return '<div class="cart-row"><div><strong>'+escapeHtml(product.name)+'</strong><small>'+escapeHtml(product.category)+' · '+escapeHtml(priceText(product))+'</small></div>'+
      '<div class="quantity-control"><button data-action="qty" data-id="'+id+'" data-change="-1" aria-label="Quitar uno">−</button><span>'+quantity+'</span><button data-action="qty" data-id="'+id+'" data-change="1" aria-label="Añadir uno">＋</button></div></div>';
  }).join('') : '<div class="cart-empty">Tu selección está vacía.<br>Explora la carta para añadir algo.</div>';
  const provisionalTotal = entries.reduce((sum,[id,quantity]) => {
    const product = getProduct(id);
    return sum + (product.price == null ? 0 : product.price * quantity);
  },0);
  $('#cartTotal').textContent = formatMoney(provisionalTotal);
}
function openCart() {
  $('#cartBackdrop').hidden = false;
  document.body.classList.add('is-locked');
  $('#closeCart').focus();
}
function closeCart() {
  $('#cartBackdrop').hidden = true;
  document.body.classList.remove('is-locked');
}
async function copySelection() {
  const entries = Object.entries(state.selection).filter(([id,quantity])=>getProduct(id)&&quantity>0);
  if (!entries.length) return showToast('Primero añade un producto a tu selección');
  const lines = entries.map(([id,quantity]) => {
    const product = getProduct(id);
    return quantity+' × '+product.name+' — '+priceText(product);
  });
  const message = 'Hola, Koffein. Quisiera consultar disponibilidad de esta selección:\\n\\n'+lines.join('\\n')+'\\n\\n¿Me ayudan a confirmar precios y disponibilidad?';
  try {
    await navigator.clipboard.writeText(message);
    showToast('Selección copiada. Puedes consultarla en barra.');
  } catch (_) {
    const area = document.createElement('textarea');
    area.value = message;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); showToast('Selección copiada.'); }
    catch (error) { showToast('No se pudo copiar en este navegador.'); }
    area.remove();
  }
}
document.addEventListener('click',event => {
  const segmentButton = event.target.closest('[data-segment]');
  if (segmentButton) {
    state.segment = segmentButton.dataset.segment;
    state.category = 'Todo';
    state.search = '';
    $('#searchInput').value = '';
    renderAll();
    return;
  }
  const categoryButton = event.target.closest('[data-category]');
  if (categoryButton) {
    state.category = categoryButton.dataset.category;
    renderFilters();
    renderMenu();
    return;
  }
  const actionButton = event.target.closest('[data-action]');
  if (actionButton) {
    const id = actionButton.dataset.id;
    const action = actionButton.dataset.action;
    if (action === 'detail') openProduct(id);
    if (action === 'add') addToSelection(id);
    if (action === 'qty') adjustQuantity(id,Number(actionButton.dataset.change));
    if (action === 'close-product') closeProduct();
  }
});
$('#searchInput').addEventListener('input',event => { state.search = event.target.value; renderMenu(); });
$('#jumpToMenu').addEventListener('click',() => $('#menu').scrollIntoView({behavior:'smooth'}));
$('#openCart').addEventListener('click',openCart);
$('#closeCart').addEventListener('click',closeCart);
$('#copySelection').addEventListener('click',copySelection);
$('#closeProduct').addEventListener('click',closeProduct);
$('#productBackdrop').addEventListener('click',event=>{if(event.target.id==='productBackdrop')closeProduct();});
$('#cartBackdrop').addEventListener('click',event=>{if(event.target.id==='cartBackdrop')closeCart();});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){closeProduct();closeCart();}
  if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();$('#searchInput').focus();}
});
document.addEventListener('pointermove',event=>{
  const el=event.target.closest('.card-visual');
  if(!el||event.pointerType!=='mouse')return;
  const rect=el.getBoundingClientRect();
  const x=(event.clientX-rect.left)/rect.width-.5;
  const y=(event.clientY-rect.top)/rect.height-.5;
  el.style.transform='perspective(700px) rotateX('+(-y*4)+'deg) rotateY('+(x*4)+'deg) scale(1.025)';
});
document.addEventListener('pointerout',event=>{
  const el=event.target.closest('.card-visual');
  if(el&&!el.contains(event.relatedTarget))el.style.transform='';
});
renderAll();
renderCart();
