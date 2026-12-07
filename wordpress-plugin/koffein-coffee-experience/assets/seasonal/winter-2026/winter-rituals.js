(function () {
  "use strict";
  var root = document.querySelector('[data-kcx-root][data-kcx-seasonal="winter-2026"]');
  if (!root) return;

  function applyWinterRituals() {
    var app = root.querySelector(".kcx-app");
    if (!app) return false;
    if (app.classList.contains("kcx-winter-2026")) return true;
    var heroCopy = app.querySelector(".kcx-hero-copy");
    var heroVisual = app.querySelector("[data-kcx-hero-visual]");
    if (!heroCopy || !heroVisual) return false;

    app.classList.add("kcx-winter-2026");
    heroVisual.classList.add("kcx-winter-atmosphere");
    var edition = document.createElement("div");
    edition.className = "kcx-winter-edition";
    edition.setAttribute("aria-label", "Edición estacional Winter Rituals 2026");
    var icon = document.createElement("img");
    icon.className = "kcx-winter-edition-icon";
    icon.alt = "";
    icon.setAttribute("aria-hidden", "true");
    icon.src = root.getAttribute("data-kcx-winter-icon") || "";
    var label = document.createElement("span");
    label.textContent = "WINTER RITUALS · 2026";
    edition.appendChild(icon);
    edition.appendChild(label);
    heroCopy.insertBefore(edition, heroCopy.firstChild);
    return true;
  }

  if (applyWinterRituals()) return;
  var observer = new MutationObserver(function () {
    if (applyWinterRituals()) observer.disconnect();
  });
  observer.observe(root, { childList: true, subtree: true });
}());
