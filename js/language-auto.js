// Opens each page in the visitor's language, using the page's own hreflang links. Most pages exist in
// French and English; the loyalty card pages also exist in Spanish, Italian and German.
// Loaded in <head> after those links and without defer, so the wrong language never flashes.
// A language the visitor picked always wins over the browser setting.
// Search engines are never redirected: they must be able to index both versions.
(function () {
  "use strict";

  var KEY = "sb-language";
  var LANGUAGES = ["fr", "en", "es", "it", "de"];
  var current = (document.documentElement.lang || "fr").toLowerCase().slice(0, 2);

  function store(type, key, value) {
    try {
      if (value === undefined) return window[type].getItem(key);
      value === null ? window[type].removeItem(key) : window[type].setItem(key, value);
    } catch (error) {}
    return null;
  }

  function pathFor(language) {
    var link = document.querySelector('link[rel="alternate"][hreflang="' + language + '"]');
    return link ? new URL(link.href).pathname : null;
  }

  // The first browser language this page exists in; English otherwise.
  function detect() {
    var locales = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    for (var i = 0; i < locales.length; i += 1) {
      var code = String(locales[i]).toLowerCase().split("-")[0];
      if (code === current || (LANGUAGES.indexOf(code) > -1 && pathFor(code))) return code;
    }
    return "en";
  }

  var saved = store("localStorage", KEY);
  if (LANGUAGES.indexOf(saved) < 0) saved = null;

  window.sbLanguage = {
    pathFor: pathFor,
    save: function (language) { store("localStorage", KEY, language); },
    // True on the page reached through an automatic switch.
    switched: false
  };

  // Links such as "Read in English" are a choice: remember it, or the next page would switch back.
  document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest("a[hreflang]");
    if (link && LANGUAGES.indexOf(link.getAttribute("hreflang")) < 0) link = null;
    if (link) window.sbLanguage.save(link.getAttribute("hreflang"));
  });

  // After a switch, document.referrer is our own page: restore where the visitor really came from.
  var switchedFrom = store("sessionStorage", "sb-language-switched");
  if (switchedFrom !== null) {
    store("sessionStorage", "sb-language-switched", null);
    window.sbLanguage.switched = true;
    try { Object.defineProperty(document, "referrer", { value: switchedFrom, configurable: true }); } catch (error) {}
  }

  if (/bot|crawl|spider|slurp|google-|googleother|lighthouse|facebookexternalhit|whatsapp|preview|embed|-user\//i.test(navigator.userAgent)) return;

  // Stamup (stamup.app) never switches language on its own: https://stamup.app/ is its main page.
  // Visitors change language with the links in the footer.
  if (/(^|\.)stamup\.app$/i.test(window.location.hostname)) return;

  // A saved language this page does not exist in (Spanish on a French-only page) falls back to the browser's.
  var preferred = saved && (saved === current || pathFor(saved)) ? saved : detect();
  var target = preferred !== current && pathFor(preferred);
  if (!target || target === window.location.pathname) return;
  store("sessionStorage", "sb-language-switched", document.referrer);
  window.location.replace(target + window.location.search + window.location.hash);
})();
