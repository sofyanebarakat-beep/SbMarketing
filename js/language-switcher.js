(function () {
  "use strict";

  if (document.querySelector(".language-switcher")) return;

  var english = document.documentElement.lang.toLowerCase().indexOf("en") === 0;

  // Detection and the saved choice live in language-auto.js, loaded just before this file.
  var auto = window.sbLanguage;

  function goToLanguage(language) {
    auto.save(language);
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: "header_language_switch", header_action: language });
    var path = auto.pathFor(language) || (language === "en" ? "/en/" : "/");
    document.documentElement.classList.add("is-language-changing");
    window.location.assign(path + window.location.search + window.location.hash);
  }

  function createSwitcher(extraClass) {
    var group = document.createElement("div");
    group.className = "language-switcher" + (extraClass ? " " + extraClass : "");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", english ? "Choose language" : "Choisir la langue");
    group.innerHTML = '<button class="language-switcher__button" type="button" data-language="fr" aria-label="Français">FR</button><button class="language-switcher__button" type="button" data-language="en" aria-label="English">EN</button>';
    group.addEventListener("click", function (event) {
      var button = event.target.closest("[data-language]");
      if (!button || button.getAttribute("aria-pressed") === "true") return;
      goToLanguage(button.dataset.language);
    });
    return group;
  }

  var navActions = document.querySelector(".navbar2_button-wrapper");
  if (navActions) navActions.insertBefore(createSwitcher("header-language-switcher"), navActions.firstChild);

  var footerLinks = document.querySelector(".footer7_link-list");
  if (footerLinks) footerLinks.parentNode.insertBefore(createSwitcher("footer-language-switcher"), footerLinks.nextSibling);

  document.querySelectorAll("[data-language]").forEach(function (button) {
    button.setAttribute("aria-pressed", String((button.dataset.language === "en") === english));
  });

  function showAutomaticSelectionNotice() {
    if (!auto.switched) return;
    try {
      if (sessionStorage.getItem("sb-language-notice-dismissed")) return;
    } catch (error) {}

    var alternative = english ? "fr" : "en";
    var notice = document.createElement("div");
    notice.className = "language-notice";
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");
    notice.innerHTML = english
      ? '<span>We selected English based on your browser settings.</span><button type="button" class="language-notice__switch">Français</button><button type="button" class="language-notice__close" aria-label="Dismiss">×</button>'
      : '<span>Nous avons sélectionné le français selon les réglages de votre navigateur.</span><button type="button" class="language-notice__switch">English</button><button type="button" class="language-notice__close" aria-label="Fermer">×</button>';
    notice.querySelector(".language-notice__switch").addEventListener("click", function () {
      goToLanguage(alternative);
    });
    notice.querySelector(".language-notice__close").addEventListener("click", function () {
      try { sessionStorage.setItem("sb-language-notice-dismissed", "true"); } catch (error) {}
      notice.remove();
    });
    document.body.appendChild(notice);
  }

  window.setTimeout(showAutomaticSelectionNotice, 650);
})();
