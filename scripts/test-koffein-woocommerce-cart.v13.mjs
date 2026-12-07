import assert from "node:assert/strict";
import {
  DEFAULT_CART_API_BASE,
  WooCommerceCartClient
} from "../assets/js/koffein-woocommerce-cart.v13.mjs";

function makeStorage() {
  const values = new Map();
  return {
    values,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); }
  };
}

function cart(items = []) {
  return { items, totals: { total_price: "12500", currency_code: "MXN", currency_minor_unit: 2 } };
}

function response(payload, { ok = true, status = 200, token = "cart-token-test" } = {}) {
  return {
    ok,
    status,
    headers: new Headers(token ? { "Cart-Token": token } : {}),
    async json() { return payload; }
  };
}

const base = DEFAULT_CART_API_BASE;
assert.throws(() => new WooCommerceCartClient({ apiBase: "http://koffein.mx/wp-json/wc/store/v1", fetchImpl: async () => {} }), /HTTPS/);
assert.throws(() => new WooCommerceCartClient({ apiBase: "https://user:pass@koffein.mx/wp-json/wc/store/v1", fetchImpl: async () => {} }), /credenciales/);

{
  const storage = makeStorage();
  const calls = [];
  const client = new WooCommerceCartClient({
    storage,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return response(cart());
    }
  });
  const result = await client.getCart();
  assert.deepEqual(result.cart, cart());
  assert.equal(result.writable, true);
  assert.equal(client.hasCartToken, true);
  assert.equal(calls[0].init.method, "GET");
  assert.equal(calls[0].init.credentials, "omit");
  assert.equal(calls[0].init.mode, "cors");
  assert.equal(calls[0].init.headers.Accept, "application/json");
  assert.equal(storage.values.get(client.storageKey), "cart-token-test");
}

{
  const storage = makeStorage();
  const calls = [];
  const client = new WooCommerceCartClient({
    storage,
    fetchImpl: async (url, init) => {
      calls.push({ url: new URL(url), init });
      if (calls.length === 1) return response(cart());
      if (calls.length === 2) return response({ key: "new-item-key", id: 49, quantity: 2 });
      return response(cart([{ key: "new-item-key", id: 49, quantity: 2 }]));
    }
  });
  await client.getCart();
  const result = await client.addItem({
    id: 49,
    quantity: 2,
    variation: [{ attribute: "pa_weight", value: "250-g" }]
  });
  assert.equal(calls[1].init.method, "POST");
  assert.equal(calls[1].url.pathname, "/wp-json/wc/store/v1/cart/items");
  assert.equal(calls[1].url.searchParams.get("id"), "49");
  assert.equal(calls[1].url.searchParams.get("quantity"), "2");
  assert.equal(calls[1].url.searchParams.get("variation[0][attribute]"), "pa_weight");
  assert.equal(calls[1].url.searchParams.get("variation[0][value]"), "250-g");
  assert.equal(calls[1].init.headers["Cart-Token"], "cart-token-test");
  assert.equal(calls[2].init.method, "GET");
  assert.deepEqual(result.cart.items, [{ key: "new-item-key", id: 49, quantity: 2 }]);
  assert.equal(result.cart.totals.total_price, "12500");
}

{
  const storage = makeStorage();
  const calls = [];
  const client = new WooCommerceCartClient({
    storage,
    fetchImpl: async (url, init) => {
      calls.push({ url: new URL(url), init });
      if (calls.length === 1) return response(cart());
      if (calls.length === 2) return response({ key: "item-key" });
      return response(cart([{ key: "item-key", quantity: 3 }]));
    }
  });
  await client.getCart();
  await client.updateItem({ key: "item-key", quantity: 3 });
  assert.equal(calls[1].init.method, "PUT");
  assert.equal(calls[1].url.pathname, "/wp-json/wc/store/v1/cart/items/item-key");
  assert.equal(calls[1].url.searchParams.get("quantity"), "3");
  assert.equal(calls[2].init.method, "GET");
}

{
  const storage = makeStorage();
  const calls = [];
  const client = new WooCommerceCartClient({
    storage,
    fetchImpl: async (url, init) => {
      calls.push({ url: new URL(url), init });
      if (calls.length === 1) return response(cart());
      if (calls.length === 2) return response({ removed: true });
      return response(cart());
    }
  });
  await client.getCart();
  const result = await client.removeItem({ key: "item-key" });
  assert.equal(calls[1].init.method, "DELETE");
  assert.equal(calls[1].url.pathname, "/wp-json/wc/store/v1/cart/items/item-key");
  assert.deepEqual(result.cart.items, []);
}

{
  const client = new WooCommerceCartClient({
    storage: { getItem: () => null, setItem() {} },
    fetchImpl: async () => response(cart(), { token: null })
  });
  const result = await client.getCart();
  assert.equal(result.writable, false);
  await assert.rejects(client.addItem({ id: 49 }), error => error.code === "STORE_API_CART_TOKEN_UNAVAILABLE");
}

{
  const storage = makeStorage();
  const client = new WooCommerceCartClient({
    storage,
    fetchImpl: async () => response({ message: "forbidden" }, { ok: false, status: 403 })
  });
  await assert.rejects(client.getCart(), error => error.code === "STORE_API_HTTP_ERROR" && error.status === 403);
}

{
  const client = new WooCommerceCartClient({ fetchImpl: async () => response(cart()) });
  await assert.rejects(client.addItem({ id: 0 }), /entero positivo/);
  await assert.rejects(client.addItem({ id: 49, quantity: 0 }), /entero positivo/);
  await assert.rejects(client.addItem({ id: 49, variation: [{ attribute: "Peso", value: "" }] }), /attribute y value/);
  await assert.rejects(client.updateItem({ key: "../checkout", quantity: 1 }), /key de carrito inválida/);
  await assert.rejects(client.removeItem({ key: "bad/key" }), /key de carrito inválida/);
}

console.log("PASS: WooCommerce Cart-Token lifecycle, session storage, read/POST/PUT/DELETE, server totals, CORS-safe requests and fail-closed validation.");
