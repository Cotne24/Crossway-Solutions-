const sectionNavigation = document.querySelector(".navigation");
const navigationMenu = sectionNavigation.querySelector(".navigation-menu");
const navigationToggle = navigationMenu.querySelector(".navigation-toggle");
const servicesMenu = sectionNavigation.querySelector(".services-menu");
const servicesToggle = servicesMenu.querySelector("summary");
const compactNavigation = window.matchMedia("(max-width: 960px)");

function closeSectionMenus() {
  servicesMenu.open = false;
  navigationMenu.open = !compactNavigation.matches;
}

closeSectionMenus();
compactNavigation.addEventListener("change", closeSectionMenus);

navigationMenu.addEventListener("toggle", () => {
  if (!navigationMenu.open) servicesMenu.open = false;
});

sectionNavigation.addEventListener("click", event => {
  if (event.target.closest("a[href]")) closeSectionMenus();
});

document.addEventListener("click", event => {
  if (!sectionNavigation.contains(event.target)) closeSectionMenus();
});

sectionNavigation.addEventListener("focusout", event => {
  if (!event.relatedTarget) return;
  if (!sectionNavigation.contains(event.relatedTarget)) closeSectionMenus();
  else if (!servicesMenu.contains(event.relatedTarget)) servicesMenu.open = false;
});

sectionNavigation.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  if (servicesMenu.open) {
    servicesMenu.open = false;
    servicesToggle.focus();
  } else if (compactNavigation.matches && navigationMenu.open) {
    navigationMenu.open = false;
    navigationToggle.focus();
  } else {
    return;
  }
  event.preventDefault();
});

const themeToggle = document.querySelector("#site-theme");
const themeColor = document.querySelector('meta[name="theme-color"]');
const themeMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");
let themeTransitionTimer;

function syncThemeButton() {
  const dark = document.documentElement.dataset.theme === "dark";
  themeToggle.setAttribute("aria-pressed", String(dark));
  themeColor.content = dark ? "#111c2b" : "#f6faf9";
}

syncThemeButton();
themeToggle.addEventListener("click", () => {
  const root = document.documentElement;
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  window.clearTimeout(themeTransitionTimer);
  root.classList.toggle("theme-changing", themeMotion.matches);
  root.dataset.theme = theme;
  try { localStorage.setItem("crossway-theme", theme); } catch {}
  syncThemeButton();
  window.dispatchEvent(new Event("crosswaythemechange"));

  if (themeMotion.matches) {
    themeTransitionTimer = window.setTimeout(() => {
      root.classList.remove("theme-changing");
      window.dispatchEvent(new Event("crosswaythemechange"));
    }, 540);
  }
});
