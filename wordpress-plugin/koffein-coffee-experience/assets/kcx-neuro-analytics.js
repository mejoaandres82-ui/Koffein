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
    send("catalog_loaded", count === null ? {} : { product_count: count });
    observeProductCards();
  });

  root.addEventListener("kcx:product_opened", function (event) {
    var productId = numberOrNull(event.detail && event.detail.productId);
    send("product_detail_view", productId === null ? {} : { product_id: productId });
  });

  root.addEventListener("kcx:add_to_cart", function (event) {
    var productId = numberOrNull(event.detail && event.detail.productId);
    send("add_to_cart", productId === null ? {} : { product_id: productId });
  });

  root.addEventListener("kcx:cart_opened", function () {
    send("cart_opened", {});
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
          var id = numberOrNull(card.getAttribute("data-kcx-product-id"));
          if (id === null || seenProducts.has(id)) return;
          seenProducts.add(id);
          send("product_impression", { product_id: id });
          impressionObserver.unobserve(card);
        });
      }, { threshold: [0.5] });
    }

    root.querySelectorAll("[data-kcx-product-id]").forEach(function (card) {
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
