(function () {
  "use strict";

  var root = document.querySelector("[data-kcx-root]");
  var config = window.KOFFEIN_EXPERIENCE || {};
  if (!root || root.dataset.kcxCoffeeLabReady === "true") return;
  root.dataset.kcxCoffeeLabReady = "true";

  var state = {
    manifest: null,
    filter: "all",
    search: "",
    loading: true,
    error: ""
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function safeHttpsUrl(value) {
    if (typeof value !== "string") return "";
    try {
      var url = new URL(value, window.location.href);
      return url.protocol === "https:" ? url.href : "";
    } catch (error) {
      return "";
    }
  }

  function categoryLabel(id) {
    var categories = state.manifest && Array.isArray(state.manifest.categories)
      ? state.manifest.categories
      : [];
    var found = categories.find(function (category) { return category.id === id; });
    return found ? found.label : "Preparación";
  }

  function getItems() {
    var manifest = state.manifest;
    if (!manifest) return [];
    var items = Array.isArray(manifest.items) ? manifest.items : [];
    var origins = Array.isArray(manifest.retail_coffees) ? manifest.retail_coffees : [];
    var technical = Array.isArray(manifest.technical_concepts) ? manifest.technical_concepts : [];
    var list = [];

    if (state.filter === "all" || state.filter === "origins") {
      list = list.concat(origins.map(function (item) {
        return { kind: "origin", item: item };
      }));
    }
    if (state.filter === "all" || state.filter === "technical") {
      list = list.concat(technical.map(function (item) {
        return { kind: "technical", item: item };
      }));
    }
    if (state.filter !== "origins" && state.filter !== "technical") {
      list = list.concat(items
        .filter(function (item) { return state.filter === "all" || item.category === state.filter; })
        .map(function (item) { return { kind: "preparation", item: item }; }));
    }

    if (state.search) {
      var query = state.search.toLocaleLowerCase("es-MX");
      list = list.filter(function (entry) {
        var item = entry.item;
        var layer = item.educational_layer || item;
        var text = [
          item.name, item.origin, item.process, item.status,
          layer.short, layer.what, layer.science, layer.culture,
          layer.experiment, layer.question, layer.technical
        ].join(" ").toLocaleLowerCase("es-MX");
        return text.indexOf(query) >= 0;
      });
    }
    return list;
  }

  function preparationCard(entry) {
    var item = entry.item;
    var layer = item.educational_layer || {};
    return '<article class="kcx-lab-card">' +
      '<div class="kcx-lab-card-art" aria-hidden="true"><span>' + escapeHtml(String(item.name || "K").slice(0, 1)) + '</span></div>' +
      '<div class="kcx-lab-card-copy">' +
        '<span class="kcx-lab-kicker">' + escapeHtml(categoryLabel(item.category)) + ' · APRENDIZAJE VOLUNTARIO</span>' +
        '<h3>' + escapeHtml(item.name) + '</h3>' +
        '<p>' + escapeHtml(layer.short || "Una ficha didáctica para explorar el café.") + '</p>' +
        '<small class="kcx-lab-status">' + escapeHtml(layer.status || "CONTENIDO POR VALIDAR") + '</small>' +
        '<button type="button" data-kcx-lab-open data-kind="preparation" data-id="' + escapeHtml(item.id) + '">Explorar ficha <span aria-hidden="true">↗</span></button>' +
      '</div>' +
    '</article>';
  }

  function originCard(entry) {
    var item = entry.item;
    var caveat = Array.isArray(item.caveats) && item.caveats.length ? item.caveats[0] : "Datos del lote y ficha por validar.";
    return '<article class="kcx-lab-card kcx-lab-origin-card">' +
      '<div class="kcx-lab-card-art" aria-hidden="true"><span>O</span></div>' +
      '<div class="kcx-lab-card-copy">' +
        '<span class="kcx-lab-kicker">CAFÉ EMPACADO · ORIGEN</span>' +
        '<h3>' + escapeHtml(item.name) + '</h3>' +
        '<p>' + escapeHtml(item.origin || "Origen por validar") + ' · ' + escapeHtml(item.process || "Proceso por validar") + '</p>' +
        '<small class="kcx-lab-status">FICHA CON ADVERTENCIAS · VALIDAR LOTE</small>' +
        '<p class="kcx-lab-caveat">' + escapeHtml(caveat) + '</p>' +
        '<button type="button" data-kcx-lab-open data-kind="origin" data-id="' + escapeHtml(item.id) + '">Conocer el origen <span aria-hidden="true">↗</span></button>' +
      '</div>' +
    '</article>';
  }

  function technicalCard(entry) {
    var item = entry.item;
    return '<article class="kcx-lab-card kcx-lab-technical-card">' +
      '<div class="kcx-lab-card-art" aria-hidden="true"><span>LAB</span></div>' +
      '<div class="kcx-lab-card-copy">' +
        '<span class="kcx-lab-kicker">CIENCIA Y CONTROL · CONCEPTO</span>' +
        '<h3>' + escapeHtml(item.name) + '</h3>' +
        '<p>' + escapeHtml(item.short || "") + '</p>' +
        '<small class="kcx-lab-status">' + escapeHtml(item.status || "REFERENCIA EDUCATIVA · SIN MEDICIONES DE KOFFEIN") + '</small>' +
        '<button type="button" data-kcx-lab-open data-kind="technical" data-id="' + escapeHtml(item.id) + '">Explorar concepto <span aria-hidden="true">↗</span></button>' +
      '</div>' +
    '</article>';
  }

  function renderFilters() {
    var target = root.querySelector("[data-kcx-lab-filters]");
    if (!target || !state.manifest) return;
    var categories = [{ id: "all", label: "Todo" }]
      .concat(state.manifest.categories || [])
      .concat([{ id: "origins", label: "Cafés de origen" }, { id: "technical", label: "Ciencia y control" }]);
    target.innerHTML = categories.map(function (category) {
      var active = state.filter === category.id;
      return '<button type="button" data-kcx-lab-filter="' + escapeHtml(category.id) +
        '" aria-pressed="' + String(active) + '">' + escapeHtml(category.label) + '</button>';
    }).join("");
  }

  function renderCards() {
    var grid = root.querySelector("[data-kcx-lab-grid]");
    var status = root.querySelector("[data-kcx-lab-status]");
    if (!grid || !status) return;

    if (state.loading) {
      status.textContent = "Preparando las fichas educativas…";
      grid.innerHTML = '<div class="kcx-lab-empty">Cargando la biblioteca Coffee Lab…</div>';
      return;
    }
    if (state.error) {
      status.textContent = "La biblioteca educativa no está disponible.";
      grid.innerHTML = '<div class="kcx-lab-empty">' + escapeHtml(state.error) + ' Puedes seguir explorando el menú.</div>';
      return;
    }

    var entries = getItems();
    status.textContent = entries.length + " fichas para explorar · el aprendizaje no es requisito para pedir";
    if (!entries.length) {
      grid.innerHTML = '<div class="kcx-lab-empty">No encontramos una ficha con esa búsqueda. Prueba otra palabra o categoría.</div>';
      return;
    }
    grid.innerHTML = entries.map(function (entry) {
      if (entry.kind === "origin") return originCard(entry);
      if (entry.kind === "technical") return technicalCard(entry);
      return preparationCard(entry);
    }).join("");
  }

  function sourceList(sources) {
    if (!Array.isArray(sources) || !sources.length) return "";
    var links = sources.map(function (source) {
      var url = safeHttpsUrl(typeof source === "string" ? source : source.url);
      var label = typeof source === "string" && url ? "Fuente externa · " + new URL(url).hostname : source.label;
      if (!url) return "";
      return '<li><a href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">' +
        escapeHtml(label || "Consultar fuente") + ' ↗</a></li>';
    }).filter(Boolean);
    return links.length
      ? '<section class="kcx-lab-detail-section"><h3>Fuentes para profundizar</h3><ul>' + links.join("") + '</ul></section>'
      : "";
  }

  function sectionMarkup(title, value) {
    if (!value) return "";
    return '<section class="kcx-lab-detail-section"><h3>' + escapeHtml(title) + '</h3><p>' + escapeHtml(value) + '</p></section>';
  }

  function preparationDetail(item) {
    var education = item.educational_layer || {};
    var caution = education.status || "SIMULACIÓN DIDÁCTICA · validar con la barra";
    return '<div class="kcx-lab-dialog-content">' +
      '<div class="kcx-section-kicker">COFFEE LAB / ' + escapeHtml(categoryLabel(item.category)) + '</div>' +
      '<h2 id="kcx-lab-dialog-title">' + escapeHtml(item.name) + '</h2>' +
      '<p class="kcx-lab-dialog-status">' + escapeHtml(caution) + '</p>' +
      '<p class="kcx-lab-dialog-intro">' + escapeHtml(education.short || "") + '</p>' +
      sectionMarkup("Qué es", education.what) +
      sectionMarkup("Qué ocurre en la taza", education.science) +
      sectionMarkup("Contexto cultural", education.culture) +
      sectionMarkup("Experimento voluntario", education.experiment) +
      sectionMarkup("Una pregunta para observar", education.question) +
      sectionMarkup("Nota técnica · por validar", education.technical) +
      sourceList(education.sources) +
      '<p class="kcx-lab-no-order">La experiencia educativa es opcional. Esta ficha no confirma la receta, las cantidades ni los parámetros reales de preparación de Koffein.</p>' +
    '</div>';
  }

  function originDetail(item) {
    var caveats = Array.isArray(item.caveats) ? item.caveats : [];
    var caveatMarkup = caveats.length
      ? '<section class="kcx-lab-detail-section"><h3>Datos que aún requieren confirmación</h3><ul>' +
          caveats.map(function (caveat) { return "<li>" + escapeHtml(caveat) + "</li>"; }).join("") +
        '</ul></section>'
      : "";
    var profile = item.published_profile
      ? sectionMarkup("Descripción sensorial publicada · validar lote", item.published_profile)
      : '<p class="kcx-lab-no-order">No se presenta una ficha sensorial confirmada para este lote.</p>';
    return '<div class="kcx-lab-dialog-content">' +
      '<div class="kcx-section-kicker">COFFEE LAB / ORIGEN</div>' +
      '<h2 id="kcx-lab-dialog-title">' + escapeHtml(item.name) + '</h2>' +
      '<p class="kcx-lab-dialog-status">' + escapeHtml(item.status) + '</p>' +
      '<div class="kcx-lab-origin-meta"><span><small>ORIGEN PUBLICADO</small><strong>' + escapeHtml(item.origin) + '</strong></span><span><small>PROCESO</small><strong>' + escapeHtml(item.process) + '</strong></span></div>' +
      sectionMarkup("Contexto del territorio", item.origin_story) +
      sectionMarkup("El proceso", item.process_story) +
      profile +
      sectionMarkup("Cómo explorarlo", item.learn) +
      sectionMarkup("Una pregunta para probar", item.question) +
      caveatMarkup +
      sourceList(item.research_links) +
      '<p class="kcx-lab-no-order">Estos textos no sustituyen la ficha actual del lote, la trazabilidad ni la disponibilidad de la tienda.</p>' +
      (safeHttpsUrl(item.product_url) ? '<a class="kcx-lab-source-link" href="' + escapeHtml(safeHttpsUrl(item.product_url)) + '" target="_blank" rel="noopener noreferrer">Consultar ficha publicada de Koffein ↗</a>' : "") +
    '</div>';
  }

  function technicalDetail(item) {
    return '<div class="kcx-lab-dialog-content">' +
      '<div class="kcx-section-kicker">COFFEE LAB / CIENCIA Y CONTROL</div>' +
      '<h2 id="kcx-lab-dialog-title">' + escapeHtml(item.name) + '</h2>' +
      '<p class="kcx-lab-dialog-status">' + escapeHtml(item.status || "REFERENCIA EDUCATIVA · SIN MEDICIÓN DE KOFFEIN") + '</p>' +
      '<p class="kcx-lab-dialog-intro">' + escapeHtml(item.short || "") + '</p>' +
      sectionMarkup("Qué es", item.what) +
      sectionMarkup("Fundamento técnico", item.science) +
      sectionMarkup("Contexto", item.culture) +
      sectionMarkup("Exploración voluntaria", item.experiment) +
      sectionMarkup("Una pregunta", item.question) +
      sectionMarkup("Límite de la información", item.technical) +
      sourceList(item.sources) +
      '<p class="kcx-lab-no-order">Esta ficha explica un concepto, no certifica que Koffein haya realizado mediciones, evaluaciones CVA, lecturas Agtron ni análisis de agua.</p>' +
    '</div>';
  }

  function openEntry(kind, id) {
    var manifest = state.manifest;
    var item = kind === "origin"
      ? (manifest.retail_coffees || []).find(function (entry) { return entry.id === id; })
      : kind === "technical"
        ? (manifest.technical_concepts || []).find(function (entry) { return entry.id === id; })
        : (manifest.items || []).find(function (entry) { return entry.id === id; });
    var dialog = root.querySelector("[data-kcx-lab-dialog]");
    var content = root.querySelector("[data-kcx-lab-detail]");
    if (!item || !dialog || !content) return;
    content.innerHTML = kind === "origin"
      ? originDetail(item)
      : kind === "technical" ? technicalDetail(item) : preparationDetail(item);
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "open");
    }
    root.dispatchEvent(new CustomEvent("kcx:lab_entry_opened", {
      bubbles: true,
      detail: { id: String(id), kind: kind }
    }));
  }

  async function loadManifest() {
    if (!config.coffeeLabManifestUrl) throw new Error("Falta la ruta del contenido Coffee Lab.");
    var response = await fetch(config.coffeeLabManifestUrl, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Accept": "application/json" }
    });
    if (!response.ok) throw new Error("No fue posible consultar el contenido educativo.");
    var manifest = await response.json();
    if (!manifest || manifest.brand !== "Koffein" ||
        !Array.isArray(manifest.items) || manifest.items.length !== manifest.item_count ||
        !Array.isArray(manifest.technical_concepts) ||
        manifest.technical_concepts.length !== manifest.technical_concept_count ||
        !Array.isArray(manifest.retail_coffees) ||
        manifest.policy.learning_is_optional !== true ||
        manifest.policy.no_checkout_or_order_actions !== true) {
      throw new Error("El manifiesto educativo no cumple su contrato de seguridad.");
    }
    state.manifest = manifest;
    state.loading = false;
    renderFilters();
    renderCards();
    root.dispatchEvent(new CustomEvent("kcx:lab_loaded", {
      bubbles: true,
      detail: {
        itemCount: manifest.item_count,
        originCount: manifest.retail_coffee_count,
        technicalConceptCount: manifest.technical_concept_count
      }
    }));
  }

  function init() {
    var section = root.querySelector("[data-kcx-lab]");
    if (!section) return;
    var dialog = root.querySelector("[data-kcx-lab-dialog]");
    var closeButton = root.querySelector("[data-kcx-lab-close]");
    var filters = root.querySelector("[data-kcx-lab-filters]");
    var search = root.querySelector("[data-kcx-lab-search]");

    root.addEventListener("click", function (event) {
      var filter = event.target.closest("[data-kcx-lab-filter]");
      if (filter && root.contains(filter)) {
        state.filter = String(filter.getAttribute("data-kcx-lab-filter") || "all");
        renderFilters();
        renderCards();
        return;
      }
      var open = event.target.closest("[data-kcx-lab-open]");
      if (open && root.contains(open)) {
        openEntry(String(open.getAttribute("data-kind") || "preparation"), String(open.getAttribute("data-id") || ""));
      }
    });

    if (search) {
      search.addEventListener("input", function () {
        state.search = String(search.value || "").trim();
        renderCards();
      });
    }
    function closeLabDialog() {
      if (!dialog) return;
      if (typeof dialog.close === "function" && dialog.open) dialog.close();
      else dialog.removeAttribute("open");
    }
    if (closeButton && dialog) closeButton.addEventListener("click", closeLabDialog);
    if (dialog) {
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) closeLabDialog();
      });
    }

    loadManifest().catch(function (error) {
      state.loading = false;
      state.error = error && error.message ? error.message : "Error de lectura del Coffee Lab.";
      renderCards();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
