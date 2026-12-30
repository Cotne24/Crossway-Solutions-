const coverageMap = document.querySelector(".coverage-map");
const coverageShapes = coverageMap.querySelector(".coverage-shapes");
const coverageLeaders = coverageMap.querySelector(".coverage-leaders");
const coveragePin = coverageMap.querySelector(".coverage-pin");
const coverageFlags = coverageMap.querySelector(".coverage-flags");
const coverageCountry = document.querySelector("#coverage-country");
const coverageStatus = document.querySelector(".coverage-status");
const coverageControl = coverageCountry.parentElement;
const svgNamespace = "http://www.w3.org/2000/svg";
const flagPositions = {
  AM: [321, 373], AZ: [390, 298], BY: [244, 151], CN: [653, 322],
  DE: [70, 167], ES: [45, 341], GE: [300, 220], IT: [142, 340],
  KZ: [442, 222], PL: [157, 129], RU: [569, 124], TR: [230, 358],
};

function mapElement(name, attributes = {}) {
  const element = document.createElementNS(svgNamespace, name);
  for (const [attribute, value] of Object.entries(attributes)) element.setAttribute(attribute, value);
  return element;
}

function addFlag(code, [anchorX, anchorY]) {
  const [x, y] = flagPositions[code];
  coverageLeaders.append(
    mapElement("line", { x1: anchorX, y1: anchorY, x2: x, y2: y }),
    mapElement("circle", { cx: anchorX, cy: anchorY, r: 3 }),
  );

  const flag = mapElement("g", { class: "coverage-flag", transform: `translate(${x} ${y})`, "data-country": code });
  flag.append(
    mapElement("title"),
    mapElement("rect", { class: "coverage-flag-hit", x: -42, y: -34, width: 84, height: 68 }),
    mapElement("rect", { class: "coverage-flag-frame", x: -32, y: -21, width: 64, height: 42, rx: 5 }),
    mapElement("image", { x: -28, y: -17, width: 56, height: 34, href: `assets/coverage-flags/${code.toLowerCase()}.png` }),
  );
  coverageFlags.append(flag);
  return flag;
}

// Keep the native country picker available even when the map cannot load.
function countryStep(step, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "country-step";
  button.dataset.label = label;
  button.setAttribute("aria-label", activeTranslation[label]);
  button.setAttribute("aria-controls", coverageCountry.id);
  button.addEventListener("click", () => {
    const count = coverageCountry.length;
    coverageCountry.selectedIndex = (coverageCountry.selectedIndex + step + count) % count;
    coverageCountry.dispatchEvent(new Event("change", { bubbles: true }));
    coverageStatus.value = coverageCountry.selectedOptions[0].textContent;
  });
  return button;
}

coverageControl.prepend(countryStep(-1, "previousCountry"));
coverageControl.append(countryStep(1, "nextCountry"));

async function drawCoverageMap() {
  const response = await fetch("assets/coverage-map.json", { priority: "low" });
  if (!response.ok) throw new Error("The coverage map could not be loaded.");

  const { base, countries } = await response.json();
  const countryPaths = new Map();
  const countryFlags = new Map();
  const marker = mapElement("g", { class: "country-marker" });
  const markerImage = mapElement("image", { x: -37, y: -89, width: 74, height: 46 });
  marker.append(
    mapElement("path", { d: "M-11 -38 L0 -22 L11 -38" }),
    mapElement("rect", { x: -44, y: -96, width: 88, height: 60, rx: 9 }),
    markerImage,
  );
  coveragePin.append(marker);
  coverageShapes.append(mapElement("path", { class: "coverage-land", d: base }));

  for (const [code, [outline, anchor]] of Object.entries(countries)) {
    const path = mapElement("path", { class: "coverage-country", d: outline, "data-country": code });
    countryPaths.set(code, path);
    countryFlags.set(code, addFlag(code, anchor));
    coverageShapes.append(path);
  }

  function updateFlagLabels() {
    for (const option of coverageCountry.options) {
      countryFlags.get(option.value).querySelector("title").textContent = option.textContent.trim();
    }
  }

  updateFlagLabels();
  new MutationObserver(updateFlagLabels).observe(document.documentElement, { attributeFilter: ["lang"] });

  let activeCode;
  function selectCountry(announce = false) {
    const code = coverageCountry.value;
    const [x, y] = countries[code][1];
    countryPaths.get(activeCode)?.classList.remove("is-selected");
    countryFlags.get(activeCode)?.classList.remove("is-selected");
    countryPaths.get(code).classList.add("is-selected");
    countryFlags.get(code).classList.add("is-selected");
    activeCode = code;
    markerImage.setAttribute("href", countryFlags.get(code).querySelector("image").getAttribute("href"));
    coveragePin.style.transform = `translate(${x}px, ${y}px)`;
    if (announce) coverageStatus.value = coverageCountry.selectedOptions[0].textContent;
  }

  coverageCountry.addEventListener("change", () => selectCountry());
  coverageMap.addEventListener("click", event => {
    const country = event.target.closest("[data-country]");
    if (!country) return;
    coverageCountry.value = country.dataset.country;
    selectCountry(true);
  });

  selectCountry();
  coverageMap.classList.add("is-ready");
}

drawCoverageMap().catch(() => {
  coverageMap.hidden = true;
});
