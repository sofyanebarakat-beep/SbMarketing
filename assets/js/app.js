(function () {
  "use strict";
  var $ = function (s) {
      return document.querySelector(s);
    },
    $$ = function (s) {
      return [].slice.call(document.querySelectorAll(s));
    };
  var base = location.hostname === "butcher.sbmarketing.fr" ? "" : "/butcher",
    cities = {},
    records = [],
    current = localStorage.getItem("bonne-boucherie-city") || "nice";
  function safe(v) {
    return String(v || "").replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c];
    });
  }
  function toast(text) {
    var el = $("#toast");
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(function () {
      el.classList.remove("show");
    }, 2500);
  }
  function empty(label) {
    return (
      '<div class="empty-state">Aucun ' +
      label +
      " publié dans cette ville pour le moment.</div>"
    );
  }
  function productCards(items) {
    return items.length
      ? items
          .map(function (x) {
            return (
              '<article class="listing-card"><div class="listing-image"><img src="' +
              safe(x.image_url && !/produits\.webp$/.test(x.image_url) ? x.image_url : "assets/images/etal.jpg") +
              '" alt="' +
              safe(x.name) +
              '" loading="lazy"></div><h3>' +
              safe(x.name) +
              "</h3><p>" +
              safe(x.description) +
              (x.price
                ? " · " +
                  Number(x.price).toLocaleString("fr-FR", {
                    style: "currency",
                    currency: "EUR",
                  })
                : "") +
              "</p><small>" +
              safe(x.shop) +
              "</small></article>"
            );
          })
          .join("")
      : empty("produit");
  }
  function offerCards(items) {
    return items.length
      ? items
          .map(function (x) {
            return (
              '<article class="offer-card"><small>' +
              safe(x.shop) +
              "</small><strong>" +
              safe(
                x.price
                  ? Number(x.price).toLocaleString("fr-FR", {
                      style: "currency",
                      currency: "EUR",
                    })
                  : "Offre",
              ) +
              "</strong><h3>" +
              safe(x.title) +
              "</h3><p>" +
              safe(x.description) +
              "</p></article>"
            );
          })
          .join("")
      : empty("promotion");
  }
  function render() {
    var info = cities[current],
      products = [],
      offers = [];
    records.forEach(function (s) {
      (s.products || []).forEach(function (p) {
        products.push(Object.assign({ shop: info.name }, p));
      });
      (s.promotions || []).forEach(function (o) {
        offers.push(Object.assign({ shop: info.name }, o));
      });
    });
    $$("[data-city-name]").forEach(function (el) {
      el.textContent = info.name;
    });
    $("#city-select").value = current;
    $("#product-grid").innerHTML = productCards(products);
    $("#offer-grid").innerHTML = offerCards(offers);
    $$("[data-city]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.city === current);
    });
    localStorage.setItem("bonne-boucherie-city", current);
  }
  async function load(city, announce) {
    current = city;
    var res = [];
    try {
      var response = await fetch(
        base + "/boucheries/data.php?city=" + encodeURIComponent(city),
      );
      if (response.ok) res = await response.json();
    } catch (e) {
      res = [];
    }
    records = Array.isArray(res) ? res : [];
    render();
    if (announce) toast("Résultats publiés pour " + cities[city].name);
  }
  async function boot() {
    var response = await fetch(base + "/config/cities.json"),
      config = await response.json();
    cities = config.cities || config;
    if (!cities[current]) current = "nice";
    $("#city-select").innerHTML = Object.keys(cities)
      .map(function (slug) {
        return (
          '<option value="' +
          slug +
          '">' +
          safe(cities[slug].name) +
          "</option>"
        );
      })
      .join("");
    $("#city-grid").innerHTML = Object.keys(cities)
      .map(function (slug, i) {
        return (
          '<a class="city-card" data-city="' +
          slug +
          '" href="' +
          base +
          "/boucheries/" +
          slug +
          '"><img src="assets/images/' +
          (i ? "artisan.jpg" : "loyalty-points-600.webp") +
          '" alt=""><strong>' +
          safe(cities[slug].name) +
          "</strong><small>" +
          cities[slug].postal_codes.length +
          " codes postaux</small></a>"
        );
      })
      .join("");
    $("#city-select").addEventListener("change", function (e) {
      load(e.target.value, true);
    });
    function categoryLinks() {
      $$("[data-category-slug]").forEach(function (a) {
        a.href = base + "/boucheries/" + current + "/" + a.dataset.categorySlug;
      });
    }
    categoryLinks();
    $("#city-select").addEventListener("change", categoryLinks);
    await load(current, false);
  }
  $("#search-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = $("#search-input").value.trim(),
      lower = q.toLowerCase(),
      target = null,
      postal = null;
    Object.keys(cities).some(function (slug) {
      var c = cities[slug];
      if (slug === lower || c.name.toLowerCase() === lower) {
        target = slug;
        return true;
      }
      if (c.postal_codes.indexOf(q) >= 0) {
        target = slug;
        postal = q;
        return true;
      }
      return false;
    });
    if (target) {
      location.href =
        base + "/boucheries/" + target + (postal ? "/" + postal : "");
      return;
    }
    location.href = base + "/boucheries/?q=" + encodeURIComponent(q);
  });
  var menu = $(".menu-button");
  menu.addEventListener("click", function () {
    var open = document.body.classList.toggle("menu-open");
    menu.setAttribute("aria-expanded", String(open));
  });
  $$(".mobile-nav a").forEach(function (a) {
    a.addEventListener("click", function () {
      document.body.classList.remove("menu-open");
    });
  });
  $("#year").textContent = new Date().getFullYear();
  boot().catch(function () {
    toast("Impossible de charger les données locales");
  });
})();
