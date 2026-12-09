const DEFAULT_STORE_API = "https://koffein.mx/wp-json/wc/store/v1";

export interface StoreImage {
  id: number;
  src: string;
  thumbnail?: string;
  alt?: string;
  name?: string;
}

export interface StoreAttribute {
  id: number;
  name: string;
  taxonomy?: string;
  has_variations?: boolean;
  terms: Array<{ id?: number; name: string; slug?: string }>;
}

export interface StorePriceRange {
  min_amount: string;
  max_amount: string;
  currency_code: string;
  currency_symbol: string;
  currency_minor_unit: number;
}

export interface StoreProduct {
  id: number;
  name: string;
  slug: string;
  permalink: string;
  type: string;
  sku?: string;
  short_description?: string;
  description?: string;
  prices: {
    price: string;
    regular_price: string;
    sale_price: string;
    currency_code: string;
    currency_symbol: string;
    currency_minor_unit: number;
    price_range?: StorePriceRange;
  };
  images: StoreImage[];
  attributes: StoreAttribute[];
  is_in_stock: boolean;
  is_purchasable: boolean;
  is_on_sale: boolean;
  has_options: boolean;
  average_rating?: string;
  review_count?: number;
}

export class StoreApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "StoreApiError";
  }
}

function getApiBase(): string {
  const base = (process.env.WOOCOMMERCE_STORE_API_URL || DEFAULT_STORE_API).replace(/\/$/, "");
  if (!base.startsWith("https://")) {
    throw new Error("WOOCOMMERCE_STORE_API_URL must use HTTPS.");
  }
  return base;
}

async function storeFetch<T>(path: string): Promise<T> {
  const requestOptions = {
    headers: { Accept: "application/json" },
    next: { revalidate: 120 },
  } as RequestInit & { next: { revalidate: number } };

  const response = await fetch(`${getApiBase()}${path}`, requestOptions);

  if (!response.ok) {
    throw new StoreApiError(`WooCommerce Store API returned ${response.status}.`, response.status);
  }

  return (await response.json()) as T;
}

export async function getProducts(options: { search?: string; perPage?: number } = {}): Promise<StoreProduct[]> {
  const params = new URLSearchParams({
    per_page: String(Math.min(Math.max(options.perPage ?? 24, 1), 100)),
    orderby: "menu_order",
    order: "asc",
  });
  if (options.search?.trim()) params.set("search", options.search.trim());
  return storeFetch<StoreProduct[]>(`/products?${params.toString()}`);
}

export async function getProductBySlug(slug: string): Promise<StoreProduct | null> {
  const params = new URLSearchParams({ slug, per_page: "1" });
  const products = await storeFetch<StoreProduct[]>(`/products?${params.toString()}`);
  return products[0] ?? null;
}

export function stripHtml(value = ""): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatProductPrice(product: StoreProduct): string {
  const { prices } = product;
  const format = (minor: string) =>
    new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: prices.currency_code || "MXN",
      maximumFractionDigits: prices.currency_minor_unit ?? 2,
    }).format(Number(minor) / 10 ** (prices.currency_minor_unit ?? 2));

  if (prices.price_range) {
    const min = format(prices.price_range.min_amount);
    const max = format(prices.price_range.max_amount);
    return min === max ? min : `${min} — ${max}`;
  }
  return format(prices.price);
}

export function getOfficialProductUrl(product: StoreProduct): string {
  try {
    const url = new URL(product.permalink);
    if (url.protocol === "https:" && url.hostname === "koffein.mx") return url.toString();
  } catch {
    // Ignore malformed links supplied by the Store API.
  }
  return "https://koffein.mx/";
}

export function getProductImage(product: StoreProduct): StoreImage | null {
  return product.images?.find((image) => Boolean(image.src)) ?? null;
}