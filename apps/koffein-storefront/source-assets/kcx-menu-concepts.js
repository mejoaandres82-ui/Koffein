(function () {
  "use strict";

  var root = document.querySelector("[data-kcx-root]");
  var config = window.KOFFEIN_EXPERIENCE || {};
  if (!root || root.dataset.kcxConcept3dReady === "true") return;
  root.dataset.kcxConcept3dReady = "true";

  var manifestPromise = null;
  var currentProductSlug = "";
  var activeSlot = null;

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function readManifest() {
    if (!manifestPromise) {
      if (!config.menuConceptManifestUrl) return Promise.resolve({ assets: {} });
      manifestPromise = fetch(config.menuConceptManifestUrl, {
        credentials: "same-origin", cache: "no-store", headers: { "Accept": "application/json" }
      }).then(function (response) {
        if (!response.ok) throw new Error("No se pudo leer el manifiesto de conceptos 3D.");
        return response.json();
      }).catch(function (error) {
        console.warn("[Koffein concept 3D] Manifiesto no disponible.", error);
        return { assets: {} };
      });
    }
    return manifestPromise;
  }

  function safeAssetUrl(relativePath) {
    if (typeof relativePath !== "string" || !relativePath.trim() || !config.menuConceptAssetBaseUrl) return null;
    var base = new URL(config.menuConceptAssetBaseUrl, window.location.href);
    var url = new URL(relativePath, base);
    if (url.origin !== window.location.origin || !url.pathname.startsWith(base.pathname)) return null;
    if (!/\.glb$/i.test(url.pathname) && !/\.jpg$/i.test(url.pathname)) return null;
    return url.href;
  }

  function clearSlot() {
    if (activeSlot) {
      activeSlot.querySelectorAll("model-viewer").forEach(function (viewer) {
        if (typeof viewer.pause === "function") viewer.pause();
      });
      activeSlot.remove();
      activeSlot = null;
    }
  }

  function mount(entry, slug) {
    clearSlot();
    var copy = root.querySelector("[data-kcx-product-detail] .kcx-detail-copy");
    var modelUrl = safeAssetUrl(entry.model);
    var posterUrl = safeAssetUrl(entry.poster);
    if (!copy || !modelUrl) return;

    var slot = document.createElement("section");
    slot.className = "kcx-concept-3d";
    slot.setAttribute("aria-label", "Modelo 3D conceptual");
    slot.dataset.kcxConcept3dSlot = "true";
    slot.innerHTML =
      '<div class="kcx-3d-section-head"><div><span class="kcx-3d-eyebrow">KOFFEIN / 3D FOUNDRY</span><strong>Explora la forma</strong></div><span class="kcx-3d-status-badge">CONCEPTO</span></div>' +
      '<p class="kcx-3d-disclaimer">' + escapeHtml(entry.label || "Modelo 3D conceptual · presentación por validar") + '. No es fotografía verificada ni confirma receta, porción, cristalería o emplatado real.</p>' +
      '<button class="kcx-concept-3d-toggle" type="button" aria-expanded="false">Abrir modelo 3D <span aria-hidden="true">↗</span></button>' +
      '<div class="kcx-concept-3d-stage" hidden><p class="kcx-3d-status" role="status" aria-live="polite">El modelo se carga solo cuando decides explorarlo.</p></div>';

    var actions = copy.querySelector(".kcx-detail-actions");
    if (actions) copy.insertBefore(slot, actions);
    else copy.appendChild(slot);
    activeSlot = slot;

    var button = slot.querySelector(".kcx-concept-3d-toggle");
    var stage = slot.querySelector(".kcx-concept-3d-stage");
    var loaded = false;
    button.addEventListener("click", async function () {
      if (stage.hidden === false) {
        stage.hidden = true;
        button.setAttribute("aria-expanded", "false");
        button.innerHTML = 'Abrir modelo 3D <span aria-hidden="true">↗</span>';
        var current = stage.querySelector("model-viewer");
        if (current && typeof current.pause === "function") current.pause();
        return;
      }

      stage.hidden = false;
      button.setAttribute("aria-expanded", "true");
      button.textContent = "Cerrar modelo 3D";
      if (loaded) return;
      var status = stage.querySelector(".kcx-3d-status");
      status.textContent = "Cargando geometría conceptual…";

      try {
        await window.KCXEnsureModelViewer(config.viewerLibraryUrl);
        if (!slot.isConnected || currentProductSlug !== slug) return;
        var viewer = document.createElement("model-viewer");
        viewer.setAttribute("src", modelUrl);
        viewer.setAttribute("alt", entry.alt || "Modelo 3D conceptual de un producto Koffein; presentación por validar.");
        viewer.setAttribute("camera-controls", "");
        viewer.setAttribute("loading", "eager");
        viewer.setAttribute("touch-action", "pan-y");
        viewer.setAttribute("shadow-intensity", "1");
        viewer.setAttribute("exposure", "1.05");
        viewer.setAttribute("interaction-prompt", "auto");
        viewer.setAttribute("environment-image", "neutral");
        if (posterUrl) viewer.setAttribute("poster", posterUrl);
        viewer.addEventListener("load", function () {
          status.textContent = "Modelo conceptual listo · arrastra para girar y explorar";
        }, { once: true });
        viewer.addEventListener("error", function () {
          status.textContent = "No fue posible cargar el GLB. El producto y sus datos siguen disponibles.";
          viewer.remove();
        }, { once: true });
        stage.appendChild(viewer);
        loaded = true;
        root.dispatchEvent(new CustomEvent("kcx:model_3d_opened", {
          bubbles: true, detail: { productSlug: slug, modelType: "menu_concept" }
        }));
      } catch (error) {
        status.textContent = "El visor 3D no está disponible ahora.";
      }
    });
  }

  root.addEventListener("kcx:product_opened", function (event) {
    clearSlot();
    currentProductSlug = String(event.detail && event.detail.productSlug || "");
    if (!currentProductSlug) return;
    var requested = currentProductSlug;
    readManifest().then(function (manifest) {
      if (requested !== currentProductSlug) return;
      var entry = manifest.assets && manifest.assets[requested];
      if (!entry || entry.approved !== false || entry.status !== "concept_preview" ||
          entry.kind !== "procedural-concept" || entry.approval_status !== "pending-koffein-review") return;
      mount(entry, requested);
    });
  });

  function close() {
    clearSlot();
    currentProductSlug = "";
  }
  root.addEventListener("kcx:product_closed", close);
  var dialog = root.querySelector("[data-kcx-product-dialog]");
  if (dialog) dialog.addEventListener("close", close);
})();
