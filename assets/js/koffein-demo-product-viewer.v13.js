/**
 * Koffein V13 — isolated synthetic demo GLB viewer.
 *
 * Reads only DEMO-suffixed product assets under assets/products/demo_*/exports.
 * It never reads or mutates the approved public model manifest.
 */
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
let startCameraPosition = null;
let startTarget = null;

const stage = document.getElementById("product3dStage");
const canvas = document.getElementById("product3dCanvas");
const statusNode = document.getElementById("product3dStatus");
const resetButton = document.getElementById("product3dReset");

const reduceMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

const toDemoId = productId =>
  "demo_" + String(productId || "").toLowerCase().replace(/[^a-z0-9_]+/g, "_");

function setStatus(message) {
  if (statusNode) statusNode.textContent = message;
}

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
    node.geometry?.dispose?.();
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value?.isTexture) value.dispose();
        }
        material.dispose();
      }
    }
  });
}

function clearViewer() {
  loadToken += 1;
  if (renderer) renderer.setAnimationLoop(null);
  resizeObserver?.disconnect();
  controls?.dispose();
  if (activeModel && scene) {
    scene.remove(activeModel);
    disposeObject(activeModel);
  }
  activeModel = null;
  controls = null;
  resizeObserver = null;
  activeProductId = null;
  startCameraPosition = null;
  startTarget = null;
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
  if (!renderer || !camera || !stage || !canvas) return;
  const width = Math.max(1, stage.clientWidth);
  const height = Math.max(1, canvas.clientHeight || stage.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  renderOnce();
}

async function show(productId) {
  clearViewer();
  const requestToken = loadToken;
  if (stage) stage.hidden = true;

  if (!stage || !canvas || !productId) return false;
  const demoId = toDemoId(productId);
  const modelUrl = new URL(
    "../products/" + demoId + "/exports/" + demoId + "__DEMO.glb",
    import.meta.url
  );

  try {
    await loadEngine();
    if (requestToken !== loadToken) return false;

    stage.hidden = false;
    stage.dataset.mode = "demo";
    canvas.setAttribute("aria-label", "Modelo tridimensional de muestra de " + productId);
    setStatus("Cargando modelo 3D de muestra…");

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
    camera = new THREE.PerspectiveCamera(34, 1, 0.001, 100);
    scene.add(new THREE.HemisphereLight(0xf6e9d8, 0x24170f, 2.1));

    const key = new THREE.DirectionalLight(0xffddb9, 3.4);
    key.position.set(-2.8, 3.8, 4.5);
    scene.add(key);

    const rim = new THREE.PointLight(0xc27d49, 18, 12);
    rim.position.set(2.5, -0.8, 2.7);
    scene.add(rim);

    const fill = new THREE.PointLight(0x9aab94, 8, 9);
    fill.position.set(-2, -1.8, -2);
    scene.add(fill);

    const loader = new GLTFLoader();
    const gltf = await new Promise((resolve, reject) => {
      loader.load(modelUrl.href, resolve, undefined, reject);
    });

    if (requestToken !== loadToken) {
      disposeObject(gltf.scene);
      return false;
    }

    activeModel = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(activeModel);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    activeModel.position.sub(sphere.center);
    scene.add(activeModel);

    const radius = Math.max(sphere.radius, 0.015);
    camera.position.set(radius * 2.3, radius * 1.15, radius * 3.2);
    camera.near = Math.max(radius / 150, 0.0005);
    camera.far = radius * 35;
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0, 0);
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.minDistance = radius * 1.2;
    controls.maxDistance = radius * 7;
    controls.autoRotate = false;
    controls.addEventListener("change", renderOnce);

    startCameraPosition = camera.position.clone();
    startTarget = controls.target.clone();

    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    resize();

    renderOnce();
    activeProductId = productId;
    setStatus("MODELO DEMO · geometría sintética · arrastra para explorar");
    window.dispatchEvent(new CustomEvent("koffein:demo-product-viewer-ready", {
      detail: { product_id: productId, model_url: modelUrl.pathname, simulation_only: true }
    }));
    return true;
  } catch (error) {
    console.warn("[Koffein DEMO 3D] Sample model unavailable.", error);
    if (requestToken === loadToken) {
      clearViewer();
      if (stage) stage.hidden = true;
      setStatus("El modelo 3D de muestra aún no está disponible. La ficha sigue funcionando.");
    }
    return false;
  }
}

function hide() {
  clearViewer();
  if (stage) stage.hidden = true;
}

function reset() {
  if (!controls || !camera || !startCameraPosition || !startTarget) return;
  camera.position.copy(startCameraPosition);
  controls.target.copy(startTarget);
  controls.update();
  renderOnce();
}

resetButton?.addEventListener("click", reset);
window.KoffeinDemoViewer = { show, hide, reset, toDemoId };
window.dispatchEvent(new Event("koffein:demo-viewer-ready"));
