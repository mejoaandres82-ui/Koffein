(function () {
  "use strict";

  var root = document.querySelector("[data-kcx-root]");
  if (!root || root.dataset.kcxMotionReady === "true") return;
  root.dataset.kcxMotionReady = "true";

  var reducedMotion = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false };
  var finePointer = window.matchMedia
    ? window.matchMedia("(hover: hover) and (pointer: fine)")
    : { matches: false };

  var progress = document.createElement("div");
  progress.className = "kcx-scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  progress.innerHTML = "<span></span>";
  root.appendChild(progress);
  var progressBar = progress.firstElementChild;
  var scrollFrame = 0;

  function updateProgress() {
    scrollFrame = 0;
    var doc = document.documentElement;
    var range = Math.max(1, doc.scrollHeight - window.innerHeight);
    var ratio = Math.max(0, Math.min(1, window.scrollY / range));
    progressBar.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
  }

  function requestProgress() {
    if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateProgress);
  }

  window.addEventListener("scroll", requestProgress, { passive: true });
  window.addEventListener("resize", requestProgress, { passive: true });
  updateProgress();

  if (!reducedMotion.matches && "IntersectionObserver" in window) {
    root.classList.add("kcx-motion-ready");
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in-view");
        observer.unobserve(entry.target);
      });
    }, { root: null, rootMargin: "0px 0px -42px 0px", threshold: 0.12 });

    var revealSelector = [
      "[data-kcx-reveal]",
      ".kcx-hero-copy",
      ".kcx-hero-visual",
      ".kcx-route-link",
      ".kcx-house-story-image",
      ".kcx-house-story-copy",
      ".kcx-finder-copy",
      ".kcx-journal-card",
      ".kcx-visit-copy",
      ".kcx-visit-card"
    ].join(",");

    function observeReveal(node) {
      if (!(node instanceof Element)) return;
      if (node.matches(revealSelector) && !node.dataset.kcxReveal) {
        node.dataset.kcxReveal = "true";
        observer.observe(node);
      }
      node.querySelectorAll(revealSelector).forEach(function (element) {
        if (element.dataset.kcxReveal) return;
        element.dataset.kcxReveal = "true";
        observer.observe(element);
      });
    }

    observeReveal(root);
    var mutationObserver = new MutationObserver(function (records) {
      records.forEach(function (record) {
        record.addedNodes.forEach(observeReveal);
      });
    });
    mutationObserver.observe(root, { childList: true, subtree: true });
  }

  if (finePointer.matches && !reducedMotion.matches) {
    var beanStage = root.querySelector("[data-kcx-bean-stage]");
    if (beanStage) {
      beanStage.addEventListener("pointermove", function (event) {
        if (event.pointerType !== "mouse") return;
        var rect = beanStage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        var x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - .5) * 2));
        var y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - .5) * 2));
        beanStage.style.setProperty("--pointer-x", (-x * 13).toFixed(1) + "px");
        beanStage.style.setProperty("--pointer-y", (-y * 11).toFixed(1) + "px");
      });

      beanStage.addEventListener("pointerleave", function () {
        beanStage.style.removeProperty("--pointer-x");
        beanStage.style.removeProperty("--pointer-y");
      });
    }

    root.addEventListener("pointermove", function (event) {
      if (event.pointerType !== "mouse") return;
      var visual = event.target.closest(".kcx-product-photo");
      if (!visual) return;
      var rect = visual.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
      var y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
      visual.style.setProperty("--kcx-pointer-x", x.toFixed(1) + "%");
      visual.style.setProperty("--kcx-pointer-y", y.toFixed(1) + "%");
    });

    root.addEventListener("pointerout", function (event) {
      var visual = event.target.closest(".kcx-product-photo");
      if (!visual || visual.contains(event.relatedTarget)) return;
      visual.style.removeProperty("--kcx-pointer-x");
      visual.style.removeProperty("--kcx-pointer-y");
    });
  }

  root.addEventListener("kcx:product_opened", function () {
    root.classList.add("kcx-product-detail-active");
  });
  root.addEventListener("kcx:product_closed", function () {
    root.classList.remove("kcx-product-detail-active");
  });
})();
