export const DEFAULT_STORE_API_BASE = "https://koffein.mx/wp-json/wc/store/v1";
const MAPPING_URL = new URL("../../catalog/koffein-online-store-mapping.v13.json", import.meta.url);

export function buildSkuQueryUrl(apiBase, skus) {
  let normalizedBase = String(apiBase); while (normalizedBase.endsWith("/")) normalizedBase = normalizedBase.slice(0, -1); const base = new URL(normalizedBase + "/");
  if (base.protocol !== "https:") {
    throw new TypeError("La Store API debe usar HTTPS.");
  }
  const endpoint = new URL("products", base);
  endpoint.searchParams.set("sku", [...new Set(skus.map(value => String(value).trim()).filter(Boolean))].join(","));
  endpoint.searchParams.set("per_page", "100");
  return endpoint.toString();
}

export function reconcileStoreProducts(mapping, products) {
  const entries = Object.entries(mapping?.products || {});
  if (!Array.isArray(products)) {
    throw new TypeError("La respuesta de productos Store API no es una lista.");
  }

  return entries.map(([mappingId, expected]) => {
    const matches = products.filter(product =>
      product && typeof product.sku === "string" && product.sku.trim() === expected.sku
    );

    if (matches.length === 0) {
      return { mappingId, sku: expected.sku, state: "sku_not_found" };
    }
    if (matches.length > 1) {
      return { mappingId, sku: expected.sku, state: "duplicate_sku" };
    }

    const product = matches[0];
    if (!Number.isSafeInteger(product.id) || product.id <= 0) {
      return { mappingId, sku: expected.sku, state: "invalid_product_id" };
    }

    let expectedUrl;
    let productUrl;
    try {
      expectedUrl = new URL(expected.url);
      productUrl = new URL(product.permalink);
    } catch {
      return { mappingId, sku: expected.sku, state: "invalid_product_url" };
    }

    if (
      product.slug !== expected.slug ||
      expectedUrl.protocol !== "https:" ||
      productUrl.protocol !== "https:" ||
      productUrl.origin !== expectedUrl.origin
    ) {
      return { mappingId, sku: expected.sku, state: "identity_mismatch" };
    }

    let state = "availability_unknown";
    if (product.is_in_stock === false) state = "out_of_stock";
    else if (product.is_purchasable === false) state = "not_purchasable";
    else if (product.is_in_stock === true && product.is_purchasable === true) state = "available";

    return {
      mappingId,
      sku: expected.sku,
      state,
      live: {
        id: product.id,
        name: typeof product.name === "string" ? product.name : "",
        slug: product.slug,
        permalink: productUrl.toString(),
        type: typeof product.type === "string" ? product.type : "unknown",
        hasOptions: Boolean(product.has_options),
        isInStock: typeof product.is_in_stock === "boolean" ? product.is_in_stock : null,
        isPurchasable: typeof product.is_purchasable === "boolean" ? product.is_purchasable : null
      }
    };
  });
}

export function buildVariationQueryUrl(apiBase, parentId) {
  if (!Number.isSafeInteger(parentId) || parentId <= 0) {
    throw new TypeError("El parent ID debe ser un entero positivo.");
  }
  let normalizedBase = String(apiBase);
  while (normalizedBase.endsWith("/")) normalizedBase = normalizedBase.slice(0, -1);
  const base = new URL(normalizedBase + "/");
  if (base.protocol !== "https:") {
    throw new TypeError("La Store API debe usar HTTPS.");
  }
  const endpoint = new URL("products", base);
  endpoint.searchParams.set("type", "variation");
  endpoint.searchParams.set("parent", String(parentId));
  endpoint.searchParams.set("per_page", "100");
  return endpoint.toString();
}

export function summarizeStoreVariations(parentId, variations) {
  if (!Number.isSafeInteger(parentId) || parentId <= 0) {
    throw new TypeError("El parent ID debe ser un entero positivo.");
  }
  if (!Array.isArray(variations)) {
    throw new TypeError("La respuesta de variaciones Store API no es una lista.");
  }
  const normalized = variations.filter(item => item && Number.isSafeInteger(item.id) && item.id > 0).map(item => ({
    id: item.id,
    sku: typeof item.sku === "string" ? item.sku : "",
    label: typeof item.variation === "string" ? item.variation : (typeof item.name === "string" ? item.name : ""),
    attributes: Array.isArray(item.attributes) ? item.attributes.map(attribute => ({
      name: typeof attribute?.name === "string" ? attribute.name : "",
      value: typeof attribute?.value === "string" ? attribute.value : ""
    })).filter(attribute => attribute.name || attribute.value) : [],
    isInStock: typeof item.is_in_stock === "boolean" ? item.is_in_stock : null,
    isPurchasable: typeof item.is_purchasable === "boolean" ? item.is_purchasable : null
  }));
  return {
    parentId,
    state: normalized.length ? "variations_found" : "no_variations_returned",
    count: normalized.length,
    variations: normalized
  };
}

export function formatVariationLabel(variant) {
  let label = typeof variant?.label === "string" ? variant.label : "";
  if (!label && Array.isArray(variant?.attributes)) {
    label = variant.attributes.map(attribute => [attribute?.name, attribute?.value].filter(Boolean).join(": ")).filter(Boolean).join(" · ");
  }
  return (label || "Presentación").replace(/^Peso:\s*/i, "").trim() || "Presentación";
}

export async function fetchProductVariations({
  apiBase = DEFAULT_STORE_API_BASE,
  parentId,
  fetchImpl = globalThis.fetch,
  timeoutMs = 12000
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new TypeError("fetch no está disponible en este entorno.");
  }
  const url = buildVariationQueryUrl(apiBase, parentId);
  const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
  const response = await fetchImpl(url, {
    method: "GET",
    mode: "cors",
    credentials: "omit",
    cache: "no-store",
    headers: { Accept: "application/json" },
    ...(signal ? { signal } : {})
  });
  if (!response || !response.ok) {
    throw new Error("Store API respondió HTTP " + (response?.status ?? "desconocido") + " al consultar variaciones.");
  }
  return summarizeStoreVariations(parentId, await response.json());
}

export async function fetchStorefrontCatalog({
  mapping,
  apiBase = DEFAULT_STORE_API_BASE,
  fetchImpl = globalThis.fetch,
  timeoutMs = 12000
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new TypeError("fetch no está disponible en este entorno.");
  }

  const expectedEntries = Object.values(mapping?.products || {});
  if (expectedEntries.length === 0 || expectedEntries.some(item => !item.sku || !item.slug || !item.url)) {
    throw new TypeError("El mapping de tienda no contiene SKU, slug y URL verificables.");
  }

  const url = buildSkuQueryUrl(apiBase, expectedEntries.map(item => item.sku));
  const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
  const response = await fetchImpl(url, {
    method: "GET",
    mode: "cors",
    credentials: "omit",
    cache: "no-store",
    headers: { Accept: "application/json" },
    ...(signal ? { signal } : {})
  });

  if (!response || !response.ok) {
    throw new Error("Store API respondió HTTP " + (response?.status ?? "desconocido") + ".");
  }

  const products = await response.json();
  if (!Array.isArray(products)) {
    throw new TypeError("Store API devolvió una respuesta con formato inesperado.");
  }

  return {
    state: "connected",
    checkedAt: new Date().toISOString(),
    apiOrigin: new URL(apiBase).origin,
    items: reconcileStoreProducts(mapping, products)
  };
}

function statusMessage(item) {
  switch (item.state) {
    case "available":
      return "Tienda conectada · disponible para compra en esta consulta. Peso, molienda y precio final se confirman en la ficha oficial.";
    case "out_of_stock":
      return "Tienda conectada · la tienda reporta sin existencias en esta consulta. Revisa la ficha oficial por si cambia.";
    case "not_purchasable":
      return "La tienda reconoce el producto, pero no lo ofrece para compra en este momento. Consulta la ficha oficial.";
    case "sku_not_found":
      return "No se encontró este SKU en la Store API. Conservamos el enlace oficial y no mostramos disponibilidad.";
    case "duplicate_sku":
      return "El SKU aparece duplicado en la Store API. No se asignó una identidad ni disponibilidad.";
    case "identity_mismatch":
    case "invalid_product_url":
    case "invalid_product_id":
      return "La identidad comercial no pasó la validación. No mostramos disponibilidad; usa la ficha oficial.";
    default:
      return "Tienda consultada · disponibilidad no confirmada por la API. Usa la ficha oficial.";
  }
}

function paintResults(items, root = document) {
  for (const item of items) {
    const node = root.querySelector('[data-store-api-status="' + item.mappingId + '"]');
    if (!node) continue;
    node.textContent = statusMessage(item);
    node.dataset.storeApiState = item.state;
  }
}

function paintVariationResults(reports, root = document) {
  for (const report of reports) {
    const node = root.querySelector('[data-store-api-variants="' + report.mappingId + '"]');
    if (!node) continue;
    if (report.state !== "variations_found" || report.variations.length === 0) {
      node.textContent = "Presentaciones no verificadas. Elige peso y molienda en la tienda oficial.";
      node.dataset.storeApiVariantsState = report.state;
      continue;
    }
    const labels = report.variations.map(variant => {
      const label = formatVariationLabel(variant);
      if (variant.isInStock === false) return label + " · agotado";
      if (variant.isPurchasable === false) return label + " · no disponible";
      if (variant.isInStock === true && variant.isPurchasable === true) return label;
      return label + " · consultar";
    });
    const availableCount = report.variations.filter(variant => variant.isInStock === true && variant.isPurchasable === true).length;
    node.textContent = availableCount + "/" + report.count + " presentaciones disponibles: " + labels.join(" · ") + ". La molienda se confirma en la ficha oficial.";
    node.dataset.storeApiVariantsState = report.state;
  }
}

function paintFailure(message, root = document) {
  root.querySelectorAll("[data-store-api-status]").forEach(node => {
    node.textContent = message;
    node.dataset.storeApiState = "connection_error";
  });
}

let latestSnapshot = {
  state: "not_checked",
  checkedAt: null,
  items: [],
  variations: []
};

async function bootstrap() {
  const response = await fetch(MAPPING_URL, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) throw new Error("No se pudo leer el mapping comercial V13.");
  const mapping = await response.json();
  const apiBase = window.KOFFEIN_STORE_API_BASE || DEFAULT_STORE_API_BASE;

  try {
    const report = await fetchStorefrontCatalog({ mapping, apiBase });
    paintResults(report.items);

    const variationReports = await Promise.all(report.items
      .filter(item => item.live?.id && item.live.type === "variable")
      .map(async item => {
        try {
          return { mappingId: item.mappingId, ...(await fetchProductVariations({ apiBase, parentId: item.live.id })) };
        } catch (error) {
          return {
            mappingId: item.mappingId,
            parentId: item.live.id,
            state: "variation_lookup_failed",
            count: 0,
            variations: [],
            error: error instanceof Error ? error.message : "unknown"
          };
        }
      }));
    paintVariationResults(variationReports);
    latestSnapshot = {
      ...report,
      variations: variationReports,
      receivedAt: new Date().toISOString()
    };
    window.dispatchEvent(new CustomEvent("koffein:storefront-verified", {
      detail: {
        state: report.state,
        checkedAt: report.checkedAt,
        items: report.items.map(item => ({
          mappingId: item.mappingId,
          sku: item.sku,
          state: item.state,
          live: item.live ? {
            id: item.live.id,
            slug: item.live.slug,
            type: item.live.type,
            permalink: item.live.permalink,
            hasOptions: item.live.hasOptions,
            isInStock: item.live.isInStock,
            isPurchasable: item.live.isPurchasable
          } : null
        })),
        variations: variationReports.map(report => ({
          mappingId: report.mappingId,
          sku: report.sku,
          parentId: report.parentId,
          state: report.state,
          count: report.count,
          variations: report.variations.map(variant => ({
            id: variant.id,
            sku: variant.sku,
            label: formatVariationLabel(variant),
            attributes: variant.attributes,
            isInStock: variant.isInStock,
            isPurchasable: variant.isPurchasable
          }))
        }))
      }
    }));
    return latestSnapshot;
  } catch (error) {
    paintFailure("No se pudo verificar desde este origen (red, CORS o API). El enlace de compra oficial sigue disponible.");
    document.querySelectorAll("[data-store-api-variants]").forEach(node => { node.textContent = "Presentaciones no verificadas. Elige peso y molienda en la tienda oficial."; node.dataset.storeApiVariantsState = "connection_error"; });
    console.warn("[Koffein Store API] Read-only verification unavailable; official product links remain active.", error);
    latestSnapshot = {
      state: "unverified",
      checkedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : "unknown",
      items: [],
      variations: []
    };
    window.dispatchEvent(new CustomEvent("koffein:storefront-unverified", {
      detail: { state: latestSnapshot.state, message: "No fue posible verificar la tienda desde este origen." }
    }));
    return latestSnapshot;
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.KoffeinStorefrontV13 = {
    refresh: bootstrap,
    getSnapshot: () => latestSnapshot
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { void bootstrap(); }, { once: true });
  } else {
    void bootstrap();
  }
}
