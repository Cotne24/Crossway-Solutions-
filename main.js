// Keep touch scrolling native, including when a phone rotates to landscape.
const desktopMotion = window.matchMedia("(min-width: 961px) and (pointer: fine)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const header = document.querySelector(".site-header");
const land = document.querySelector(".land-journey");
const yard = document.querySelector(".yard");
const road = document.querySelector(".road-scene");
const ocean = document.querySelector(".ocean-scene");
const dock = document.querySelector(".dock");
const dockPile = dock.querySelector(".dock-pile");
const loader = dock.querySelector(".dock-loader");
const cargoImage = document.querySelector(".dock-load img");
const rig = document.querySelector(".journey-rig");
const roadArt = document.querySelector(".road-art");
const roadContext = roadArt.getContext("2d");
const revealItems = document.querySelectorAll("[data-reveal]");

const clamp = value => Math.min(Math.max(value, 0), 1);
const mix = (from, to, t) => from + (to - from) * t;
const px = value => `${value}px`;
const percent = value => `${value * 100}%`;

function ease(from, to, value) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

function glide(from, to, value) {
  const t = clamp((value - from) / (to - from));
  return t ** 3 * (10 + t * (-15 + 6 * t));
}

function setValues(element, values) {
  for (const [key, value] of Object.entries(values)) {
    if (element.style.getPropertyValue(key) !== String(value)) {
      element.style.setProperty(key, value);
    }
  }
}

function renderYard(frame, dockBox) {
  const { progress, top } = frame;
  const { width, left, bottom, depth, cargoAspect, loaderStart } = dockBox;
  const cargoWidth = width * 0.33075;
  const cargoHeight = cargoWidth * cargoAspect;
  const deckHeight = width * 0.45 * 319 / 1600 * 0.29;
  const approach = glide(0.006, 0.212, progress);
  const settle = glide(0.169, 0.214, progress) - glide(0.214, 0.258, progress);
  const lift = glide(0.237, 0.39, progress);
  const traverse = glide(0.33, 0.555, progress);
  const reverse = ease(0.17, 0.59, progress);
  const lower = glide(0.59, 0.74, progress);
  const leave = ease(0.765, 1, progress);

  const parkedX = width * 0.30;
  const length = width * 0.45;
  const exitCenter = frame.width + length * 0.52;
  const exitX = exitCenter - left - width * 0.225;
  const startingCargoX = width * 0.61;
  const loaderReach = width * 0.423;
  const openingCargoY = depth + cargoHeight;
  const truckX = mix(width * 1.05, parkedX, reverse) + leave * (exitX - parkedX);
  const cargoX = mix(startingCargoX, parkedX, traverse);
  const liftedY = openingCargoY + width * 0.031 * lift;
  const cargoY = mix(liftedY, deckHeight, lower);
  const cargoShift = openingCargoY - cargoY;
  const loaded = progress >= 0.74;
  const grip = glide(0.188, 0.233, progress) * (1 - glide(0.743, 0.823, progress));
  const armReach = width * 0.37;
  const armRotation = Math.atan2((cargoShift + width * 0.008) * grip, armReach);
  const reachChange = armReach * (Math.cos(armRotation) - 1) + width * 0.035 * Math.sin(armRotation);
  const sway = glide(0.245, 0.315, progress) - glide(0.315, 0.43, progress);
  const loaderX = mix(loaderStart, cargoX + cargoWidth / 2 - loaderReach, approach)
    - reachChange - width * 0.21 * glide(0.751, 0.995, progress);

  setValues(yard, {
    "--stack-x": px(width * 0.30 * glide(0.25, 0.48, progress)),
    "--stack-opacity": 1 - ease(0.28, 0.49, progress),
    "--loader-x": px(loaderX - loaderStart),
    "--loader-pitch": `${settle * 0.65}deg`,
    "--loader-boom-rotation": `${armRotation}rad`,
    "--cargo-x": px(cargoX - startingCargoX),
    "--cargo-y": px(cargoShift),
    "--cargo-tilt": `${sway * 0.85}deg`,
    "--loose-load": loaded ? 0 : 1,
  });

  return {
    x: left + truckX + width * 0.225,
    y: top + bottom - length * 319 / 3200,
    length,
    loaded,
  };
}

let lastRoadFrame = "";
let roadPalette = readRoadPalette();

function readRoadPalette() {
  const styles = getComputedStyle(document.documentElement);
  return {
    fill: styles.getPropertyValue("--road-fill").trim(),
    divider: styles.getPropertyValue("--road-divider").trim(),
  };
}

function distanceAlongSegment(progress, start, end, length, entrySpeed, exitSpeed) {
  const duration = end - start;
  const t = clamp((progress - start) / duration);
  const remain = 1 - t;
  return length * t * t * (3 - 2 * t)
    + duration * (entrySpeed * t * remain ** 2 - exitSpeed * t ** 2 * remain);
}

function renderRoad(frame, ratio, arrival) {
  const { progress, width, height, top, inset } = frame;
  const visibleHeight = height - inset;
  const roadWidth = Math.min(width * 0.143, visibleHeight * 0.24);
  const length = Math.min(visibleHeight * 0.236, roadWidth * 1.5, 254);
  const radius = Math.max(length * 0.9, roadWidth * 0.8);
  const laneOffset = roadWidth * 0.25;
  const laneRadius = radius - laneOffset;
  const entryCenter = width * 0.88;
  const truckStart = -length * 0.52;
  const approachLength = entryCenter - radius - truckStart;
  const bendLength = laneRadius * Math.PI / 2;
  const straightLength = visibleHeight * 0.88 + roadWidth * 0.52;
  const approachEnd = 0.38;
  const turnEnd = 0.58;
  const approachSpeed = approachLength / approachEnd;
  const bendSpeed = bendLength / (turnEnd - approachEnd);
  const straightSpeed = straightLength / (1 - turnEnd);
  const entrySpeed = Math.min(approachSpeed, bendSpeed);
  const exitSpeed = Math.min(bendSpeed, straightSpeed);
  const beforeTurn = distanceAlongSegment(progress, 0, approachEnd, approachLength, approachSpeed * 0.65, entrySpeed);
  const bendTravel = distanceAlongSegment(progress, approachEnd, turnEnd, bendLength, entrySpeed, exitSpeed);
  const afterTurn = distanceAlongSegment(progress, turnEnd, 1, straightLength, exitSpeed, straightSpeed * 0.75);
  const turnAngle = bendTravel / bendLength * Math.PI / 2;
  const verticalTravel = laneRadius * (1 - Math.cos(turnAngle)) + afterTurn;
  const pan = glide(0.34, 0.74, progress);
  const center = mix(entryCenter, width * 0.5, pan);
  const openingY = visibleHeight * 0.17;
  const cameraLift = openingY + radius + roadWidth * 0.52;
  const roadY = inset + openingY - cameraLift * ease(0, cameraLift * 1.6, verticalTravel);
  const turnX = center - radius;
  const turnY = roadY + radius;
  const roadOpacity = ease(0.08, 0.88, arrival);
  // The truck moves independently. Repaint the road only when the view changes.
  const frameKey = [width, height, ratio, center, roadY, radius, roadWidth, roadOpacity, roadPalette.fill, roadPalette.divider].join(":");

  if (frameKey !== lastRoadFrame) {
    lastRoadFrame = frameKey;
    const canvasWidth = Math.round(width * ratio);
    const canvasHeight = Math.round(height * ratio);
    if (roadArt.width !== canvasWidth || roadArt.height !== canvasHeight) {
      roadArt.width = canvasWidth;
      roadArt.height = canvasHeight;
    }
    roadContext.setTransform(ratio, 0, 0, ratio, 0, 0);
    roadContext.clearRect(0, 0, width, height);
    roadContext.globalAlpha = roadOpacity;
    roadContext.beginPath();
    roadContext.moveTo(Math.min(-width * 0.12, turnX - approachLength), roadY);
    roadContext.lineTo(turnX, roadY);
    roadContext.arc(turnX, turnY, radius, -Math.PI / 2, 0);
    roadContext.lineTo(center, height + roadWidth);
    roadContext.lineJoin = "round";
    roadContext.setLineDash([]);
    roadContext.strokeStyle = roadPalette.fill;
    roadContext.lineWidth = roadWidth;
    roadContext.stroke();
    roadContext.setLineDash([10, 12]);
    roadContext.strokeStyle = roadPalette.divider;
    roadContext.lineWidth = 1;
    roadContext.stroke();
    roadContext.globalAlpha = 1;
  }

  const mapIn = glide(0.2, 0.94, arrival);
  const mapOut = ease(0.31, 0.50, progress);
  const mapOpacity = mapIn * (1 - mapOut);
  const copy = ease(0.50, 0.72, progress);
  const readingOffset = Math.max(0, inset - 35) * (1 - glide(0.74, 0.98, progress));
  const mapClearance = roadWidth * 0.5 + 22;

  setValues(road, {
    "--road-content": copy,
    "--road-content-y": px((1 - copy) * 12 + readingOffset),
    "--coverage-opacity": mapOpacity,
    // Keep the map at its opening size while the road turns behind it.
    "--coverage-top": px(inset + Math.max(visibleHeight * 0.29, openingY + mapClearance)),
    "--coverage-road-inset": px(width - entryCenter + roadWidth * 0.5),
    "--coverage-y": px((1 - mapIn) * 9 - mapOut * 7),
    "--coverage-visibility": mapOpacity > 0.02 ? "visible" : "hidden",
  });

  return {
    x: turnX - approachLength + beforeTurn + laneRadius * Math.sin(turnAngle),
    y: top + roadY + laneOffset + verticalTravel,
    angle: turnAngle - Math.PI / 2,
    length,
  };
}

function renderLandTruck(yardFrame, roadFrame, measurements) {
  const { viewport, landTop, dockBox, ratio } = measurements;
  const dockPose = renderYard(yardFrame, dockBox);
  const approachTop = Math.min(viewport * 0.82, yardFrame.height - 4);
  const roadEntry = clamp((approachTop - roadFrame.boundsTop) / (approachTop - roadFrame.stickyTop));
  const roadPose = renderRoad(roadFrame, ratio, roadEntry);
  // Both views are offscreen at the cut from the yard exit to the left road entrance.
  const onRoad = roadEntry === 1;
  const { x, y, length } = onRoad ? roadPose : dockPose;
  const angle = onRoad ? roadPose.angle : -Math.PI / 2;

  setValues(rig, {
    "--rig-x": px(x),
    "--rig-y": px(y - landTop),
    "--rig-length": px(length),
    "--rig-top-width": px(length * 157 / 710),
    "--rig-opacity": ease(0.08, 0.18, yardFrame.progress) * (1 - ease(0.88, 1, roadFrame.progress)),
    "--rig-load": dockPose.loaded ? 1 : 0,
    "--rig-side": onRoad ? 0 : 1,
    "--rig-top": onRoad ? 1 : 0,
    "--rig-heading": `${angle}rad`,
    "--rig-tilt": `${angle + Math.PI / 2}rad`,
  });
}

function renderOcean(frame, viewport) {
  const { progress, boundsTop, inset } = frame;
  const approach = 0.52 * ease(0.23, 1, 1 - boundsTop / viewport);
  const opening = mix(approach, 1, ease(0, 0.21, progress));
  const waterInset = percent(0.4285 * (1 - opening));
  const zoomOut = ease(0, 0.38, progress);
  const departure = glide(0.61, 0.85, progress);
  const copyIn = ease(0.11, 0.31, progress);
  const copyOut = ease(0.56, 0.72, progress);
  const readingOffset = Math.max(0, inset - 35) * (1 - glide(0.44, 0.59, progress));
  const closingCloudStart = 0.85;
  const closing = progress >= closingCloudStart;
  const crossing = closing
    ? glide(closingCloudStart, 0.99, progress)
    : ease(0.585, closingCloudStart, progress);
  const clouds = closing
    ? ease(closingCloudStart, 0.95, progress)
    : ease(0.585, 0.71, progress) * (1 - ease(0.76, closingCloudStart, progress));
  const flight = ease(0.64, 1, progress);

  setValues(ocean, {
    "--water-left": waterInset,
    "--water-right": waterInset,
    "--water-corner": px(36 * Math.sin(opening * Math.PI)),
    // Interpolate magnification proportionally to keep the zoom visually even.
    "--ocean-zoom": mix(2.28 * (0.6 / 2.28) ** zoomOut, 0.43, departure),
    "--ship-y": percent(-0.12 * departure),
    "--ocean-copy": copyIn * (1 - copyOut),
    "--ocean-copy-y": px((1 - copyIn) * 12 - copyOut * 8 + readingOffset),
    "--sky-coverage": ease(0.64, 0.83, progress),
    "--sky-drift": percent(mix(0.024, -0.024, flight)),
    "--plane-x": percent(mix(-0.77, 0.66, flight)),
    "--plane-y": percent(mix(0.07, -0.078, flight)),
    "--plane-angle": `${mix(2, -9, flight)}deg`,
    "--plane-opacity": 1 - glide(0.905, 0.98, progress),
    "--cloud-coverage": clouds,
    "--cloud-x": percent(closing ? mix(0.37, -0.24, crossing) : mix(-0.34, 0.21, crossing)),
    "--cloud-y": percent(closing ? mix(0.04, -0.24, crossing) : mix(-0.34, 0.14, crossing)),
    "--cloud-scale": mix(0.92, 1.2, crossing),
    "--shipment-blend": ease(0.86, 1, progress),
  });
}

const scenes = [yard, road, ocean].map(section => ({
  section,
  stage: section.querySelector(".scene-stage"),
}));

let animationFrame = null;
let previousTime = null;
let displayScroll = null;
let displayVelocity = 0;

function requestFrame() {
  if (animationFrame === null) animationFrame = requestAnimationFrame(updateMotion);
}

// Critically damp only the artwork. The browser remains in charge of scrolling.
function followScroll(target, time, viewport) {
  const gap = target - displayScroll;
  if (displayScroll === null || Math.abs(gap) > viewport * 1.2 || Math.abs(gap) < 0.2) {
    displayScroll = target;
    displayVelocity = 0;
    previousTime = null;
    return;
  }

  const dt = previousTime === null ? 1000 / 60 : Math.min(time - previousTime, 50);
  const rate = 0.022; // per millisecond
  const decay = Math.exp(-rate * dt);
  // On a reversal, discard the old direction and never travel past the target.
  const speed = Math.min(Math.abs(displayVelocity), rate * Math.abs(gap));
  const velocity = displayVelocity * gap > 0 ? Math.sign(gap) * speed : 0;
  const correction = velocity - rate * gap;
  displayScroll = target + (correction * dt - gap) * decay;
  displayVelocity = (velocity - rate * correction * dt) * decay;
  previousTime = time;
}

function updateMotion(time) {
  animationFrame = null;
  const viewport = window.innerHeight;
  const targetScroll = window.scrollY;
  followScroll(targetScroll, time, viewport);
  const offset = targetScroll - displayScroll;
  const headerHeight = header.offsetHeight;

  const frames = scenes.map(({ section, stage }) => {
    const bounds = section.getBoundingClientRect();
    const height = stage.clientHeight;
    const boundsTop = bounds.top + offset;
    const stickyTop = parseFloat(getComputedStyle(stage).top);
    return {
      progress: clamp((stickyTop - boundsTop) / Math.max(1, bounds.height - height)),
      top: stage.getBoundingClientRect().top,
      boundsTop,
      stickyTop,
      height,
      inset: Math.max(0, headerHeight - stickyTop),
      width: stage.clientWidth,
    };
  });

  const measurements = {
    viewport,
    landTop: land.getBoundingClientRect().top,
    dockBox: {
      width: dock.clientWidth,
      left: dock.offsetLeft,
      bottom: dock.offsetTop + dock.clientHeight,
      depth: parseFloat(getComputedStyle(dockPile).bottom),
      cargoAspect: cargoImage.naturalHeight / cargoImage.naturalWidth || 0.215,
      loaderStart: loader.offsetLeft,
    },
    ratio: Math.min(window.devicePixelRatio || 1, 2),
  };

  const [yardFrame, roadFrame, oceanFrame] = frames;
  const roadInView = roadFrame.top < viewport && roadFrame.top + roadFrame.height > 0;
  const recoloringRoad = roadInView && document.documentElement.classList.contains("theme-changing");
  if (recoloringRoad) roadPalette = readRoadPalette();

  renderLandTruck(yardFrame, roadFrame, measurements);
  renderOcean(oceanFrame, viewport);

  if (displayScroll !== targetScroll || recoloringRoad) requestFrame();
}

const revealObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add("is-visible");
    revealObserver.unobserve(entry.target);
  }
}, { threshold: 0.08 });

// Mobile scenes run on their own clocks. Scrolling only determines visibility,
// never the position of the page, the map or a vehicle within a scene.
const mobileScenes = document.querySelectorAll(".dock, .road-graphics, .ocean-surface");
const sceneObserver = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.classList.toggle("in-view", entry.isIntersecting);
});

const motionToggle = document.createElement("button");
motionToggle.type = "button";
motionToggle.className = "motion-toggle";
document.querySelector(".yard-bottom").append(motionToggle);

function setPaused(paused) {
  document.documentElement.classList.toggle("motion-paused", paused);
  motionToggle.dataset.label = paused ? "playAnimation" : "pauseAnimation";
  motionToggle.setAttribute("aria-label", activeTranslation[motionToggle.dataset.label]);
}

setPaused(false);
motionToggle.addEventListener("click", () => {
  setPaused(!document.documentElement.classList.contains("motion-paused"));
});

function syncMotionPreference() {
  const enabled = desktopMotion.matches && !reducedMotion.matches && roadContext !== null;
  const mobile = !desktopMotion.matches && !reducedMotion.matches;
  document.documentElement.classList.toggle("motion-on", enabled);
  document.documentElement.classList.toggle("mobile-motion", mobile);
  sceneObserver.disconnect();
  for (const scene of mobileScenes) {
    if (mobile) sceneObserver.observe(scene);
    else scene.classList.remove("in-view");
  }

  if (enabled) {
    for (const item of revealItems) {
      if (!item.classList.contains("is-visible")) revealObserver.observe(item);
    }
    window.addEventListener("scroll", requestFrame, { passive: true });
    window.addEventListener("resize", requestFrame);
    requestFrame();
  } else {
    revealObserver.disconnect();
    window.removeEventListener("scroll", requestFrame);
    window.removeEventListener("resize", requestFrame);
    if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    animationFrame = null;
    previousTime = null;
    displayScroll = null;
    displayVelocity = 0;
    lastRoadFrame = "";
    for (const element of [yard, road, ocean, rig]) {
      element.removeAttribute("style");
    }
  }
}

cargoImage.addEventListener("load", () => {
  if (document.documentElement.classList.contains("motion-on")) requestFrame();
});

syncMotionPreference();
desktopMotion.addEventListener("change", syncMotionPreference);
reducedMotion.addEventListener("change", syncMotionPreference);

window.addEventListener("crosswaythemechange", () => {
  roadPalette = readRoadPalette();
  lastRoadFrame = "";
  if (document.documentElement.classList.contains("motion-on")) requestFrame();
});

const initialAnchor = document.getElementById(window.location.hash.slice(1));
if (initialAnchor?.classList.contains("scene-anchor")) {
  requestAnimationFrame(() => initialAnchor.scrollIntoView({ behavior: "instant" }));
}

const shipmentForm = document.querySelector("#shipment-form");
const formStatus = document.querySelector("#form-status");
shipmentForm.noValidate = true;

shipmentForm.addEventListener("input", (event) => {
  event.target.setCustomValidity("");
  if (ready) formStatus.textContent = "";
});

shipmentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = new FormData(shipmentForm);
  const pickup = fields.get("pickup").trim();
  const delivery = fields.get("delivery").trim();
  const cargo = fields.get("cargo").trim();
  const timing = fields.get("timing").trim();
  const contact = fields.get("contact").trim();

  for (const [name, value] of [["pickup", pickup], ["delivery", delivery], ["cargo", cargo]]) {
    if (!value) {
      const field = shipmentForm.elements.namedItem(name);
      field.setCustomValidity(activeTranslation.required);
      field.reportValidity();
      return;
    }
  }

  const dateField = shipmentForm.elements.timing;
  dateField.min = localToday();
  if (dateField.validity.badInput || dateField.validity.rangeUnderflow) {
    dateField.setCustomValidity(activeTranslation.dateError);
    dateField.reportValidity();
    return;
  }
  const mode = fields.get("mode");
  sendRequest({ pickup, delivery, cargo, timing, contact, mode, lang: document.documentElement.lang });
});
