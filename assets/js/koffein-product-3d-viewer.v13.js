const MANIFEST_URL = new URL("../models/koffein-product-models.v13.json", import.meta.url);
const stage = document.getElementById("product3dStage");
const canvas = document.getElementById("product3dCanvas");
const statusNode = document.getElementById("product3dStatus");
const resetButton = document.getElementById("product3dReset");

let manifestPromise = fetch(MANIFEST_URL).then(response => {
  if (!response.ok) throw new Error("No se pudo leer el manifiesto de modelos.");
  return response.json();
});
let THREE = null;
let GLTFLoader = null;
let OrbitControls = null;
let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let activeModel = null;
let resizeObserver = null;
let activeProductId = null;
let loadToken = 0;

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

async function loadEngine() {
  if (THREE) return;
  const [threeModule, loaderModule, controlsModule] = await Promise.all([
    import("three"),
    import("three/addons/loaders/GLTFLoader.js"),
    import("three/addons/controls/OrbitControls.js")
  ]);
  THREE = threeModule;
  GLTFLoader = loaderModule.GLTFLoader;
  OrbitControls = controlsModule.OrbitControls;
}

function disposeObject(root) {
  if (!root || !THREE) return;
  root.traverse(node => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach(material => {
        Object.values(material).forEach(value => {
          if (value && value.isTexture) value.dispose();
        });
        material.dispose();
      });
    }
  });
}

function clearModel() {
  loadToken += 1;
  if (renderer) renderer.setAnimationLoop(null);
  if (resizeObserver) resizeObserver.disconnect();
  if (controls) controls.dispose();
  if (activeModel && scene) {
    scene.remove(activeModel);
    disposeObject(activeModel);
  }
  activeModel = null;
  controls = null;
  resizeObserver = null;
  activeProductId = null;
  if (renderer) {
    renderer.dispose();
    renderer.forceContextLoss?.();
    renderer = null;
  }
  scene = null;
  camera = null;
}

function renderOnce() {
  if (renderer && scene && camera) renderer.render(scene, camera);
}

function resize() {
  if (!renderer || !camera || !stage) return;
  const width = Math.max(1, stage.clientWidth);
  const height = Math.max(1, canvas.clientHeight || stage.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  renderOnce();
}

async function show(productId) {
  // Clear any previous model first and use a request token to ignore stale async responses.
  clearModel();
  const requestToken = loadToken;
  if (stage) stage.hidden = true;

  let manifest;
  try {
    manifest = await manifestPromise;
  } catch (error) {
    console.warn("[Koffein 3D] Manifest unavailable; keeping the 2D product detail.", error);
    if (statusNode) statusNode.textContent = "Vista 3D no disponible. La ficha sigue funcionando.";
    return false;
  }
  if (requestToken !== loadToken) return false;

  const entry = manifest.models?.[productId];
  if (!stage || !canvas || !entry || typeof entry.src !== "string" || !entry.src.trim()) {
    if (stage) stage.hidden = true;
    return false;
  }

  activeProductId = productId;
  stage.hidden = false;
  if (statusNode) statusNode.textContent = "Cargando modelo aprobado…";

  try {
    await loadEngine();
    if (requestToken !== loadToken) return false;

    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, 1, 0.01, 100);
    scene.add(new THREE.HemisphereLight(0xf5eadb, 0x24160e, 2.0));
    const key = new THREE.DirectionalLight(0xffdfbd, 3.2);
    key.position.set(-2.5, 3.4, 4.5);
    scene.add(key);
    const rim = new THREE.PointLight(0xc27d49, 20, 10);
    rim.position.set(2.2, -0.7, 2.5);
    scene.add(rim);

    const loader = new GLTFLoader();
    const modelUrl = new URL(entry.src, MANIFEST_URL).href;
    const gltf = await new Promise((resolve, reject) => {
      loader.load(modelUrl, resolve, undefined, reject);
    });
    if (requestToken !== loadToken) {
      disposeObject(gltf.scene);
      return false;
    }

    activeModel = gltf.scene;
    const box = new THREE.Box3().setFromObject(activeModel);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    activeModel.position.sub(sphere.center);
    scene.add(activeModel);

    const radius = Math.max(sphere.radius, 0.1);
    camera.position.set(0, radius * 0.2, radius * 3.4);
    camera.near = Math.max(radius / 100, 0.001);
    camera.far = radius * 30;
    camera.updateProjectionMatrix();

    controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0, 0);
    // Event-driven rendering avoids a permanent 60fps loop when auto-rotation is off.
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.minDistance = radius * 1.2;
    controls.maxDistance = radius * 6.0;
    controls.autoRotate = Boolean(entry.auto_rotate) && !prefersReducedMotion();
    controls.autoRotateSpeed = 0.25;
    controls.addEventListener("change", renderOnce);

    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    resize();
    if (controls.autoRotate) {
      renderer.setAnimationLoop(() => {
        controls.update();
        renderer.render(scene, camera);
      });
    } else {
      renderOnce();
    }

    if (statusNode) statusNode.textContent = "Modelo 3D · arrastra para explorar";
    return true;
  } catch (error) {
    console.warn("[Koffein 3D] Model could not be loaded; the product detail remains usable.", error);
    if (requestToken === loadToken) {
      clearModel();
      if (stage) stage.hidden = true;
      if (statusNode) statusNode.textContent = "Vista 3D no disponible. La ficha y la selección siguen funcionando.";
    }
    return false;
  }
}
function hide() {
  clearModel();
  if (stage) stage.hidden = true;
}

function reset() {
  if (controls) {
    controls.reset();
    renderOnce();
  }
}

resetButton?.addEventListener("click", reset);
window.KoffeinProductViewer = { show, hide, reset };
window.dispatchEvent(new Event("koffein:product-viewer-ready"));
