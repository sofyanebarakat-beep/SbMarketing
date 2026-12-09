// Google Analytics 4 for the loyalty landing and sign-up pages (FR, EN, ES, IT, DE).
// Nothing is requested from Google until the visitor accepts.
// Events: page_view, loyalty_cta_click (a link to the sign-up form) and
// generate_lead (a request saved by signup.js). Never send form contents.
(function () {
  "use strict";

  // SB Marketing's own GA4 measurement ID ("G-…"). Empty = no banner, no tracking.
  // Do not reuse GTM-T875CVB from the other pages: that container is set up for tourdubloc.com.
  var GA_ID = "";

  window.sbLoyaltyTrack = function () {};
  if (!/^G-[A-Z0-9]+$/.test(GA_ID)) return;

  var KEY = "sb-loyalty-consent";
  var MAX_AGE = 182 * 24 * 60 * 60 * 1000; // ask again after 6 months
  var pageLanguage = (document.documentElement.lang || "fr").toLowerCase().slice(0, 2);
  // The banner is in French or English: Spanish, Italian and German pages use the English one.
  var english = pageLanguage !== "fr";
  var text = english ? {
    label: "Cookie choice",
    body: "We would like to use Google Analytics to count visits and sign-up requests on our loyalty card pages. It is only used if you accept.",
    more: "Learn more", policy: "/en/consentement-aux-cookies/", accept: "Accept", refuse: "Refuse", manage: "Manage my cookies"
  } : {
    label: "Choix des cookies",
    body: "Nous aimerions utiliser Google Analytics pour compter les visites et les demandes d’inscription sur nos pages carte de fidélité. Il n’est utilisé que si vous acceptez.",
    more: "En savoir plus", policy: "/consentement-aux-cookies/", accept: "Accepter", refuse: "Refuser", manage: "Gérer mes cookies"
  };
  var choice = readChoice();
  var loaded = false;
  var banner = null;

  function readChoice() {
    try {
      var saved = JSON.parse(localStorage.getItem(KEY) || "null");
      if (saved && Date.now() - saved.at < MAX_AGE) return saved.value;
    } catch (error) {}
    return null;
  }

  function gtag() { window.dataLayer.push(arguments); }

  function start() {
    window["ga-disable-" + GA_ID] = false;
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    gtag("js", new Date());
    gtag("config", GA_ID, { cookie_expires: 395 * 24 * 60 * 60, cookie_update: false, allow_google_signals: false });
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
    document.head.appendChild(script);
  }

  function stop() {
    window["ga-disable-" + GA_ID] = true;
    var host = window.location.hostname.split(".");
    ["_ga", "_ga_" + GA_ID.slice(2)].forEach(function (name) {
      var expired = name + "=; Max-Age=0; path=/";
      document.cookie = expired;
      for (var i = 0; i < host.length - 1; i += 1) document.cookie = expired + "; domain=." + host.slice(i).join(".");
    });
  }

  function decide(value) {
    choice = value;
    try { localStorage.setItem(KEY, JSON.stringify({ value: value, at: Date.now() })); } catch (error) {}
    banner.hidden = true;
    value === "granted" ? start() : stop();
  }

  window.sbLoyaltyTrack = function (name, params) {
    if (choice !== "granted") return;
    gtag("event", name, Object.assign({ page_language: pageLanguage }, params));
  };

  // Every sign-up link, including the header button, carries its position in ?source=.
  document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest("a[href]");
    if (!link) return;
    var url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
    if (!/^\/(carte-fidelite-digitale\/inscription|en\/digital-loyalty-card\/signup)\/$/.test(url.pathname)) return;
    // The language switch on the sign-up page also points to a sign-up form.
    if (link.closest("[data-mobile-language], [hreflang]")) return;
    window.sbLoyaltyTrack("loyalty_cta_click", { cta_source: url.searchParams.get("source") || "main-button" });
  });

  function button(label, value) {
    var element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.addEventListener("click", function () { decide(value); });
    return element;
  }

  function build() {
    banner = document.createElement("section");
    banner.className = "lc-consent";
    banner.setAttribute("aria-label", text.label);
    banner.hidden = choice !== null;
    var copy = document.createElement("p");
    copy.textContent = text.body + " ";
    var more = document.createElement("a");
    more.href = text.policy;
    more.textContent = text.more;
    copy.appendChild(more);
    var actions = document.createElement("div");
    actions.append(button(text.refuse, "denied"), button(text.accept, "granted"));
    banner.append(copy, actions);
    document.body.appendChild(banner);

    // The sign-up page hides its footer: the link goes under the form panel there.
    var place = document.querySelector(".signup-panel");
    var policyLink = document.querySelector('.lc-footer a[href="' + text.policy + '"]');
    if (!place && !policyLink) return;
    var manage = document.createElement("button");
    manage.type = "button";
    manage.className = "lc-consent-manage";
    manage.textContent = text.manage;
    manage.addEventListener("click", function () {
      banner.hidden = false;
      banner.querySelector("button").focus();
    });
    place ? place.append(manage) : policyLink.after(manage);
  }

  if (choice === "granted") start();
  build(); // the script is deferred, so the page is parsed
}());
