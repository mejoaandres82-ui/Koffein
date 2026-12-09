(function () {
  "use strict";

  var config = window.KOFFEIN_EXPERIENCE || {};
  var PAGE_SIZE = 8;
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
    busyProduct: null,
    visibleProductCount: PAGE_SIZE
  };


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
          '<div class="kcx-section-kicker">01 / DISCOVER YOUR TASTE</div>' +
          '<div class="kcx-finder-copy"><h2 id="kcx-finder-title">¿Qué tipo de café disfrutas realmente?</h2><p>Empieza por lo que te apetece hoy. Explora familias y temperaturas; las sugerencias se limitan a lo que la carta permite identificar.</p></div>' +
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
      ? '<section class="kcx-roastery kcx-house-story" id="kcx-roastery" aria-labelledby="kcx-roastery-title">' +
          '<div class="kcx-roastery-copy"><div class="kcx-section-kicker">KOFFEIN / CASA TOSTADORA</div><h2 id="kcx-roastery-title">El sabor empieza mucho antes del <em>primer sorbo.</em></h2><p>Origen, tueste y preparación. Hay un oficio detrás de cada taza y una historia que merece conocerse.</p><p>Koffein ha compartido que utiliza paneles solares para alimentar su tostador eléctrico: una parte de su historia que conecta café, tecnología y energía.</p><a class="kcx-text-link" href="' + escapeHtml(config.contactUrl || "#") + '">Conoce la casa <span aria-hidden="true">↗</span></a></div>' +
          '<div class="kcx-roastery-art kcx-house-story-image"><img src="' + escapeHtml(config.storyPhotoUrl || config.heroPhotoUrl || "") + '" alt="Granos de café sobre una superficie oscura, fotografía editorial temporal" loading="lazy" decoding="async" /><span>FOTOGRAFÍA: MARCIA SALIDO / PEXELS</span></div>' +
        '</section>'
      : "";

    var visit = '<section class="kcx-visit" id="kcx-visit" aria-labelledby="kcx-visit-title">' +
          '<div class="kcx-visit-copy"><div class="kcx-section-kicker">04 / La casa</div><h2 id="kcx-visit-title">La experiencia continúa <em>en la barra.</em></h2><p>Hay aromas que no caben en una pantalla. Ven al Centro Histórico, pregunta por los métodos disponibles y descubre qué hay detrás de cada taza.</p><div class="kcx-visit-actions"><a class="kcx-button kcx-button-primary" href="' + escapeHtml(config.mapsUrl || "#") + '" target="_blank" rel="noopener">Abrir ubicación ↗</a><a class="kcx-visit-text-link" href="' + escapeHtml(config.contactUrl || "#") + '">Contacto y visita</a></div></div>' +
          '<div class="kcx-visit-card"><span class="kcx-visit-label">KOFFEIN / CASA TOSTADORA</span><strong>Querétaro, México.</strong><span>Calle Vicente Guerrero Nte. 10</span><span>Centro Histórico</span><a href="' + escapeHtml(config.mapsUrl || "#") + '" target="_blank" rel="noopener">Cómo llegar <span aria-hidden="true">↗</span></a></div>' +
        '</section>';

    var craft = '<section class="kcx-craft kcx-hero-story-panel" id="kcx-oficio" aria-labelledby="kcx-craft-title">' +
          '<div class="kcx-craft-topline"><span>01 / KOFFEIN · CASA TOSTADORA</span><span>ORIGEN · TUESTE · PREPARACIÓN</span></div>' +
          '<div class="kcx-craft-copy"><div class="kcx-section-kicker">El arte de hacer café</div><h2 id="kcx-craft-title">Tu café de siempre puede ser el principio de algo que todavía no has descubierto.</h2><p>Explora sabores, conoce procesos y encuentra una taza que conecte con lo que hoy te apetece.</p><a class="kcx-text-link" href="#kcx-finder">Descubre tu gusto <span aria-hidden="true">↗</span></a></div>' +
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


    var pillars = '<section class="kcx-reference-pillars" aria-label="Explora Koffein">' +
      '<a class="kcx-reference-pillar" href="#kcx-finder"><span class="kcx-reference-icon" aria-hidden="true">◉</span><small>01 / DISCOVER</small><strong>Find your taste</strong><p>Reconoce lo que te gusta y explora nuevas posibilidades.</p><b>EXPLORAR ↗</b></a>' +
      '<a class="kcx-reference-pillar" href="#kcx-journal"><span class="kcx-reference-icon" aria-hidden="true">✧</span><small>02 / JOURNAL</small><strong>Read the story</strong><p>Ideas, procesos y cultura que viven detrás de cada taza.</p><b>LEER HISTORIAS ↗</b></a>' +
      '<a class="kcx-reference-pillar" href="#kcx-catalogue"><span class="kcx-reference-icon" aria-hidden="true">◌</span><small>03 / COLLECTION</small><strong>Explore the menu</strong><p>Descubre bebidas, alimentos y cafés disponibles en Koffein.</p><b>VER LA CARTA ↗</b></a>' +
      '<a class="kcx-reference-pillar" href="#kcx-experiences"><span class="kcx-reference-icon" aria-hidden="true">♧</span><small>04 / EXPERIENCES</small><strong>Beyond the cup</strong><p>Conceptos para llevar el descubrimiento de la pantalla a la barra.</p><b>CONOCER IDEAS ↗</b></a>' +
    '</section>';
    var journal = '<section class="kcx-journal" id="kcx-journal" aria-labelledby="kcx-journal-title">' +
      '<div class="kcx-journal-topline"><span>02 / KOFFEIN JOURNAL</span><span>ORIGINS · TASTE · CULTURE</span></div>' +
      '<div class="kcx-journal-heading"><div><span class="kcx-section-kicker">Historias para mirar más de cerca</span><h2 id="kcx-journal-title">Hay mucho más <em>detrás de una taza.</em></h2></div><p>Ideas, procesos y preguntas para descubrir el café sin tener que saberlo todo de antemano.</p></div>' +
      '<div class="kcx-journal-grid">' +
        '<article class="kcx-journal-card"><span>01 / THE TASTE</span><h3>¿Por qué dos cafés pueden saber tan diferente?</h3><p>Origen, variedad, proceso, tueste y preparación cambian lo que percibimos en cada taza.</p><details><summary>Leer historia <span>＋</span></summary><p>Un café no tiene un solo sabor inevitable. Lo que ocurre antes y durante la preparación influye en su aroma, acidez, cuerpo y dulzor percibido. Comparar dos tazas es una forma sencilla de empezar a reconocer esas diferencias.</p><a href="#kcx-catalogue">Explorar cafés disponibles ↗</a></details></article>' +
        '<article class="kcx-journal-card"><span>02 / ORIGINS</span><h3>Antes de llegar a tu taza, hay un origen.</h3><p>Una historia que empieza en el cultivo y continúa en cada decisión del proceso.</p><details><summary>Leer historia <span>＋</span></summary><p>La región, la variedad y el procesamiento forman parte del contexto de un café. Conocer esos datos ayuda a entender por qué dos granos pueden ofrecer experiencias distintas. Los orígenes concretos de cada lote se mostrarán cuando estén documentados por Koffein.</p><a href="#kcx-catalogue">Conocer la colección ↗</a></details></article>' +
        '<article class="kcx-journal-card"><span>03 / THE PROCESS</span><h3>El tueste no es el final del camino.</h3><p>Es una de las etapas que transforma el potencial del grano antes de prepararlo.</p><details><summary>Leer historia <span>＋</span></summary><p>Durante el tueste, el calor transforma los compuestos del grano y desarrolla aromas. Después, el método de preparación influye en cómo se expresan en la taza. Koffein ha compartido que utiliza un tostador eléctrico alimentado con paneles solares.</p><a href="#kcx-oficio">Conocer el oficio ↗</a></details></article>' +
      '</div>' +
      '<p class="kcx-journal-note">CONTENIDO EDITORIAL INTRODUCTORIO · Los perfiles y datos de lotes específicos se publican únicamente cuando están documentados.</p>' +
    '</section>';
    var experiences = '<section class="kcx-experiences" id="kcx-experiences" aria-labelledby="kcx-experiences-title">' +
      '<div class="kcx-journal-topline"><span>05 / KOFFEIN EXPERIENCES</span><span>IDEAS TO TAKE OFF-SCREEN</span></div>' +
      '<div class="kcx-journal-heading"><div><span class="kcx-section-kicker">El descubrimiento también sucede en persona</span><h2 id="kcx-experiences-title">Hay cosas que se entienden <em>mejor en la mesa.</em></h2></div><p>Conceptos de experiencias que Koffein podría desarrollar. No representan actividades, fechas ni reservaciones confirmadas.</p></div>' +
      '<div class="kcx-experience-grid">' +
        '<article><span>IDEA 01</span><h3>The Tasting Table</h3><p>Comparar dos o tres cafés para reconocer diferencias de aroma, cuerpo y sabor.</p></article>' +
        '<article><span>IDEA 02</span><h3>Origin of the Month</h3><p>Una edición dedicada a conocer el origen y el proceso de un café disponible.</p></article>' +
        '<article><span>IDEA 03</span><h3>Learn Your Coffee</h3><p>Una sesión introductoria para entender métodos y aprender a describir lo que disfrutas.</p></article>' +
        '<article><span>IDEA 04</span><h3>Behind the Roast</h3><p>Un acercamiento al tostado y a las decisiones que ocurren antes de preparar una taza.</p></article>' +
      '</div>' +
      '<div class="kcx-experience-disclaimer">PROPUESTAS PARA DESARROLLO · CONSULTA CON KOFFEIN SI EXISTEN EXPERIENCIAS ACTIVAS.</div>' +
    '</section>';
    root.innerHTML =
      '<div class="kcx-app">' +
        '<header class="kcx-header">' +
          '<a class="kcx-brand" href="#kcx-home" aria-label="Koffein, inicio">' +
            '<img data-kcx-logo src="' + escapeHtml(config.logoUrl || "") + '" alt="Koffein" />' +
            '<span class="kcx-wordmark">KOFFEIN<span>CASA TOSTADORA</span></span>' +
          '</a>' +
          '<nav class="kcx-header-nav" aria-label="Navegación principal">' +
            '<a href="#kcx-catalogue">MENU</a><a href="#kcx-journal">JOURNAL</a><a href="#kcx-finder">TASTE</a><a href="#kcx-visit">VISIT</a>' +
          '</nav>' +
          '<div class="kcx-header-actions">' +
            (config.staticMenuOnly
              ? '<a class="kcx-shop-link" href="' + escapeHtml(config.contactUrl || "#") + '">Visita la barra ↗</a>'
              : '<a class="kcx-shop-link" href="' + escapeHtml(config.shopUrl || "#") + '">Tienda ↗</a><button class="kcx-cart-trigger" type="button" data-action="open-cart" aria-label="Abrir carrito">Bolsa <span data-kcx-cart-count>0</span></button>') +
          '</div>' +
        '</header>' +

        '<main>' +
          '<section class="kcx-hero kcx-hero-reference" id="kcx-home">' +
            '<div class="kcx-hero-copy">' +
              '<div class="kcx-eyebrow"><picture class="kcx-steam-mark"><source media="(prefers-reduced-motion: reduce)" srcset="/assets/kcx-coffee-steam-still.svg"><img src="/assets/kcx-coffee-steam-motion.svg" alt="" aria-hidden="true" width="34" height="34" /></picture><span>CASA TOSTADORA · CENTRO HISTÓRICO</span></div>' +
              '<div class="kcx-hero-index"><span>CASA TOSTADORA</span><span>QUERÉTARO · MÉXICO</span></div>' +
              '<h1>Hay más en tu café de lo que <em>imaginas.</em></h1>' +
              '<p>Una taza puede ser el comienzo de algo nuevo. Explora sabores, conoce historias y encuentra lo que disfrutas.</p>' +
              '<div class="kcx-hero-actions">' +
                '<a class="kcx-button kcx-button-primary" href="#kcx-finder">Discover your taste ↗</a>' +
                '<a class="kcx-button kcx-button-quiet" href="#kcx-catalogue">Ver la carta</a>' +
              '</div>' +
              '<div class="kcx-hero-meta" role="group" aria-label="Origen y oficio Koffein"><span>CAFÉ DE ESPECIALIDAD</span><span>CASA TOSTADORA</span><span>QUERÉTARO</span></div>' +
            '</div>' +
            '<div class="kcx-hero-visual" data-kcx-hero-visual>' +
              '<div class="kcx-hero-glow"></div><div class="kcx-hero-ring ring-one"></div><div class="kcx-hero-ring ring-two"></div>' +
              '<div class="kcx-hero-photo" data-kcx-hero-photo>' +
                (config.heroPhotoUrl ? '<img class="kcx-hero-image" data-kcx-hero-image src="' + escapeHtml(config.heroStillLifeUrl || config.heroPhotoUrl) + '" alt="Fotografía editorial cenital de café y granos sobre fondo oscuro" fetchpriority="high" decoding="async" />' : '') +
                '<div class="kcx-coffee-symbol" aria-hidden="true">K</div>' +
              '</div>' +
              '<div class="kcx-hero-caption"><span>Rafael Minguet Delgado / Pexels</span><a href="#kcx-catalogue">Explorar la colección ↓</a></div>' +
            '</div>' +
          '</section>' +
          craft +
          pillars +
          roastery +
          finder +
          journal +

          '<section class="kcx-catalogue" id="kcx-catalogue" aria-labelledby="kcx-catalogue-title">' +
            '<div class="kcx-catalogue-topline"><span>04 / THE COLLECTION</span><span>COFFEE · TEA · FOOD · MORE</span></div>' +
            '<div class="kcx-section-heading"><div><div class="kcx-section-kicker">La selección Koffein</div><h2 id="kcx-catalogue-title">Encuentra tu próxima <em>taza favorita.</em></h2></div><p>Explora por categoría, descubre nuevas preparaciones y consulta los detalles de cada producto en su propia ficha.</p></div>' +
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
            '<div class="kcx-catalogue-footer"><p>Los precios transcritos y la disponibilidad deben confirmarse en barra. Las fotografías marcadas son referencias editoriales; no representan necesariamente la preparación exacta de Koffein. Azúcar, lactosa y alérgenos se confirman con el equipo.</p><a href="' + escapeHtml(config.contactUrl || "#") + '">Consultar en barra ↗</a></div>' +
          '</section>' +
          experiences +
          visit +


        '</main>' +

        '<footer class="kcx-footer" aria-label="Información de Koffein">' +
          '<div class="kcx-footer-main"><a class="kcx-footer-brand" href="#kcx-home">KOFFEIN<span>CASA TOSTADORA</span></a><p>Café de especialidad.<br />Una historia que comienza mucho antes de la taza.</p><a class="kcx-footer-back" href="#kcx-home">Volver arriba ↑</a></div>' +
          '<div class="kcx-footer-bottom"><span>QUERÉTARO · MÉXICO</span><span>CALLE VICENTE GUERRERO NTE. 10 · CENTRO HISTÓRICO</span><a href="' + escapeHtml(config.contactUrl || "#") + '">CONTACTO ↗</a><span>© KOFFEIN</span></div>' +
        '</footer>' +
        '<div class="kcx-toast" data-kcx-toast role="status" aria-live="polite"></div>' +
      '</div>' +

      '<div class="kcx-toast" data-kcx-toast role="status" aria-live="polite"></div>' +
      '</div>';  }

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
          product.editorialHook,
          product.editorialValue,
          product.note,
          ...(Array.isArray(product.ingredients) ? product.ingredients : [])
        ].join(" ").toLocaleLowerCase("es-MX");
        return searchText.indexOf(term) >= 0;
      });
    }
    return list;
  }

  function editorialFor(product) {
    var source = window.KCXMenuEditorial || {};
    var entry = source.products && source.products[String(product && (product.menuId || product.id) || "")];
    return Object.assign({
      hook: "¿Qué se te antoja hoy?",
      value: plainText(product && product.description || "Consulta los detalles de esta preparación en barra."),
      photo: "",
      nutrition: {
        sugarFree: "Por confirmar",
        noAddedSugar: "Por confirmar",
        lactoseFree: "Por confirmar",
        glutenFree: "Por confirmar",
        vegan: "Por confirmar",
        allergens: "Por confirmar con Koffein",
        crossContact: "Por confirmar con Koffein"
      }
    }, entry || {});
  }

  function imageFor(product) {
    if (product && product.photoUrl) return String(product.photoUrl);
    var live = product && product.storeProduct;
    var image = live && Array.isArray(live.images) && live.images.length ? live.images[0] : null;
    if (image && image.src) return image.src;
    var editorial = editorialFor(product);
    var photo = editorial.photo && window.KCXMenuEditorial && window.KCXMenuEditorial.photos
      ? window.KCXMenuEditorial.photos[editorial.photo]
      : null;
    return photo && photo.url ? photo.url : "";
  }

  function imageAltFor(product) {
    var name = String(product && product.name || "Producto Koffein");
    if (product && product.photoUrl) return String(product.photoAlt || ("Fotografía de " + name));
    var live = product && product.storeProduct;
    if (live && Array.isArray(live.images) && live.images.some(function (item) { return item && item.src; })) return "Fotografía del producto " + name;
    var editorial = editorialFor(product);
    var photo = editorial.photo && window.KCXMenuEditorial && window.KCXMenuEditorial.photos
      ? window.KCXMenuEditorial.photos[editorial.photo]
      : null;
    return photo ? photo.alt : "Fotografía del producto " + name;
  }

  function productDietaryMarkup(product) {
    var nutrition = editorialFor(product).nutrition || {};
    var fields = [
      ["Sin azúcar", nutrition.sugarFree], ["Sin azúcar añadida", nutrition.noAddedSugar],
      ["Sin lactosa", nutrition.lactoseFree], ["Sin gluten", nutrition.glutenFree],
      ["Vegano", nutrition.vegan], ["Alérgenos", nutrition.allergens], ["Contacto cruzado", nutrition.crossContact]
    ];
    return '<details class="kcx-product-specs" aria-label="Especificaciones alimentarias">' +
      '<summary>Ficha alimentaria <span>Por validar con Koffein</span></summary>' +
      '<div class="kcx-product-spec-grid">' + fields.map(function (field) {
        return '<span><b>' + escapeHtml(field[0]) + ':</b> ' + escapeHtml(field[1] || "Por confirmar") + '</span>';
      }).join("") + '</div></details>';
  }

  function productNoteMarkup(product) {
    var notes = [];
    if (product && product.note) notes.push(String(product.note));
    if (Array.isArray(product && product.pricesMentioned) && product.pricesMentioned.length) {
      notes.push("Las cartas fuente muestran " + product.pricesMentioned.map(function (value) { return "$" + Number(value).toFixed(0); }).join(" y ") + ". El precio vigente debe confirmarse.");
    }
    return notes.length ? '<p class="kcx-product-note">' + notes.map(escapeHtml).join(" ") + '</p>' : "";
  }

  function productActionMarkup(product) {
    var live = product && product.storeProduct;
    var available = Boolean(live && live.is_in_stock !== false);
    var purchasable = Boolean(live && live.is_purchasable !== false);
    if (live && !available) return '<span class="kcx-product-unavailable">Agotado</span>';
    if (live && live.type === "variable") return '<a class="kcx-product-action" href="' + escapeHtml(live.permalink || config.shopUrl || "#") + '">Elegir presentación ↗</a>';
    if (live && purchasable) return '<button class="kcx-product-action" type="button" data-action="add" data-product-id="' + Number(live.id) + '">Añadir a la bolsa +</button>';
    if (product && product.sourceUrl && product.menuSegmentId === "beans") return '<a class="kcx-product-action" href="' + escapeHtml(product.sourceUrl) + '" target="_blank" rel="noopener">Ver formatos en tienda ↗</a>';
    return '<a class="kcx-product-action" href="' + escapeHtml(config.contactUrl || "#") + '">Consultar en barra ↗</a>';
  }

  function cardMarkup(product, index) {
    var editorial = editorialFor(product);
    var name = escapeHtml(product.name || "Producto Koffein");
    var productId = String(product.menuId || product.id || "");
    var image = imageFor(product);
    var category = String(product.menuCategory || categoryName(categoryFor(product)));
    var hook = editorial.hook || "¿Qué se te antoja hoy?";
    var value = editorial.value || plainText(product.description || "Consulta los detalles de esta preparación en barra.");
    var details = Array.isArray(product.ingredients) && product.ingredients.length ? product.ingredients.join(" · ") : String(product.description || "Detalle de preparación no documentado en la carta.");
    var photoSource = editorial.photo && window.KCXMenuEditorial && window.KCXMenuEditorial.photos
      ? window.KCXMenuEditorial.photos[editorial.photo]
      : null;
    var photoMarkup = image
      ? '<div class="kcx-product-photo"><img src="' + escapeHtml(image) + '" alt="' + escapeHtml(imageAltFor(product)) + '" loading="lazy" decoding="async" fetchpriority="low" /><a class="kcx-photo-note" href="' + escapeHtml(photoSource && photoSource.source || "#") + '" target="_blank" rel="noopener">Imagen temporal · ' + escapeHtml(photoSource && photoSource.credit || "referencia") + '</a></div>'
      : '<div class="kcx-product-photo is-unavailable"><span>Fotografía del producto por incorporar</span></div>';
    var live = product.storeProduct;
    var status = live ? (live.is_in_stock === false ? "Agotado" : (live.is_purchasable === false ? "Consultar en barra" : "Disponible")) :
      (product.menuStatus === "conflict" ? "Precio por confirmar" : product.menuStatus === "pending" ? "Información por confirmar" : product.menuStatus === "range" ? "Variación por confirmar" : "Carta transcrita");
    var story = product.story ? '<p class="kcx-product-origin">' + escapeHtml(product.story) + '</p>' : "";
    var detailsLabel = product.ingredients && product.ingredients.length ? "En esta preparación" : "Sobre el producto";
    return '<article class="kcx-product-card" style="--card-index:' + index + '" data-kcx-product-id="' + escapeHtml(productId) + '" data-kcx-product-slug="' + escapeHtml(productId) + '">' +
      photoMarkup +
      '<div class="kcx-product-info">' +
        '<div class="kcx-product-meta"><span class="kcx-product-category">' + escapeHtml(category) + '</span><span class="kcx-product-status">' + escapeHtml(status) + '</span></div>' +
        '<div class="kcx-product-title-row"><h3>' + name + '</h3><strong>' + escapeHtml(productPrice(product)) + '</strong></div>' +
        '<p class="kcx-product-hook">' + escapeHtml(hook) + '</p><p class="kcx-product-value">' + escapeHtml(value) + '</p>' +
        story +
        '<details class="kcx-product-ingredients"><summary>' + detailsLabel + '</summary><p>' + escapeHtml(details) + '</p></details>' +
        productDietaryMarkup(product) + productNoteMarkup(product) +
        '<div class="kcx-product-bottom"><small class="kcx-price-caption">' + escapeHtml(productPriceCaption(product)) + '</small>' +
          '<div class="kcx-product-card-actions">' + productActionMarkup(product) + favoriteButtonMarkup(productId) + '</div>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderProducts() {
    var grid = root.querySelector("[data-kcx-product-grid]");
    var status = root.querySelector("[data-kcx-catalog-status]");
    if (!grid || !status) return;
    if (state.loading) {
      status.textContent = "Preparando la carta Koffein…";
      grid.innerHTML = '<div class="kcx-empty"><span class="kcx-loader" aria-hidden="true"></span><p>Preparando la carta…</p></div>';
      return;
    }
    if (state.error) {
      status.textContent = "No pudimos cargar la carta estructurada.";
      grid.innerHTML = '<div class="kcx-empty"><p>' + escapeHtml(state.error) + '</p><button class="kcx-button kcx-button-outline" type="button" data-action="retry">Intentar de nuevo</button></div>';
      return;
    }
    var products = getProductsForSegment();
    var total = products.length;
    var visibleCount = Math.min(total, state.visibleProductCount);
    var visibleProducts = products.slice(0, visibleCount);
    status.textContent = "Mostrando " + visibleCount + " de " + total + " productos · " +
      (state.segment === "all" ? "toda la carta" : (segmentLabels[state.segment] || "selección"));
    if (!total) {
      var emptyMessage = state.segment === "favorites"
        ? "Aún no guardas favoritos en este dispositivo. Usa «Guardar» en cualquier producto para crear tu lista."
        : "No encontramos productos en esta sección.";
      grid.innerHTML = '<div class="kcx-empty"><span class="kcx-empty-mark">K</span><p>' + escapeHtml(emptyMessage) + '</p></div>';
      return;
    }
    grid.innerHTML = visibleProducts.map(cardMarkup).join("") +
      (visibleCount < total
        ? '<div class="kcx-load-more"><span>' + visibleCount + ' / ' + total + '</span><button type="button" data-action="load-more">Ver los siguientes ' +
          Math.min(PAGE_SIZE, total - visibleCount) + ' <span aria-hidden="true">↗</span></button></div>'
        : "");
    var firstImage = imageFor(visibleProducts[0]);
    var heroPhoto = root.querySelector("[data-kcx-hero-photo]");
    if (heroPhoto && firstImage && !config.heroPhotoUrl) {
      heroPhoto.style.backgroundImage = 'linear-gradient(180deg,rgba(17,14,11,.02),rgba(17,14,11,.38)),url("' + String(firstImage).replace(/"/g, "%22") + '")';
      heroPhoto.classList.add("has-product-image");
      heroPhoto.setAttribute("aria-label", "Imagen conceptual de " + String(visibleProducts[0].name || "un producto Koffein"));
    }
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
          story: item.story || "",
          editorialHook: (window.KCXMenuEditorial && window.KCXMenuEditorial.products && window.KCXMenuEditorial.products[String(item.id)] || {}).hook || "",
          editorialValue: (window.KCXMenuEditorial && window.KCXMenuEditorial.products && window.KCXMenuEditorial.products[String(item.id)] || {}).value || "",
          editorialPhotoKey: (window.KCXMenuEditorial && window.KCXMenuEditorial.products && window.KCXMenuEditorial.products[String(item.id)] || {}).photo || "",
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
      state.visibleProductCount = PAGE_SIZE;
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
      state.visibleProductCount = PAGE_SIZE;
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

    if (action === "load-more") {
      state.visibleProductCount += PAGE_SIZE;
      renderProducts();
      event("catalog_more_loaded", { visible: Math.min(state.visibleProductCount, getProductsForSegment().length) });
      return;
    }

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
      state.visibleProductCount = PAGE_SIZE;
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



    loadStore();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialise, { once: true });
  } else {
    initialise();
  }
})();
