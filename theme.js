(() => {
  const root = document.documentElement;
  let savedTheme;
  try { savedTheme = localStorage.getItem("crossway-theme"); } catch {}
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = savedTheme === "dark" || (!savedTheme && prefersDark) ? "dark" : "light";
})();
