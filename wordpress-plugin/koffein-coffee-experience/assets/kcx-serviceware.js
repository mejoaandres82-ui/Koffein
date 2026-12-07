(function () {
  "use strict";

  var root = document.querySelector("[data-kcx-root]");
  var config = window.KOFFEIN_EXPERIENCE || {};
  if (!root || root.dataset.kcxServicewareReady === "true") return;
  root.dataset.kcxServicewareReady = "true";

  var assetsPromise = null;
  var mapPromise = null;
  var activeProduct = "";
  var activeViewers = [];

  var names = {
    obsidian_low_cup: "OBSIDIAN · taza baja",
    obsidian_espresso_cup: "OBSIDIAN · taza espresso",
    obsidian_tumbler: "OBSIDIAN · vaso alto",
    obsidian_cereal_bowl: "OBSIDIAN · bowl individual",
    obsidian_serving_bowl: "OBSIDIAN · bowl de servicio",
    obsidian_dinner_plate: "OBSIDIAN · plato principal",
    obsidian_saucer: "OBSIDIAN · plato de taza",
    obsidian_ramekin: "OBSIDIAN · ramekin",
    obsidian_latte_cup: "OBSIDIAN · taza latte",
    obsidian_tea_cup: "OBSIDIAN · taza de infusión",
    clear_water_glass: "Cristal · vaso de agua",
    clear_tumbler: "Cristal · tumbler",
    obsidian_dessert_plate: "OBSIDIAN · plato de postre",
    obsidian_matcha_bowl: "OBSIDIAN · chawan",
    obsidian_service_tray: "OBSIDIAN · charola",
    chemex_carafe: "Chemex · cafetera de vidrio",
    aeropress_brewer: "AeroPress · brewer",
    v60_dripper: "V60 · dripper",
    french_press: "Prensa francesa",
    steel_dinner_spoon: "Acero · cuchara principal",
    steel_dinner_fork: "Acero · tenedor principal",
    steel_dinner_knife: "Acero · cuchillo principal",
    steel_espresso_spoon: "Acero · cuchara espresso",
    steel_tasting_spoon: "Acero · cuchara de degustación",
    steel_dessert_spoon: "Acero · cuchara de postre",
    steel_dessert_fork: "Acero · tenedor de postre",
    steel_long_spoon: "Acero · cuchara larga",
    bamboo_matcha_scoop: "Bambú · chashaku",
    bamboo_matcha_whisk: "Bambú · chasen"
  };

  var materialNames = {
    black_ceramic: "Cerámica negra",
    white_ceramic: "Cerámica blanca",
    stainless_steel: "Acero inoxidable",
    borosilicate_glass: "Vidrio borosilicato",
    bamboo: "Bambú natural",
    matte_polymer: "Polímero mate",
    brushed_black_steel: "Acero negro cepillado"
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function readJson(url, fallback) {
    if (!url) return Promise.resolve(fallback);
    return fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Accept": "application/json" }
    }).then(function (response) {
      if (!response.ok) throw new Error("No se pudo leer " + url);
      return response.json();
    }).catch(function (error) {
      console.warn("[Koffein serviceware]", error);
      return fallback;
    });
  }

  function loadAssets() {
    if (!assetsPromise) assetsPromise = readJson(config.servicewareManifestUrl, { assets: {} });
    return assetsPromise;
  }

  function loadMap() {
    if (!mapPromise) mapPromise = readJson(config.servicewareMapUrl, { assignments: [] });
    return mapPromise;
  }

  function safeAssetUrl(relativePath, expectedExtension) {
    if (typeof relativePath !== "string" || !relativePath.trim() || !config.servicewareAssetBaseUrl) return null;
    var base = new URL(config.servicewareAssetBaseUrl, window.location.href);
    var url = new URL(relativePath, base);
    if (url.origin !== window.location.origin || !url.pathname.startsWith(base.pathname)) return null;
    var expression = expectedExtension === "glb" ? /\.glb$/i : /\.webp$/i;
    if (!expression.test(url.pathname)) return null;
    return url.href;
  }

  function dimensionsLabel(dimensions) {
    if (!dimensions || typeof dimensions !== "object") return "Dimensiones propuestas";
    var values = Object.keys(dimensions).map(function (key) {
      return key.replace(/_/g, " ") + ": " + dimensions[key] + " mm";
    });
    return values.slice(0, 3).join(" · ");
  }

  function pauseAll() {
    activeViewers.forEach(function (viewer) {
      if (viewer && typeof viewer.pause === "function") viewer.pause();
      if (viewer && viewer.isConnected) viewer.remove();
    });
    activeViewers = [];
  }

  function servicewareCard(id, record) {
    var name = names[id] || id.replace(/_/g, " ");
    var renderUrl = safeAssetUrl(record.render, "webp");
    var modelUrl = safeAssetUrl(record.model, "glb");
    var material = materialNames[record.material] || record.material || "Material por validar";
    var render = renderUrl
      ? '<img class="kcx-serviceware-render" src="' + escapeHtml(renderUrl) + '" alt="' + escapeHtml("Render conceptual de " + name) + '" loading="lazy" decoding="async" />'
      : '<div class="kcx-serviceware-render kcx-serviceware-fallback" aria-hidden="true">K / 3D</div>';

    return '<article class="kcx-serviceware-item" data-kcx-serviceware-id="' + escapeHtml(id) + '">' +
      render +
      '<div class="kcx-serviceware-item-copy"><strong>' + escapeHtml(name) + '</strong>' +
      '<small>' + escapeHtml(material) + ' · ' + escapeHtml(record.shape || "forma") + '</small>' +
      '<button class="kcx-serviceware-view" type="button" data-action="serviceware-view" data-serviceware-id="' + escapeHtml(id) + '" aria-expanded="false" ' + (modelUrl ? "" : "disabled") + '>Explorar utensilio 3D</button></div>' +
      '<div class="kcx-serviceware-stage" hidden><p class="kcx-3d-status" role="status" aria-live="polite">Vista 3D bajo petición.</p></div>' +
      '</article>';
  }

  function mountPanel(productSlug, manifest, mapping) {
    var assignment = (mapping.assignments || []).find(function (item) {
      return String(item.product_id) === productSlug;
    });
    if (!assignment || !Array.isArray(assignment.serviceware_ids) || !assignment.serviceware_ids.length) return;

    var copy = root.querySelector("[data-kcx-product-detail] .kcx-detail-copy");
    if (!copy) return;

    var selected = assignment.serviceware_ids.map(function (id) {
      return { id: id, record: manifest.assets && manifest.assets[id] };
    }).filter(function (item) {
      return item.record && item.record.status === "prototype_generated" &&
        item.record.approved === false && item.record.commercial_ready === false;
    });
    if (!selected.length) return;

    var panel = document.createElement("section");
    panel.className = "kcx-serviceware";
    panel.dataset.kcxServicewarePanel = "true";
    panel.innerHTML =
      '<div class="kcx-serviceware-heading"><div><span class="kcx-3d-eyebrow">PHOTO2GEOMETRY / SERVICEWARE</span><strong>Vajilla y utensilios propuestos</strong></div><span class="kcx-serviceware-label">PROTOTIPOS</span></div>' +
      '<p class="kcx-serviceware-note">Modelos paramétricos generados automáticamente. Son propuestas de diseño, no una confirmación de la vajilla que Koffein utiliza actualmente. Cada pieza requiere revisión de proporción, ergonomía y material.</p>' +
      '<div class="kcx-serviceware-grid">' + selected.map(function (item) {
        return servicewareCard(item.id, item.record);
      }).join("") + '</div>';

    var actions = copy.querySelector(".kcx-detail-actions");
    if (actions) copy.insertBefore(panel, actions);
    else copy.appendChild(panel);
  }

  async function toggleViewer(button) {
    var id = String(button.getAttribute("data-serviceware-id") || "");
    var card = button.closest("[data-kcx-serviceware-id]");
    var stage = card && card.querySelector(".kcx-serviceware-stage");
    if (!card || !stage) return;

    if (!stage.hidden) {
      stage.hidden = true;
      button.setAttribute("aria-expanded", "false");
      button.textContent = "Explorar utensilio 3D";
      var old = stage.querySelector("model-viewer");
      if (old && typeof old.pause === "function") old.pause();
      activeViewers = activeViewers.filter(function (viewer) { return viewer !== old; });
      return;
    }

    stage.hidden = false;
    button.setAttribute("aria-expanded", "true");
    button.textContent = "Ocultar vista 3D";
    if (stage.querySelector("model-viewer")) return;

    var status = stage.querySelector(".kcx-3d-status");
    status.textContent = "Cargando geometría del utensilio…";

    try {
      var manifest = await loadAssets();
      var record = manifest.assets && manifest.assets[id];
      var url = record && safeAssetUrl(record.model, "glb");
      if (!record || !url || !card.isConnected || !activeProduct) throw new Error("El prototipo no está disponible.");
      await window.KCXEnsureModelViewer(config.viewerLibraryUrl);
      if (!card.isConnected || !activeProduct) return;

      var viewer = document.createElement("model-viewer");
      viewer.setAttribute("src", url);
      viewer.setAttribute("alt", record.alt || "Prototipo 3D de un utensilio Koffein.");
      viewer.setAttribute("camera-controls", "");
      viewer.setAttribute("loading", "eager");
      viewer.setAttribute("touch-action", "pan-y");
      viewer.setAttribute("shadow-intensity", "1");
      viewer.setAttribute("exposure", "1.1");
      viewer.setAttribute("interaction-prompt", "auto");
      stage.appendChild(viewer);
      activeViewers.push(viewer);

      viewer.addEventListener("load", function () {
        status.textContent = "Prototipo 3D listo · arrastra para girar";
      }, { once: true });
      viewer.addEventListener("error", function () {
        status.textContent = "No fue posible cargar este GLB.";
        viewer.remove();
      }, { once: true });

      root.dispatchEvent(new CustomEvent("kcx:serviceware_model_opened", {
        bubbles: true, detail: { productSlug: activeProduct, servicewareId: id }
      }));
    } catch (error) {
      status.textContent = "Vista 3D no disponible. El render de referencia sigue visible.";
    }
  }

  root.addEventListener("click", function (event) {
    var button = event.target.closest('[data-action="serviceware-view"]');
    if (!button || !root.contains(button)) return;
    toggleViewer(button);
  });

  root.addEventListener("kcx:product_opened", async function (event) {
    pauseAll();
    activeProduct = String(event.detail && event.detail.productSlug || "");
    var requested = activeProduct;
    if (!requested) return;
    var results = await Promise.all([loadAssets(), loadMap()]);
    if (requested !== activeProduct) return;
    var panel = root.querySelector("[data-kcx-product-detail] .kcx-serviceware");
    if (panel) panel.remove();
    mountPanel(requested, results[0], results[1]);
  });

  function close() {
    pauseAll();
    activeProduct = "";
  }
  root.addEventListener("kcx:product_closed", close);
  var dialog = root.querySelector("[data-kcx-product-dialog]");
  if (dialog) dialog.addEventListener("close", close);
})();
