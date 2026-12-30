import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { createCharacterControls, createCharacterScrollFraming } from "./character-controls.mjs";

function addCursorLight(root) {
  const center = { value: new THREE.Vector2() };
  const radius = { value: 1 };
  const amount = { value: 0 };
  const lighting = new Map();

  root.traverse((object) => {
    if (!object.isMesh) return;
    function tint(source) {
      if (!source.isMeshStandardMaterial) return source;
      if (lighting.has(source)) return lighting.get(source);
      const mat = source.clone();
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { lensCenter: center, lensRadius: radius, lensAmount: amount });
        shader.fragmentShader = `
          uniform vec2 lensCenter;
          uniform float lensRadius;
          uniform float lensAmount;
        ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
          float dist = length(gl_FragCoord.xy - lensCenter) / lensRadius;
          float tintWeight = (1.0 - smoothstep(0.13, 1.0, dist)) * lensAmount;
          vec3 purple = outgoingLight * vec3(0.87, 0.64, 1.26) + vec3(0.074, 0.020, 0.145);
          outgoingLight = mix(outgoingLight, purple, tintWeight * 0.9);
          #include <opaque_fragment>
        `);
      };
      mat.customProgramCacheKey = () => "portfolio-character-cursor-light";
      lighting.set(source, mat);
      return mat;
    }
    object.material = Array.isArray(object.material) ? object.material.map(tint) : tint(object.material);
  });
  return { center, radius, amount };
}

async function loadModel() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const embedded = document.querySelector("#portfolio-model");
  if (!embedded) return loader.loadAsync("./assets/avatar.glb");
  const decoded = atob(embedded.textContent.trim());
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
  return loader.parseAsync(bytes.buffer, "");
}

window.startPortfolioScene = async () => {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const model = (await loadModel()).scene;

  const hero = document.querySelector(".hero");
  const stage = document.querySelector("#stage");
  const intro = document.querySelector(".hero-name");
  const focus = document.querySelector(".hero-focus");
  const side = document.querySelector(".side-copy");
  const halo = document.querySelector("#cursor-halo");
  const status = document.querySelector("#scene-status");
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.45));
  renderer.setClearAlpha(0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(model, new THREE.HemisphereLight(0xf2edff, 0xa393b3, 1.85));
  const key = new THREE.DirectionalLight(0xffeee9, 2.25);
  key.position.set(-3.5, 7.5, 5);
  const rim = new THREE.DirectionalLight(0xe58ad2, 2.2);
  rim.position.set(3.0, 5.9, -3.4);
  const violet = new THREE.DirectionalLight(0xb6a0ff, 1.3);
  violet.position.set(-3, 5, -1.6);
  scene.add(key, rim, violet);

  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 65);
  const controls = createCharacterControls(model);
  const frame = createCharacterScrollFraming(camera, controls);
  const light = addCursorLight(controls.head.parent);
  const headCenter = new THREE.Vector3();
  const edge = new THREE.Vector3();
  const right = new THREE.Vector3();
  let rect, width, height;
  let pointer;
  let pointerActive = false;
  let idleTimer;
  let visualScroll = window.scrollY;
  let lastActual = -1;
  let previous = performance.now();
  let inView = true;
  let paint = true;
  let copyVisible = false;
  let homeVisible = true;
  let lastStatus;

  function hidePointer() {
    pointerActive = false;
    hero.classList.remove("lens-active");
    halo.classList.remove("visible");
    if (pointer?.touch && rect) {
      controls.setScreenPointer(rect.right + rect.width, rect.bottom + rect.height);
    }
  }

  function point(event) {
    pointer = { x: event.clientX, y: event.clientY, touch: event.pointerType === "touch" };
    pointerActive = true;
    halo.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;
    halo.classList.add("visible");
    hero.classList.add("lens-active");
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(hidePointer, 1200);
    controls.setScreenPointer(pointer.x, pointer.y);
  }
  hero.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch") point(event);
  }, { passive: true });
  hero.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch" && !event.target.closest("a, button")) point(event);
  }, { passive: true });
  hero.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "touch") return;
    hidePointer();
    if (rect) controls.setScreenPointer(rect.right + rect.width, rect.bottom + rect.height);
  });
  window.addEventListener("blur", hidePointer);
  let lastScroll = window.scrollY;
  window.addEventListener("scroll", () => {
    if (inView) controls.addScroll(window.scrollY - lastScroll);
    lastScroll = window.scrollY;
  }, { passive: true });

  function frameScroll(actual) {
    lastActual = actual;
    const state = frame({ scrollY: actual, visualScrollY: visualScroll, homeHeight: hero.clientHeight, width, height });
    hero.style.setProperty("--home-opacity", state.homeOpacity.toFixed(3));
    hero.style.setProperty("--side-opacity", state.sideOpacity.toFixed(3));
    hero.style.setProperty("--copy-shift", `${18 * (1 - state.sideOpacity)}px`);
    hero.dataset.view = state.pastHome ? "side" : "home";
    const visible = state.sideOpacity > 0.04;
    if (visible !== copyVisible) {
      side.inert = !visible;
      side.setAttribute("aria-hidden", String(!visible));
      copyVisible = visible;
    }
    const showHome = state.homeOpacity > 0.04;
    if (showHome !== homeVisible) {
      intro.inert = !showHome;
      focus.inert = !showHome;
      homeVisible = showHome;
    }
    camera.updateMatrixWorld();
    controls.head.getWorldPosition(headCenter);
    headCenter.y += 0.88;
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    edge.copy(headCenter).add(right).project(camera);
    headCenter.project(camera);
    controls.setPointerRegion({
      x: rect.left + (headCenter.x + 1) * width * 0.5,
      y: rect.top + (1 - headCenter.y) * height * 0.5,
      radius: Math.min(Math.abs(edge.x - headCenter.x) * width * 2.6, height * 0.7),
      sensitivity: 1.8,
    });
  }

  function fit() {
    rect = renderer.domElement.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    frameScroll(window.scrollY);
    paint = true;
  }

  // Compile and draw before swapping the poster out.
  fit();
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  document.documentElement.classList.add("live-3d");
  new ResizeObserver(fit).observe(stage);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (!inView) hidePointer();
    else paint = true;
  }).observe(hero);
  fit();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (!inView) return;
    const actual = window.scrollY;
    const moving = actual !== lastActual || Math.abs(actual - visualScroll) > 0.12;
    if (moving) {
      visualScroll = motion.matches || Math.abs(actual - visualScroll) < 0.17
        ? actual : visualScroll + (actual - visualScroll) * (1 - Math.exp(-12 * dt));
      rect = renderer.domElement.getBoundingClientRect();
      frameScroll(actual);
    }
    const priorX = controls.head.rotation.x;
    const priorY = controls.head.rotation.y;
    const wasTyping = controls.typing;
    controls.update(dt);
    const label = controls.typing ? "Typing" : "3D active";
    if (label !== lastStatus) {
      status.textContent = label;
      lastStatus = label;
    }
    const glowUntil = light.amount.value > 0.001;
    if (pointer && (pointerActive || glowUntil)) {
      const ratio = renderer.getPixelRatio();
      light.center.value.set((pointer.x - rect.left) * ratio, (rect.bottom - pointer.y) * ratio);
      light.radius.value = Math.min(175, Math.max(95, width * 0.13)) * ratio;
      light.amount.value += (Number(pointerActive) - light.amount.value) * (1 - Math.exp(-8 * dt));
    }
    if (paint || moving || pointerActive || glowUntil || wasTyping || controls.typing
        || Math.abs(priorY - controls.head.rotation.y) + Math.abs(priorX - controls.head.rotation.x) > 0.0001) {
      renderer.render(scene, camera);
      paint = false;
    }
  });
  return true;
};
