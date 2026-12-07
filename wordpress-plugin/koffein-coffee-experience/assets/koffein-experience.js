(function () {
  "use strict";

  var config = window.KOFFEIN_EXPERIENCE || {};
  var root = document.querySelector("[data-kcx-root]");
  if (!root || root.dataset.kcxReady === "true") return;
  root.dataset.kcxReady = "true";

  var state = {
    products: [],
    cart: null,
    cartLoaded: false,
    cartToken: "",
    nonce: config.nonce || "",
    segment: "all",
    search: "",
    taste: "any",
    method: "any",
    loading: true,
    error: "",
    finderResults: null,
    busyProduct: null
  };

  var segmentLabels = {
    all: "Todo",
    drinks: "Bebidas",
    food: "Alimentos",
    beans: "Café en grano",
    extras: "Extras"
  };

  var tasteTerms = {
    fruity: ["frutal", "fruta", "fresa", "frambuesa", "zarzamora", "mandarina", "cítrico", "citrico", "berries"],
    chocolate: ["chocolate", "cacao", "chocolate con leche", "dulce de leche", "caramelo", "nuez"],
    floral: ["floral", "flor", "jazmín", "jazmin", "rosa", "lavanda"],
    fresh: ["cítrico", "citrico", "limón", "limon", "naranja", "mandarina", "fresco"],
    any: []
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function plainText(html) {
    var node = document.createElement("div");
    node.innerHTML = String(html || "");
    return (node.textContent || node.innerText || "").replace(/\s+/g, " ").trim();
  }

  function moneyFromWoo(raw, minorUnit, currency) {
    if (raw === undefined || raw === null || raw === "") return "Precio no disponible";
    var rawText = String(raw);
    var amount = rawText.indexOf(".") >= 0
      ? Number(rawText)
      : Number(rawText) / Math.pow(10, Number(minorUnit == null ? 2 : minorUnit));
    if (!Number.isFinite(amount)) return "Precio no disponible";
    try {
      return new Intl.NumberFormat("es-MX", {
        style: "currency",
        currency: currency || config.currency || "MXN",
        maximumFractionDigits: 2
      }).format(amount);
    } catch (error) {
      return "$" + amount.toFixed(2);
    }
  }

  function productPrice(product) {
    var prices = product && product.prices ? product.prices : {};
    var amount = moneyFromWoo(prices.price, prices.currency_minor_unit, prices.currency_code);
    return product && product.type === "variable" ? "Desde " + amount : amount;
  }

  function apiUrl(path) {
    return String(config.apiRoot || "").replace(/\/+$/, "") + "/" + String(path || "").replace(/^\/+/, "");
  }

  async function apiRequest(path, options) {
    var requestOptions = options || {};
    var headers = new Headers(requestOptions.headers || {});
    headers.set("Accept", "application/json");
    if (state.nonce) headers.set("Nonce", state.nonce);
    if (state.cartToken) headers.set("Cart-Token", state.cartToken);
    if (requestOptions.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    var response = await fetch(apiUrl(path), {
      method: requestOptions.method || "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: headers,
      body: requestOptions.body
    });

    var token = response.headers.get("Cart-Token");
    var refreshedNonce = response.headers.get("Nonce");
    if (token) state.cartToken = token;
    if (refreshedNonce) state.nonce = refreshedNonce;

    var data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }

    if (!response.ok) {
      var message = data && data.message ? plainText(data.message) : "No fue posible completar la solicitud.";
      throw new Error(message);
    }
    return data;
  }

  function event(name, detail) {
    root.dispatchEvent(new CustomEvent("kcx:" + name, {
      bubbles: true,
      detail: detail || {}
    }));
  }

  function showToast(message, kind) {
    var toast = root.querySelector("[data-kcx-toast]");
    if (!toast) return;
    toast.textContent = message;
    toast.className = "kcx-toast is-visible" + (kind ? " is-" + kind : "");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(function () {
      toast.className = "kcx-toast";
    }, 3200);
  }

  function renderShell() {
    var finder = config.showFinder !== false
      ? '<section class="kcx-finder" id="kcx-finder" aria-labelledby="kcx-finder-title">' +
          '<div class="kcx-section-kicker">COFFEE DISCOVERY</div>' +
          '<div class="kcx-finder-copy"><h2 id="kcx-finder-title">Encuentra un café que hable tu idioma.</h2><p>No necesitas conocer los métodos ni las regiones. Empieza por los sabores que disfrutas.</p></div>' +
          '<div class="kcx-finder-controls">' +
            '<fieldset><legend>¿Qué perfil te atrae?</legend>' +
              '<div class="kcx-choice-grid">' +
                '<button type="button" data-choice="taste" data-value="fruity" aria-pressed="false">Frutal</button>' +
                '<button type="button" data-choice="taste" data-value="chocolate" aria-pressed="false">Chocolate / dulce</button>' +
                '<button type="button" data-choice="taste" data-value="floral" aria-pressed="false">Floral</button>' +
                '<button type="button" data-choice="taste" data-value="fresh" aria-pressed="false">Fresco / cítrico</button>' +
                '<button type="button" data-choice="taste" data-value="any" aria-pressed="true">Quiero explorar</button>' +
              '</div>' +
            '</fieldset>' +
            '<fieldset><legend>¿Cómo lo preparas?</legend>' +
              '<div class="kcx-choice-grid kcx-method-grid">' +
                '<button type="button" data-choice="method" data-value="espresso" aria-pressed="false">Espresso</button>' +
                '<button type="button" data-choice="method" data-value="filter" aria-pressed="false">Filtrado</button>' +
                '<button type="button" data-choice="method" data-value="any" aria-pressed="true">Me da igual</button>' +
              '</div>' +
            '</fieldset>' +
            '<button class="kcx-button kcx-button-primary" type="button" data-action="find-coffee">Encontrar mi café <span aria-hidden="true">↗</span></button>' +
          '</div>' +
          '<div class="kcx-finder-results" data-kcx-finder-results aria-live="polite"></div>' +
        '</section>'
      : "";

    var roastery = config.showRoastery !== false
      ? '<section class="kcx-roastery" id="kcx-roastery">' +
          '<div class="kcx-roastery-art" aria-hidden="true"><span class="kcx-sun"></span><span class="kcx-orbit orbit-a"></span><span class="kcx-orbit orbit-b"></span><span class="kcx-roast-mark">K / R</span></div>' +
          '<div class="kcx-roastery-copy"><div class="kcx-section-kicker">THE ROASTERY</div><h2>El sol también participa en el tueste.</h2><p>Koffein comunica que utiliza paneles solares para alimentar su tostador eléctrico. Queremos que conozcas el oficio detrás del café: origen, tueste y preparación, sin convertir la tecnología en una promesa que no podamos demostrar.</p><a class="kcx-text-link" href="' + escapeHtml(config.contactUrl || "#") + '">Conoce la casa <span aria-hidden="true">↗</span></a></div>' +
        '</section>'
      : "";

    root.innerHTML =
      '<div class="kcx-app">' +
        '<header class="kcx-header">' +
          '<a class="kcx-brand" href="#kcx-home" aria-label="Koffein, inicio">' +
            '<img data-kcx-logo src="' + escapeHtml(config.logoUrl || "") + '" alt="Koffein" />' +
            '<span class="kcx-wordmark">KOFFEIN<span>CASA TOSTADORA</span></span>' +
          '</a>' +
          '<nav class="kcx-header-nav" aria-label="Navegación de la experiencia">' +
            '<a href="#kcx-catalogue">Explorar</a>' +
            (config.showFinder !== false ? '<a href="#kcx-finder">Encuentra tu café</a>' : '') +
            (config.showRoastery !== false ? '<a href="#kcx-roastery">La tostadora</a>' : '') +
          '</nav>' +
          '<div class="kcx-header-actions">' +
            '<a class="kcx-shop-link" href="' + escapeHtml(config.shopUrl || "#") + '">Tienda ↗</a>' +
            '<button class="kcx-cart-trigger" type="button" data-action="open-cart" aria-label="Abrir carrito">Bolsa <span data-kcx-cart-count>0</span></button>' +
          '</div>' +
        '</header>' +

        '<main>' +
          '<section class="kcx-hero" id="kcx-home">' +
            '<div class="kcx-hero-copy">' +
              '<div class="kcx-eyebrow"><span></span> CAFÉ MEXICANO · TOSTADO EN QUERÉTARO</div>' +
              '<h1>El arte de<br><em>hacer café.</em></h1>' +
              '<p>Del origen a la taza. Descubre cafés, explora sabores y encuentra una nueva forma de disfrutar tu ritual.</p>' +
              '<div class="kcx-hero-actions">' +
                '<a class="kcx-button kcx-button-primary" href="#kcx-catalogue">Explorar café <span aria-hidden="true">↗</span></a>' +
                (config.showFinder !== false ? '<a class="kcx-button kcx-button-quiet" href="#kcx-finder">Encuentra tu perfil</a>' : '') +
              '</div>' +
              '<div class="kcx-hero-meta"><span>CASA TOSTADORA</span><span>QUERÉTARO · MÉXICO</span></div>' +
            '</div>' +
            '<div class="kcx-hero-visual" data-kcx-hero-visual>' +
              '<div class="kcx-hero-glow"></div><div class="kcx-hero-ring ring-one"></div><div class="kcx-hero-ring ring-two"></div>' +
              '<div class="kcx-hero-photo" data-kcx-hero-photo><div class="kcx-coffee-symbol" aria-hidden="true">K</div><span>ORIGIN / CRAFT / RITUAL</span></div>' +
              '<div class="kcx-hero-caption"><span>01 — THE COFFEE JOURNEY</span><span>SCROLL TO EXPLORE ↓</span></div>' +
            '</div>' +
          '</section>' +

          '<section class="kcx-catalogue" id="kcx-catalogue" aria-labelledby="kcx-catalogue-title">' +
            '<div class="kcx-section-heading"><div><div class="kcx-section-kicker">THE COLLECTION</div><h2 id="kcx-catalogue-title">Explora la selección.</h2></div><p>Productos, precios y disponibilidad conectados directamente con la tienda Koffein.</p></div>' +
            '<div class="kcx-catalogue-tools">' +
              '<div class="kcx-segments" role="tablist" aria-label="Categorías del catálogo">' +
                '<button type="button" role="tab" data-segment="all" aria-selected="true">Todo</button>' +
                '<button type="button" role="tab" data-segment="drinks" aria-selected="false">Bebidas</button>' +
                '<button type="button" role="tab" data-segment="food" aria-selected="false">Alimentos</button>' +
                '<button type="button" role="tab" data-segment="beans" aria-selected="false">Café en grano</button>' +
                '<button type="button" role="tab" data-segment="extras" aria-selected="false">Extras</button>' +
              '</div>' +
              '<label class="kcx-search"><span class="kcx-sr-only">Buscar en el catálogo</span><span aria-hidden="true">⌕</span><input type="search" data-kcx-search placeholder="Buscar en la selección…" autocomplete="off" /></label>' +
            '</div>' +
            '<div class="kcx-status" data-kcx-catalog-status role="status" aria-live="polite">Conectando con la tienda…</div>' +
            '<div class="kcx-product-grid" data-kcx-product-grid></div>' +
            '<div class="kcx-catalogue-footer"><span>PRECIOS Y DISPONIBILIDAD · FUENTE: KOFFEIN STORE</span><a href="' + escapeHtml(config.shopUrl || "#") + '">Ver tienda completa ↗</a></div>' +
          '</section>' +

          finder +
          roastery +

          '<section class="kcx-visit" id="kcx-visit">' +
            '<div class="kcx-visit-copy"><div class="kcx-section-kicker">COME BY THE BAR</div><h2>El café continúa<br><em>en la casa.</em></h2><p>Te esperamos en nuestra barra y tostaduría en el Centro Histórico de Querétaro.</p><a class="kcx-button kcx-button-outline" href="' + escapeHtml(config.contactUrl || "#") + '">Cómo llegar <span aria-hidden="true">↗</span></a></div>' +
            '<div class="kcx-visit-card"><span class="kcx-visit-label">KOFFEIN COFFEE BAR & ROASTER</span><strong>Centro Histórico</strong><span>Calle Vicente Guerrero Nte. 10</span><span>Santiago de Querétaro, México</span><a href="' + escapeHtml(config.contactUrl || "#") + '">Contacto y visita ↗</a></div>' +
          '</section>' +
        '</main>' +

        '<footer class="kcx-footer"><span>KOFFEIN — CASA TOSTADORA</span><span>EL ARTE DE HACER CAFÉ</span><a href="' + escapeHtml(config.shopUrl || "#") + '">Tienda ↗</a></footer>' +
        '<div class="kcx-toast" data-kcx-toast role="status" aria-live="polite"></div>' +
      '</div>' +

      '<dialog class="kcx-product-dialog" data-kcx-product-dialog aria-labelledby="kcx-product-title"><div data-kcx-product-detail></div></dialog>' +
      '<dialog class="kcx-cart-dialog" data-kcx-cart-dialog aria-labelledby="kcx-cart-title">' +
        '<div class="kcx-cart-head"><div><div class="kcx-section-kicker">YOUR SELECTION</div><h2 id="kcx-cart-title">Tu bolsa.</h2></div><button class="kcx-icon-button" type="button" data-action="close-cart" aria-label="Cerrar bolsa">×</button></div>' +
        '<div class="kcx-cart-content" data-kcx-cart-content><p>Preparando tu bolsa…</p></div>' +
        '<div class="kcx-cart-foot"><div class="kcx-cart-total"><span>Subtotal</span><strong data-kcx-cart-total>—</strong></div><a class="kcx-button kcx-button-primary kcx-checkout" data-action="checkout" href="' + escapeHtml(config.checkoutUrl || "#") + '">Continuar al checkout ↗</a><a class="kcx-cart-link" href="' + escapeHtml(config.cartUrl || "#") + '">Ver carrito completo</a></div>' +
      '</dialog>';
  }

  function categoryFor(product) {
    var categories = Array.isArray(product.categories) ? product.categories : [];
    var categoryText = categories.map(function (item) {
      return String((item && (item.slug || item.name)) || "");
    }).join(" ").toLowerCase();
    var text = (
      String(product.name || "") + " " +
      plainText(product.short_description || "") + " " +
      plainText(product.description || "")
    ).toLowerCase();

    if (/(bebida|beverage|drink|espresso|latte|cappuccino|matcha|cold-brew|tea|tisane)/.test(categoryText)) return "drinks";
    if (/(alimento|food|bagel|bowl|postre|dessert|sandwich)/.test(categoryText)) return "food";
    if (/(extra|addon|complemento)/.test(categoryText)) return "extras";
    if (/(cafe-en-grano|café|cafe|coffee|grano|roastery|tostad|bourbune|altamirano|mirador|bean)/.test(categoryText)) return "beans";

    if (/(bagel|bowl|postre|dessert|brownie|cheesecake|sandwich)/.test(text)) return "food";
    if (/(leche vegetal|carga de espresso|extra|aderezo|complemento)/.test(text)) return "extras";
    if (/(bebida|espresso|latte|cappuccino|matcha|cold brew|frappe|frappé|smoothie|tisanas|té |chai|cacao)/.test(text) && !/(bolsa|grano|tostado|roasted|beans)/.test(text)) return "drinks";
    if (/(café|cafe|coffee|grano|roastery|tostad|bourbune|altamirano|mirador|beans)/.test(text)) return "beans";
    return "all";
  }

  function categoryName(category) {
    return segmentLabels[category] || "Selección";
  }

  function getProductsForSegment() {
    var list = state.products.slice();
    if (state.segment !== "all") {
      list = list.filter(function (product) {
        return categoryFor(product) === state.segment;
      });
    }
    if (state.search) {
      var term = state.search.toLowerCase();
      list = list.filter(function (product) {
        return (
          String(product.name || "").toLowerCase().indexOf(term) >= 0 ||
          plainText(product.short_description || "").toLowerCase().indexOf(term) >= 0 ||
          plainText(product.description || "").toLowerCase().indexOf(term) >= 0
        );
      });
    }
    return list;
  }

  function imageFor(product) {
    var image = Array.isArray(product.images) && product.images.length ? product.images[0] : null;
    return image && image.src ? image.src : "";
  }

  function cardMarkup(product, index) {
    var name = escapeHtml(product.name || "Producto Koffein");
    var description = escapeHtml(plainText(product.short_description || product.description || "").slice(0, 160));
    var image = imageFor(product);
    var imageMarkup = image
      ? '<img src="' + escapeHtml(image) + '" alt="' + name + '" loading="lazy" decoding="async" />'
      : '<div class="kcx-product-placeholder" aria-hidden="true"><span>K</span></div>';
    var available = product.is_in_stock !== false;
    var purchasable = product.is_purchasable !== false;
    var variable = product.type === "variable";
    var actionMarkup = "";
    if (!available) {
      actionMarkup = '<span class="kcx-unavailable">Agotado</span>';
    } else if (variable) {
      actionMarkup = '<a class="kcx-product-action" href="' + escapeHtml(product.permalink || config.shopUrl || "#") + '">Elegir presentación <span aria-hidden="true">↗</span></a>';
    } else if (purchasable) {
      actionMarkup = '<button class="kcx-product-action" type="button" data-action="add" data-product-id="' + Number(product.id) + '">Añadir a la bolsa <span aria-hidden="true">+</span></button>';
    } else {
      actionMarkup = '<a class="kcx-product-action" href="' + escapeHtml(product.permalink || config.shopUrl || "#") + '">Ver producto <span aria-hidden="true">↗</span></a>';
    }

    return '<article class="kcx-product-card" style="--card-index:' + index + '" data-kcx-product-id="' + Number(product.id) + '" data-kcx-product-slug="' + escapeHtml(product.slug || "") + '">' +
      '<a class="kcx-product-image" href="' + escapeHtml(product.permalink || config.shopUrl || "#") + '" aria-label="Ver ' + name + '">' + imageMarkup + '<span class="kcx-product-category">' + escapeHtml(categoryName(categoryFor(product))) + '</span></a>' +
      '<div class="kcx-product-info"><div class="kcx-product-title-row"><h3>' + name + '</h3><strong>' + escapeHtml(productPrice(product)) + '</strong></div>' +
      (description ? '<p>' + description + '</p>' : '<p>Conoce este producto de la selección Koffein.</p>') +
      '<div class="kcx-product-bottom">' + actionMarkup + '<button class="kcx-product-more" type="button" data-action="view-product" data-product-id="' + Number(product.id) + '" aria-label="Más información de ' + name + '">Detalles ↗</button></div></div>' +
      '</article>';
  }

  function renderProducts() {
    var grid = root.querySelector("[data-kcx-product-grid]");
    var status = root.querySelector("[data-kcx-catalog-status]");
    if (!grid || !status) return;

    if (state.loading) {
      status.textContent = "Conectando con la tienda Koffein…";
      grid.innerHTML = '<div class="kcx-empty"><span class="kcx-loader" aria-hidden="true"></span><p>Cargando productos reales de la tienda.</p></div>';
      return;
    }

    if (state.error) {
      status.textContent = "No pudimos conectar con la tienda en este momento.";
      grid.innerHTML = '<div class="kcx-empty"><p>' + escapeHtml(state.error) + '</p><button class="kcx-button kcx-button-outline" type="button" data-action="retry">Intentar de nuevo</button><a class="kcx-text-link" href="' + escapeHtml(config.shopUrl || "#") + '">Abrir tienda Koffein ↗</a></div>';
      return;
    }

    var products = getProductsForSegment();
    status.textContent = state.products.length + " productos publicados en la tienda";
    if (!products.length) {
      var message = state.products.length
        ? "Todavía no hay productos publicados en esta categoría. La selección aparecerá aquí cuando el equipo la publique en WooCommerce."
        : "La tienda no devolvió productos publicados. Puedes abrir la tienda actual para continuar.";
      grid.innerHTML = '<div class="kcx-empty"><span class="kcx-empty-mark">K</span><p>' + message + '</p><a class="kcx-text-link" href="' + escapeHtml(config.shopUrl || "#") + '">Visitar la tienda ↗</a></div>';
      return;
    }

    grid.innerHTML = products.map(cardMarkup).join("");
    var firstImage = imageFor(products[0]);
    var heroPhoto = root.querySelector("[data-kcx-hero-photo]");
    if (heroPhoto && firstImage) {
      heroPhoto.style.backgroundImage = 'linear-gradient(180deg,rgba(17,14,11,.02),rgba(17,14,11,.38)),url("' + String(firstImage).replace(/"/g, "%22") + '")';
      heroPhoto.classList.add("has-product-image");
      heroPhoto.setAttribute("aria-label", "Producto destacado de la selección Koffein");
    }
  }

  function openProductDialog(productId) {
    var product = state.products.find(function (item) { return Number(item.id) === Number(productId); });
    var dialog = root.querySelector("[data-kcx-product-dialog]");
    var target = root.querySelector("[data-kcx-product-detail]");
    if (!product || !dialog || !target) return;

    var image = imageFor(product);
    var description = plainText(product.description || product.short_description || "");
    var summary = plainText(product.short_description || "");
    var available = product.is_in_stock !== false;
    var purchasable = product.is_purchasable !== false;
    var variable = product.type === "variable";
    var action = "";

    if (!available) {
      action = '<span class="kcx-unavailable">Actualmente agotado</span>';
    } else if (variable) {
      action = '<a class="kcx-button kcx-button-primary" href="' + escapeHtml(product.permalink || config.shopUrl || "#") + '">Elegir presentación ↗</a>';
    } else if (purchasable) {
      action = '<button class="kcx-button kcx-button-primary" type="button" data-action="add" data-product-id="' + Number(product.id) + '">Añadir a la bolsa <span aria-hidden="true">+</span></button>';
    } else {
      action = '<a class="kcx-button kcx-button-primary" href="' + escapeHtml(product.permalink || config.shopUrl || "#") + '">Ver opciones ↗</a>';
    }

    target.innerHTML =
      '<div class="kcx-product-detail">' +
        '<button class="kcx-icon-button kcx-detail-close" type="button" data-action="close-product" aria-label="Cerrar detalle">×</button>' +
        '<div class="kcx-detail-image">' + (image ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(product.name || "") + '" />' : '<span>K</span>') + '</div>' +
        '<div class="kcx-detail-copy"><div class="kcx-section-kicker">' + escapeHtml(categoryName(categoryFor(product))) + '</div>' +
          '<h2 id="kcx-product-title">' + escapeHtml(product.name || "Producto Koffein") + '</h2>' +
          '<strong class="kcx-detail-price">' + escapeHtml(productPrice(product)) + '</strong>' +
          (summary ? '<p class="kcx-detail-summary">' + escapeHtml(summary) + '</p>' : '') +
          (description ? '<div class="kcx-detail-description">' + escapeHtml(description) + '</div>' : '<p class="kcx-detail-description">Consulta la ficha de tienda para conocer más detalles de este producto.</p>') +
          '<p class="kcx-detail-source">Información y precio publicados por la tienda Koffein.</p>' +
          '<div class="kcx-detail-actions">' + action + '<a class="kcx-text-link" href="' + escapeHtml(product.permalink || config.shopUrl || "#") + '">Ver ficha en tienda ↗</a></div>' +
        '</div>' +
      '</div>';

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "open");
    }
    event("product_opened", {
      productId: Number(productId),
      productSlug: String(product.slug || ""),
      productName: String(product.name || "")
    });
  }

  function closeProductDialog() {
    var dialog = root.querySelector("[data-kcx-product-dialog]");
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else dialog.removeAttribute("open");
    event("product_closed");
  }

  function cartItems(cart) {
    return cart && Array.isArray(cart.items) ? cart.items : [];
  }

  function cartCount(cart) {
    if (!cart) return 0;
    if (typeof cart.items_count === "number") return cart.items_count;
    return cartItems(cart).reduce(function (total, item) {
      return total + Number(item.quantity || 0);
    }, 0);
  }

  function cartTotal(cart) {
    if (!cart || !cart.totals) return "—";
    return moneyFromWoo(
      cart.totals.total_items != null ? cart.totals.total_items : cart.totals.total_price,
      cart.totals.currency_minor_unit,
      cart.totals.currency_code
    );
  }

  function renderCart() {
    var count = root.querySelector("[data-kcx-cart-count]");
    var content = root.querySelector("[data-kcx-cart-content]");
    var total = root.querySelector("[data-kcx-cart-total]");
    if (count) count.textContent = String(cartCount(state.cart));
    if (total) total.textContent = cartTotal(state.cart);
    if (!content) return;

    if (!state.cartLoaded) {
      content.innerHTML = '<div class="kcx-cart-empty"><span>!</span><p>No pudimos consultar tu bolsa en este momento.</p><button class="kcx-text-link" type="button" data-action="retry-cart">Intentar de nuevo ↻</button><a href="' + escapeHtml(config.cartUrl || "#") + '">Abrir carrito de la tienda ↗</a></div>';
      return;
    }

    var items = cartItems(state.cart);
    if (!items.length) {
      content.innerHTML = '<div class="kcx-cart-empty"><span>∅</span><p>Tu bolsa está vacía.</p><a href="#kcx-catalogue" data-action="close-cart-link">Explorar café ↗</a></div>';
      return;
    }

    content.innerHTML = '<ul class="kcx-cart-list">' + items.map(function (item) {
      var itemImage = item.images && item.images[0] && item.images[0].src
        ? '<img src="' + escapeHtml(item.images[0].src) + '" alt="" loading="lazy" />'
        : '<span class="kcx-cart-placeholder">K</span>';
      var itemPrice = item.prices
        ? moneyFromWoo(item.prices.price, item.prices.currency_minor_unit, item.prices.currency_code)
        : "";
      return '<li class="kcx-cart-item">' + itemImage + '<div class="kcx-cart-item-copy"><strong>' + escapeHtml(item.name || "Producto") + '</strong><span>' + escapeHtml(itemPrice) + '</span><div class="kcx-cart-quantity"><button type="button" data-action="cart-quantity" data-key="' + escapeHtml(item.key) + '" data-quantity="' + Math.max(0, Number(item.quantity || 1) - 1) + '" aria-label="Disminuir cantidad">−</button><span>' + Number(item.quantity || 1) + '</span><button type="button" data-action="cart-quantity" data-key="' + escapeHtml(item.key) + '" data-quantity="' + (Number(item.quantity || 1) + 1) + '" aria-label="Aumentar cantidad">+</button></div></div><button class="kcx-remove" type="button" data-action="cart-remove" data-key="' + escapeHtml(item.key) + '">Quitar</button></li>';
    }).join("") + '</ul>';
  }

  async function loadStore() {
    state.loading = true;
    state.error = "";
    renderProducts();

    try {
      var products = await apiRequest("products?per_page=100&orderby=menu_order&order=asc");
      state.products = Array.isArray(products) ? products : [];
      state.loading = false;
      state.error = "";
      renderProducts();
      event("catalog_loaded", { productCount: state.products.length });

      // A cart-session failure must not hide a catalogue that loaded successfully.
      try {
        state.cart = await apiRequest("cart");
        state.cartLoaded = true;
      } catch (cartError) {
        state.cart = null;
        state.cartLoaded = false;
        showToast("El catálogo está disponible; no pudimos abrir la bolsa. Puedes continuar en la tienda.", "error");
      }
      renderCart();
    } catch (error) {
      state.loading = false;
      state.error = error && error.message ? error.message : "Comprueba la conexión con WooCommerce.";
      renderProducts();
      renderCart();
    }
  }

  async function addToCart(productId, button) {
    var product = state.products.find(function (item) { return Number(item.id) === Number(productId); });
    if (!product || product.is_purchasable === false || product.is_in_stock === false || product.type === "variable") {
      showToast("Este producto debe seleccionarse desde su ficha de tienda.", "error");
      return;
    }

    if (state.busyProduct) return;
    state.busyProduct = Number(productId);
    if (button) {
      button.disabled = true;
      button.textContent = "Añadiendo…";
    }

    try {
      var cart = await apiRequest("cart/add-item", {
        method: "POST",
        body: JSON.stringify({ id: Number(productId), quantity: 1 })
      });
      state.cart = cart;
      state.cartLoaded = true;
      renderCart();
      showToast("Añadido a tu bolsa.", "success");
      event("add_to_cart", { productId: Number(productId) });
    } catch (error) {
      showToast(error && error.message ? error.message : "No se pudo añadir el producto.", "error");
      event("add_to_cart_error", { productId: Number(productId) });
    } finally {
      state.busyProduct = null;
      renderProducts();
    }
  }

  async function updateCartItem(key, quantity) {
    try {
      var cart;
      if (quantity <= 0) {
        cart = await apiRequest("cart/remove-item", {
          method: "POST",
          body: JSON.stringify({ key: key })
        });
      } else {
        cart = await apiRequest("cart/update-item", {
          method: "POST",
          body: JSON.stringify({ key: key, quantity: quantity })
        });
      }
      state.cart = cart;
      state.cartLoaded = true;
      renderCart();
    } catch (error) {
      showToast(error && error.message ? error.message : "No se pudo actualizar la bolsa.", "error");
      try {
        state.cart = await apiRequest("cart");
        state.cartLoaded = true;
        renderCart();
      } catch (refreshError) {
        state.cartLoaded = false;
        renderCart();
      }
    }
  }

  async function refreshCart() {
    try {
      state.cart = await apiRequest("cart");
      state.cartLoaded = true;
      renderCart();
    } catch (error) {
      state.cartLoaded = false;
      renderCart();
      showToast("No pudimos actualizar la bolsa.", "error");
    }
  }

  function openCart() {
    var dialog = root.querySelector("[data-kcx-cart-dialog]");
    if (!dialog) return;
    renderCart();
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "open");
    }
    event("cart_opened");
  }

  function closeCart() {
    var dialog = root.querySelector("[data-kcx-cart-dialog]");
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else dialog.removeAttribute("open");
  }

  function setChoice(kind, value, button) {
    if (kind === "taste") state.taste = value;
    if (kind === "method") state.method = value;
    root.querySelectorAll('[data-choice="' + kind + '"]').forEach(function (control) {
      control.setAttribute("aria-pressed", control === button ? "true" : "false");
    });
    state.finderResults = null;
    var results = root.querySelector("[data-kcx-finder-results]");
    if (results) results.innerHTML = "";
  }

  function runFinder() {
    var products = state.products.filter(function (product) {
      return categoryFor(product) === "beans";
    });
    var terms = tasteTerms[state.taste] || [];
    var methodTerms = state.method === "espresso"
      ? ["espresso", "máquina", "maquina"]
      : state.method === "filter"
        ? ["filtrado", "v60", "chemex", "aeropress", "filtro", "pour over"]
        : [];

    var scored = products.map(function (product) {
      var text = (
        String(product.name || "") + " " +
        plainText(product.short_description || "") + " " +
        plainText(product.description || "")
      ).toLowerCase();
      var score = 0;
      terms.forEach(function (term) {
        if (text.indexOf(term) >= 0) score += 2;
      });
      methodTerms.forEach(function (term) {
        if (text.indexOf(term) >= 0) score += 1;
      });
      return { product: product, score: score };
    }).sort(function (a, b) {
      return b.score - a.score;
    });

    var matched = state.taste === "any" && state.method === "any"
      ? scored.slice(0, 3)
      : scored.filter(function (item) { return item.score > 0; }).slice(0, 3);

    state.finderResults = matched.map(function (item) { return item.product; });
    var target = root.querySelector("[data-kcx-finder-results]");
    if (!target) return;

    if (!matched.length) {
      target.innerHTML = '<div class="kcx-finder-empty"><strong>No encontramos una coincidencia textual clara.</strong><p>Eso no significa que no te pueda gustar un café. Explora la selección completa y pregunta al equipo por los perfiles de cada origen.</p><a class="kcx-text-link" href="#kcx-catalogue">Ver todos los cafés ↗</a></div>';
    } else {
      var intro = matched[0].score > 0
        ? "Encontramos productos cuya descripción coincide con algunas de tus preferencias."
        : "Aquí tienes algunos cafés para empezar a explorar.";
      target.innerHTML = '<div class="kcx-finder-result-heading"><span>YOUR MATCHES</span><p>' + intro + '</p></div><div class="kcx-finder-result-grid">' + matched.map(function (item, index) {
        return cardMarkup(item.product, index);
      }).join("") + '</div>';
    }
    event("finder_completed", { taste: state.taste, method: state.method, matchCount: matched.length });
  }

  function handleClick(eventObject) {
    var target = eventObject.target.closest("button, a");
    if (!target || !root.contains(target)) return;

    if (target.hasAttribute("data-segment")) {
      state.segment = target.getAttribute("data-segment");
      root.querySelectorAll("[data-segment]").forEach(function (button) {
        button.setAttribute("aria-selected", button === target ? "true" : "false");
      });
      renderProducts();
      event("segment_changed", { segment: state.segment });
      return;
    }

    if (target.hasAttribute("data-choice")) {
      setChoice(target.getAttribute("data-choice"), target.getAttribute("data-value"), target);
      return;
    }

    var action = target.getAttribute("data-action");
    if (!action) return;

    if (action === "open-cart") {
      openCart();
    } else if (action === "view-product") {
      openProductDialog(Number(target.getAttribute("data-product-id")));
    } else if (action === "close-product") {
      closeProductDialog();
    } else if (action === "close-cart") {
      closeCart();
    } else if (action === "close-cart-link") {
      closeCart();
    } else if (action === "checkout") {
      event("checkout_clicked");
    } else if (action === "add") {
      addToCart(Number(target.getAttribute("data-product-id")), target);
    } else if (action === "cart-quantity") {
      updateCartItem(target.getAttribute("data-key"), Number(target.getAttribute("data-quantity")));
    } else if (action === "cart-remove") {
      updateCartItem(target.getAttribute("data-key"), 0);
    } else if (action === "retry-cart") {
      refreshCart();
    } else if (action === "find-coffee") {
      runFinder();
    } else if (action === "retry") {
      loadStore();
    }
  }

  function handleInput(eventObject) {
    if (eventObject.target.matches("[data-kcx-search]")) {
      state.search = eventObject.target.value.trim();
      renderProducts();
    }
  }

  function initialise() {
    renderShell();

    var logo = root.querySelector("[data-kcx-logo]");
    if (logo) {
      logo.addEventListener("error", function () {
        logo.hidden = true;
      });
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("input", handleInput);

    var dialog = root.querySelector("[data-kcx-cart-dialog]");
    if (dialog) {
      dialog.addEventListener("click", function (eventObject) {
        if (eventObject.target === dialog) closeCart();
      });
    }

    var productDialog = root.querySelector("[data-kcx-product-dialog]");
    if (productDialog) {
      productDialog.addEventListener("click", function (eventObject) {
        if (eventObject.target === productDialog) closeProductDialog();
      });
    }

    loadStore();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialise, { once: true });
  } else {
    initialise();
  }
})();
