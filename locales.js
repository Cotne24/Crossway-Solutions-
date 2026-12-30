const languageControl = document.querySelector("#site-language");
const languageSummary = languageControl.querySelector("summary");
const languageOptions = languageControl.querySelectorAll("a[hreflang]");
const currentLanguage = document.querySelector("#language-current");
const currentFlag = languageSummary.querySelector(".language-flag");
let activeTranslation = translations[defaultLanguage];

function setLanguage(language) {
  const selected = Object.hasOwn(translations, language) ? language : defaultLanguage;
  activeTranslation = translations[selected];
  document.documentElement.lang = selected;
  document.title = activeTranslation.title;
  document.querySelector('meta[name="description"]').content = activeTranslation.description;
  const canonical = document.querySelector('link[rel="canonical"]');
  const alternate = document.querySelector('link[hreflang="'+selected+'"]');
  if (canonical && alternate) canonical.href = alternate.href;
  currentFlag.dataset.flag = selected;
  const activeOption = languageControl.querySelector(`a[hreflang="${selected}"]`);
  currentLanguage.textContent = activeOption.textContent.trim();
  currentLanguage.lang = selected;

  for (const option of languageOptions) {
    option.setAttribute("aria-current", String(option === activeOption));
  }

  for (const element of document.querySelectorAll("[data-copy]")) {
    element.textContent = activeTranslation[element.dataset.copy];
  }

  for (const [key, attribute] of [["label", "aria-label"], ["placeholder", "placeholder"], ["alt", "alt"]]) {
    for (const element of document.querySelectorAll(`[data-${key}]`)) {
      element.setAttribute(attribute, activeTranslation[element.dataset[key]]);
    }
  }

  document.dispatchEvent(new Event("crosswaylanguage"));
  const status = document.querySelector("#form-status");
  status.textContent = "";
  for (const field of document.querySelectorAll("#shipment-form input, #shipment-form textarea")) {
    field.setCustomValidity("");
  }
}

setLanguage(new URL(window.location.href).searchParams.get("lang"));

languageControl.addEventListener("click", event => {
  const option = event.target.closest("a[hreflang]");
  if (!option || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

  event.preventDefault();
  const url = new URL(window.location.href);
  const selected = option.hreflang;
  url.searchParams.set("lang", selected);
  window.history.replaceState(null, "", url);
  setLanguage(selected);
  languageControl.open = false;
  languageSummary.focus({ preventScroll: true });
});

languageControl.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !languageControl.open) return;
  event.preventDefault();
  languageControl.open = false;
  languageSummary.focus({ preventScroll: true });
});

document.addEventListener("click", event => {
  if (!languageControl.contains(event.target)) languageControl.open = false;
});
