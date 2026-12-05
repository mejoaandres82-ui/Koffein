import '@google/model-viewer';

let manifestPromise;

async function readModelManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch('/models/manifest.json', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : { assets: {} })
      .catch(() => ({ assets: {} }));
  }
  return manifestPromise;
}

export function productPosterUrl(product) {
  return '/assets/products/' + encodeURIComponent(product.id) + '.jpg';
}

export async function mountProductModel(target, product) {
  if (!target || !product?.id) return false;

  target.style.backgroundImage = 'url("' + productPosterUrl(product) + '")';
  target.style.backgroundPosition = 'center';
  target.style.backgroundSize = 'cover';

  const manifest = await readModelManifest();
  const record = manifest.assets?.[product.id];
  if (!record || record.status !== 'ready' || !record.model) {
    target.dataset.modelState = 'poster-only';
    return false;
  }

  const viewer = document.createElement('model-viewer');
  viewer.setAttribute('src', record.model);
  viewer.setAttribute('poster', record.poster || productPosterUrl(product));
  viewer.setAttribute('alt', 'Modelo 3D conceptual de ' + product.name);
  viewer.setAttribute('camera-controls', '');
  viewer.setAttribute('auto-rotate', '');
  viewer.setAttribute('rotation-per-second', '16deg');
  viewer.setAttribute('shadow-intensity', '1.15');
  viewer.setAttribute('exposure', '1.18');
  viewer.setAttribute('environment-image', 'neutral');
  viewer.setAttribute('interaction-prompt', 'auto');
  viewer.setAttribute('camera-orbit', '25deg 72deg 2.3m');
  viewer.setAttribute('min-camera-orbit', 'auto 45deg auto');
  viewer.setAttribute('max-camera-orbit', 'auto 100deg auto');
  viewer.setAttribute('touch-action', 'pan-y');
  viewer.setAttribute('loading', 'eager');
  viewer.setAttribute('reveal', 'auto');

  viewer.addEventListener('error', () => {
    target.dataset.modelState = 'poster-fallback';
    viewer.remove();
  }, { once: true });

  target.replaceChildren(viewer);
  target.dataset.modelState = 'loading';
  viewer.addEventListener('load', () => {
    target.dataset.modelState = 'ready';
  }, { once: true });
  return true;
}
