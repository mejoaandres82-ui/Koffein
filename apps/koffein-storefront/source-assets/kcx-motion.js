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
  progress.innerHTML = '<span></span>';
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
    }, { root: null, rootMargin: "0px 0px -36px 0px", threshold: 0.12 });

    var revealSelector = [
      ".kcx-hero-copy",
      ".kcx-hero-visual",
      ".kcx-section-heading",
      ".kcx-hero-story-panel",
      ".kcx-reference-pillar",
      ".kcx-house-story-copy",
      ".kcx-roastery-copy",
      ".kcx-journal-card",
      ".kcx-experience-grid article",
      ".kcx-hero-story-panel",
      ".kcx-reference-pillar",
      ".kcx-house-story-copy",
      ".kcx-journal-card",
      ".kcx-experience-grid article",
      ".kcx-craft-topline",
      ".kcx-craft-copy",
      ".kcx-craft-art",
      ".kcx-catalogue-topline",
      ".kcx-catalogue-footer",
      ".kcx-finder-copy",
      ".kcx-roastery-copy",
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
    root.addEventListener("pointermove", function (event) {
      if (event.pointerType !== "mouse") return;
      var visual = event.target.closest(".kcx-product-photo, .kcx-product-image");
      if (!visual) return;
      var rect = visual.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
      var y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
      visual.style.setProperty("--kcx-pointer-x", x.toFixed(1) + "%");
      visual.style.setProperty("--kcx-pointer-y", y.toFixed(1) + "%");
    });

    root.addEventListener("pointerout", function (event) {
      var visual = event.target.closest(".kcx-product-photo, .kcx-product-image");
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
