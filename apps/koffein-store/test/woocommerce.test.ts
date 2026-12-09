import { afterEach, describe, expect, it, vi } from "vitest";
import {
  StoreApiError,
  formatProductPrice,
  getOfficialProductUrl,
  getProducts,
  stripHtml,
  type StoreProduct,
} from "../lib/woocommerce";

const product = (overrides: Partial<StoreProduct> = {}): StoreProduct => ({
  id: 1,
  name: "Café de prueba",
  slug: "cafe-de-prueba",
  permalink: "https://koffein.mx/product/cafe-de-prueba/",
  type: "variable",
  prices: {
    price: "18000",
    regular_price: "20000",
    sale_price: "18000",
    currency_code: "MXN",
    currency_symbol: "$",
    currency_minor_unit: 2,
  },
  images: [],
  attributes: [],
  is_in_stock: true,
  is_purchasable: true,
  is_on_sale: true,
  has_options: true,
  ...overrides,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("WooCommerce Store API adapter", () => {
  it("requests only the public Store API and bounds page size", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("WOOCOMMERCE_STORE_API_URL", "https://koffein.mx/wp-json/wc/store/v1");

    await getProducts({ search: "Bourbune", perPage: 500 });

    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/products?");
    expect(String(url)).toContain("per_page=100");
    expect(String(url)).toContain("search=Bourbune");
    expect(options.headers).toEqual({ Accept: "application/json" });
    expect(options.next).toEqual({ revalidate: 120 });
  });

  it("formats the current price using WooCommerce currency precision", () => {
    const label = formatProductPrice(product());
    expect(label).toContain("180");
    expect(label).toContain("$");
  });

  it("uses the published min/max price range for variable products", () => {
    const item = product({
      prices: {
        price: "18000",
        regular_price: "20000",
        sale_price: "18000",
        currency_code: "MXN",
        currency_symbol: "$",
        currency_minor_unit: 2,
        price_range: {
          min_amount: "15000",
          max_amount: "212500",
          currency_code: "MXN",
          currency_symbol: "$",
          currency_minor_unit: 2,
        },
      },
    });
    const label = formatProductPrice(item);
    expect(label).toContain("150");
    expect(label).toContain("2,125");
  });

  it("refuses product links outside the official Koffein domain", () => {
    expect(getOfficialProductUrl(product())).toBe("https://koffein.mx/product/cafe-de-prueba/");
    expect(getOfficialProductUrl(product({ permalink: "https://example.com/checkout" }))).toBe("https://koffein.mx/");
  });

  it("strips markup before presenting product copy as plain text", () => {
    expect(stripHtml("<p>Chocolate <strong>y fruta</strong></p><script>alert(1)</script>")).toBe("Chocolate y fruta");
  });

  it("surfaces upstream API failures without converting them into demo content", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("upstream unavailable", { status: 503 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(getProducts()).rejects.toBeInstanceOf(StoreApiError);
  });
});
