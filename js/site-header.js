(function () {
  "use strict";

  if (document.querySelector(".sb-site-header")) return;

  // Only the loyalty card pages exist in Spanish, Italian and German: elsewhere those visitors get English.
  var lang = (document.documentElement.lang || "fr").toLowerCase().slice(0, 2);
  var english = lang !== "fr";
  var prefix = english ? "/en" : "";
  var phone = "+33745115391";
  var labels = english ? {
    home: "Home", work: "Our work", blog: "Blog", services: "Services", contact: "Book a free call",
    menu: "Open menu", close: "Close menu", available: "Available for new projects",
    call: "Call", email: "Email", skip: "Skip to content", serviceMenu: "Explore services",
    growth: "Growth", creative: "Creative & Technology", featured: "Featured case study",
    featuredTitle: "247Pay — Fintech brand & digital experience", featuredCta: "View case study",
    goalsTitle: "What do you want to achieve?", goalLeads: "Get more leads", goalBrand: "Build my brand", goalWebsite: "Launch a website",
    announcement: "Free growth audit", announcementCta: "Book yours", dismiss: "Dismiss announcement",
    studio: "Growth studio", servicesIntro: "One team to grow your entire digital presence", allServices: "Explore all services"
  } : {
    home: "Accueil", work: "Nos projets", blog: "Blog", services: "Services", contact: "Réserver un appel gratuit",
    menu: "Ouvrir le menu", close: "Fermer le menu", available: "Disponible pour de nouveaux projets",
    call: "Appeler", email: "E-mail", skip: "Aller au contenu", serviceMenu: "Découvrir les services",
    growth: "Croissance", creative: "Création & Technologie", featured: "Étude de cas à la une",
    featuredTitle: "247Pay — Marque fintech & expérience digitale", featuredCta: "Voir l’étude de cas",
    goalsTitle: "Quel est votre objectif ?", goalLeads: "Obtenir plus de leads", goalBrand: "Développer ma marque", goalWebsite: "Lancer un site web",
    announcement: "Audit croissance offert", announcementCta: "Réserver", dismiss: "Fermer l’annonce",
    studio: "Studio de croissance", servicesIntro: "Une seule équipe pour développer toute votre présence digitale", allServices: "Découvrir tous les services"
  };
  // The loyalty card landing and sign-up pages get their own links, tagline, sign-up CTA and language switcher.
  var loyaltyPages = {
    fr: ["/carte-fidelite-digitale/", "/carte-fidelite-digitale/inscription/", "/carte-fidelite-digitale/tarifs/"],
    en: ["/en/digital-loyalty-card/", "/en/digital-loyalty-card/signup/", "/en/digital-loyalty-card/pricing/"],
    es: ["/es/tarjeta-fidelizacion-digital/", "/es/tarjeta-fidelizacion-digital/registro/"],
    it: ["/it/carta-fedelta-digitale/", "/it/carta-fedelta-digitale/iscrizione/"],
    de: ["/de/digitale-kundenkarte/", "/de/digitale-kundenkarte/anmeldung/"]
  };
  var languageNames = { fr: "Français", en: "English", es: "Español", it: "Italiano", de: "Deutsch" };
  var currentPath = window.location.pathname.replace(/index\.html$/, "");
  // Stamup (stamup.app) serves the same pages: its home page is the French loyalty landing page.
  var stamupHost = /^stamup\./.test(window.location.hostname);
  // Its short French paths stand for the long ones: "/", "/tarifs/" and "/inscription/".
  var stamupPaths = { "/": "/carte-fidelite-digitale/", "/tarifs/": "/carte-fidelite-digitale/tarifs/", "/inscription/": "/carte-fidelite-digitale/inscription/" };
  if (stamupHost && stamupPaths[currentPath]) currentPath = stamupPaths[currentPath];
  var loyalty = Object.keys(loyaltyPages).some(function (code) { return loyaltyPages[code].indexOf(currentPath) > -1; });
  var onSignup = loyalty && Object.keys(loyaltyPages).some(function (code) { return loyaltyPages[code][1] === currentPath; });
  var loyaltyBase = (loyaltyPages[lang] || loyaltyPages.en)[0];
  var signup = (loyaltyPages[lang] || loyaltyPages.en)[1];
  var loyaltyCopy = {
    fr: { login: "Connexion", links: [["Avantages", "#avantages"], ["Comment ça marche", "#comment-ca-marche"], ["Commerces", "#commerces"], ["Tarifs", "/carte-fidelite-digitale/tarifs/"], ["FAQ", "#faq"]],
      studio: "Carte fidélité", contact: "Créer ma carte gratuite", contactShort: "Ma carte gratuite", announcement: "Carte gratuite, sans application", announcementCta: "Créer la mienne" },
    en: { login: "Log in", links: [["Benefits", "#benefits"], ["How it works", "#how-it-works"], ["Businesses", "#businesses"], ["Pricing", "/en/digital-loyalty-card/pricing/"], ["FAQ", "#faq"]],
      studio: "Loyalty card", contact: "Create my free card", contactShort: "My free card", announcement: "Free loyalty card, no app needed", announcementCta: "Get mine" },
    es: { login: "Acceder", links: [["Ventajas", "#benefits"], ["Cómo funciona", "#how-it-works"], ["Negocios", "#businesses"], ["FAQ", "#faq"]],
      studio: "Fidelización", contact: "Crear mi tarjeta gratis", contactShort: "Mi tarjeta gratis", announcement: "Tarjeta gratis, sin app", announcementCta: "Crear la mía",
      ui: { home: "Inicio", menu: "Abrir menú", close: "Cerrar menú", email: "Correo", call: "Llamar", skip: "Ir al contenido", dismiss: "Cerrar el aviso", navigation: "Navegación principal", language: "Elegir idioma" } },
    it: { login: "Accedi", links: [["Vantaggi", "#benefits"], ["Come funziona", "#how-it-works"], ["Attività", "#businesses"], ["FAQ", "#faq"]],
      studio: "Carta fedeltà", contact: "Crea la mia carta gratuita", contactShort: "La mia carta", announcement: "Carta gratuita, senza app", announcementCta: "Crea la mia",
      ui: { home: "Home", menu: "Apri il menu", close: "Chiudi il menu", email: "Email", call: "Chiama", skip: "Vai al contenuto", dismiss: "Chiudi l’avviso", navigation: "Navigazione principale", language: "Scegli la lingua" } },
    de: { login: "Anmelden", links: [["Vorteile", "#benefits"], ["So funktioniert’s", "#how-it-works"], ["Branchen", "#businesses"], ["FAQ", "#faq"]],
      studio: "Kundenkarte", contact: "Kostenlose Karte erstellen", contactShort: "Meine Karte", announcement: "Kostenlose Karte, ohne App", announcementCta: "Jetzt erstellen",
      ui: { home: "Startseite", menu: "Menü öffnen", close: "Menü schließen", email: "E-Mail", call: "Anrufen", skip: "Zum Inhalt springen", dismiss: "Hinweis schließen", navigation: "Hauptnavigation", language: "Sprache wählen" } }
  };
  var copy = loyaltyCopy[lang] || loyaltyCopy.en;
  var ui = Object.assign({ home: labels.home, navigation: english ? "Main navigation" : "Navigation principale", language: english ? "Choose language" : "Choisir la langue" }, loyalty && copy.ui ? copy.ui : {});
  var loyaltyLinks = copy.links.map(function (link) { return [link[0], (currentPath !== loyaltyBase && link[1].charAt(0) === "#" ? loyaltyBase : "") + link[1]]; });
  if (loyalty) {
    ["studio", "contact", "contactShort", "announcement", "announcementCta"].forEach(function (key) { labels[key] = copy[key]; });
    ["menu", "close", "email", "call", "skip", "dismiss"].forEach(function (key) { if (ui[key]) labels[key] = ui[key]; });
  }
  // Loyalty pages list every language they have an hreflang link for; other pages are in French and English.
  var languages = ["fr", "en", "es", "it", "de"].filter(function (code) {
    if (!loyalty) return code === "fr" || code === "en";
    return code === lang || !!document.querySelector('link[rel="alternate"][hreflang="' + code + '"]');
  });
  function languageLinks(className) {
    return languages.map(function (code) {
      return '<a class="' + className + '" data-language="' + code + '" lang="' + code + '" hreflang="' + code + '" href="' + localizedPath(code) + '"' + (code === lang ? ' aria-current="page"' : '') + '>' + languageNames[code] + '</a>';
    }).join("");
  }
  // On the sign-up page the CTA scrolls to the form: reloading would clear what the visitor typed.
  function ctaHref(source) { return onSignup ? "#signup-form" : loyalty ? (english ? "/loyalty/?lang=en&source=" + source + "#register" : signup + "?source=" + source) : prefix + "/contact/"; }
  var services = english ? [
    ["Lead generation", "/en/outreach/", "target", "growth"],
    ["Meta & Google Ads", "/en/blog/quest-ce-que-la-publicite-meta/", "chart", "growth"],
    ["Call center", "/en/outreach/", "phone", "growth"],
    ["Content creation", "/en/blog/gestion-reseaux-sociaux-croissance-entreprise/", "spark", "creative"],
    ["Web design", "/en/projets/", "screen", "creative"],
    ["Digital presence package", "/en/pack-presence-digitale-nice/", "grid", "creative"],
    ["Free digital loyalty card", "https://stamup.app/en/digital-loyalty-card/", "card", "growth"]
  ] : [
    ["Génération de leads", "/outreach/", "target", "growth"],
    ["Meta & Google Ads", "/blog/quest-ce-que-la-publicite-meta/", "chart", "growth"],
    ["Centre d’appel", "/outreach/", "phone", "growth"],
    ["Création de contenu", "/blog/gestion-reseaux-sociaux-croissance-entreprise/", "spark", "creative"],
    ["Design web", "/projets/", "screen", "creative"],
    ["Pack présence digitale", "/pack-presence-digitale-nice/", "grid", "creative"],
    ["Carte de fidélité digitale", "https://stamup.app/", "card", "growth"]
  ];

  var icons = {
    card: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/></svg>',
    target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M22 12h-3"/></svg>',
    chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9m6 10V5m6 14v-7m4 7H2"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-1-1.5 2a15 15 0 0 1-8.5-8.5L8 8 7 3Z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 1.6 6.4L20 10l-6.4 1.6L12 18l-1.6-6.4L4 10l6.4-1.6L12 2Z"/></svg>',
    screen: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></svg>',
    grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>'
  };

  function serviceLinks(group) {
    return services.filter(function (service) { return service[3] === group; }).map(function (service) {
      return '<a class="sb-mega-service" data-header-track="service:' + service[0] + '" href="' + service[1] + '"><span class="sb-mega-service__icon">' + icons[service[2]] + '</span><span>' + service[0] + '</span></a>';
    }).join("");
  }

  function track(eventName, detail) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: eventName, header_action: detail || "" });
  }

  function isActive(href) {
    var current = window.location.pathname.replace(/index\.html$/, "");
    return current === href || (href.indexOf("/projets/") !== -1 && current.indexOf(prefix + "/projets/") === 0) || (href.indexOf("/blog/") !== -1 && current.indexOf(prefix + "/blog/") === 0);
  }

  function localizedPath(language) {
    var path = window.location.pathname || "/";
    if (language === "en" && path.indexOf("/marketing-boucherie/") === 0) return "/butcher-marketing/";
    if (language === "fr" && path.indexOf("/butcher-marketing/") === 0) return "/marketing-boucherie/";
    // Loyalty pages and blog articles can have different slugs in each language: follow the page's own hreflang link.
    var alternate = (loyalty || /^\/(?:en\/)?blog\//.test(path)) && document.querySelector('link[rel="alternate"][hreflang="' + language + '"]');
    if (alternate) return new URL(alternate.href).pathname;
    if (language === "en" && path.indexOf("/carte-fidelite-digitale/") === 0) return path.indexOf("/inscription/") > -1 ? "/en/digital-loyalty-card/signup/" : "/en/digital-loyalty-card/";
    if (language === "fr" && path.indexOf("/en/digital-loyalty-card/") === 0) return path.indexOf("/signup/") > -1 ? "/carte-fidelite-digitale/inscription/" : "/carte-fidelite-digitale/";
    if (language === "en") return path.indexOf("/en/") === 0 || path === "/en" ? path : "/en" + (path === "/" ? "/" : path);
    if (path === "/en" || path === "/en/") return "/";
    return path.indexOf("/en/") === 0 ? path.slice(3) || "/" : path;
  }

  var main = document.querySelector("main") || document.querySelector(".main-wrapper");
  if (main && !main.id) main.id = "main-content";

  var skip = document.createElement("a");
  skip.className = "sb-skip-link";
  skip.href = "#main-content";
  skip.textContent = labels.skip;

  var header = document.createElement("header");
  header.className = "sb-site-header" + (loyalty ? " sb-site-header--loyalty" : "");
  header.innerHTML = '<div class="sb-site-header__announcement"><span>' + labels.announcement + '</span><a data-header-track="announcement" href="' + ctaHref("bandeau") + '">' + labels.announcementCta + ' <span aria-hidden="true">→</span></a><button type="button" aria-label="' + labels.dismiss + '">×</button></div>' +
    '<div class="sb-site-header__inner">' +
    (loyalty ? '<a class="sb-site-header__logo sb-site-header__logo--stamup" data-header-track="logo" href="' + (stamupHost && lang === "fr" ? "/" : loyaltyBase) + '" aria-label="Stamup — ' + ui.home + '"><img src="/images/stamup-logo-light.svg" alt="Stamup" width="158" height="40"></a>' :
      '<a class="sb-site-header__logo" data-header-track="logo" href="' + (english ? "/en/" : "/") + '" aria-label="Sb Marketing — ' + ui.home + '"><img src="/images/logo-climanova.svg" alt="Sb Marketing"><span>' + labels.studio + '</span></a>') +
    '<nav class="sb-site-header__nav" id="sb-site-navigation" aria-label="' + ui.navigation + '">' +
      (loyalty ? loyaltyLinks.map(function (link) {
        return '<a class="sb-site-header__link" data-section-link data-header-track="section:' + link[1].split("#")[1] + '" href="' + link[1] + '">' + link[0] + '</a>';
      }).join("") + '<a class="sb-site-header__link sb-site-header__login" data-header-track="login" href="/loyalty/">' + (copy.login || "Log in") + '</a>' :
      '<a class="sb-site-header__link" data-header-track="home" href="' + (english ? "/en/" : "/") + '"' + (isActive(english ? "/en/" : "/") ? ' aria-current="page"' : '') + '>' + labels.home + '</a>' +
      '<a class="sb-site-header__link" data-header-track="work" href="' + prefix + '/projets/"' + (isActive(prefix + "/projets/") ? ' aria-current="page"' : '') + '>' + labels.work + '</a>' +
      '<a class="sb-site-header__link" data-header-track="blog" href="' + prefix + '/blog/"' + (isActive(prefix + "/blog/") ? ' aria-current="page"' : '') + '>' + labels.blog + '</a>' +
      '<div class="sb-site-header__services">' +
        '<button class="sb-site-header__link sb-site-header__services-button" type="button" aria-expanded="false" aria-controls="sb-services-menu">' + labels.services + '<span aria-hidden="true">⌄</span></button>' +
        '<div class="sb-site-header__services-menu" id="sb-services-menu" aria-label="' + labels.serviceMenu + '">' +
          '<div class="sb-mega-services__heading"><span><small>SB Marketing</small><strong>' + labels.servicesIntro + '</strong></span><a href="' + prefix + '/pack-presence-digitale-nice/">' + labels.allServices + ' →</a></div>' +
          '<div class="sb-mega-services__columns"><section><h2>' + labels.growth + '</h2>' + serviceLinks("growth") + '</section><section><h2>' + labels.creative + '</h2>' + serviceLinks("creative") + '</section></div>' +
          '<a class="sb-mega-services__case" data-header-track="featured-case" href="' + prefix + '/projets/247pay.html"><span><small>' + labels.featured + '</small><strong>' + labels.featuredTitle + '</strong></span><b>' + labels.featuredCta + ' →</b></a>' +
          '<div class="sb-mega-services__goals"><strong>' + labels.goalsTitle + '</strong><a href="' + prefix + '/outreach/">' + labels.goalLeads + '</a><a href="' + prefix + '/contact/">' + labels.goalBrand + '</a><a href="' + prefix + '/projets/">' + labels.goalWebsite + '</a></div>' +
        '</div>' +
      '</div>') +
      '<div class="sb-site-header__mobile-languages" role="group" aria-label="' + ui.language + '">' + languageLinks("") + '</div>' +
      '<div class="sb-site-header__mobile-meta">' + (loyalty ? '' : '<a data-header-track="phone" href="tel:' + phone + '">' + labels.call + '</a>') + '<a data-header-track="email" href="mailto:contact@sbmarketing.fr">' + labels.email + '</a></div>' +
      '<a class="sb-site-header__mobile-cta" data-header-track="mobile-cta" href="' + ctaHref("menu") + '">' + labels.contact + '</a>' +
    '</nav>' +
    '<div class="navbar2_button-wrapper sb-site-header__actions">' +
      (loyalty ? '<div class="sb-lang"><button class="sb-lang__button" type="button" aria-expanded="false" aria-controls="sb-lang-menu" aria-label="' + ui.language + ' — ' + languageNames[lang] + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg><span>' + lang.toUpperCase() + '</span><b aria-hidden="true">⌄</b></button>' +
        '<div class="sb-lang__menu" id="sb-lang-menu" role="group" aria-label="' + ui.language + '" hidden>' + languageLinks("sb-lang__link") + '</div></div>' : '') +
      '<a class="sb-site-header__cta" data-header-track="' + (loyalty ? "loyalty-cta" : "desktop-cta") + '" href="' + ctaHref("header") + '">' + (loyalty ? '<span class="sb-cta-full">' + labels.contact + '</span><span class="sb-cta-short">' + labels.contactShort + '</span>' : '<span class="sb-site-header__cta-avatar"><img src="/images/soufiane-profile.jpg" alt="" aria-hidden="true"><i aria-hidden="true"></i></span><span>' + labels.contact + '</span>') + '<b aria-hidden="true">↗</b></a>' +
      (loyalty ? '' : '<span class="sb-site-header__availability"><i aria-hidden="true"></i>' + labels.available + '</span>') +
      '<button class="sb-site-header__menu-button" type="button" aria-controls="sb-site-navigation" aria-expanded="false" aria-label="' + labels.menu + '"><span class="sb-site-header__menu-icon" aria-hidden="true"></span></button>' +
    '</div>' +
  '</div>';

  var existingHeaders = Array.prototype.slice.call(document.querySelectorAll(".navbar2_component"));
  var anchor = existingHeaders[0];
  if (anchor) {
    anchor.parentNode.insertBefore(skip, anchor);
    anchor.parentNode.insertBefore(header, anchor);
  } else {
    document.body.insertBefore(header, document.body.firstChild);
    document.body.insertBefore(skip, header);
  }
  existingHeaders.forEach(function (item) { item.remove(); });
  // On Stamup, links to the long French paths use the short ones.
  if (stamupHost) Array.prototype.forEach.call(header.querySelectorAll("a[href^='/carte-fidelite-digitale/']"), function (link) {
    var url = link.getAttribute("href"), parts = url.match(/^([^?#]*)(.*)$/), short = Object.keys(stamupPaths).filter(function (k) { return stamupPaths[k] === parts[1]; })[0];
    if (short) link.setAttribute("href", short + parts[2]);
  });
  document.documentElement.classList.add("sb-header-ready");

  if (/\/projets\/[^/]+(?:\.html)?\/?$/.test(window.location.pathname) && !/\/projets\/index\.html\/?$/.test(window.location.pathname)) {
    var projectNavigationStyle = document.createElement("link");
    projectNavigationStyle.rel = "stylesheet";
    projectNavigationStyle.href = "/css/project-navigation.css";
    document.head.appendChild(projectNavigationStyle);
    var projectNavigationScript = document.createElement("script");
    projectNavigationScript.src = "/js/project-navigation.js";
    projectNavigationScript.defer = true;
    document.head.appendChild(projectNavigationScript);
  }

  var menuButton = header.querySelector(".sb-site-header__menu-button");
  var servicesButton = header.querySelector(".sb-site-header__services-button");
  var servicesWrap = header.querySelector(".sb-site-header__services");
  var announcement = header.querySelector(".sb-site-header__announcement");
  var announcementClose = announcement.querySelector("button");
  var lastScroll = window.scrollY;
  var announcementKey = loyalty ? "sb-header-announcement-loyalty" : "sb-header-announcement-2026-08";

  try { if (localStorage.getItem(announcementKey) === "dismissed") header.classList.add("is-announcement-hidden"); } catch (error) {}
  announcementClose.addEventListener("click", function () {
    header.classList.add("is-announcement-hidden");
    try { localStorage.setItem(announcementKey, "dismissed"); } catch (error) {}
    track("header_announcement_dismiss", currentLanguage());
  });

  function closeServices() {
    if (!servicesWrap) return;
    servicesWrap.classList.remove("is-open");
    servicesButton.setAttribute("aria-expanded", "false");
  }
  function openServices() {
    servicesWrap.classList.add("is-open");
    servicesButton.setAttribute("aria-expanded", "true");
  }
  function closeMenu(returnFocus) {
    var wasOpen = header.classList.contains("is-menu-open");
    header.classList.remove("is-menu-open");
    document.body.classList.remove("sb-menu-locked");
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", labels.menu);
    closeServices();
    if (wasOpen && returnFocus) menuButton.focus();
  }
  function openMenu() {
    header.classList.add("is-menu-open");
    document.body.classList.add("sb-menu-locked");
    menuButton.setAttribute("aria-expanded", "true");
    menuButton.setAttribute("aria-label", labels.close);
    track("header_menu_open", currentLanguage());
    var first = header.querySelector(".sb-site-header__nav a");
    if (first) first.focus();
  }
  function currentLanguage() { return lang; }

  menuButton.addEventListener("click", function () {
    header.classList.contains("is-menu-open") ? closeMenu(false) : openMenu();
  });
  if (servicesWrap) {
    servicesButton.addEventListener("click", function () {
      var open = !servicesWrap.classList.contains("is-open");
      open ? openServices() : closeServices();
      if (open) track("header_services_open", currentLanguage());
    });
    servicesButton.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowDown") return;
      event.preventDefault();
      openServices();
      var firstService = servicesWrap.querySelector(".sb-site-header__services-menu a");
      if (firstService) firstService.focus();
    });
    servicesWrap.addEventListener("mouseenter", function () {
      if (window.matchMedia("(min-width: 992px) and (hover: hover)").matches) openServices();
    });
    servicesWrap.addEventListener("mouseleave", function () {
      if (window.matchMedia("(min-width: 992px) and (hover: hover)").matches) closeServices();
    });
  }
  var languageWrap = header.querySelector(".sb-lang");
  var languageButton = languageWrap && languageWrap.querySelector(".sb-lang__button");
  var languageMenu = languageWrap && languageWrap.querySelector(".sb-lang__menu");
  function closeLanguages() {
    if (!languageWrap) return;
    languageMenu.hidden = true;
    languageButton.setAttribute("aria-expanded", "false");
  }
  if (languageWrap) {
    languageButton.addEventListener("click", function () {
      var open = languageMenu.hidden;
      languageMenu.hidden = !open;
      languageButton.setAttribute("aria-expanded", String(open));
      if (open) {
        track("header_language_open", currentLanguage());
        var current = languageMenu.querySelector('[aria-current="page"]') || languageMenu.querySelector("a");
        if (current) current.focus();
      }
    });
  }

  header.addEventListener("click", function (event) {
    var languageLink = event.target.closest("[data-language]");
    if (languageLink) {
      try { localStorage.setItem("sb-language", languageLink.getAttribute("data-language")); } catch (error) {}
      track("header_language_switch", languageLink.getAttribute("data-language"));
    }
    var tracked = event.target.closest("[data-header-track]");
    if (tracked) track("header_navigation_click", tracked.getAttribute("data-header-track"));
    if (event.target.closest(".sb-site-header__nav a")) closeMenu(false);
  });
  document.addEventListener("click", function (event) {
    if (!header.contains(event.target)) { closeServices(); closeMenu(false); }
    if (languageWrap && !languageWrap.contains(event.target)) closeLanguages();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      if (languageWrap && !languageMenu.hidden) { closeLanguages(); languageButton.focus(); return; }
      closeServices(); closeMenu(true); return;
    }
    if (event.key !== "Tab" || !header.classList.contains("is-menu-open")) return;
    var focusable = Array.prototype.slice.call(header.querySelectorAll('a[href], button:not([disabled])')).filter(function (item) { return item.offsetParent !== null; });
    if (!focusable.length) return;
    var first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  window.addEventListener("resize", function () { if (window.innerWidth > 991) closeMenu(false); }, { passive: true });

  function detectPageContrast() {
    var sample = document.elementFromPoint(Math.round(window.innerWidth / 2), Math.min(header.offsetHeight + 2, window.innerHeight - 1));
    while (sample && sample !== document.body) {
      var color = window.getComputedStyle(sample).backgroundColor;
      var rgb = color && color.match(/rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/);
      if (rgb && color.indexOf("rgba(0, 0, 0, 0)") === -1) {
        var luminance = (Number(rgb[1]) * 299 + Number(rgb[2]) * 587 + Number(rgb[3]) * 114) / 1000;
        header.classList.toggle("is-over-light", luminance > 155);
        return;
      }
      sample = sample.parentElement;
    }
    header.classList.remove("is-over-light");
  }

  if (onSignup) document.addEventListener("click", function (event) {
    if (!event.target.closest('a[href="#signup-form"]')) return;
    var fields = Array.prototype.slice.call(document.querySelectorAll("#signup-form input[required]:not([type=checkbox])"));
    var next = fields.filter(function (field) { return !field.value.trim(); })[0];
    // After the jump to the form, which would otherwise clear the focus.
    if (next) window.setTimeout(function () { next.focus({ preventScroll: true }); }, 50);
  });

  function markCurrentSection() {
    var active = null;
    var links = Array.prototype.slice.call(header.querySelectorAll("[data-section-link]"));
    links.forEach(function (link) {
      var section = document.getElementById(link.getAttribute("href").split("#")[1]);
      var box = section && section.getBoundingClientRect();
      if (box && box.top <= window.innerHeight * 0.35 && box.bottom > header.offsetHeight) active = link;
    });
    links.forEach(function (link) {
      if (link === active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }

  function updateHeader() {
    var current = window.scrollY;
    header.classList.toggle("is-announcement-scrolled", current > 24);
    header.classList.toggle("is-scrolled", current > 12);
    header.classList.toggle("is-compact", current > 90);
    header.classList.toggle("is-hidden", !loyalty && current > 180 && current > lastScroll + 5 && !header.classList.contains("is-menu-open") && !servicesWrap.classList.contains("is-open"));
    if (current < lastScroll - 3) header.classList.remove("is-hidden");
    if (header.classList.contains("is-menu-open") && Math.abs(current - lastScroll) > 18) closeMenu(false);
    if (languageWrap && !languageMenu.hidden && Math.abs(current - lastScroll) > 18) closeLanguages();
    lastScroll = current;
    if (loyalty) markCurrentSection();
    detectPageContrast();
  }
  window.addEventListener("scroll", updateHeader, { passive: true });
  updateHeader();

  Array.prototype.forEach.call(document.querySelectorAll(".sb-footer-contact__social"), function (socialLinks) {
    if (socialLinks.querySelector('[aria-label="Behance"]')) return;
    var behanceLink = document.createElement("a");
    behanceLink.href = "https://www.behance.net/soufianebarakat";
    behanceLink.className = "sb-footer-contact__icon";
    behanceLink.target = "_blank";
    behanceLink.rel = "noopener noreferrer";
    behanceLink.setAttribute("aria-label", "Behance");
    behanceLink.innerHTML = '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><text x="2" y="17" fill="currentColor" font-family="Arial, sans-serif" font-size="14" font-weight="700">Bē</text></svg>';
    socialLinks.appendChild(behanceLink);
  });
})();
