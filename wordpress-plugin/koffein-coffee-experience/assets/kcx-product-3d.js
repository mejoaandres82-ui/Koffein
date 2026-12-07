(function () {
  "use strict";

  var root = document.querySelector("[data-kcx-root]");
  var config = window.KOFFEIN_EXPERIENCE || {};
  if (!root || root.dataset.kcx3dReady === "true") return;
  root.dataset.kcx3dReady = "true";

  var manifestPromise = null;
  var currentProductSlug = "";
  var currentEntry = null;
  var libraryPromise = null;

  function readManifest() {
    if (!manifestPromise) {
      if (!config.modelManifestUrl) return Promise.resolve({ models: {} });
      manifestPromise = fetch(config.modelManifestUrl, { credentials: "same-origin", cache: "no-store" })
        .then(function (response) {
          if (!response.ok) throw new Error("No se pudo leer el registro de modelos 3D.");
          return response.json();
        })
        .catch(function (error) {
          console.warn("[Koffein 3D] El registro no está disponible; se conserva la fotografía.", error);
          return { models: {} };
        });
    }
    return manifestPromise;
  }

  function resolveModelUrl(entry) {
    if (!entry || typeof entry.src !== "string" || !entry.src.trim()) return null;
    var base = new URL(config.modelAssetBaseUrl || "", window.location.href);
    var url = new URL(entry.src, base);
    if (url.origin !== window.location.origin || !url.pathname.startsWith(base.pathname)) return null;
    if (!/\.glb$/i.test(url.pathname)) return null;
    return url.href;
  }

  function ensureViewerLibrary() {
    if (window.customElements && window.customElements.get("model-viewer")) {
      return Promise.resolve();
    }
    if (libraryPromise) return libraryPromise;

    libraryPromise = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.type = "module";
      script.src = config.viewerLibraryUrl ||
        "https://ajax.googleapis.com/ajax/libs/model-viewer/4.4.0/model-viewer.min.js";
      script.onload = function () {
        if (window.customElements && window.customElements.whenDefined) {
          window.customElements.whenDefined("model-viewer").then(resolve, reject);
        } else {
          resolve();
        }
      };
      script.onerror = function () {
        libraryPromise = null;
        reject(new Error("No se pudo cargar el visor 3D."));
      };
      document.head.appendChild(script);
    });
    return libraryPromise;
  }

  function clearViewer() {
    var slot = root.querySelector("[data-kcx-model-slot]");
    if (!slot) return;
    var viewer = slot.querySelector("model-viewer");
    if (viewer && typeof viewer.pause === "function") viewer.pause();
    slot.remove();
  }

  function mountControl(entry, modelUrl) {
    clearViewer();
    var detailCopy = root.querySelector("[data-kcx-product-detail] .kcx-detail-copy");
    if (!detailCopy) return;

    var slot = document.createElement("div");
    slot.className = "kcx-3d-panel";
    slot.dataset.kcxModelSlot = "true";
    slot.innerHTML =
      '<button class="kcx-3d-toggle" type="button" data-kcx-model-toggle aria-expanded="false">Explorar modelo 3D <span aria-hidden="true">↗</span></button>' +
      '<div class="kcx-3d-stage" data-kcx-model-stage hidden>' +
        '<div class="kcx-3d-status" role="status" aria-live="polite">Vista 3D disponible bajo petición.</div>' +
      '</div>';
    var actions = detailCopy.querySelector(".kcx-detail-actions");
    if (actions) detailCopy.insertBefore(slot, actions);
    else detailCopy.appendChild(slot);

    var button = slot.querySelector("[data-kcx-model-toggle]");
    var stage = slot.querySelector("[data-kcx-model-stage]");
    var loaded = false;

    button.addEventListener("click", async function () {
      var opening = stage.hidden;
      if (!opening) {
        stage.hidden = true;
        button.setAttribute("aria-expanded", "false");
        button.innerHTML = 'Explorar modelo 3D <span aria-hidden="true">↗</span>';
        var existing = stage.querySelector("model-viewer");
        if (existing && typeof existing.pause === "function") existing.pause();
        return;
      }

      stage.hidden = false;
      button.setAttribute("aria-expanded", "true");
      button.textContent = "Ocultar modelo 3D";
      var status = stage.querySelector(".kcx-3d-status");

      if (loaded) return;
      status.textContent = "Preparando el modelo…";

      try {
        await ensureViewerLibrary();
        if (!slot.isConnected || currentProductSlug === "") return;
        var viewer = document.createElement("model-viewer");
        viewer.setAttribute("src", modelUrl);
        viewer.setAttribute("alt", entry.alt || "Modelo 3D aprobado del producto Koffein");
        viewer.setAttribute("camera-controls", "");
        viewer.setAttribute("loading", "eager");
        viewer.setAttribute("reveal", "interaction");
        viewer.setAttribute("touch-action", "pan-y");
        viewer.setAttribute("shadow-intensity", "1");
        viewer.setAttribute("exposure", "1.12");
        viewer.setAttribute("interaction-prompt", "auto");
        if (entry.poster) {
          var posterUrl = new URL(entry.poster, new URL(config.modelAssetBaseUrl, window.location.href));
          if (posterUrl.origin === window.location.origin &&
              posterUrl.pathname.startsWith(new URL(config.modelAssetBaseUrl, window.location.href).pathname)) {
            viewer.setAttribute("poster", posterUrl.href);
          }
        }
        viewer.addEventListener("load", function () {
          status.textContent = "Modelo 3D listo · arrastra para explorar";
        }, { once: true });
        viewer.addEventListener("error", function () {
          status.textContent = "No fue posible cargar la vista 3D. La fotografía y la compra siguen disponibles.";
          viewer.remove();
        }, { once: true });
        stage.appendChild(viewer);
        loaded = true;
      } catch (error) {
        status.textContent = "La vista 3D no está disponible ahora. Puedes continuar con la fotografía y la ficha del producto.";
      }
    });
  }

  root.addEventListener("kcx:product_opened", function (event) {
    clearViewer();
    currentProductSlug = String(event.detail && event.detail.productSlug || "");
    currentEntry = null;
    if (!currentProductSlug) return;

    var requestedSlug = currentProductSlug;
    readManifest().then(function (manifest) {
      if (requestedSlug !== currentProductSlug) return;
      var entry = manifest.models && manifest.models[requestedSlug];
      if (!entry || entry.approved !== true || entry.status !== "approved") return;
      var url = resolveModelUrl(entry);
      if (!url) return;
      currentEntry = entry;
      mountControl(entry, url);
    });
  });

  root.addEventListener("kcx:product_closed", function () {
    clearViewer();
    currentProductSlug = "";
    currentEntry = null;
  });

  var productDialog = root.querySelector("[data-kcx-product-dialog]");
  if (productDialog) {
    productDialog.addEventListener("close", function () {
      clearViewer();
      currentProductSlug = "";
      currentEntry = null;
    });
  }
})();
