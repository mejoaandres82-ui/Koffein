/**
 * Koffein V13 — local demo commerce.
 *
 * Every option, menu price, recipe quantity, fulfilment fee and demo order is
 * synthetic. This module deliberately makes no WooCommerce cart/checkout calls,
 * sends no personal data and never processes a payment.
 */
const CATALOG_URL = new URL("../../catalog/demo-commerce-catalog.v1.json", import.meta.url);
const CART_KEY = "koffein_demo_cart_v1";
const currency = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
let catalog = null;
let cart = [];
let checkoutMode = false;
let completedDemoOrder = null;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function safeStorageRead() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const value = raw ? JSON.parse(raw) : [];
    return Array.isArray(value) ? value.filter(row =>
      row && typeof row.productId === "string" &&
      typeof row.variantId === "string" &&
      Number.isSafeInteger(row.quantity) && row.quantity > 0
    ) : [];
  } catch {
    return [];
  }
}

function persistCart() {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    return true;
  } catch {
    announce("El navegador no permitió guardar el carrito de muestra. La sesión seguirá en memoria.", "warning");
    return false;
  }
}

function findProduct(id) {
  return catalog?.items?.find(item => item.id === id) || null;
}

function findVariant(product, variantId) {
  return product?.variants?.find(variant => variant.id === variantId) || null;
}

function announce(message, kind = "info") {
  const node = $("#commerceCartStatus");
  if (!node) return;
  node.textContent = message;
  node.dataset.state = kind;
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function itemDetails(row) {
  const product = findProduct(row.productId);
  const variant = findVariant(product, row.variantId);
  if (!product || !variant) return null;
  return { product, variant };
}

function totalQuantity() {
  return cart.reduce((sum, row) => sum + row.quantity, 0);
}

function cartSubtotal() {
  return cart.reduce((sum, row) => {
    const details = itemDetails(row);
    return sum + (details ? details.variant.price_mxn * row.quantity : 0);
  }, 0);
}

function updateDock() {
  const count = $("#commerceCartCount");
  const dock = $("#commerceCartDock");
  if (count) {
    count.textContent = String(totalQuantity());
    count.setAttribute("aria-label", totalQuantity() + " unidades en carrito de muestra");
  }
  if (dock) dock.hidden = cart.length === 0;
  $$("[data-demo-cart-count]").forEach(node => node.textContent = String(totalQuantity()));
}

function openCart() {
  const modal = $("#commerceCartModal");
  if (!modal) return;
  modal.classList.add("open");
  document.body.style.overflow = "hidden";
  $("#commerceCartClose")?.focus({ preventScroll: true });
}

function closeCart() {
  $("#commerceCartModal")?.classList.remove("open");
  document.body.style.overflow = "";
  $("#commerceCartOpen")?.focus({ preventScroll: true });
}

function quantityButtons(row, disabled) {
  const controls = make("div", "commerce-quantity");
  const minus = make("button", "commerce-quantity-button", "−");
  minus.type = "button";
  minus.disabled = disabled || row.quantity <= 1;
  minus.dataset.demoQuantity = "decrease";
  minus.dataset.demoKey = row.key;
  minus.setAttribute("aria-label", "Reducir cantidad de muestra");
  const value = make("span", "commerce-quantity-value", String(row.quantity));
  value.setAttribute("aria-live", "polite");
  const plus = make("button", "commerce-quantity-button", "+");
  plus.type = "button";
  plus.disabled = disabled || row.quantity >= 20;
  plus.dataset.demoQuantity = "increase";
  plus.dataset.demoKey = row.key;
  plus.setAttribute("aria-label", "Aumentar cantidad de muestra");
  controls.append(minus, value, plus);
  return controls;
}

function renderCart() {
  const list = $("#commerceCartItems");
  const empty = $("#commerceCartEmpty");
  const totals = $("#commerceCartTotals");
  if (!list || !empty || !totals) return;

  list.replaceChildren();
  const validRows = cart.filter(row => itemDetails(row));
  empty.hidden = validRows.length > 0;
  if (!validRows.length) {
    totals.replaceChildren();
    totals.hidden = true;
    updateDock();
    return;
  }

  totals.hidden = false;
  for (const row of validRows) {
    const { product, variant } = itemDetails(row);
    const article = make("article", "commerce-cart-item");
    article.append(make("div", "commerce-cart-placeholder", "K"));
    const content = make("div", "commerce-cart-item-content");
    content.append(
      make("h3", "commerce-cart-item-title", product.name),
      make("p", "commerce-cart-item-variation", variant.label + " · " + variant.display_size),
      make("p", "commerce-cart-item-price", currency.format(variant.price_mxn) + " · precio de muestra"),
      quantityButtons(row, false)
    );
    const remove = make("button", "commerce-cart-remove", "Eliminar muestra");
    remove.type = "button";
    remove.dataset.demoRemove = row.key;
    remove.setAttribute("aria-label", "Eliminar " + product.name + " del carrito de muestra");
    content.append(remove);
    article.append(content);
    list.append(article);
  }

  const subtotal = cartSubtotal();
  totals.replaceChildren();
  const line = make("div", "commerce-cart-total");
  line.append(
    make("span", "", "Subtotal sintético"),
    make("strong", "", currency.format(subtotal))
  );
  totals.append(line);
  totals.append(make("p", "commerce-cart-note",
    "Precios inventados para la demostración. Impuestos, envío y cargos reales no están configurados."
  ));
  updateDock();
}

function addSample(productId, variantId, source = "catalog") {
  const product = findProduct(productId);
  const variant = findVariant(product, variantId);
  if (!product || !variant || !variant.simulation_only || variant.woo_product_id || variant.woo_variation_id) {
    announce("Esta opción no pertenece al catálogo de muestra. No se agregó nada.", "error");
    return;
  }
  const existing = cart.find(row => row.productId === productId && row.variantId === variantId);
  if (existing) existing.quantity = Math.min(existing.quantity + 1, 20);
  else cart.push({
    key: "demo-" + productId + "-" + variantId,
    productId,
    variantId,
    quantity: 1,
    createdAt: new Date().toISOString(),
    simulationOnly: true
  });
  persistCart();
  renderCart();
  if (source === "product_detail") $("#productModal")?.classList.remove("open");
  announce(product.name + " añadido al carrito de muestra. No se envió a Koffein.", "success");
  window.dispatchEvent(new CustomEvent("koffein:demo-commerce-event", {
    detail: { event: "demo_add_to_cart", product_id: productId, variant_id: variantId, source, simulation_only: true }
  }));
  openCart();
}

function renderDemoSelector(mappingId) {
  const product = findProduct(mappingId);
  const select = $('[data-demo-bean-variant="' + mappingId + '"]');
  const button = $('[data-demo-bean-add="' + mappingId + '"]');
  const status = $('[data-demo-bean-commerce-status="' + mappingId + '"]');
  if (!product || !select || !button || !status) return;
  if (select.dataset.demoReady === "true") return;
  select.replaceChildren();
  const placeholder = make("option", "", "Selecciona una presentación de muestra");
  placeholder.value = "";
  select.append(placeholder);
  for (const variant of product.variants) {
    const option = make("option", "",
      variant.label + " · " + currency.format(variant.price_mxn) + " (precio de muestra)"
    );
    option.value = variant.id;
    select.append(option);
  }
  select.disabled = false;
  select.dataset.demoReady = "true";
  button.disabled = true;
  button.textContent = "Añadir muestra";
  status.textContent = "Variantes y precios sintéticos. No son ofertas ni IDs de WooCommerce.";
  const card = select.closest(".origin-card");
  const priceNode = card?.querySelector(".origin-price");
  const samplePrices = product.variants.map(variant => variant.price_mxn);
  if (priceNode && samplePrices.length) {
    const minimum = Math.min(...samplePrices);
    const maximum = Math.max(...samplePrices);
    priceNode.textContent = minimum === maximum
      ? currency.format(minimum) + " MXN · muestra"
      : currency.format(minimum) + "–" + currency.format(maximum) + " MXN · rango sintético de muestra";
  }
}

function injectMenuButtons() {
  $("#productsGrid .product-card").forEach(card => {
    const id = $('[data-quick-add]', card)?.dataset.quickAdd;
    const product = findProduct(id);
    const actions = $(".product-card-actions", card);
    if (!product) return;
    const price = $(".price", card);
    if (price && price.dataset.demoPriceReady !== product.id) {
      const amount = make("span", "", currency.format(product.demo_price_mxn));
      const caption = make("small", "", "MXN · precio sintético de muestra");
      price.replaceChildren(amount, caption);
      price.dataset.demoPriceReady = product.id;
    }
    if (!actions || $("[data-demo-add]", actions)) return;
    const button = make("button", "quick-add demo-add", "Añadir muestra");
    button.type = "button";
    button.dataset.demoAdd = product.id;
    button.setAttribute("aria-label", "Añadir " + product.name + " al carrito de muestra");
    actions.append(button);
  });
}

function paintModalSampleData() {
  const modal = $("#productModal");
  const product = findProduct(modal?.dataset.productId);
  if (!product) return;
  const price = $("#modalPrice");
  if (price) price.textContent = currency.format(product.demo_price_mxn) + " MXN · precio sintético de muestra";
  const status = $("#modalStatus");
  if (status) status.textContent = "DEMO · DATOS SIMULADOS";
  const tech = $("#modalTech");
  if (tech) {
    const recipe = (product.sample_recipe || []).map(part => part.ingredient + ": " + part.amount + " " + part.unit).join("; ");
    tech.textContent = "RECETA PARAMÉTRICA DEMO: " + recipe + ". " + product.recipe_status + ". " + product.allergen_status +
      ". Los ingredientes y cantidades son ilustrativos; no representan la receta servida y no son aptos para decisiones de alergias o consumo.";
  }
  const editorial = $("#modalEditorialStatus");
  if (editorial) editorial.textContent = "FICHA DE MUESTRA · no representa receta, tamaño o declaración de alérgenos de Koffein.";
}

function injectModalButton() {
  const actions = $("#modalAddSelection")?.parentElement;
  if (!actions || $("#demoModalAdd")) return;
  const button = make("button", "btn demo-modal-add", "Añadir muestra al carrito");
  button.type = "button";
  button.id = "demoModalAdd";
  button.addEventListener("click", () => {
    const productId = $("#productModal")?.dataset.productId;
    const product = findProduct(productId);
    if (!product?.variants?.length) {
      announce("No se encontró el producto en el catálogo de muestra.", "error");
      return;
    }
    addSample(product.id, product.variants[0].id, "product_detail");
  });
  actions.prepend(button);
}

function renderCheckout() {
  const host = $("#commerceCheckoutPanel");
  if (!host) return;
  host.hidden = false;
  host.replaceChildren();
  const heading = make("h3", "commerce-cart-item-title", "Cierre de compra · Simulación");
  const note = make("p", "commerce-cart-note",
    "Este paso utiliza un método de entrega y una tarifa ficticios. No pide dirección, no contacta repartidores y no cobra."
  );
  const label = make("label", "", "Método de entrega de muestra");
  label.htmlFor = "demoFulfilment";
  const select = document.createElement("select");
  select.id = "demoFulfilment";
  select.className = "commerce-demo-select";
  for (const entry of [
    { value: "pickup", label: "Recoger en barra · $0 muestra" },
    { value: "delivery", label: "Entrega simulada · $35 muestra" }
  ]) {
    const option = make("option", "", entry.label);
    option.value = entry.value;
    select.append(option);
  }
  const preview = make("p", "commerce-cart-note", "Total de muestra: " + currency.format(cartSubtotal()));
  const confirm = make("button", "primary", "Confirmar pedido de muestra");
  confirm.type = "button";
  confirm.id = "demoConfirmOrder";
  const cancel = make("button", "", "Volver al carrito");
  cancel.type = "button";
  cancel.addEventListener("click", () => {
    host.hidden = true;
    checkoutMode = false;
  });
  select.addEventListener("change", () => {
    const shipping = select.value === "delivery" ? 35 : 0;
    preview.textContent = "Total sintético: " + currency.format(cartSubtotal() + shipping) +
      " (incluye " + currency.format(shipping) + " de entrega simulada)";
  });
  confirm.addEventListener("click", () => completeDemoOrder(select.value));
  host.append(heading, note, label, select, preview, confirm, cancel);
}

function completeDemoOrder(fulfilment) {
  if (!cart.length) {
    announce("Agrega al menos un producto de muestra antes de simular el pedido.", "warning");
    return;
  }
  const shipping = fulfilment === "delivery" ? 35 : 0;
  const reference = "DEMO-" + new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  completedDemoOrder = {
    reference,
    createdAt: new Date().toISOString(),
    items: cart.map(row => {
      const details = itemDetails(row);
      return {
        product: details.product.name,
        variant: details.variant.label,
        quantity: row.quantity,
        unitPriceMxn: details.variant.price_mxn
      };
    }),
    subtotalMxn: cartSubtotal(),
    simulatedDeliveryMxn: shipping,
    totalMxn: cartSubtotal() + shipping,
    fulfilment,
    status: "SIMULATED_NOT_SUBMITTED",
    payment: "NO_PAYMENT"
  };
  const host = $("#commerceCheckoutPanel");
  host.replaceChildren();
  host.append(
    make("p", "eyebrow", "MUESTRA · NO ES UNA ORDEN REAL"),
    make("h3", "commerce-heading", "Pedido simulado creado."),
    make("p", "commerce-cart-total", "Referencia: " + reference),
    make("p", "commerce-cart-note", "No se envió nada a Koffein, WooCommerce, una cocina ni una pasarela. No hubo cobro ni reserva."),
    make("p", "commerce-cart-total", "Total ficticio: " + currency.format(completedDemoOrder.totalMxn))
  );
  const newDemo = make("button", "primary", "Empezar otra demostración");
  newDemo.type = "button";
  newDemo.addEventListener("click", () => {
    cart = [];
    completedDemoOrder = null;
    checkoutMode = false;
    persistCart();
    host.hidden = true;
    renderCart();
    announce("Carrito de muestra reiniciado.", "success");
  });
  host.append(newDemo);
  announce("Pedido de muestra generado localmente. No es una compra real.", "success");
  window.dispatchEvent(new CustomEvent("koffein:demo-commerce-event", {
    detail: { event: "demo_order_completed", reference, total_mxn: completedDemoOrder.totalMxn, simulation_only: true }
  }));
}

function bindEvents() {
  $("#commerceCartOpen")?.addEventListener("click", () => {
    openCart();
    renderCart();
  });
  $("#commerceCartClose")?.addEventListener("click", closeCart);
  $("#commerceCartContinue")?.addEventListener("click", closeCart);
  $("#commerceCartModal")?.addEventListener("click", event => {
    if (event.target?.id === "commerceCartModal") closeCart();
  });
  $("#commerceCartCheckout")?.addEventListener("click", () => {
    if (!cart.length) {
      announce("El carrito de muestra está vacío.", "warning");
      return;
    }
    checkoutMode = true;
    renderCheckout();
  });

  document.addEventListener("click", event => {
    const menuAdd = event.target.closest?.("[data-demo-add]");
    if (menuAdd) {
      const product = findProduct(menuAdd.dataset.demoAdd);
      if (product?.variants?.[0]) addSample(product.id, product.variants[0].id, "menu_card");
      return;
    }
    const beanAdd = event.target.closest?.("[data-demo-bean-add]");
    if (beanAdd) {
      const select = $('[data-demo-bean-variant="' + beanAdd.dataset.demoBeanAdd + '"]');
      if (select?.value) addSample(beanAdd.dataset.demoBeanAdd, select.value, "retail_origin_card");
      else announce("Selecciona una presentación de muestra.", "warning");
      return;
    }
    const quantity = event.target.closest?.("[data-demo-quantity]");
    if (quantity) {
      const row = cart.find(item => item.key === quantity.dataset.demoKey);
      if (!row) return;
      row.quantity = Math.max(1, Math.min(20, row.quantity + (quantity.dataset.demoQuantity === "increase" ? 1 : -1)));
      persistCart();
      renderCart();
      return;
    }
    const remove = event.target.closest?.("[data-demo-remove]");
    if (remove) {
      cart = cart.filter(row => row.key !== remove.dataset.demoRemove);
      persistCart();
      renderCart();
      announce("Producto eliminado del carrito de muestra.", "success");
    }
  });

  document.addEventListener("change", event => {
    const select = event.target.closest?.("[data-demo-bean-variant]");
    if (!select) return;
    const button = $('[data-demo-bean-add="' + select.dataset.demoBeanVariant + '"]');
    if (button) button.disabled = !select.value;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && $("#commerceCartModal")?.classList.contains("open")) closeCart();
  });
  $("#commerceCartCheckout")?.removeAttribute("disabled");
  $("#commerceCartCheckout")?.removeAttribute("aria-disabled");
  $("#commerceCartCheckout")?.addEventListener("click", () => { $("#commerceCheckoutPanel")?.scrollIntoView?.({ block: "nearest" }); });
}

async function init() {
  try {
    const response = await fetch(CATALOG_URL, { cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("No se pudo cargar el catálogo demo.");
    catalog = await response.json();
    if (catalog.mode !== "DEMO_ONLY" || catalog.commerce_policy?.live_cart_mutations !== false) {
      throw new Error("El catálogo no pasó la compuerta DEMO_ONLY.");
    }
  } catch (error) {
    announce(error instanceof Error ? error.message : "No se pudo inicializar la tienda demo.", "error");
    return;
  }

  cart = safeStorageRead();
  for (const row of cart) {
    const details = itemDetails(row);
    if (!details || row.simulationOnly !== true) {
      cart = cart.filter(candidate => candidate !== row);
    }
  }
  persistCart();
  bindEvents();
  injectMenuButtons();
  injectModalButton();
  const modal = $("#productModal");
  if (modal && "MutationObserver" in window) {
    const modalObserver = new MutationObserver(paintModalSampleData);
    modalObserver.observe(modal, { attributes: true, attributeFilter: ["data-product-id"] });
  }
  paintModalSampleData();
  for (const bean of catalog.items.filter(item => item.type === "coffee_retail_sample")) {
    renderDemoSelector(bean.id);
  }

  const grid = $("#productsGrid");
  if (grid && "MutationObserver" in window) {
    const observer = new MutationObserver(injectMenuButtons);
    observer.observe(grid, { childList: true, subtree: true });
  }
  const originGrid = $("#originGrid");
  if (originGrid && "MutationObserver" in window) {
    const observer = new MutationObserver(() => {
      for (const bean of catalog.items.filter(item => item.type === "coffee_retail_sample")) renderDemoSelector(bean.id);
    });
    observer.observe(originGrid, { childList: true, subtree: true });
  }

  renderCart();
  updateDock();
  announce("Modo DEMO activo: precios, variantes y pedidos son datos de muestra.", "warning");
  window.KoffeinDemoCommerceV13 = {
    getCatalog: () => catalog,
    getCart: () => cart.slice(),
    getDemoOrder: () => completedDemoOrder,
    clear: () => {
      cart = [];
      completedDemoOrder = null;
      persistCart();
      renderCart();
    }
  };
  window.dispatchEvent(new CustomEvent("koffein:demo-commerce-ready", {
    detail: {
      catalogCount: catalog.items.length,
      mode: catalog.mode,
      checkout: "local_simulation_only"
    }
  }));
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    void init();
  }
}
