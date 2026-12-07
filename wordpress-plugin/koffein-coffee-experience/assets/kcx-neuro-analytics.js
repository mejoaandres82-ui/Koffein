(function () {
  "use strict";

  var root = document.querySelector("[data-kcx-root]");
  if (!root || root.dataset.kcxAnalyticsReady === "true") return;
  root.dataset.kcxAnalyticsReady = "true";

  var seenProducts = new Set();
  var impressionObserver = null;
  var searchTimer = null;

  function send(name, params) {
    var safeParams = params || {};
    var detail = { event: name, params: safeParams };

    root.dispatchEvent(new CustomEvent("koffein:analytics", {
      bubbles: true,
      detail: detail
    }));

    // No remote analytics unless the site's consent manager explicitly grants it.
    if (window.KOFFEIN_ANALYTICS_CONSENT !== true) return;
    if (!Array.isArray(window.dataLayer)) window.dataLayer = [];
    window.dataLayer.push(Object.assign({ event: "kcx_" + name }, safeParams));
  }

  function numberOrNull(value) {
    var number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  root.addEventListener("kcx:catalog_loaded", function (event) {
    var count = numberOrNull(event.detail && event.detail.productCount);
    var storeCount = numberOrNull(event.detail && event.detail.storeProductCount);
    send("catalog_loaded", {
      product_count: count,
      store_product_count: storeCount
    });
    observeProductCards();
  });

  root.addEventListener("kcx:product_opened", function (event) {
    var productId = numberOrNull(event.detail && event.detail.productId);
    var slug = String(event.detail && event.detail.productSlug || "").slice(0, 80);
    send("product_detail_view", Object.assign(
      productId === null ? {} : { product_id: productId },
      slug ? { product_slug: slug } : {}
    ));
  });

  root.addEventListener("kcx:add_to_cart", function (event) {
    var productId = numberOrNull(event.detail && event.detail.productId);
    var slug = String(event.detail && event.detail.productSlug || "").slice(0, 80);
    send("add_to_cart", Object.assign(
      productId === null ? {} : { product_id: productId },
      slug ? { product_slug: slug } : {}
    ));
  });

  root.addEventListener("kcx:cart_opened", function () {
    send("cart_opened", {});
  });

  root.addEventListener("kcx:recommendations_rendered", function (event) {
    var detail = event.detail || {};
    send("recommendations_rendered", {
      family: String(detail.family || "any").slice(0, 24),
      temperature: String(detail.temperature || "any").slice(0, 24),
      recommendation_count: numberOrNull(detail.recommendationCount)
    });
  });

  root.addEventListener("kcx:recommendation_selected", function (event) {
    var detail = event.detail || {};
    var slug = String(detail.productSlug || "").slice(0, 80);
    var rank = Number(detail.rank);
    send("recommendation_selected", Object.assign(
      slug ? { product_slug: slug } : {},
      Number.isInteger(rank) && rank > 0 && rank <= 3 ? { recommendation_rank: rank } : {},
      {
        family: String(detail.family || "any").slice(0, 24),
        temperature: String(detail.temperature || "any").slice(0, 24)
      }
    ));
  });

  root.addEventListener("kcx:pairings_rendered", function (event) {
    var detail = event.detail || {};
    var slug = String(detail.primaryProductSlug || "").slice(0, 80);
    var count = Number(detail.pairingCount);
    send("pairings_rendered", Object.assign(
      slug ? { primary_product_slug: slug } : {},
      Number.isInteger(count) && count > 0 && count <= 2 ? { pairing_count: count } : {}
    ));
  });

  root.addEventListener("kcx:pairing_selected", function (event) {
    var detail = event.detail || {};
    send("pairing_selected", {
      pairing_rule_id: String(detail.ruleId || "").slice(0, 80),
      product_slug: String(detail.productSlug || "").slice(0, 80),
      primary_product_slug: String(detail.primaryProductSlug || "").slice(0, 80)
    });
  });

  root.addEventListener("kcx:pairing_add_to_cart_confirmed", function (event) {
    var detail = event.detail || {};
    send("pairing_add_to_cart_confirmed", {
      pairing_rule_id: String(detail.ruleId || "").slice(0, 80),
      product_slug: String(detail.productSlug || "").slice(0, 80),
      primary_product_slug: String(detail.primaryProductSlug || "").slice(0, 80)
    });
  });

  root.addEventListener("kcx:lab_loaded", function (event) {
    var detail = event.detail || {};
    send("coffee_lab_loaded", {
      item_count: numberOrNull(detail.itemCount),
      origin_count: numberOrNull(detail.originCount),
      technical_concept_count: numberOrNull(detail.technicalConceptCount)
    });
  });

  root.addEventListener("kcx:lab_entry_opened", function (event) {
    var detail = event.detail || {};
    send("coffee_lab_entry_opened", {
      entry_id: String(detail.id || "").slice(0, 80),
      entry_kind: String(detail.kind || "").slice(0, 24)
    });
  });

  root.addEventListener("kcx:favorite_changed", function (event) {
    var detail = event.detail || {};
    var slug = String(detail.productSlug || "").slice(0, 80);
    if (!slug) return;
    send(detail.saved === true ? "favorite_saved" : "favorite_removed", {
      product_slug: slug,
      persistent: detail.persistent === true
    });
  });

  root.addEventListener("kcx:model_3d_opened", function (event) {
    var slug = String(event.detail && event.detail.productSlug || "").slice(0, 80);
    send("menu_3d_opened", slug ? { product_slug: slug } : {});
  });

  root.addEventListener("kcx:serviceware_model_opened", function (event) {
    var slug = String(event.detail && event.detail.productSlug || "").slice(0, 80);
    var utensil = String(event.detail && event.detail.servicewareId || "").slice(0, 80);
    send("serviceware_3d_opened", Object.assign(
      slug ? { product_slug: slug } : {},
      utensil ? { serviceware_id: utensil } : {}
    ));
  });

  root.addEventListener("click", function (event) {
    var segment = event.target.closest("[data-segment]");
    if (segment) {
      send("menu_category_select", { category: String(segment.getAttribute("data-segment") || "all") });
      return;
    }

    var heroLink = event.target.closest(".kcx-hero-actions a, .kcx-hero-actions button");
    if (heroLink) {
      var target = heroLink.getAttribute("href") || heroLink.getAttribute("data-action") || "hero";
      send("hero_cta_click", { target: String(target).slice(0, 80) });
    }
  });

  root.addEventListener("input", function (event) {
    if (!event.target.matches("[data-kcx-search]")) return;
    window.clearTimeout(searchTimer);
    var length = String(event.target.value || "").trim().length;
    searchTimer = window.setTimeout(function () {
      send("menu_search", { query_length: Math.min(length, 120) });
    }, 350);
  });

  function observeProductCards() {
    if (!("IntersectionObserver" in window)) return;
    if (!impressionObserver) {
      impressionObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.5) return;
          var card = entry.target;
          var slug = String(card.getAttribute("data-kcx-product-slug") || "").slice(0, 80);
          if (!slug || seenProducts.has(slug)) return;
          seenProducts.add(slug);
          send("product_impression", { product_slug: slug });
          impressionObserver.unobserve(card);
        });
      }, { threshold: [0.5] });
    }

    root.querySelectorAll(".kcx-product-card[data-kcx-product-id]").forEach(function (card) {
      if (card.dataset.kcxImpressionObserved === "true") return;
      card.dataset.kcxImpressionObserved = "true";
      impressionObserver.observe(card);
    });
  }

  if ("MutationObserver" in window) {
    var cardObserver = new MutationObserver(observeProductCards);
    cardObserver.observe(root, { childList: true, subtree: true });
  }
  observeProductCards();

  window.KoffeinAnalytics = Object.freeze({
    consentGranted: function () {
      return window.KOFFEIN_ANALYTICS_CONSENT === true;
    }
  });
})();
