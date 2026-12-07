/**
 * Headless WooCommerce Store API cart client (V13).
 *
 * This module is intentionally not bootstrapped by the prototype UI.
 * It uses an anonymous Cart-Token, session-scoped storage and credentials:omit.
 * It never calls the checkout/payment endpoint.
 */
export const DEFAULT_CART_API_BASE = "https://koffein.mx/wp-json/wc/store/v1";
const TOKEN_STORAGE_PREFIX = "koffein.store.cart-token.v1:";

function resolveSessionStorage() {
  try {
    return globalThis.sessionStorage || null;
  } catch {
    return null;
  }
}

function normalizeApiBase(value) {
  const base = new URL(String(value));
  if (base.protocol !== "https:") {
    throw new TypeError("La Store API debe usar HTTPS.");
  }
  if (base.username || base.password) {
    throw new TypeError("La URL de Store API no debe contener credenciales.");
  }
  base.pathname = base.pathname.replace(/\/+$/, "") + "/";
  base.search = "";
  base.hash = "";
  return base;
}

function positiveInteger(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(label + " debe ser un entero positivo.");
  }
  return value;
}

function normalizeVariation(variation) {
  if (variation === undefined) return [];
  if (!Array.isArray(variation)) {
    throw new TypeError("variation debe ser una lista de atributos.");
  }
  return variation.map((entry, index) => {
    const attribute = String(entry?.attribute || "").trim();
    const value = String(entry?.value || "").trim();
    if (!attribute || !value) {
      throw new TypeError("Cada variación requiere attribute y value válidos (índice " + index + ").");
    }
    return { attribute, value };
  });
}

function readCartTokenHeader(response) {
  try {
    return response?.headers?.get?.("Cart-Token")
      || response?.headers?.get?.("cart-token")
      || null;
  } catch {
    return null;
  }
}

export class WooCommerceCartClient {
  constructor({
    apiBase = DEFAULT_CART_API_BASE,
    fetchImpl = globalThis.fetch,
    storage = resolveSessionStorage(),
    timeoutMs = 12000
  } = {}) {
    this.base = normalizeApiBase(apiBase);
    if (typeof fetchImpl !== "function") {
      throw new TypeError("fetch no está disponible en este entorno.");
    }
    this.fetchImpl = fetchImpl;
    this.storage = storage;
    this.timeoutMs = positiveInteger(timeoutMs, "timeoutMs");
    this.storageKey = TOKEN_STORAGE_PREFIX + encodeURIComponent(this.base.origin);
    this.cartToken = this.readStoredToken();
  }

  get hasCartToken() {
    return Boolean(this.cartToken);
  }

  readStoredToken() {
    try {
      const value = this.storage?.getItem?.(this.storageKey);
      return typeof value === "string" && value.length > 0 && value.length <= 4096
        ? value
        : null;
    } catch {
      return null;
    }
  }

  persistCartToken(token) {
    if (typeof token !== "string" || !token.trim() || token.length > 4096 || /[\r\n]/.test(token)) {
      return;
    }
    this.cartToken = token.trim();
    try {
      this.storage?.setItem?.(this.storageKey, this.cartToken);
    } catch {
      // Keep the token in memory for this client instance if storage is unavailable.
    }
  }

  endpoint(path, params = {}) {
    const url = new URL(String(path).replace(/^\/+/, ""), this.base);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
    return url;
  }

  async request(path, { method = "GET", params = {} } = {}) {
    const url = this.endpoint(path, params);
    const headers = { Accept: "application/json" };
    if (this.cartToken) headers["Cart-Token"] = this.cartToken;

    const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(this.timeoutMs)
      : undefined;
    const response = await this.fetchImpl(url.toString(), {
      method,
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      headers,
      ...(signal ? { signal } : {})
    });

    const freshToken = readCartTokenHeader(response);
    if (freshToken) this.persistCartToken(freshToken);

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      // Some error responses or successful DELETE routes may have no JSON body.
    }

    if (!response || !response.ok) {
      const error = new Error(
        "WooCommerce Store API respondió HTTP " + (response?.status ?? "desconocido") + "."
      );
      error.code = "STORE_API_HTTP_ERROR";
      error.status = response?.status ?? null;
      error.payload = payload;
      throw error;
    }
    return payload;
  }

  async getCart() {
    const cart = await this.request("cart");
    if (!cart || !Array.isArray(cart.items) || typeof cart.totals !== "object" || cart.totals === null) {
      const error = new TypeError("La Store API no devolvió el contrato esperado de carrito.");
      error.code = "STORE_API_CART_FORMAT_ERROR";
      throw error;
    }
    return {
      cart,
      writable: this.hasCartToken,
      tokenState: this.hasCartToken ? "available_in_current_session" : "not_exposed_by_store_origin"
    };
  }

  requireCartToken() {
    if (!this.hasCartToken) {
      const error = new Error(
        "No se pudo leer Cart-Token. Verifica que el origen exponga el encabezado Cart-Token mediante CORS."
      );
      error.code = "STORE_API_CART_TOKEN_UNAVAILABLE";
      throw error;
    }
  }

  async refreshAfterMutation() {
    try {
      return await this.getCart();
    } catch (cause) {
      const error = new Error(
        "La mutación respondió correctamente, pero no se pudo recuperar el carrito y sus totales del servidor."
      );
      error.code = "STORE_API_CART_REFRESH_FAILED";
      error.mutationMayHaveApplied = true;
      error.cause = cause;
      throw error;
    }
  }

  async addItem({ id, quantity = 1, variation } = {}) {
    const productId = positiveInteger(id, "id");
    const amount = positiveInteger(quantity, "quantity");
    const attributes = normalizeVariation(variation);
    this.requireCartToken();
    const params = { id: productId, quantity: amount };
    attributes.forEach((entry, index) => {
      params["variation[" + index + "][attribute]"] = entry.attribute;
      params["variation[" + index + "][value]"] = entry.value;
    });
    await this.request("cart/items", { method: "POST", params });
    return this.refreshAfterMutation();
  }

  async updateItem({ key, quantity } = {}) {
    const itemKey = String(key || "");
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(itemKey)) {
      throw new TypeError("key de carrito inválida.");
    }
    const amount = positiveInteger(quantity, "quantity");
    this.requireCartToken();
    await this.request("cart/items/" + encodeURIComponent(itemKey), {
      method: "PUT",
      params: { quantity: amount }
    });
    return this.refreshAfterMutation();
  }

  async removeItem({ key } = {}) {
    const itemKey = String(key || "");
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(itemKey)) {
      throw new TypeError("key de carrito inválida.");
    }
    this.requireCartToken();
    await this.request("cart/items/" + encodeURIComponent(itemKey), { method: "DELETE" });
    return this.refreshAfterMutation();
  }
}
