(function () {
  "use strict";
  var config = window.BUTCHER_SUPABASE,
    client = window.supabase.createClient(config.url, config.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }),
    profile = null,
    user = null,
    cities = {},
    basePath = location.hostname === "butcher.sbmarketing.fr" ? "" : "/butcher";
  var loading = document.querySelector("[data-loading]"),
    dashboard = document.querySelector("[data-dashboard]"),
    citySelect = document.querySelector("[data-city-select]"),
    postalSelect = document.querySelector("[data-postal-select]");
  function initials(name) {
    return String(name || "B")
      .split(/\s+/)
      .slice(0, 2)
      .map(function (v) {
        return v.charAt(0);
      })
      .join("")
      .toUpperCase();
  }
  function fill(selector, value) {
    document.querySelectorAll(selector).forEach(function (el) {
      el.textContent = value || "—";
    });
  }
  function populatePostals(selected) {
    var slug = Object.keys(cities).find(function (k) {
      return cities[k].name === citySelect.value;
    });
    postalSelect.innerHTML = ((slug && cities[slug].postal_codes) || [])
      .map(function (code) {
        return (
          "<option" +
          (code === selected ? " selected" : "") +
          ">" +
          code +
          "</option>"
        );
      })
      .join("");
  }
  function route(name) {
    var allowed = ["accueil", "profil", "aide"];
    if (allowed.indexOf(name) < 0) name = "accueil";
    document.querySelectorAll("[data-view]").forEach(function (v) {
      v.classList.toggle("active", v.dataset.view === name);
    });
    document.querySelectorAll("[data-nav]").forEach(function (v) {
      v.classList.toggle("active", v.dataset.nav === name);
    });
    document.querySelector("[data-topbar-title]").textContent =
      name === "profil"
        ? "Mon profil"
        : name === "aide"
          ? "Aide"
          : "Vue d’ensemble";
    document.body.classList.remove("menu-open");
  }
  function render() {
    var name =
        profile.business_name ||
        user.user_metadata.business_name ||
        "Votre boucherie",
      city = profile.city || user.user_metadata.city || "Nice",
      category =
        profile.category ||
        user.user_metadata.category ||
        "Boucherie traditionnelle",
      form = document.querySelector("[data-profile-form]");
    fill("[data-business-name]", name);
    fill("[data-business-mini]", name);
    fill("[data-card-business]", name);
    fill("[data-city-mini]", city);
    fill("[data-card-city]", city);
    fill("[data-card-category]", category);
    fill("[data-card-email]", user.email);
    fill("[data-initial]", initials(name));
    form.elements.business_name.value = name;
    form.elements.city.value = city;
    populatePostals(
      profile.postal_code || user.user_metadata.postal_code || "",
    );
    form.elements.category.value = category;
    form.elements.address.value =
      profile.address || user.user_metadata.address || "";
    form.elements.phone.value = profile.phone || "";
    form.elements.description.value = profile.description || "";
    form.elements.website.value = profile.website || "";
    form.elements.published.checked = !!profile.published;
    form.elements.email.value = user.email || "";
    loading.hidden = true;
    dashboard.hidden = false;
    route(location.hash.replace("#", "") || "accueil");
  }
  async function boot() {
    var cityConfig = await fetch(basePath + "/config/cities.json").then(
      function (r) {
        return r.json();
      },
    );
    cities = cityConfig.cities || cityConfig;
    citySelect.innerHTML = Object.keys(cities)
      .map(function (k) {
        return "<option>" + cities[k].name + "</option>";
      })
      .join("");
    citySelect.addEventListener("change", function () {
      populatePostals("");
    });
    var session = (await client.auth.getSession()).data.session;
    if (!session) {
      location.replace(basePath + "/auth/");
      return;
    }
    user = session.user;
    var result = await client
      .from("butcher_profiles")
      .select(
        "id,business_name,category,city,postal_code,address,phone,description,website,published",
      )
      .eq("id", user.id)
      .maybeSingle();
    if (result.error) {
      loading.innerHTML =
        "<p>La configuration du tableau de bord n’est pas encore terminée.<br><small>" +
        result.error.message +
        "</small></p>";
      return;
    }
    profile =
      result.data ||
      Object.assign({ id: user.id, published: false }, user.user_metadata);
    render();
  }
  document.querySelectorAll("[data-nav]").forEach(function (link) {
    link.addEventListener("click", function () {
      route(link.dataset.nav);
    });
  });
  window.addEventListener("hashchange", function () {
    route(location.hash.replace("#", ""));
  });
  document.querySelector("[data-menu]").addEventListener("click", function () {
    var open = document.body.classList.toggle("menu-open");
    this.setAttribute("aria-expanded", String(open));
  });
  document
    .querySelector("[data-go-profile]")
    .addEventListener("click", function () {
      location.hash = "profil";
    });
  document
    .querySelector("[data-logout]")
    .addEventListener("click", async function () {
      this.disabled = true;
      await client.auth.signOut({ scope: "local" });
      location.replace(basePath + "/auth/");
    });
  document
    .querySelector("[data-profile-form]")
    .addEventListener("submit", async function (event) {
      event.preventDefault();
      var form = event.currentTarget,
        msg = document.querySelector("[data-profile-message]"),
        button = form.querySelector("button"),
        values = new FormData(form),
        updates = {
          business_name: String(values.get("business_name")).trim(),
          category: String(values.get("category")),
          city: String(values.get("city")),
          postal_code: String(values.get("postal_code")),
          address: String(values.get("address")).trim(),
          phone: String(values.get("phone")).trim() || null,
          description: String(values.get("description")).trim() || null,
          website: String(values.get("website")).trim() || null,
          published: form.elements.published.checked,
          updated_at: new Date().toISOString(),
        };
      button.disabled = true;
      msg.textContent = "Enregistrement…";
      var result = await client
        .from("butcher_profiles")
        .update(updates)
        .eq("id", user.id)
        .select()
        .single();
      if (result.error) {
        msg.textContent = result.error.message;
        button.disabled = false;
        return;
      }
      profile = result.data;
      msg.textContent = "Modifications enregistrées.";
      button.disabled = false;
      render();
    });
  client.auth.onAuthStateChange(function (event) {
    if (event === "SIGNED_OUT") location.replace(basePath + "/auth/");
  });
  boot();
})();
