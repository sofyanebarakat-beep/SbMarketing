// Opens each page in the visitor's language (French or English), using the page's own hreflang links.
// Loaded in <head> after those links and without defer, so the wrong language never flashes.
// A language the visitor picked always wins over the browser setting.
// Search engines are never redirected: they must be able to index both versions.
(function () {
  "use strict";

  var KEY = "sb-language";
  var current = document.documentElement.lang.toLowerCase().indexOf("en") === 0 ? "en" : "fr";

  function store(type, key, value) {
    try {
      if (value === undefined) return window[type].getItem(key);
      value === null ? window[type].removeItem(key) : window[type].setItem(key, value);
    } catch (error) {}
    return null;
  }

  function detect() {
    var locales = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    for (var i = 0; i < locales.length; i += 1) {
      var code = String(locales[i]).toLowerCase().split("-")[0];
      if (code === "fr" || code === "en") return code;
    }
    return "en";
  }

  function pathFor(language) {
    var link = document.querySelector('link[rel="alternate"][hreflang="' + language + '"]');
    return link ? new URL(link.href).pathname : null;
  }

  var saved = store("localStorage", KEY);
  if (saved !== "fr" && saved !== "en") saved = null;

  window.sbLanguage = {
    pathFor: pathFor,
    save: function (language) { store("localStorage", KEY, language); },
    // True on the page reached through an automatic switch.
    switched: false
  };

  // Links such as "Read in English" are a choice: remember it, or the next page would switch back.
  document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest('a[hreflang="fr"], a[hreflang="en"]');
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

  var preferred = saved || detect();
  var target = preferred !== current && pathFor(preferred);
  if (!target || target === window.location.pathname) return;
  store("sessionStorage", "sb-language-switched", document.referrer);
  window.location.replace(target + window.location.search + window.location.hash);
})();
