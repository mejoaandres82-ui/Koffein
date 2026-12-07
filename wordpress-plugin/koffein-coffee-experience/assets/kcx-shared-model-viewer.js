(function () {
  "use strict";

  var pending = null;

  window.KCXEnsureModelViewer = function (sourceUrl) {
    if (window.customElements && window.customElements.get("model-viewer")) {
      return Promise.resolve();
    }
    if (pending) return pending;

    pending = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.type = "module";
      script.src = sourceUrl || "https://ajax.googleapis.com/ajax/libs/model-viewer/4.4.0/model-viewer.min.js";
      script.onload = function () {
        if (window.customElements && window.customElements.whenDefined) {
          window.customElements.whenDefined("model-viewer").then(resolve, reject);
        } else {
          resolve();
        }
      };
      script.onerror = function () {
        pending = null;
        reject(new Error("No se pudo cargar el visor 3D."));
      };
      document.head.appendChild(script);
    });
    return pending;
  };
})();
