(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.KCXPairingEngine = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  function productId(product) {
    return String(product && (product.menuId || product.id) || "");
  }

  function approvedRule(rule, policy) {
    return Boolean(
      policy &&
      policy.requires_human_approval === true &&
      policy.only_approved_pairings_publish === true &&
      policy.require_live_store_product === true &&
      policy.no_automatic_discounts === true &&
      rule &&
      rule.status === "approved" &&
      rule.approved === true &&
      String(rule.id || "").trim() &&
      String(rule.approved_by || "").trim() &&
      String(rule.approved_at || "").trim() &&
      String(rule.reason || "").trim().length >= 8 &&
      String(rule.primary_product_id || "").trim() &&
      String(rule.paired_product_id || "").trim() &&
      rule.primary_product_id !== rule.paired_product_id &&
      !Object.prototype.hasOwnProperty.call(rule, "discount") &&
      !Object.prototype.hasOwnProperty.call(rule, "price_override")
    );
  }

  function liveCommerce(product) {
    var live = product && product.storeProduct;
    var id = Number(live && live.id);
    return Boolean(
      live &&
      Number.isInteger(id) &&
      id > 0 &&
      live.is_in_stock === true &&
      live.is_purchasable === true &&
      live.type !== "variable" &&
      live.prices
    );
  }

  function findPairings(primary, products, rules, limit) {
    if (!primary || !Array.isArray(products) || !rules || !Array.isArray(rules.approved_pairings)) {
      return [];
    }
    var policy = rules.policy || {};
    var primaryId = productId(primary);
    if (!primaryId || policy.require_live_store_product !== true) return [];
    if (!liveCommerce(primary)) return [];
    var maximum = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 2) : 2;
    var byId = new Map(products.map(function (product) { return [productId(product), product]; }));
    var seen = new Set();

    return rules.approved_pairings
      .filter(function (rule) {
        return approvedRule(rule, policy) && rule.primary_product_id === primaryId;
      })
      .sort(function (a, b) {
        return Number(b.priority || 0) - Number(a.priority || 0);
      })
      .filter(function (rule) {
        var pairedId = String(rule.paired_product_id);
        var paired = byId.get(pairedId);
        if (!paired || seen.has(pairedId) || !liveCommerce(paired)) return false;
        seen.add(pairedId);
        return true;
      })
      .slice(0, maximum)
      .map(function (rule, index) {
        return {
          ruleId: rule.id,
          ruleType: rule.type || "complementary",
          primaryProductId: primaryId,
          product: byId.get(String(rule.paired_product_id)),
          rank: index + 1,
          reason: String(rule.reason),
          priceSource: "woocommerce",
          commerce: {
            canAddToCart: true,
            price: byId.get(String(rule.paired_product_id)).storeProduct.prices
          }
        };
      });
  }

  return Object.freeze({ findPairings: findPairings });
});
