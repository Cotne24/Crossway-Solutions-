const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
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

function renderYard(frame, dockBox, narrow) {
  const { progress, top } = frame;
  const { width, left, bottom, depth, cargoAspect, loaderStart } = dockBox;
  const cargoWidth = width * 0.33075;
  const cargoHeight = cargoWidth * cargoAspect;
  const deckHeight = width * 0.45 * 319 / 1600 * 0.29;
  const approach = glide(0.006, 0.212, progress);
  const settle = glide(0.169, 0.214, progress) - glide(0.214, 0.258, progress);
  const lift = glide(0.237, 0.39, progress);
  const traverse = glide(0.33, 0.555, progress);
  const reverse = glide(0.19, 0.59, progress);
  const lower = glide(0.59, 0.74, progress);
  const leave = glide(0.77, 1, progress);

  const parkedX = width * 0.30;
  const scale = narrow ? 1.26 : 1;
  const length = width * 0.45 * scale;
  const exitCenter = frame.width + length * 0.52;
  const exitX = width + (exitCenter - left - width) / scale - width * 0.225;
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
  const cameraX = narrow ? width * 0.09 * traverse * (1 - leave) : 0;

  setValues(yard, {
    "--stack-x": px(width * 0.30 * glide(0.25, 0.48, progress)),
    "--stack-opacity": 1 - ease(0.28, 0.49, progress),
    "--loader-x": px(loaderX - loaderStart),
    "--loader-pitch": `${settle * 0.65}deg`,
    "--loader-boom-rotation": `${armRotation}rad`,
    "--cargo-x": px(cargoX - startingCargoX),
    "--cargo-y": px(cargoShift),
    "--cargo-tilt": `${sway * 0.85}deg`,
    "--dock-camera": px(cameraX),
    "--yard-progress": progress,
    "--loose-load": loaded ? 0 : 1,
  });

  return {
    x: left + width + (truckX + width * 0.225 + cameraX - width) * scale,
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

function renderRoad(frame, narrow, ratio, arrival) {
  const { progress, width, height, top, inset } = frame;
  const visibleHeight = height - inset;
  const roadWidth = narrow ? Math.max(55, width * 0.165) : Math.min(width * 0.143, visibleHeight * 0.24);
  const length = Math.min(visibleHeight * 0.236, roadWidth * (narrow ? 1.8 : 1.5), narrow ? 145 : 254);
  const radius = Math.max(length * 0.9, roadWidth * 0.8);
  const laneOffset = roadWidth * 0.25;
  const laneRadius = radius - laneOffset;
  const entryCenter = width * (narrow ? 0.87 : 0.88);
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
  const pan = glide(0.31, 0.68, progress);
  const center = mix(entryCenter, width * (narrow ? 0.103 : 0.5), pan);
  const openingY = visibleHeight * 0.17;
  const cameraLift = openingY + radius + roadWidth * 0.52;
  const roadY = inset + openingY - cameraLift * ease(0, cameraLift * 1.6, verticalTravel);
  const turnX = center - radius;
  const turnY = roadY + radius;
  const roadOpacity = ease(0.08, 0.88, arrival);
  const frameKey = [width, height, inset, ratio, progress, roadOpacity, roadPalette.fill, roadPalette.divider].join(":");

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
  const mapOut = glide(0.38, 0.53, progress);
  const mapOpacity = mapIn * (1 - mapOut);
  const copy = glide(0.55, 0.70, progress);
  const readingOffset = Math.max(0, inset - 35) * (1 - glide(0.74, 0.98, progress));
  const mapClearance = narrow ? radius + 14 : roadWidth * 0.5 + 22;

  setValues(road, {
    "--road-content": copy,
    "--road-content-y": px((1 - copy) * 21 + readingOffset),
    "--coverage-opacity": mapOpacity,
    "--coverage-top": px(Math.max(inset + visibleHeight * 0.29, roadY + mapClearance)),
    "--coverage-road-inset": px(width - center + roadWidth * 0.5),
    "--coverage-y": px((1 - mapIn) * 14 - mapOut * 12),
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
  const { viewport, landTop, dockBox, narrow, ratio } = measurements;
  const dockPose = renderYard(yardFrame, dockBox, narrow);
  const approachTop = Math.min(viewport * 0.82, yardFrame.height - 4);
  const roadEntry = clamp((approachTop - roadFrame.boundsTop) / (approachTop - roadFrame.stickyTop));
  const roadPose = renderRoad(roadFrame, narrow, ratio, roadEntry);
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

function renderOcean(frame, viewport, narrow) {
  const { progress, boundsTop, inset } = frame;
  const approach = 0.52 * ease(0.23, 1, 1 - boundsTop / viewport);
  const opening = mix(approach, 1, ease(0, 0.17, progress));
  const left = narrow ? 0.02 : 0.4285;
  const right = narrow ? 0.8145 : 0.4285;
  const zoomOut = ease(0, 0.34, progress);
  const departure = glide(0.61, 0.85, progress);
  const copyIn = glide(0.10, 0.27, progress);
  const copyOut = glide(0.59, 0.71, progress);
  const readingOffset = Math.max(0, inset - 35) * (1 - glide(0.44, 0.59, progress));
  const closingCloudStart = 0.85;
  const closing = progress >= closingCloudStart;
  const crossing = closing
    ? glide(closingCloudStart, 0.99, progress)
    : ease(0.585, closingCloudStart, progress);
  const clouds = closing
    ? ease(closingCloudStart, 0.95, progress)
    : ease(0.585, 0.71, progress) * (1 - ease(0.76, closingCloudStart, progress));
  const flight = glide(0.655, 0.997, progress);

  setValues(ocean, {
    "--water-left": percent(left * (1 - opening)),
    "--water-right": percent(right * (1 - opening)),
    "--water-corner": px(36 * Math.sin(opening * Math.PI)),
    "--ocean-zoom": mix(mix(2.28, 0.6, zoomOut), 0.43, departure),
    "--ship-y": percent(-0.12 * departure),
    "--ocean-copy": copyIn * (1 - copyOut),
    "--ocean-copy-y": px((1 - copyIn) * 21 - copyOut * 12 + readingOffset),
    "--sky-coverage": glide(0.65, 0.82, progress),
    "--sky-drift": percent(mix(0.024, -0.024, flight)),
    "--plane-x": percent(mix(-0.77, 0.66, flight)),
    "--plane-y": percent(mix(0.07, -0.078, flight)),
    "--plane-angle": `${mix(2, -9, flight)}deg`,
    "--plane-opacity": 1 - glide(0.905, 0.98, progress),
    "--cloud-coverage": clouds,
    "--cloud-x": percent(closing ? mix(0.37, -0.24, crossing) : mix(-0.34, 0.21, crossing)),
    "--cloud-y": percent(closing ? mix(0.04, -0.24, crossing) : mix(-0.34, 0.14, crossing)),
    "--cloud-scale": mix(0.92, 1.2, crossing),
    "--shipment-blend": glide(0.89, 1, progress),
  });
}

const scenes = [yard, road, ocean].map(section => ({
  section,
  stage: section.querySelector(".scene-stage"),
}));

let animationFrame = null;
let previousTime = null;
let displayScroll = null;

function requestFrame() {
  if (animationFrame === null) animationFrame = requestAnimationFrame(updateMotion);
}

function updateMotion(time) {
  animationFrame = null;
  const viewport = window.innerHeight;
  const targetScroll = window.scrollY;
  const elapsed = previousTime === null ? 16 : Math.min(time - previousTime, 40);
  const blend = 1 - Math.exp(-elapsed / 63);
  previousTime = time;

  displayScroll = displayScroll === null || Math.abs(displayScroll - targetScroll) > viewport * 1.2
    ? targetScroll
    : mix(displayScroll, targetScroll, blend);
  if (Math.abs(targetScroll - displayScroll) < 0.4) displayScroll = targetScroll;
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

  const narrow = frames[0].width <= 700;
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
    narrow,
    ratio: Math.min(window.devicePixelRatio || 1, narrow ? 1.35 : 2),
  };

  const [yardFrame, roadFrame, oceanFrame] = frames;
  const roadInView = roadFrame.top < viewport && roadFrame.top + roadFrame.height > 0;
  const recoloringRoad = roadInView && document.documentElement.classList.contains("theme-changing");
  if (recoloringRoad) roadPalette = readRoadPalette();

  renderLandTruck(yardFrame, roadFrame, measurements);
  renderOcean(oceanFrame, viewport, measurements.narrow);

  if (displayScroll !== targetScroll || recoloringRoad) requestFrame();
}

const revealObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add("is-visible");
    revealObserver.unobserve(entry.target);
  }
}, { threshold: 0.08 });

function syncMotionPreference() {
  const enabled = !motionPreference.matches && roadContext !== null;
  document.documentElement.classList.toggle("motion-on", enabled);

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
motionPreference.addEventListener("change", syncMotionPreference);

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
const briefDialog = document.querySelector("#brief-dialog");
const preview = briefDialog.querySelector("textarea");
const copyStatus = briefDialog.querySelector('[role="status"]');

shipmentForm.querySelector(".swap-route").addEventListener("click", () => {
  const { pickup, delivery } = shipmentForm.elements;
  [pickup.value, delivery.value] = [delivery.value, pickup.value];
  for (const field of [pickup, delivery]) field.setCustomValidity("");
  formStatus.textContent = "";
  pickup.focus();
});

briefDialog.querySelector("#copy-brief").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(preview.value);
    copyStatus.textContent = activeTranslation.copied;
  } catch {
    preview.focus();
    preview.select();
    copyStatus.textContent = activeTranslation.manualCopy;
  }
});

shipmentForm.addEventListener("input", (event) => {
  event.target.setCustomValidity("");
  formStatus.textContent = "";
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

  const mode = fields.get("mode");
  if (event.submitter?.value === "send" || !event.submitter) {
    sendRequest({pickup, delivery, cargo, timing, contact, mode, lang:document.documentElement.lang});
    return;
  }
  const lines = [
    activeTranslation.briefTitle,
    activeTranslation[mode],
    "",
    `${activeTranslation.pickup}: ${pickup}`,
    `${activeTranslation.delivery}: ${delivery}`,
    "",
    activeTranslation.cargo,
    cargo,
  ];
  if (timing) lines.push("", `${activeTranslation.timing}: ${timing}`);
  if (contact) lines.push("", `${activeTranslation.contactDetail}: ${contact}`);

  if (event.submitter.value !== "download") {
    preview.value = lines.join("\n");
    copyStatus.textContent = "";
    formStatus.textContent = "";
    setChatLinks(briefDialog, preview.value);
    briefDialog.showModal();
    if (event.submitter.value === "wa") {
      briefDialog.querySelector("[data-chat]").focus();
    }
    return;
  }

  const brief = new Blob([lines.join("\n") + "\n"], { type: "text/plain;charset=utf-8" });
  const briefUrl = URL.createObjectURL(brief);
  const download = document.createElement("a");
  download.href = briefUrl;
  download.download = "crossway-shipment-brief.txt";
  download.click();

  setTimeout(() => URL.revokeObjectURL(briefUrl), 1000);
  formStatus.textContent = activeTranslation.briefReady;
});
