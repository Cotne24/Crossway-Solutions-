const { readFileSync } = require("node:fs");
const translations = require("./translations");
const template = readFileSync(__dirname + "/index.html", "utf8");
const languages = Object.keys(translations);
const address = (origin, lang) =>
  origin + "/" + (lang === "ka" ? "" : "?lang=" + lang);
const escape = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");

function homePage(language, origin) {
  const lang = languages.includes(language) ? language : "ka";
  const copy = translations[lang];
  const metadata = [
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="' + escape(copy.title) + '">',
    '<meta property="og:description" content="' +
      escape(copy.description) +
      '">',
  ];
  if (origin) {
    const url = address(origin, lang);
    metadata.push(
      '<link rel="canonical" href="' + url + '">',
      ...languages.map(
        (code) =>
          '<link rel="alternate" hreflang="' +
          code +
          '" href="' +
          address(origin, code) +
          '">',
      ),
      '<link rel="alternate" hreflang="x-default" href="' + origin + '/">',
      '<meta property="og:url" content="' + url + '">',
      '<meta property="og:image" content="' +
        origin +
        '/assets/crossway-logo.webp">',
    );
  }
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Crossway Solutions",
    ...(origin && {
      url: origin + "/",
      logo: origin + "/assets/crossway-logo.webp",
    }),
    contactPoint: ["+995596101024", "+995555308060"].map((telephone) => ({
      "@type": "ContactPoint",
      telephone,
      contactType: "sales",
      availableLanguage: languages,
    })),
  };
  metadata.push(
    '<script type="application/ld+json">' +
      JSON.stringify(organization) +
      "</script>",
  );
  return template
    .replace('lang="ka"', 'lang="' + lang + '"')
    .replace(/<title>.*?<\/title>/, "<title>" + escape(copy.title) + "</title>")
    .replace(
      /name="description" content="[^"]*"/,
      'name="description" content="' + escape(copy.description) + '"',
    )
    .replace(
      /(data-copy="(\w+)"[^>]*>)[^<]*/g,
      (_, tag, key) => tag + escape(copy[key]),
    )
    .replace("<!-- search-metadata -->", metadata.join("\n  "));
}

function sitemap(origin) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    languages
      .map((lang) => "<url><loc>" + address(origin, lang) + "</loc></url>")
      .join("") +
    "</urlset>"
  );
}
module.exports = { homePage, sitemap };
