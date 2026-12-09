(function () {
  "use strict";

  var config = window.KOFFEIN_EXPERIENCE || {};
  var root = document.querySelector("[data-kcx-root]");
  if (!root || root.dataset.kcxReady === "true") return;
  root.dataset.kcxReady = "true";

  var favoritesStore = null;
  try {
    favoritesStore = window.KCXFavorites
      ? window.KCXFavorites.create(window.localStorage)
      : null;
  } catch (storageError) {
    favoritesStore = window.KCXFavorites ? window.KCXFavorites.create(null) : null;
  }

  function isFavorite(productId) {
    return Boolean(favoritesStore && favoritesStore.has(String(productId || "")));
  }

  function favoriteButtonMarkup(productId) {
    var id = String(productId || "");
    var saved = isFavorite(id);
    return '<button class="kcx-favorite-toggle" type="button" data-action="favorite-toggle" data-product-id="' +
      escapeHtml(id) + '" aria-pressed="' + String(saved) + '" aria-label="' +
      (saved ? 'Quitar de favoritos' : 'Guardar en favoritos') + '">' +
      (saved ? 'Guardado ♥' : 'Guardar ♡') + '</button>';
  }

  function refreshFavoriteButtons() {
    root.querySelectorAll('[data-action="favorite-toggle"]').forEach(function (button) {
      var id = String(button.getAttribute("data-product-id") || "");
      var saved = isFavorite(id);
      button.setAttribute("aria-pressed", String(saved));
      button.setAttribute("aria-label", saved ? "Quitar de favoritos" : "Guardar en favoritos");
      button.textContent = saved ? "Guardado ♥" : "Guardar ♡";
    });
  }

  var state = {
    products: [],
    menu: null,
    subcategory: "all",
    storeProductCount: 0,
    storeConnected: false,
    cart: null,
    cartLoaded: false,
    cartToken: "",
    nonce: config.nonce || "",
    segment: "all",
    search: "",
    family: "any",
    temperature: "any",
    loading: true,
    error: "",
    finderResults: null,
    busyProduct: null
  };

  var pairingRulesPromise = null;
  var activePairingProductSlug = "";

  var segmentLabels = {
    all: "Todo",
    favorites: "Favoritos",
    drinks: "Bebidas",
    food: "Alimentos",
    beans: "Café en grano",
    extras: "Extras"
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
    var live = product && product.storeProduct;
    if (live && live.prices) {
      var amount = moneyFromWoo(live.prices.price, live.prices.currency_minor_unit, live.prices.currency_code);
      return live.type === "variable" ? "Desde " + amount : amount;
    }
    if (product && product.priceRange) return product.priceRange;
    if (!product || product.menuPrice == null || product.menuStatus === "conflict" || product.menuStatus === "pending") {
      return "Por confirmar";
    }
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: config.currency || "MXN",
      maximumFractionDigits: 0
    }).format(Number(product.menuPrice));
  }

  function productPriceCaption(product) {
    if (product && product.storeProduct) return "PRECIO VIGENTE · WOOCOMMERCE";
    if (product && product.menuStatus === "conflict") return "PRECIOS EN CONFLICTO · VALIDAR";
    if (product && product.menuStatus === "pending") return "DATO PENDIENTE · CONSULTAR";
    if (product && product.priceRange) return "RANGO TRANSCRITO · VALIDAR VARIACIÓN";
    if (product && product.menuPrice != null) return "PRECIO TRANSCRITO · VALIDAR VIGENCIA";
    return "PRECIO NO LEGIBLE · CONSULTAR";
  }

  function menuProductById(productId) {
    return state.products.find(function (item) {
      return String(item.menuId || item.id) === String(productId) ||
        (item.wooProductId != null && String(item.wooProductId) === String(productId));
    });
  }

  function apiUrl(path) {
    return String(config.apiRoot || "").replace(/\/+$/, "") + "/" + String(path || "").replace(/^\/+/, "");
  }

  async function apiRequest(path, options) {
    if (config.staticMenuOnly) {
      throw new Error("El menú digital está en modo informativo; la compra web no está habilitada.");
    }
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
      ? '<section class="kcx-finder kcx-match" id="kcx-finder" aria-labelledby="kcx-finder-title">' +
          '<div class="kcx-section-kicker">Encuentra tu café</div>' +
          '<div class="kcx-finder-copy"><h2 id="kcx-finder-title">Encuentra algo que quieras explorar.</h2><p>Elige una categoría y, cuando la carta lo indica explícitamente, una temperatura. Las recomendaciones explican en qué dato del menú se basan.</p></div>' +
          '<div class="kcx-match-controls">' +
            '<fieldset><legend>¿Qué te gustaría descubrir?</legend>' +
              '<div class="kcx-match-choices">' +
                '<button type="button" data-choice="family" data-value="any" aria-pressed="true">Sorpréndeme</button>' +
                '<button type="button" data-choice="family" data-value="coffee" aria-pressed="false">Café</button>' +
                '<button type="button" data-choice="family" data-value="tea" aria-pressed="false">Té y tisanas</button>' +
                '<button type="button" data-choice="family" data-value="matcha" aria-pressed="false">Matcha</button>' +
                '<button type="button" data-choice="family" data-value="cacao" aria-pressed="false">Cacao</button>' +
                '<button type="button" data-choice="family" data-value="refreshing" aria-pressed="false">Frappé y smoothies</button>' +
                '<button type="button" data-choice="family" data-value="food" aria-pressed="false">Algo para comer</button>' +
              '</div>' +
            '</fieldset>' +
            '<fieldset><legend>¿Una temperatura específica?</legend>' +
              '<div class="kcx-match-choices">' +
                '<button type="button" data-choice="temperature" data-value="any" aria-pressed="true">Cualquiera</button>' +
                '<button type="button" data-choice="temperature" data-value="hot" aria-pressed="false">Caliente</button>' +
                '<button type="button" data-choice="temperature" data-value="cold" aria-pressed="false">Frío</button>' +
              '</div>' +
              '<p class="kcx-detail-source">Solo se filtran temperaturas indicadas por la categoría de la carta.</p>' +
            '</fieldset>' +
          '</div>' +
          '<button class="kcx-button kcx-button-primary kcx-match-submit" type="button" data-action="find-coffee">Mostrar recomendaciones <span aria-hidden="true">↗</span></button>' +
          '<div class="kcx-match-results" data-kcx-finder-results aria-live="polite"></div>' +
        '</section>'
      : "";

    var roastery = config.showRoastery !== false
      ? '<section class="kcx-roastery" id="kcx-roastery">' +
          '<div class="kcx-roastery-art" aria-hidden="true"><span class="kcx-sun"></span><span class="kcx-orbit orbit-a"></span><span class="kcx-orbit orbit-b"></span><span class="kcx-roast-mark">K / R</span></div>' +
          '<div class="kcx-roastery-copy"><div class="kcx-section-kicker">La tostadora</div><h2>El sol también participa en el tueste.</h2><p>Koffein comunica que utiliza paneles solares para alimentar su tostador eléctrico. Queremos que conozcas el oficio detrás del café: origen, tueste y preparación, sin convertir la tecnología en una promesa que no podamos demostrar.</p><a class="kcx-text-link" href="' + escapeHtml(config.contactUrl || "#") + '">Conoce la casa <span aria-hidden="true">↗</span></a></div>' +
        '</section>'
      : "";

    var visit = '<section class="kcx-visit" id="kcx-visit">' +
          '<div class="kcx-visit-copy"><div class="kcx-section-kicker">Visita la barra</div><h2>El café continúa<br><em>en la casa.</em></h2><p>Estamos en el Centro Histórico de Querétaro. Ven por café, conoce el tueste y pregunta por los métodos disponibles.</p><a class="kcx-button kcx-button-outline" href="' + escapeHtml(config.contactUrl || "#") + '">Cómo llegar <span aria-hidden="true">↗</span></a></div>' +
          '<div class="kcx-visit-card"><span class="kcx-visit-label">KOFFEIN COFFEE BAR & ROASTER</span><strong>Centro Histórico</strong><span>Calle Vicente Guerrero Nte. 10</span><span>Santiago de Querétaro, México</span><a href="' + escapeHtml(config.contactUrl || "#") + '">Contacto y visita ↗</a></div>' +
        '</section>';

    var coffeeLab = config.showCoffeeLab !== false
      ? '<section class="kcx-coffee-lab" id="kcx-lab" data-kcx-lab aria-labelledby="kcx-lab-title">' +
          '<div class="kcx-lab-intro"><div><div class="kcx-section-kicker">KOFFEIN / COFFEE LAB</div><h2 id="kcx-lab-title">Una taza tiene muchas historias.</h2></div><p>Explora preparación, ciencia, cultura y origen a tu ritmo. El aprendizaje es voluntario y no necesitas completar ninguna ficha para pedir.</p></div>' +
          '<p class="kcx-lab-policy">CONTENIDO EDUCATIVO · Las recetas, proporciones y parámetros específicos de Koffein que no están documentados se muestran como simulación o por confirmar. Esta biblioteca no sustituye la ficha vigente del lote ni la información comercial.</p>' +
          '<div class="kcx-lab-tools"><div class="kcx-lab-filters" data-kcx-lab-filters role="group" aria-label="Filtrar fichas del Coffee Lab"></div><label class="kcx-lab-search"><span aria-hidden="true">⌕</span><span class="kcx-sr-only">Buscar en Coffee Lab</span><input type="search" data-kcx-lab-search placeholder="Buscar una preparación u origen…" autocomplete="off" /></label></div>' +
          '<div class="kcx-lab-status" data-kcx-lab-status role="status" aria-live="polite">Cargando contenido educativo…</div>' +
          '<div class="kcx-lab-grid" data-kcx-lab-grid></div>' +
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
            (config.showCoffeeLab !== false ? '<a href="#kcx-lab">Coffee Lab</a>' : '') +
          '</nav>' +
          '<div class="kcx-header-actions">' +
            (config.staticMenuOnly
              ? '<a class="kcx-shop-link" href="' + escapeHtml(config.contactUrl || "#") + '">Visita la barra ↗</a>'
              : '<a class="kcx-shop-link" href="' + escapeHtml(config.shopUrl || "#") + '">Tienda ↗</a><button class="kcx-cart-trigger" type="button" data-action="open-cart" aria-label="Abrir carrito">Bolsa <span data-kcx-cart-count>0</span></button>') +
          '</div>' +
        '</header>' +

        '<main>' +
          '<section class="kcx-hero" id="kcx-home">' +
            '<div class="kcx-hero-copy">' +
              '<div class="kcx-eyebrow"><span></span> CAFÉ MEXICANO · TOSTADO EN QUERÉTARO</div>' +
              '<h1>El arte de<br><em>hacer café.</em></h1>' +
              '<p>Del origen a la taza. Explora cafés mexicanos de especialidad, descubre cómo los tostamos y encuentra tu próxima taza favorita.</p>' +
              '<div class="kcx-hero-actions">' +
                '<a class="kcx-button kcx-button-primary" href="#kcx-catalogue">Explorar la carta <span aria-hidden="true">↗</span></a>' +
                (config.showFinder !== false ? '<a class="kcx-button kcx-button-quiet" href="#kcx-finder">Encuentra tu café</a>' : '') +
              '</div>' +
              '<div class="kcx-hero-meta" role="group" aria-label="Origen y oficio Koffein"><span>ORIGEN MEXICANO</span><span>TUESTE EN QUERÉTARO</span><span>TOSTADOR ELÉCTRICO · PANELES SOLARES</span></div>' +
            '</div>' +
            '<div class="kcx-hero-visual" data-kcx-hero-visual>' +
              '<div class="kcx-hero-glow"></div><div class="kcx-hero-ring ring-one"></div><div class="kcx-hero-ring ring-two"></div>' +
              '<div class="kcx-hero-photo" data-kcx-hero-photo>' +
                (config.heroPhotoUrl ? '<img class="kcx-hero-image" data-kcx-hero-image src="' + escapeHtml(config.heroPhotoUrl) + '" alt="Barra, equipo y tostador de Koffein en Querétaro" fetchpriority="high" decoding="async" />' : '') +
                '<div class="kcx-coffee-symbol" aria-hidden="true">K</div>' +
              '</div>' +
              '<div class="kcx-hero-caption"><span>Tostado en Querétaro</span><a href="#kcx-catalogue">Ver la carta ↓</a></div>' +
            '</div>' +
          '</section>' +
          visit +

          '<section class="kcx-catalogue" id="kcx-catalogue" aria-labelledby="kcx-catalogue-title">' +
            '<div class="kcx-section-heading"><div><div class="kcx-section-kicker">La carta</div><h2 id="kcx-catalogue-title">Explora la selección.</h2></div><p>Descubre bebidas, alimentos y café en grano. Consulta precio y disponibilidad en cada producto antes de pedir.</p></div>' +
            '<div class="kcx-catalogue-tools">' +
              '<div class="kcx-segments" role="tablist" aria-label="Categorías del catálogo">' +
                '<button type="button" role="tab" data-segment="all" aria-selected="true">Todo</button>' +
                '<button type="button" role="tab" data-segment="favorites" aria-selected="false">Favoritos</button>' +
                '<button type="button" role="tab" data-segment="drinks" aria-selected="false">Bebidas</button>' +
                '<button type="button" role="tab" data-segment="food" aria-selected="false">Alimentos</button>' +
                '<button type="button" role="tab" data-segment="beans" aria-selected="false">Café en grano</button>' +
                '<button type="button" role="tab" data-segment="extras" aria-selected="false">Extras</button>' +
              '</div>' +
              '<div class="kcx-subcategories" data-kcx-subcategories aria-label="Filtrar por subcategoría"></div>' +
              '<label class="kcx-search"><span class="kcx-sr-only">Buscar en el catálogo</span><span aria-hidden="true">⌕</span><input type="search" data-kcx-search placeholder="Buscar en la selección…" autocomplete="off" /></label>' +
            '</div>' +
            '<div class="kcx-status" data-kcx-catalog-status role="status" aria-live="polite">Conectando con la tienda…</div>' +
            '<div class="kcx-product-grid" data-kcx-product-grid></div>' +
            '<div class="kcx-catalogue-footer"><span>' +
              (config.staticMenuOnly ? 'PRECIOS Y DISPONIBILIDAD · DATOS TRANSCRITOS / PENDIENTES DE VALIDACIÓN' : 'PRECIOS Y DISPONIBILIDAD · FUENTE: KOFFEIN STORE') +
              '</span><a href="' + escapeHtml(config.staticMenuOnly ? (config.contactUrl || "#") : (config.shopUrl || "#")) + '">' +
              (config.staticMenuOnly ? 'Visita la barra ↗' : 'Ver tienda completa ↗') + '</a></div>' +
          '</section>' +

          finder +
          roastery +
          coffeeLab +


        '</main>' +

        '<footer class="kcx-footer"><span>KOFFEIN — CASA TOSTADORA</span><span>EL ARTE DE HACER CAFÉ</span><a href="' + escapeHtml(config.staticMenuOnly ? (config.contactUrl || "#") : (config.shopUrl || "#")) + '">' + (config.staticMenuOnly ? 'Visita la barra ↗' : 'Tienda ↗') + '</a></footer>' +
        '<div class="kcx-toast" data-kcx-toast role="status" aria-live="polite"></div>' +
      '</div>' +

      '<dialog class="kcx-product-dialog" data-kcx-product-dialog aria-labelledby="kcx-product-title"><div data-kcx-product-detail></div></dialog>' +
      (config.staticMenuOnly ? "" :
        '<dialog class="kcx-cart-dialog" data-kcx-cart-dialog aria-labelledby="kcx-cart-title">' +
          '<div class="kcx-cart-head"><div><div class="kcx-section-kicker">Tu selección</div><h2 id="kcx-cart-title">Tu bolsa.</h2></div><button class="kcx-icon-button" type="button" data-action="close-cart" aria-label="Cerrar bolsa">×</button></div>' +
          '<div class="kcx-cart-content" data-kcx-cart-content><p>Preparando tu bolsa…</p></div>' +
          '<div class="kcx-cart-foot"><div class="kcx-cart-total"><span>Subtotal</span><strong data-kcx-cart-total>—</strong></div><a class="kcx-button kcx-button-primary kcx-checkout" data-action="checkout" href="' + escapeHtml(config.checkoutUrl || "#") + '">Continuar al checkout ↗</a><a class="kcx-cart-link" href="' + escapeHtml(config.cartUrl || "#") + '">Ver carrito completo</a></div>' +
        '</dialog>'
      ) +
      '<dialog class="kcx-lab-dialog" data-kcx-lab-dialog aria-labelledby="kcx-lab-dialog-title">' +
        '<button class="kcx-lab-dialog-close" type="button" data-kcx-lab-close aria-label="Cerrar Coffee Lab">×</button>' +
        '<div data-kcx-lab-detail></div>' +
      '</dialog>';
  }

  function categoryFor(product) {
    if (product && product.menuSegmentId) return product.menuSegmentId;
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

  function renderSubcategories() {
    var target = root.querySelector("[data-kcx-subcategories]");
    if (!target) return;
    var categories = [];
    state.products.forEach(function (product) {
      if (categoryFor(product) !== state.segment) return;
      var name = String(product.menuCategory || "Otros");
      if (categories.indexOf(name) < 0) categories.push(name);
    });
    target.innerHTML = ['all'].concat(categories).map(function (name) {
      var active = name === state.subcategory;
      var label = name === "all" ? "Todas" : name;
      return '<button type="button" class="kcx-subcategory-chip' + (active ? ' is-active' : '') + '" data-subcategory="' + escapeHtml(name) + '" aria-pressed="' + String(active) + '">' + escapeHtml(label) + '</button>';
    }).join("");
    target.hidden = categories.length < 2;
  }

  function getProductsForSegment() {
    var list = state.products.slice();
    if (state.segment === "favorites") {
      list = list.filter(function (product) {
        return isFavorite(product.menuId || product.id);
      });
    } else if (state.segment !== "all") {
      list = list.filter(function (product) {
        return categoryFor(product) === state.segment;
      });
    }
    if (state.subcategory !== "all") {
      list = list.filter(function (product) {
        return String(product.menuCategory || "Otros") === state.subcategory;
      });
    }
    if (state.search) {
      var term = state.search.toLocaleLowerCase("es-MX");
      list = list.filter(function (product) {
        var searchText = [
          product.name,
          product.menuCategory,
          product.description,
          product.editorialDescription,
          product.note,
          ...(Array.isArray(product.ingredients) ? product.ingredients : [])
        ].join(" ").toLocaleLowerCase("es-MX");
        return searchText.indexOf(term) >= 0;
      });
    }
    return list;
  }

  function imageFor(product) {
    if (product && product.photoUrl) return String(product.photoUrl);
    var live = product && product.storeProduct;
    var image = live && Array.isArray(live.images) && live.images.length ? live.images[0] : null;
    if (image && image.src) return image.src;
    if (product && product.conceptPoster) return product.conceptPoster;
    return "";
  }

  function usesConceptImage(product) {
    var live = product && product.storeProduct;
    var hasLivePhoto = Boolean(live && Array.isArray(live.images) && live.images.some(function (item) {
      return item && item.src;
    }));
    return Boolean(product && !product.photoUrl && !hasLivePhoto && product.conceptPoster);
  }

  function imageAltFor(product) {
    var name = String(product && product.name || "Producto Koffein");
    if (product && product.photoUrl) return String(product.photoAlt || ("Fotografía de " + name));
    var live = product && product.storeProduct;
    if (live && Array.isArray(live.images) && live.images.some(function (item) { return item && item.src; })) {
      return "Fotografía de " + name;
    }
    if (product && product.conceptPoster) return "Visualización conceptual 3D de " + name + "; no es fotografía del producto real";
    return "";
  }

  function cardMarkup(product, index) {
    var name = escapeHtml(product.name || "Producto Koffein");
    var description = escapeHtml(plainText(product.editorialDescription || product.description || "").slice(0, 160));
    var image = imageFor(product);
    var productId = String(product.menuId || product.id || "");
    var imageMarkup = image
      ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(imageAltFor(product)) + '" loading="lazy" decoding="async" />'
      : '<div class="kcx-product-placeholder" aria-hidden="true"><span>K</span></div>';
    var live = product.storeProduct;
    var available = Boolean(live && live.is_in_stock !== false);
    var purchasable = Boolean(live && live.is_purchasable !== false);
    var variable = Boolean(live && live.type === "variable");
    var actionMarkup = "";

    if (live && !available) {
      actionMarkup = '<span class="kcx-unavailable">Agotado</span>';
    } else if (live && variable) {
      actionMarkup = '<a class="kcx-product-action" href="' + escapeHtml(live.permalink || config.shopUrl || "#") + '">Elegir presentación <span aria-hidden="true">↗</span></a>';
    } else if (live && purchasable) {
      actionMarkup = '<button class="kcx-product-action" type="button" data-action="add" data-product-id="' + Number(live.id) + '">Añadir a la bolsa <span aria-hidden="true">+</span></button>';
    } else {
      actionMarkup = '<span class="kcx-unavailable">Consultar en barra · pedido web por validar</span>';
    }

    var status = live
      ? (live.is_in_stock === false ? "AGOTADO" : (live.is_purchasable === false ? "CONSULTAR EN BARRA" : "DISPONIBLE"))
      : (product.menuStatus === "conflict" ? "PRECIO POR VALIDAR" :
         product.menuStatus === "pending" ? "DATO POR CONFIRMAR" : "CARTA TRANSCRITA");
    var conceptTag = usesConceptImage(product)
      ? '<span class="kcx-concept-chip">CONCEPTO 3D</span>'
      : "";

    return '<article class="kcx-product-card" style="--card-index:' + index + '" data-kcx-product-id="' + escapeHtml(productId) + '" data-kcx-product-slug="' + escapeHtml(productId) + '">' +
      '<button class="kcx-product-image" type="button" data-action="view-product" data-product-id="' + escapeHtml(productId) + '" aria-label="Ver ' + name + '">' +
        imageMarkup + '<span class="kcx-product-category">' + escapeHtml(product.menuCategory || categoryName(categoryFor(product))) + '</span>' + conceptTag +
      '</button>' +
      '<div class="kcx-product-info"><div class="kcx-product-title-row"><h3>' + name + '</h3><strong>' + escapeHtml(productPrice(product)) + '</strong></div>' +
      (description ? '<p>' + description + '</p>' : '<p>Conoce este producto de la selección Koffein.</p>') +
      '<div class="kcx-product-bottom"><span class="kcx-product-status">' + status + '</span><div class="kcx-product-card-actions">' +
        favoriteButtonMarkup(productId) +
        '<button class="kcx-product-more" type="button" data-action="view-product" data-product-id="' + escapeHtml(productId) + '" aria-label="Más información de ' + name + '">Detalles ↗</button>' +
      '</div></div>' +
      '<small class="kcx-price-caption">' + escapeHtml(productPriceCaption(product)) + '</small>' +
      '</div></article>';
  }

  function renderProducts() {
    var grid = root.querySelector("[data-kcx-product-grid]");
    var status = root.querySelector("[data-kcx-catalog-status]");
    if (!grid || !status) return;

    if (state.loading) {
      status.textContent = "Preparando la carta Koffein…";
      grid.innerHTML = '<div class="kcx-empty"><span class="kcx-loader" aria-hidden="true"></span><p>Cargando los 62 productos y sus recursos 3D.</p></div>';
      return;
    }

    if (state.error) {
      status.textContent = "No pudimos cargar la carta estructurada.";
      grid.innerHTML = '<div class="kcx-empty"><p>' + escapeHtml(state.error) + '</p><button class="kcx-button kcx-button-outline" type="button" data-action="retry">Intentar de nuevo</button></div>';
      return;
    }

    var products = getProductsForSegment();
    status.textContent = state.segment === "favorites"
      ? products.length + " favoritos guardados en este dispositivo"
      : config.staticMenuOnly
        ? state.products.length + " productos de la carta · menú informativo"
        : state.products.length + " productos del menú · " + state.storeProductCount + " vinculados a WooCommerce";
    if (!products.length) {
      var emptyMessage = state.segment === "favorites"
        ? "Aún no guardas favoritos en este dispositivo. Usa «Guardar» en cualquier producto para crear tu lista."
        : "No encontramos productos en esta sección.";
      grid.innerHTML = '<div class="kcx-empty"><span class="kcx-empty-mark">K</span><p>' + escapeHtml(emptyMessage) + '</p></div>';
      return;
    }

    grid.innerHTML = products.map(cardMarkup).join("");
    var firstImage = imageFor(products[0]);
    var heroPhoto = root.querySelector("[data-kcx-hero-photo]");
    if (heroPhoto && firstImage && !config.heroPhotoUrl) {
      heroPhoto.style.backgroundImage = 'linear-gradient(180deg,rgba(17,14,11,.02),rgba(17,14,11,.38)),url("' + String(firstImage).replace(/"/g, "%22") + '")';
      heroPhoto.classList.add("has-product-image");
      heroPhoto.setAttribute("aria-label", "Imagen conceptual de " + String(products[0].name || "un producto Koffein"));
    }
  }

  function loadPairingRules() {
    if (!pairingRulesPromise) {
      if (!config.pairingRulesUrl) {
        pairingRulesPromise = Promise.resolve({ policy: {}, approved_pairings: [] });
      } else {
        pairingRulesPromise = fetch(config.pairingRulesUrl, {
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Accept": "application/json" }
        }).then(function (response) {
          if (!response.ok) throw new Error("No se pudo leer el registro de maridajes.");
          return response.json();
        }).catch(function (error) {
          console.warn("[Koffein pairing] Registro no disponible.", error);
          return { policy: {}, approved_pairings: [] };
        });
      }
    }
    return pairingRulesPromise;
  }

  function pairingCardMarkup(pairing) {
    var product = pairing.product;
    var live = product.storeProduct;
    var image = live && Array.isArray(live.images) && live.images.length && live.images[0].src
      ? '<img class="kcx-pairing-image" src="' + escapeHtml(live.images[0].src) + '" alt="' + escapeHtml(product.name || "Producto") + '" loading="lazy" decoding="async" />'
      : '<span class="kcx-pairing-image kcx-serviceware-fallback" aria-hidden="true">K</span>';
    return '<article class="kcx-pairing-item">' +
      image +
      '<div class="kcx-pairing-copy"><strong>' + escapeHtml(product.name || "Producto Koffein") + '</strong>' +
      '<p>' + escapeHtml(pairing.reason) + '</p>' +
      '<small class="kcx-price-caption">' + escapeHtml(productPrice(product)) + ' · PRECIO VIGENTE WOOCOMMERCE</small></div>' +
      '<button type="button" data-action="add" data-product-id="' + Number(live.id) +
      '" data-pairing-rule-id="' + escapeHtml(pairing.ruleId) +
      '" data-pairing-product-slug="' + escapeHtml(product.menuId || product.id || "") +
      '" data-pairing-primary-slug="' + escapeHtml(pairing.primaryProductId || "") +
      '">Añadir +</button>' +
      '</article>';
  }

  function mountApprovedPairings(primaryProduct, primarySlug) {
    if (config.staticMenuOnly) return;
    var engine = window.KCXPairingEngine;
    if (!engine || typeof engine.findPairings !== "function") return;
    loadPairingRules().then(function (rules) {
      if (activePairingProductSlug !== primarySlug) return;
      var matches = engine.findPairings(primaryProduct, state.products, rules, 2);
      if (!matches.length) return;

      var copy = root.querySelector("[data-kcx-product-detail] .kcx-detail-copy");
      if (!copy || copy.querySelector(".kcx-approved-pairings")) return;
      var section = document.createElement("section");
      section.className = "kcx-approved-pairings";
      section.setAttribute("aria-label", "Maridajes aprobados por Koffein");
      section.innerHTML =
        '<div class="kcx-approved-pairings-heading"><strong>Completa la experiencia.</strong><span>SELECCIÓN APROBADA</span></div>' +
        '<div class="kcx-pairing-list">' + matches.map(pairingCardMarkup).join("") + '</div>';
      var actions = copy.querySelector(".kcx-detail-actions");
      if (actions) copy.insertBefore(section, actions);
      else copy.appendChild(section);

      event("pairings_rendered", {
        primaryProductSlug: primarySlug,
        pairingCount: matches.length
      });
    });
  }

  function openProductDialog(productId) {
    var product = menuProductById(productId);
    var dialog = root.querySelector("[data-kcx-product-dialog]");
    var target = root.querySelector("[data-kcx-product-detail]");
    if (!product || !dialog || !target) return;
    activePairingProductSlug = String(product.menuId || product.id || "");

    var image = imageFor(product);
    var description = plainText(product.editorialDescription || product.description || "");
    var live = product.storeProduct;
    var available = Boolean(live && live.is_in_stock !== false);
    var purchasable = Boolean(live && live.is_purchasable !== false);
    var variable = Boolean(live && live.type === "variable");
    var action = "";

    if (live && !available) {
      action = '<span class="kcx-unavailable">Actualmente agotado</span>';
    } else if (live && variable) {
      action = '<a class="kcx-button kcx-button-primary" href="' + escapeHtml(live.permalink || config.shopUrl || "#") + '">Elegir presentación ↗</a>';
    } else if (live && purchasable) {
      action = '<button class="kcx-button kcx-button-primary" type="button" data-action="add" data-product-id="' + Number(live.id) + '">Añadir a la bolsa <span aria-hidden="true">+</span></button>';
    } else {
      action = '<span class="kcx-unavailable">Consulta en barra · este producto aún no está habilitado para compra web</span>';
    }

    var ingredientMarkup = Array.isArray(product.ingredients) && product.ingredients.length
      ? '<section class="kcx-detail-facts"><strong>Ingredientes transcritos</strong><p>' + product.ingredients.map(escapeHtml).join(" · ") + '</p></section>'
      : "";
    var noteMarkup = product.note
      ? '<p class="kcx-detail-note">' + escapeHtml(product.note) + '</p>'
      : "";
    var conflictMarkup = Array.isArray(product.pricesMentioned) && product.pricesMentioned.length
      ? '<p class="kcx-detail-note">Precios encontrados en las cartas fuente: ' + product.pricesMentioned.map(function (price) { return "$" + Number(price).toFixed(0); }).join(" / ") + '. No se eligió uno de forma arbitraria.</p>'
      : "";
    var conceptNotice = usesConceptImage(product)
      ? '<p class="kcx-concept-disclaimer">La imagen es una visualización conceptual 3D, no una fotografía del producto real. No confirma receta, cristalería, porción o emplatado de Koffein.</p>'
      : "";
    var sourceCaption = config.staticMenuOnly
      ? "Menú digital informativo · precio, ingredientes y disponibilidad deben confirmarse con Koffein."
      : (live
        ? "Precio y disponibilidad vigentes consultados en WooCommerce."
        : "Carta transcrita · precio, ingredientes y disponibilidad deben confirmarse con Koffein.");

    target.innerHTML =
      '<div class="kcx-product-detail">' +
        '<button class="kcx-icon-button kcx-detail-close" type="button" data-action="close-product" aria-label="Cerrar detalle">×</button>' +
        '<div class="kcx-detail-image">' + (image ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(imageAltFor(product)) + '" />' : '<span>K</span>') + '</div>' +
        '<div class="kcx-detail-copy"><div class="kcx-section-kicker">' + escapeHtml(product.menuCategory || categoryName(categoryFor(product))) + '</div>' +
          '<h2 id="kcx-product-title">' + escapeHtml(product.name || "Producto Koffein") + '</h2>' +
          '<strong class="kcx-detail-price">' + escapeHtml(productPrice(product)) + '</strong>' +
          '<small class="kcx-price-caption">' + escapeHtml(productPriceCaption(product)) + '</small>' +
          (description ? '<p class="kcx-detail-summary">' + escapeHtml(description) + '</p>' : '') +
          ingredientMarkup + noteMarkup + conflictMarkup + conceptNotice +
          '<p class="kcx-detail-source">' + escapeHtml(sourceCaption) + '</p>' +
          '<div class="kcx-detail-actions">' + favoriteButtonMarkup(String(product.menuId || product.id || "")) + action + (live ? '<a class="kcx-text-link" href="' + escapeHtml(live.permalink || config.shopUrl || "#") + '">Ver ficha en tienda ↗</a>' : '') + '</div>' +
        '</div>' +
      '</div>';

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "open");
    }
    event("product_opened", {
      productId: product.wooProductId == null ? null : Number(product.wooProductId),
      productSlug: String(product.menuId || product.id || ""),
      productName: String(product.name || ""),
      productSegment: String(product.menuSegmentId || "")
    });
    mountApprovedPairings(product, activePairingProductSlug);
  }

  function closeProductDialog() {
    var dialog = root.querySelector("[data-kcx-product-dialog]");
    if (!dialog) return;
    activePairingProductSlug = "";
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
    state.storeError = "";
    renderProducts();

    state.storeError = "";
    try {
      var menuPromise = fetch(config.menuManifestUrl || "", {
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Accept": "application/json" }
      }).then(function (response) {
        if (!response.ok) throw new Error("No se pudo leer el catálogo fuente V15.");
        return response.json();
      });

      var storePromise = config.staticMenuOnly
        ? Promise.resolve([])
        : apiRequest("products?per_page=100&orderby=menu_order&order=asc")
          .then(function (products) { return Array.isArray(products) ? products : []; })
          .catch(function (error) {
            state.storeConnected = false;
            state.storeError = error && error.message ? error.message : "WooCommerce no respondió.";
            return [];
          });

      var results = await Promise.all([menuPromise, storePromise]);
      var menu = results[0];
      var storeProducts = results[1];
      if (!menu || !Array.isArray(menu.products) || menu.products.length !== 62) {
        throw new Error("El catálogo V15 debe contener los 62 productos originales.");
      }

      var bySlug = Object.create(null);
      storeProducts.forEach(function (product) {
        if (product && product.slug) bySlug[String(product.slug).toLowerCase()] = product;
      });

      state.menu = menu;
      state.storeProductCount = 0;
      state.storeConnected = !config.staticMenuOnly && !state.storeError;
      state.products = menu.products.map(function (item) {
        var storeProduct = bySlug[String(item.woocommerceSlug || "").toLowerCase()] ||
          bySlug[String(item.id || "").toLowerCase()] || null;
        if (storeProduct) state.storeProductCount += 1;

        return {
          id: String(item.id),
          menuId: String(item.id),
          slug: String(item.id),
          name: item.name,
          menuSegment: item.segment,
          menuSegmentId: item.menuSegmentId,
          menuCategory: item.category,
          menuStatus: item.status,
          menuPrice: item.price,
          priceRange: item.priceRange,
          pricesMentioned: Array.isArray(item.pricesMentioned) ? item.pricesMentioned : [],
          description: item.description || "",
          short_description: item.description || "",
          ingredients: Array.isArray(item.ingredients) ? item.ingredients : [],
          note: item.note || "",
          source: item.source || "",
          storeProduct: storeProduct,
          wooProductId: storeProduct ? Number(storeProduct.id) : null,
          type: storeProduct ? storeProduct.type : "menu",
          permalink: storeProduct ? storeProduct.permalink : "",
          is_in_stock: storeProduct ? storeProduct.is_in_stock !== false : false,
          is_purchasable: storeProduct ? storeProduct.is_purchasable !== false : false,
          images: storeProduct && Array.isArray(storeProduct.images) ? storeProduct.images : [],
          conceptPoster: config.menuConceptAssetBaseUrl
            ? String(config.menuConceptAssetBaseUrl).replace(/\/+$/, "") + "/posters/" + encodeURIComponent(item.id) + ".jpg"
            : "",
          orderable: Boolean(storeProduct && storeProduct.is_purchasable !== false && storeProduct.is_in_stock !== false),
          sourceUrl: item.url || "",
          photoUrl: item.photoUrl || "",
          photoAlt: item.photoAlt || "",
          editorialDescription: item.editorialDescription || ""
        };
      });

      state.loading = false;
      state.error = "";
      renderSubcategories();
      renderProducts();
      event("catalog_loaded", {
        productCount: state.products.length,
        storeProductCount: state.storeProductCount,
        source: config.staticMenuOnly ? "koffein-menu-v15-static" : "koffein-menu-v15+woocommerce"
      });

      if (config.staticMenuOnly) {
        state.cart = null;
        state.cartLoaded = false;
      } else {
        // The full transcribed menu stays usable when Store API cart/session is unavailable.
        try {
          state.cart = await apiRequest("cart");
          state.cartLoaded = true;
        } catch (cartError) {
          state.cart = null;
          state.cartLoaded = false;
          showToast("La carta está disponible; el carrito de WooCommerce no respondió.", "error");
        }
      }
      renderCart();
    } catch (error) {
      state.loading = false;
      state.error = error && error.message ? error.message : "Comprueba la conexión con la carta V15.";
      renderProducts();
      renderCart();
    }
  }

  async function addToCart(productId, button) {
    var product = menuProductById(productId);
    var wooProductId = product && product.wooProductId != null ? Number(product.wooProductId) : null;
    var live = product && product.storeProduct;
    if (!product || !live || !Number.isFinite(wooProductId) ||
        live.is_purchasable === false || live.is_in_stock === false || live.type === "variable") {
      showToast("Este producto todavía no está habilitado para compra directa en WooCommerce.", "error");
      return;
    }

    if (state.busyProduct) return;
    state.busyProduct = wooProductId;
    if (button) {
      button.disabled = true;
      button.textContent = "Añadiendo…";
    }

    try {
      var cart = await apiRequest("cart/add-item", {
        method: "POST",
        body: JSON.stringify({ id: wooProductId, quantity: 1 })
      });
      state.cart = cart;
      state.cartLoaded = true;
      renderCart();
      showToast("Añadido a tu bolsa.", "success");
      event("add_to_cart", { productId: wooProductId, productSlug: product.menuId });
      if (button && button.hasAttribute("data-pairing-rule-id")) {
        event("pairing_add_to_cart_confirmed", {
          ruleId: String(button.getAttribute("data-pairing-rule-id") || ""),
          productSlug: String(button.getAttribute("data-pairing-product-slug") || ""),
          primaryProductSlug: String(button.getAttribute("data-pairing-primary-slug") || "")
        });
      }
    } catch (error) {
      showToast(error && error.message ? error.message : "No se pudo añadir el producto.", "error");
      event("add_to_cart_error", { productId: wooProductId, productSlug: product.menuId });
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
    if (kind === "family") state.family = value;
    if (kind === "temperature") state.temperature = value;
    root.querySelectorAll('[data-choice="' + kind + '"]').forEach(function (control) {
      control.setAttribute("aria-pressed", control === button ? "true" : "false");
    });
    state.finderResults = null;
    var results = root.querySelector("[data-kcx-finder-results]");
    if (results) results.innerHTML = "";
  }

  function recommendationCardMarkup(recommendation) {
    var product = recommendation.product;
    var live = product && product.storeProduct;
    var image = imageFor(product);
    var name = escapeHtml(product.name || "Producto Koffein");
    var productId = String(product.menuId || product.id || "");
    var commerce = recommendation.commerce || {};
    var imageMarkup = image
      ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(product.name || "Producto Koffein") + '" loading="lazy" decoding="async" />'
      : '<span aria-hidden="true">K</span>';
    var orderAction = "";

    if (commerce.canAddToCart && live) {
      orderAction = '<button class="kcx-button kcx-button-primary" type="button" data-action="add" data-product-id="' +
        Number(live.id) + '" data-recommendation-rank="' + recommendation.rank +
        '" data-recommendation-product="' + escapeHtml(productId) + '">Añadir a la bolsa +</button>';
    } else if (commerce.canChooseVariation && live) {
      orderAction = '<a class="kcx-button kcx-button-primary" href="' +
        escapeHtml(live.permalink || config.shopUrl || "#") + '" data-recommendation-rank="' +
        recommendation.rank + '" data-recommendation-product="' + escapeHtml(productId) +
        '">Elegir presentación ↗</a>';
    } else if (live && live.is_in_stock === false) {
      orderAction = '<span class="kcx-match-unavailable">Agotado en tienda</span>';
    } else {
      orderAction = '<span class="kcx-match-unavailable">Consultar en barra · compra web no habilitada</span>';
    }

    var reasons = Array.isArray(recommendation.reasons) ? recommendation.reasons : [];
    var reason = reasons.map(function (item) { return item.text; }).join(" ");
    return '<article class="kcx-match-card' + (recommendation.rank === 1 ? ' is-primary' : '') + '">' +
      '<div class="kcx-match-image">' + imageMarkup + '</div>' +
      '<div class="kcx-match-copy">' +
        '<span class="kcx-match-rank">' + (recommendation.rank === 1 ? '01 · PRIMERA RECOMENDACIÓN' : '0' + recommendation.rank + ' · ALTERNATIVA') + '</span>' +
        '<h3>' + name + '</h3>' +
        '<strong class="kcx-match-price">' + escapeHtml(productPrice(product)) + '</strong>' +
        '<p class="kcx-match-reason">' + escapeHtml(reason) + '</p>' +
        '<small class="kcx-price-caption">' + escapeHtml(productPriceCaption(product)) + '</small>' +
        '<div class="kcx-match-actions">' + orderAction +
          '<button class="kcx-match-detail" type="button" data-action="view-product" data-product-id="' +
            escapeHtml(productId) + '" data-recommendation-rank="' + recommendation.rank +
            '" data-recommendation-product="' + escapeHtml(productId) + '">Detalles ↗</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function runFinder() {
    var target = root.querySelector("[data-kcx-finder-results]");
    if (!target) return;
    var engine = window.KCXRecommendationEngine;
    if (!engine || typeof engine.recommend !== "function") {
      target.innerHTML = '<div class="kcx-match-empty" role="status">El motor de recomendaciones no está disponible. Puedes explorar el catálogo completo.</div>';
      return;
    }

    var recommendations = engine.recommend(state.products, {
      family: state.family,
      temperature: state.temperature
    }, 3);
    state.finderResults = recommendations;

    if (!recommendations.length) {
      target.innerHTML = '<div class="kcx-match-empty"><strong>No encontramos una coincidencia con ambas selecciones.</strong><p>Prueba con «Cualquiera» en temperatura o explora otra categoría. No sustituimos tus preferencias con recomendaciones ajenas.</p></div>';
      event("finder_completed", {
        family: state.family,
        temperature: state.temperature,
        matchCount: 0
      });
      return;
    }

    target.innerHTML =
      '<div class="kcx-match-result-heading"><strong>Tu selección para explorar.</strong><p>Una recomendación principal y dos alternativas, cuando existen coincidencias en la carta.</p></div>' +
      '<p class="kcx-match-data-note">La coincidencia se basa en la categoría explícita del menú. Intensidad, dulzor y notas sensoriales no se infieren porque no están validados en los datos disponibles.</p>' +
      '<div class="kcx-match-grid">' + recommendations.map(recommendationCardMarkup).join("") + '</div>';

    event("finder_completed", {
      family: state.family,
      temperature: state.temperature,
      matchCount: recommendations.length
    });
    event("recommendations_rendered", {
      family: state.family,
      temperature: state.temperature,
      recommendationCount: recommendations.length
    });
  }

  function handleClick(eventObject) {
    var target = eventObject.target.closest("button, a");
    if (!target || !root.contains(target)) return;

    if (target.hasAttribute("data-segment")) {
      state.segment = target.getAttribute("data-segment");
      state.subcategory = "all";
      renderSubcategories();
      root.querySelectorAll("[data-segment]").forEach(function (button) {
        button.setAttribute("aria-selected", button === target ? "true" : "false");
      });
      renderProducts();
      event("segment_changed", { segment: state.segment });
      return;
    }

    if (target.hasAttribute("data-subcategory")) {
      state.subcategory = target.getAttribute("data-subcategory");
      renderSubcategories();
      renderProducts();
      event("subcategory_changed", { category: state.subcategory });
      return;
    }

    if (target.hasAttribute("data-choice")) {
      setChoice(target.getAttribute("data-choice"), target.getAttribute("data-value"), target);
      return;
    }

    if (target.hasAttribute("data-pairing-rule-id")) {
      event("pairing_selected", {
        ruleId: String(target.getAttribute("data-pairing-rule-id") || ""),
        productSlug: String(target.getAttribute("data-pairing-product-slug") || ""),
        primaryProductSlug: activePairingProductSlug
      });
    }

    if (target.hasAttribute("data-recommendation-rank")) {
      event("recommendation_selected", {
        productSlug: String(target.getAttribute("data-recommendation-product") || ""),
        rank: Number(target.getAttribute("data-recommendation-rank")),
        family: state.family,
        temperature: state.temperature
      });
    }

    var action = target.getAttribute("data-action");
    if (!action) return;

    if (action === "favorite-toggle") {
      if (!favoritesStore) {
        showToast("Favoritos no están disponibles en este navegador.", "error");
        return;
      }
      var favoriteId = String(target.getAttribute("data-product-id") || "");
      var favoriteResult = favoritesStore.toggle(favoriteId);
      if (!favoriteResult.valid) return;
      if (favoriteResult.limitReached) {
        showToast("Llegaste al límite de 100 favoritos guardados en este dispositivo.", "error");
        return;
      }
      event("favorite_changed", {
        productSlug: favoriteId,
        saved: favoriteResult.saved,
        persistent: favoriteResult.persistent
      });
      if (!favoriteResult.persistent) {
        showToast(favoriteResult.saved
          ? "Guardado durante esta sesión; el almacenamiento local no está disponible."
          : "Favorito eliminado de esta sesión.", "success");
      } else {
        showToast(favoriteResult.saved
          ? "Guardado en favoritos de este dispositivo."
          : "Eliminado de tus favoritos.", "success");
      }
      if (state.segment === "favorites") renderProducts();
      refreshFavoriteButtons();
      return;
    }

    if (action === "open-cart") {
      openCart();
    } else if (action === "view-product") {
      openProductDialog(String(target.getAttribute("data-product-id") || ""));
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

    var heroPhotoImage = root.querySelector("[data-kcx-hero-image]");
    if (heroPhotoImage) {
      heroPhotoImage.addEventListener("error", function () {
        heroPhotoImage.hidden = true;
        var heroPhoto = root.querySelector("[data-kcx-hero-photo]");
        if (heroPhoto) heroPhoto.classList.add("is-photo-failed");
      });
    }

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
      productDialog.addEventListener("close", function () {
        activePairingProductSlug = "";
      });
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
