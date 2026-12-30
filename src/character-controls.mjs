const typingOrder = [
  "LeftIndex", "RightMiddle", "LeftMiddle", "RightIndex",
  "RightRing", "LeftRing", "LeftThumb", "RightPinky",
  "LeftPinky", "RightThumb",
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const ease = (value) => value * value * (3 - 2 * value);

/**
 * Control the exported character. Set pointer coordinates in [-1, 1],
 * feed scroll distances in pixels, and call update with seconds each frame.
 */
export function createCharacterControls(model, {
  yawRange = 0.63,
  pitchRange = 0.32,
  rollRange = 0.05,
} = {}) {
  const head = model.getObjectByName("HeadPivot");
  if (!head) throw new Error("Character GLB is missing HeadPivot.");
  head.rotation.reorder("YXZ");
  const neutral = head.rotation.clone();
  const channels = new Map(typingOrder.map((name) => [name, []]));

  model.traverse((object) => {
    if (!object.morphTargetDictionary || !object.morphTargetInfluences) return;
    for (const [name, channel] of channels) {
      if (Object.hasOwn(object.morphTargetDictionary, name)) {
        channel.push([object.morphTargetInfluences, object.morphTargetDictionary[name]]);
      }
    }
  });

  for (const [name, channel] of channels) {
    if (!channel.length) throw new Error(`Character GLB is missing the ${name} typing control.`);
  }

  const pulseLength = 0.16;
  const active = new Map();
  let nextFinger = 0;
  let remaining = 0;
  let cooldown = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerTracking = true;
  let pointerRegion;
  let screenPointer;
  const safeYaw = clamp(yawRange, 0, Math.PI / 2 - 0.1);
  const safePitch = clamp(pitchRange, 0, 0.65);

  function setPointer(x, y) {
    if (!pointerTracking) return;
    pointerX = clamp(x, -1, 1);
    pointerY = clamp(y, -1, 1);
  }

  function setPointerTracking(enabled) {
    if (pointerTracking === enabled) return;
    pointerTracking = enabled;
    if (!enabled) {
      pointerX = 0;
      pointerY = 0;
    }
  }

  /** The circle uses viewport pixels. Sensitivity adjusts movement inside it. */
  function setPointerRegion(region) {
    pointerRegion = region;
  }

  function setScreenPointer(x, y) {
    screenPointer = { x, y };
  }

  function trackScreenPointer() {
    if (!screenPointer) return;
    if (!pointerRegion || pointerRegion.radius <= 0) {
      setPointer(0, 0);
      return;
    }
    const x = (screenPointer.x - pointerRegion.x) / pointerRegion.radius;
    const y = (pointerRegion.y - screenPointer.y) / pointerRegion.radius;
    const distance = Math.hypot(x, y);
    const feather = 1 - ease(clamp((distance - 0.86) / 0.14, 0, 1));
    const sensitivity = pointerRegion.sensitivity ?? 1;
    setPointer(x * feather * sensitivity, y * feather * sensitivity);
  }

  function addScroll(pixels) {
    if (!Number.isFinite(pixels) || pixels === 0) return;
    remaining = Math.min(5, remaining + Math.max(1, Math.abs(pixels) / 48));
  }

  function update(deltaSeconds) {
    const dt = clamp(deltaSeconds, 0, 0.05);
    const alpha = 1 - Math.exp(-11 * dt);
    trackScreenPointer();
    head.rotation.y += (neutral.y + pointerX * safeYaw - head.rotation.y) * alpha;
    head.rotation.x += (neutral.x - pointerY * safePitch - head.rotation.x) * alpha;
    head.rotation.z += (neutral.z - pointerX * rollRange - head.rotation.z) * alpha;

    cooldown -= dt;
    if (remaining >= 1 && cooldown <= 0) {
      const name = typingOrder[nextFinger];
      nextFinger = (nextFinger + 1) % typingOrder.length;
      active.set(name, 0);
      remaining -= 1;
      cooldown = 0.083;
    }

    for (const [name, age] of active) {
      const t = (age + dt) / pulseLength;
      const weight = t >= 1 ? 0 : t < 0.36 ? ease(t / 0.36) : ease((1 - t) / 0.64);
      for (const [influences, index] of channels.get(name)) influences[index] = weight;
      if (t >= 1) active.delete(name);
      else active.set(name, age + dt);
    }
  }

  /** Connect to the whole viewport. Dispose the returned listeners on unmount. */
  function connect(target = window) {
    let lastScroll = target.scrollY;
    const onPointer = (event) => {
      if (event.pointerType === "touch") return;
      setScreenPointer(event.clientX, event.clientY);
    };
    const onScroll = () => {
      const position = target.scrollY;
      addScroll(position - lastScroll);
      lastScroll = position;
    };
    const resetPointer = () => {
      screenPointer = undefined;
      setPointer(0, 0);
    };
    const onPointerOut = (event) => {
      if (event.relatedTarget === null) resetPointer();
    };
    target.addEventListener("pointermove", onPointer, { passive: true });
    target.addEventListener("pointerout", onPointerOut, { passive: true });
    target.addEventListener("scroll", onScroll, { passive: true });
    target.addEventListener("blur", resetPointer);
    return () => {
      target.removeEventListener("pointermove", onPointer);
      target.removeEventListener("pointerout", onPointerOut);
      target.removeEventListener("scroll", onScroll);
      target.removeEventListener("blur", resetPointer);
    };
  }

  return {
    head, setPointer, setScreenPointer, setPointerRegion, setPointerTracking, addScroll, update, connect,
    get typing() { return active.size > 0; },
  };
}

/**
 * Frame the model from the front during the home screen and from the
 * character's right after it. The model stays in one world transform.
 * Pass the home section height and scroll position in the same coordinates.
 */
export function createCharacterScrollFraming(camera, controls) {
  return function frame({ scrollY, visualScrollY = scrollY, homeHeight, width, height }) {
    const pastHome = scrollY >= homeHeight;
    controls.setPointerTracking(!pastHome);

    const scroll = visualScrollY / Math.max(homeHeight, 1);
    const linear = clamp(scroll / 0.88, 0, 1);
    const progress = linear * (1 + linear * (1 - linear));
    const homeOpacity = 1 - ease(clamp(scroll / 0.58, 0, 1));
    const sideOpacity = ease(clamp((scroll - 0.26) / 0.59, 0, 1))
      * (1 - ease(clamp((scroll - 1.10) / 0.60, 0, 1)));
    const belowOpacity = ease(clamp((scroll - 1.43) / 0.62, 0, 1));
    const angle = 0.10 + (-1.08 - 0.10) * progress;
    const distance = 12.4;
    const targetHeight = 4.37 + (3.20 - 4.37) * progress;
    const cameraLift = 0.88 + (2.39 - 0.88) * progress;
    camera.position.set(Math.sin(angle) * distance, targetHeight + cameraLift,
      0.45 + Math.cos(angle) * distance);
    camera.lookAt(0, targetHeight, 0.45);

    const narrow = width < 720;
    const aspect = width / height;
    const viewHeight = Math.max(4.20, 3.2 / aspect) * (1 - progress)
      + Math.max(7.5, 5.8 / aspect) * progress;
    camera.left = -viewHeight * aspect / 2;
    camera.right = viewHeight * aspect / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.setViewOffset(width, height, narrow ? 0 : width * 0.21 * progress,
      narrow ? height * 0.12 * progress : 0, width, height);
    return { pastHome, progress, homeOpacity, sideOpacity, belowOpacity };
  };
}
