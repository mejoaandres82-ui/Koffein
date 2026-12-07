(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.KCXRecommendationEngine = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var FAMILY_CATEGORIES = {
    coffee: ["espresso", "metodos"],
    tea: ["te", "tisanas"],
    matcha: ["matcha"],
    cacao: ["cacao"],
    refreshing: ["frappe", "smoothies"],
    food: []
  };

  var FAMILY_SEGMENTS = {
    coffee: ["cafe en grano"],
    food: ["alimentos"]
  };

  var TEMPERATURE_CATEGORIES = {
    cold: ["frappe", "smoothies"],
    hot: ["bebidas calientes"]
  };

  function normalise(value) {
    return String(value == null ? "" : value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function getTaxonomy(product) {
    var category = normalise(product && (product.menuCategory || product.category));
    var segment = normalise(product && (product.menuSegment || product.segment));
    return { category: category, segment: segment };
  }

  function belongsToFamily(product, family) {
    if (!family || family === "any") return true;
    var taxonomy = getTaxonomy(product);
    var categories = FAMILY_CATEGORIES[family] || [];
    var segments = FAMILY_SEGMENTS[family] || [];
    return categories.indexOf(taxonomy.category) >= 0 || segments.indexOf(taxonomy.segment) >= 0;
  }

  function belongsToTemperature(product, temperature) {
    if (!temperature || temperature === "any") return true;
    var taxonomy = getTaxonomy(product);
    var categories = TEMPERATURE_CATEGORIES[temperature] || [];
    return categories.indexOf(taxonomy.category) >= 0;
  }

  function commerceState(product) {
    var live = product && product.storeProduct;
    var hasLive = Boolean(live && Number.isFinite(Number(live.id)));
    var inStock = Boolean(hasLive && live.is_in_stock !== false);
    var purchasable = Boolean(hasLive && live.is_purchasable !== false);
    var isVariable = Boolean(hasLive && live.type === "variable");
    return {
      hasLiveProduct: hasLive,
      available: inStock,
      canAddToCart: Boolean(inStock && purchasable && !isVariable),
      canChooseVariation: Boolean(inStock && purchasable && isVariable),
      priceSource: hasLive && live.prices ? "woocommerce" : "menu_transcription"
    };
  }

  function reasonsFor(product, preferences) {
    var taxonomy = getTaxonomy(product);
    var reasons = [];
    var family = preferences.family || "any";
    var temperature = preferences.temperature || "any";

    if (family !== "any") {
      reasons.push({
        type: "family",
        value: family,
        evidence: taxonomy.category || taxonomy.segment,
        text: taxonomy.category
          ? "Pertenece a la categoría «" + String(product.menuCategory || product.category) + "» de la carta."
          : "Pertenece al segmento «" + String(product.menuSegment || product.segment) + "» de la carta."
      });
    }
    if (temperature !== "any") {
      reasons.push({
        type: "temperature",
        value: temperature,
        evidence: taxonomy.category,
        text: "La carta lo clasifica en «" + String(product.menuCategory || product.category) + "»."
      });
    }
    if (!reasons.length) {
      reasons.push({
        type: "exploration",
        value: "any",
        evidence: taxonomy.category || taxonomy.segment,
        text: "Una opción para comenzar a explorar la selección de Koffein."
      });
    }
    return reasons;
  }

  function recommend(products, preferences, limit) {
    var list = Array.isArray(products) ? products : [];
    var selected = preferences && typeof preferences === "object" ? preferences : {};
    var family = Object.prototype.hasOwnProperty.call(FAMILY_CATEGORIES, selected.family) ||
      selected.family === "any" ? selected.family : "any";
    var temperature = Object.prototype.hasOwnProperty.call(TEMPERATURE_CATEGORIES, selected.temperature) ||
      selected.temperature === "any" ? selected.temperature : "any";
    var max = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 3) : 3;

    return list
      .filter(function (product) {
        return product && belongsToFamily(product, family) && belongsToTemperature(product, temperature);
      })
      .slice(0, max)
      .map(function (product, index) {
        return {
          product: product,
          rank: index + 1,
          score: (family === "any" ? 0 : 1) + (temperature === "any" ? 0 : 1),
          reasons: reasonsFor(product, { family: family, temperature: temperature }),
          commerce: commerceState(product),
          sensoryEvidence: [],
          recommendationBasis: "explicit_menu_taxonomy"
        };
      });
  }

  return Object.freeze({
    recommend: recommend,
    inspectProduct: function (product) {
      return {
        taxonomy: getTaxonomy(product),
        commerce: commerceState(product),
        sensoryEvidence: []
      };
    }
  });
});
