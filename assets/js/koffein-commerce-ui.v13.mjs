import { DEFAULT_CART_API_BASE, WooCommerceCartClient } from "./koffein-woocommerce-cart.v13.mjs";

const API_BASE = window.KOFFEIN_STORE_API_BASE || DEFAULT_CART_API_BASE;
const CART_COUNT_ID = "commerceCartCount";
const CART_STATUS_ID = "commerceCartStatus";
let client = null;
let currentCart = null;
let pending = false;
let verifiedProducts = new Map();
let verifiedVariants = new Map();

function byId(id) {
  return document.getElementById(id);
}

function setStatus(message, kind = "info") {
  const node = byId(CART_STATUS_ID);
  if (!node) return;
  node.textContent = message;
  node.dataset.state = kind;
}

function getClient() {
  if (!client) {
    client = new WooCommerceCartClient({ apiBase: API_BASE });
  }
  return client;
}

function minorUnitFormat(value, currencyCode = "MXN", minorUnit = 2) {
  const amount = Number(value);
  const unit = Number.isInteger(Number(minorUnit)) ? Number(minorUnit) : 2;
  if (!Number.isFinite(amount) || unit < 0 || unit > 6) return "—";
  try {
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: /^[A-Z]{3}$/.test(currencyCode) ? currencyCode : "MXN"
    }).format(amount / (10 ** unit));
  } catch {
    return amount / (10 ** unit) + " " + currencyCode;
  }
}

function createElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function openDrawer() {
  const modal = byId("commerceCartModal");
  if (!modal) return;
  modal.classList.add("open");
  document.body.style.overflow = "hidden";
  byId("commerceCartClose")?.focus({ preventScroll: true });
}

function closeDrawer() {
  const modal = byId("commerceCartModal");
  if (!modal) return;
  modal.classList.remove("open");
  document.body.style.overflow = "";
  byId("commerceCartOpen")?.focus({ preventScroll: true });
}

function updateCartCount(cart) {
  const countNode = byId(CART_COUNT_ID);
  if (!countNode) return;
  const count = Array.isArray(cart?.items)
    ? cart.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
    : 0;
  countNode.textContent = String(count);
  countNode.setAttribute("aria-label", count + " productos en el carrito");
  const dock = byId("commerceCartDock");
  if (dock) dock.hidden = count === 0;
}

function quantityControl(item) {
  const wrapper = createElement("div", "commerce-quantity");
  const quantity = Number(item.quantity) || 1;
  const limits = item.quantity_limits || {};
  const minimum = Number(limits.minimum) || 1;
  const maximum = Number.isFinite(Number(limits.maximum)) ? Number(limits.maximum) : 9999;
  const step = Math.max(1, Number(limits.multiple_of) || 1);
  const editable = limits.editable !== false;
  const decrease = createElement("button", "commerce-quantity-button", "−");
  decrease.type = "button";
  decrease.disabled = !editable || pending || quantity <= minimum;
  decrease.setAttribute("aria-label", "Reducir cantidad de " + (item.name || "producto"));
  decrease.dataset.quantityAction = "decrease";
  decrease.dataset.cartKey = item.key;
  const value = createElement("span", "commerce-quantity-value", String(quantity));
  value.setAttribute("aria-live", "polite");
  const increase = createElement("button", "commerce-quantity-button", "+");
  increase.type = "button";
  increase.disabled = !editable || pending || quantity + step > maximum;
  increase.setAttribute("aria-label", "Aumentar cantidad de " + (item.name || "producto"));
  increase.dataset.quantityAction = "increase";
  increase.dataset.cartKey = item.key;
  wrapper.append(decrease, value, increase);
  return wrapper;
}

function variationDescription(item) {
  if (!Array.isArray(item.variation) || item.variation.length === 0) return "";
  return item.variation
    .map(attribute => [attribute.attribute, attribute.value].filter(Boolean).join(": "))
    .filter(Boolean)
    .join(" · ");
}

function renderCart(cart) {
  currentCart = cart;
  updateCartCount(cart);
  const list = byId("commerceCartItems");
  const empty = byId("commerceCartEmpty");
  const totals = byId("commerceCartTotals");
  if (!list || !empty || !totals) return;

  list.replaceChildren();
  const items = Array.isArray(cart?.items) ? cart.items : [];
  empty.hidden = items.length > 0;
  if (items.length === 0) {
    totals.replaceChildren();
    totals.hidden = true;
    return;
  }

  totals.hidden = false;
  for (const item of items) {
    const row = createElement("article", "commerce-cart-item");
    const imageUrl = item.images?.[0]?.thumbnail || item.images?.[0]?.src || "";
    if (imageUrl) {
      const image = document.createElement("img");
      image.src = imageUrl;
      image.alt = "";
      image.loading = "lazy";
      image.width = 68;
      image.height = 68;
      row.append(image);
    } else {
      row.append(createElement("div", "commerce-cart-placeholder", "K"));
    }

    const content = createElement("div", "commerce-cart-item-content");
    const title = createElement("h3", "commerce-cart-item-title", item.name || "Producto");
    content.append(title);
    const variation = variationDescription(item);
    if (variation) content.append(createElement("p", "commerce-cart-item-variation", variation));

    const prices = item.prices || {};
    const currency = prices.currency_code || cart.totals?.currency_code || "MXN";
    const minor = prices.currency_minor_unit ?? cart.totals?.currency_minor_unit ?? 2;
    const unitPrice = createElement("p", "commerce-cart-item-price",
      minorUnitFormat(prices.price, currency, minor) + " / unidad");
    content.append(unitPrice, quantityControl(item));

    const remove = createElement("button", "commerce-cart-remove", "Eliminar");
    remove.type = "button";
    remove.dataset.cartRemove = item.key;
    remove.disabled = pending;
    remove.setAttribute("aria-label", "Eliminar " + (item.name || "producto") + " del carrito");
    content.append(remove);
    row.append(content);
    list.append(row);
  }

  totals.replaceChildren();
  const totalsValue = cart.totals || {};
  const total = createElement("div", "commerce-cart-total");
  total.append(
    createElement("span", "", "Total calculado por WooCommerce"),
    createElement("strong", "", minorUnitFormat(
      totalsValue.total_price,
      totalsValue.currency_code || "MXN",
      totalsValue.currency_minor_unit ?? 2
    ))
  );
  totals.append(total);
  const shipping = totalsValue.total_shipping;
  if (shipping !== undefined && shipping !== null && Number(shipping) > 0) {
    totals.append(createElement("p", "commerce-cart-note", "El envío mostrado por la tienda se incluye en el total."));
  } else {
    totals.append(createElement("p", "commerce-cart-note", "Envío, impuestos y cargos finales se confirman según los datos de entrega y la tienda."));
  }
}

async function refreshCart({ open = false } = {}) {
  if (pending) return currentCart;
  pending = true;
  setStatus("Consultando carrito seguro de WooCommerce…");
  try {
    const result = await getClient().getCart();
    renderCart(result.cart);
    if (open) openDrawer();
    setStatus("Carrito sincronizado con WooCommerce.", "success");
    return result.cart;
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "No se pudo consultar el carrito.", "error");
    throw error;
  } finally {
    pending = false;
  }
}

function updateCartControls() {
  document.querySelectorAll("[data-bean-add]").forEach(button => {
    const select = document.querySelector('[data-bean-variant="' + button.dataset.beanAdd + '"]');
    button.disabled = pending || !select || select.disabled || !select.value;
  });
  if (currentCart) renderCart(currentCart);
}

function paintVerifiedCatalog(detail) {
  if (!detail || detail.state !== "connected") {
    setStatus("La tienda no pudo verificarse desde este origen. Los enlaces oficiales siguen disponibles.", "warning");
    return;
  }

  verifiedProducts = new Map((detail.items || []).map(item => [item.mappingId, item]));
  verifiedVariants = new Map((detail.variations || []).map(item => [item.mappingId, item]));

  for (const [mappingId, report] of verifiedVariants.entries()) {
    const select = document.querySelector('[data-bean-variant="' + mappingId + '"]');
    const status = document.querySelector('[data-bean-commerce-status="' + mappingId + '"]');
    const add = document.querySelector('[data-bean-add="' + mappingId + '"]');
    if (!select || !status || !add) continue;

    select.replaceChildren();
    const placeholder = createElement("option", "", "Selecciona presentación");
    placeholder.value = "";
    select.append(placeholder);

    const item = verifiedProducts.get(mappingId);
    const variants = Array.isArray(report.variations) ? report.variations : [];
    const eligible = item?.state === "available" &&
      item.live?.type === "variable" &&
      item.live?.isInStock === true &&
      item.live?.isPurchasable === true &&
      report.parentId === item.live.id &&
      report.sku === item.sku &&
      report.state === "variations_found";

    if (!eligible) {
      select.disabled = true;
      status.textContent = "No se pudo verificar la identidad o disponibilidad de las presentaciones. Usa la tienda oficial.";
      add.disabled = true;
      continue;
    }

    const validVariants = variants.filter(variant =>
      Number.isSafeInteger(variant.id) &&
      variant.id > 0 &&
      typeof variant.sku === "string" &&
      variant.sku.startsWith(item.sku + "-")
    );

    for (const variant of validVariants) {
      const option = createElement("option", "",
        variant.label + (
          variant.isInStock === true && variant.isPurchasable === true
            ? " · disponible"
            : " · no disponible"
        )
      );
      option.value = String(variant.id);
      option.disabled = variant.isInStock !== true || variant.isPurchasable !== true;
      select.append(option);
    }

    select.disabled = validVariants.filter(v => v.isInStock === true && v.isPurchasable === true).length === 0;
    status.textContent = select.disabled
      ? "No hay presentaciones disponibles en la última consulta."
      : "Presentaciones verificadas en la tienda. El precio final se calcula al añadir al carrito.";
    add.disabled = true;
  }
  setStatus("Catálogo y presentaciones verificadas por SKU.", "success");
}

async function addVerifiedVariation(mappingId) {
  if (pending) return;
  const product = verifiedProducts.get(mappingId);
  const report = verifiedVariants.get(mappingId);
  const select = document.querySelector('[data-bean-variant="' + mappingId + '"]');
  const addButton = document.querySelector('[data-bean-add="' + mappingId + '"]');
  const status = document.querySelector('[data-bean-commerce-status="' + mappingId + '"]');
  const selectedId = Number(select?.value);
  const variant = report?.variations?.find(item => item.id === selectedId);

  if (
    product?.state !== "available" ||
    !product.live?.id ||
    report?.parentId !== product.live.id ||
    report?.sku !== product.sku ||
    !variant ||
    variant.isInStock !== true ||
    variant.isPurchasable !== true
  ) {
    if (status) status.textContent = "La presentación dejó de estar verificada. Actualiza la tienda o continúa en la ficha oficial.";
    return;
  }

  pending = true;
  updateCartControls();
  if (addButton) addButton.textContent = "Agregando…";
  if (status) status.textContent = "Confirmando existencia y precio con WooCommerce…";
  setStatus("Creando o recuperando tu carrito anónimo…");

  try {
    const cartClient = getClient();
    await cartClient.getCart(); // obtains the anonymous Cart-Token in this browser session
    const result = await cartClient.addItem({ id: variant.id, quantity: 1 });
    renderCart(result.cart);
    openDrawer();
    setStatus("Producto añadido. Precio y total proceden de WooCommerce.", "success");
    if (status) status.textContent = "Añadido al carrito. Revisa cantidad, impuestos y total antes de continuar.";
    window.dispatchEvent(new CustomEvent("koffein:commerce-event", {
      detail: {
        event: "add_to_cart",
        product_id: mappingId,
        sku: product.sku,
        variation_id: variant.id,
        variation_sku: variant.sku
      }
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo agregar el producto.";
    setStatus(message, "error");
    if (status) status.textContent = message;
  } finally {
    pending = false;
    if (addButton) addButton.textContent = "Agregar al carrito";
    updateCartControls();
  }
}

async function changeQuantity(key, delta) {
  const item = currentCart?.items?.find(row => row.key === key);
  if (!item || pending) return;
  const limits = item.quantity_limits || {};
  const step = Math.max(1, Number(limits.multiple_of) || 1);
  const minimum = Math.max(1, Number(limits.minimum) || 1);
  const maximum = Number.isFinite(Number(limits.maximum)) ? Number(limits.maximum) : 9999;
  const nextQuantity = Number(item.quantity) + (delta * step);
  if (nextQuantity < minimum || nextQuantity > maximum) return;
  pending = true;
  updateCartControls();
  setStatus("Actualizando cantidad en WooCommerce…");
  try {
    const result = await getClient().updateItem({ key, quantity: nextQuantity });
    renderCart(result.cart);
    setStatus("Cantidad actualizada por WooCommerce.", "success");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "No se pudo actualizar la cantidad.", "error");
  } finally {
    pending = false;
    updateCartControls();
  }
}

async function removeCartItem(key) {
  if (pending) return;
  pending = true;
  updateCartControls();
  setStatus("Eliminando producto en WooCommerce…");
  try {
    const result = await getClient().removeItem({ key });
    renderCart(result.cart);
    setStatus("Carrito actualizado por WooCommerce.", "success");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "No se pudo eliminar el producto.", "error");
  } finally {
    pending = false;
    updateCartControls();
  }
}

function bindUi() {
  byId("commerceCartOpen")?.addEventListener("click", async () => {
    openDrawer();
    try {
      await refreshCart();
    } catch {
      // Status is displayed in the drawer; no local cart is substituted.
    }
  });
  byId("commerceCartClose")?.addEventListener("click", closeDrawer);
  byId("commerceCartContinue")?.addEventListener("click", closeDrawer);
  byId("commerceCartModal")?.addEventListener("click", event => {
    if (event.target?.id === "commerceCartModal") closeDrawer();
  });
  byId("commerceCartCheckout")?.addEventListener("click", () => {
    setStatus("El checkout permanece cerrado hasta validar el origen de staging y la pasarela de pago de Koffein.", "warning");
  });

  document.addEventListener("click", event => {
    const add = event.target.closest?.("[data-bean-add]");
    if (add) {
      void addVerifiedVariation(add.dataset.beanAdd);
      return;
    }
    const quantity = event.target.closest?.("[data-quantity-action]");
    if (quantity) {
      void changeQuantity(quantity.dataset.cartKey, quantity.dataset.quantityAction === "increase" ? 1 : -1);
      return;
    }
    const remove = event.target.closest?.("[data-cart-remove]");
    if (remove) void removeCartItem(remove.dataset.cartRemove);
  });

  document.addEventListener("change", event => {
    const select = event.target.closest?.("[data-bean-variant]");
    if (!select) return;
    const add = document.querySelector('[data-bean-add="' + select.dataset.beanVariant + '"]');
    if (add) add.disabled = !select.value || select.disabled || pending;
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && byId("commerceCartModal")?.classList.contains("open")) closeDrawer();
  });

  window.addEventListener("koffein:storefront-verified", event => paintVerifiedCatalog(event.detail));
  window.addEventListener("koffein:storefront-unverified", () => {
    setStatus("Tienda no verificada desde este origen. No se habilita el carrito.", "warning");
  });

  const snapshot = window.KoffeinStorefrontV13?.getSnapshot?.();
  if (snapshot?.state === "connected") {
    paintVerifiedCatalog({
      state: snapshot.state,
      items: (snapshot.items || []).map(item => ({
        mappingId: item.mappingId,
        sku: item.sku,
        state: item.state,
        live: item.live
      })),
      variations: (snapshot.variations || []).map(report => ({
        mappingId: report.mappingId,
        sku: report.sku,
        parentId: report.parentId,
        state: report.state,
        count: report.count,
        variations: (report.variations || []).map(variant => ({
          id: variant.id,
          sku: variant.sku,
          label: variant.label || variant.variation || "",
          attributes: variant.attributes || [],
          isInStock: variant.isInStock,
          isPurchasable: variant.isPurchasable
        }))
      }))
    });
  } else if (snapshot?.state === "unverified") {
    setStatus("No fue posible comprobar la tienda. El carrito no se habilita.", "warning");
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.KoffeinCommerceV13 = {
    refreshCart: () => refreshCart({ open: true }),
    addVerifiedVariation,
    getCart: () => currentCart
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUi, { once: true });
  } else {
    bindUi();
  }
}
