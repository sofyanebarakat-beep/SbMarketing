(function () {
  "use strict";
  var config = window.BUTCHER_SUPABASE;
  if (!config || !window.supabase) {
    document.body.innerHTML =
      '<p style="padding:2rem">Le service de connexion est momentanément indisponible.</p>';
    return;
  }
  var client = window.supabase.createClient(config.url, config.key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  var views = [].slice.call(document.querySelectorAll("[data-auth-view]"));
  var tabs = [].slice.call(document.querySelectorAll("[data-auth-tab]"));
  var basePath =
    location.hostname === "butcher.sbmarketing.fr" ? "" : "/butcher";
  var destination = basePath + "/dashboard/";
  // Marketing e-mail attribution: ?mk=<send id> from a tracked e-mail link, kept for the session.
  var marketingRef = (function () {
    var v = new URLSearchParams(location.search).get("mk") || "";
    try { if (/^[0-9a-f-]{36}$/i.test(v)) sessionStorage.setItem("lab-mk", v); else v = sessionStorage.getItem("lab-mk") || ""; } catch (e) {}
    return /^[0-9a-f-]{36}$/i.test(v) ? v : "";
  })();
  var cityInput = document.querySelector("[data-city-input]");
  var postalInput = document.querySelector("[data-postal-input]");
  var cityList = document.getElementById("france-cities");
  var postalList = document.getElementById("france-postal-codes");
  var cityHelp = document.querySelector("[data-city-help]");
  var communeResults = [];
  var communeTimer;
  function updatePostals() {
    var match = communeResults.find(function (item) {
      return item.nom.toLocaleLowerCase("fr") === cityInput.value.trim().toLocaleLowerCase("fr");
    });
    var codes = match && match.codesPostaux ? match.codesPostaux : [];
    postalList.innerHTML = codes.map(function (code) { return '<option value="' + code + '"></option>'; }).join("");
    if (codes.length === 1 && !postalInput.value) postalInput.value = codes[0];
    cityHelp.textContent = match ? "Commune reconnue · " + codes.join(" ou ") : "Toutes les communes de France sont disponibles.";
  }
  cityInput.addEventListener("input", function () {
    clearTimeout(communeTimer);
    var query = cityInput.value.trim();
    if (query.length < 2) { cityList.innerHTML = ""; communeResults = []; updatePostals(); return; }
    communeTimer = setTimeout(function () {
      fetch("https://geo.api.gouv.fr/communes?nom=" + encodeURIComponent(query) + "&fields=nom,codesPostaux&boost=population&limit=15")
        .then(function (response) { if (!response.ok) throw new Error(); return response.json(); })
        .then(function (items) {
          communeResults = items;
          cityList.innerHTML = items.map(function (item) { return '<option value="' + item.nom.replace(/"/g, "&quot;") + '"></option>'; }).join("");
          updatePostals();
        })
        .catch(function () { cityHelp.textContent = "Vous pouvez saisir la ville manuellement."; });
    }, 250);
  });
  cityInput.addEventListener("change", updatePostals);

  function show(name) {
    views.forEach(function (v) {
      v.classList.toggle("active", v.dataset.authView === name);
    });
    tabs.forEach(function (t) {
      t.setAttribute("aria-selected", String(t.dataset.authTab === name));
    });
  }
  function message(el, text, type) {
    el.textContent = text || "";
    el.className = "form-message" + (type ? " " + type : "");
  }
  function busy(form, on) {
    var button = form.querySelector('[type="submit"]');
    button.disabled = on;
    button.dataset.label = button.dataset.label || button.textContent;
    button.textContent = on ? "Veuillez patienter…" : button.dataset.label;
  }
  function frenchError(error) {
    var text = (error && error.message) || "Une erreur est survenue.";
    if (/invalid login credentials/i.test(text))
      return "Adresse e-mail ou mot de passe incorrect.";
    if (/email not confirmed/i.test(text))
      return "Veuillez confirmer votre adresse e-mail avant de vous connecter.";
    if (/already registered|already been registered/i.test(text))
      return "Un compte existe déjà avec cette adresse e-mail.";
    if (/password/i.test(text) && /least|weak|characters/i.test(text))
      return "Le mot de passe doit contenir au moins 8 caractères.";
    if (/rate limit/i.test(text))
      return "Trop de tentatives. Veuillez réessayer dans quelques minutes.";
    return text;
  }
  function redirectUrl(path) {
    return location.origin + basePath + path;
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      show(tab.dataset.authTab);
      history.replaceState(
        {},
        "",
        tab.dataset.authTab === "register"
          ? "?mode=register"
          : location.pathname,
      );
    });
  });
  document
    .querySelector("[data-show-forgot]")
    .addEventListener("click", function () {
      show("forgot");
    });
  document
    .querySelector("[data-back-login]")
    .addEventListener("click", function () {
      show("login");
    });
  document.querySelectorAll(".password-toggle").forEach(function (button) {
    button.addEventListener("click", function () {
      var input = button.parentNode.querySelector("input");
      var visible = input.type === "text";
      input.type = visible ? "password" : "text";
      button.textContent = visible ? "Afficher" : "Masquer";
      button.setAttribute(
        "aria-label",
        visible ? "Afficher le mot de passe" : "Masquer le mot de passe",
      );
    });
  });

  document
    .querySelector("[data-login-form]")
    .addEventListener("submit", async function (event) {
      event.preventDefault();
      var form = event.currentTarget,
        msg = document.querySelector("[data-login-message]");
      message(msg, "");
      busy(form, true);
      try {
        var values = new FormData(form);
        var result = await client.auth.signInWithPassword({
          email: String(values.get("email")).trim(),
          password: String(values.get("password")),
        });
        if (result.error) throw result.error;
        location.replace(destination);
      } catch (error) {
        message(msg, frenchError(error), "error");
        busy(form, false);
      }
    });

  document
    .querySelector("[data-register-form]")
    .addEventListener("submit", async function (event) {
      event.preventDefault();
      var form = event.currentTarget,
        msg = document.querySelector("[data-register-message]"),
        values = new FormData(form),
        password = String(values.get("password")),
        confirm = String(values.get("confirm_password"));
      message(msg, "");
      if (password !== confirm) {
        message(msg, "Les deux mots de passe ne correspondent pas.", "error");
        return;
      }
      busy(form, true);
      try {
        var metadata = {
          mk: marketingRef || undefined,
          business_name: String(values.get("business_name")).trim(),
          city: String(values.get("city")).trim(),
          postal_code: String(values.get("postal_code")).trim(),
          address: String(values.get("address")).trim(),
        };
        var result = await client.auth.signUp({
          email: String(values.get("email")).trim(),
          password: password,
          options: {
            data: metadata,
            emailRedirectTo: redirectUrl("/dashboard/"),
          },
        });
        if (result.error) throw result.error;
        if (result.data.session) {
          location.replace(destination);
          return;
        }
        form.reset();
        message(
          msg,
          "Compte créé. Consultez votre boîte e-mail pour confirmer votre adresse, puis connectez-vous.",
          "success",
        );
        busy(form, false);
      } catch (error) {
        message(msg, frenchError(error), "error");
        busy(form, false);
      }
    });

  document
    .querySelector("[data-forgot-form]")
    .addEventListener("submit", async function (event) {
      event.preventDefault();
      var form = event.currentTarget,
        msg = document.querySelector("[data-forgot-message]"),
        email = String(new FormData(form).get("email")).trim();
      message(msg, "");
      busy(form, true);
      try {
        var result = await client.auth.resetPasswordForEmail(email, {
          redirectTo: redirectUrl("/auth/reset/"),
        });
        if (result.error) throw result.error;
        message(
          msg,
          "Si un compte correspond à cette adresse, un e-mail de récupération vient d’être envoyé.",
          "success",
        );
        form.reset();
      } catch (error) {
        message(msg, frenchError(error), "error");
      } finally {
        busy(form, false);
      }
    });

  document
    .querySelector("[data-demo-login]")
    .addEventListener("click", async function () {
      var button = this;
      button.disabled = true;
      button.textContent = "Connexion…";
      var result = await client.auth.signInWithPassword({
        email: "demo@butcher.example",
        password: "ButcherDemo#2026!",
      });
      if (result.error) {
        message(
          document.querySelector("[data-login-message]"),
          "Le compte de démonstration doit encore être activé.",
          "error",
        );
        button.disabled = false;
        button.textContent = "Utiliser le compte démo";
        return;
      }
      location.replace(destination);
    });

  client.auth.getSession().then(function (result) {
    if (result.data.session) location.replace(destination);
  });
  if (new URLSearchParams(location.search).get("mode") === "register")
    show("register");
  var hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (hash.get("error_description"))
    message(
      document.querySelector("[data-login-message]"),
      decodeURIComponent(hash.get("error_description")),
      "error",
    );
})();

(function () {
  var stage = document.querySelector("[data-feature-stage]");
  if (!stage) return;
  var cards = stage.querySelectorAll("[data-feature]");
  var dots = stage.querySelectorAll("[data-feature-dot]");
  var current = 0;
  var timer;
  function go(i) {
    current = (i + cards.length) % cards.length;
    cards.forEach(function (c, n) { c.classList.toggle("active", n === current); });
    dots.forEach(function (d, n) {
      d.classList.toggle("active", n === current);
      d.setAttribute("aria-selected", n === current ? "true" : "false");
    });
  }
  function start() {
    clearInterval(timer);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timer = setInterval(function () { go(current + 1); }, 4200);
  }
  dots.forEach(function (d) {
    d.addEventListener("click", function () { go(+d.getAttribute("data-feature-dot")); start(); });
  });
  stage.addEventListener("mouseenter", function () { clearInterval(timer); });
  stage.addEventListener("mouseleave", start);
  start();
})();
