/* Les Artisans Bouchers — homepage: menu, city filter, live search suggestions.
   Butchers, products and offers are rendered by index.php; window.SEARCH_INDEX holds
   the published butchers for instant suggestions (name, city, postal code, address, category). */
(function () {
  "use strict";
  function qs(s, el) { return (el || document).querySelector(s); }
  function qsa(s, el) { return [].slice.call((el || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function norm(v) {
    return String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, " ").trim();
  }
  var INDEX = (window.SEARCH_INDEX || []).map(function (s) {
    s.hay = norm([s.n, s.c, s.p, s.a, s.k, s.x].join(" "));
    s.nn = norm(s.n);
    return s;
  });
  var CATS = [
    ["boucherie-halal", "Boucheries halal", "halal"],
    ["boucherie-traditionnelle", "Boucheries traditionnelles", "traditionnelle"],
    ["charcuterie", "Charcuteries", "charcuterie"],
    ["volailles", "Volailles", "volaille"]
  ];

  /* ---------- suggestions ---------- */
  function suggestions(q) {
    var words = norm(q).split(" ").filter(Boolean);
    if (!words.length) return [];
    var shops = INDEX.filter(function (s) {
      return words.every(function (w) { return s.hay.indexOf(w) > -1; });
    }).sort(function (a, b) {
      return (b.nn.indexOf(words[0]) === 0) - (a.nn.indexOf(words[0]) === 0) || a.n.localeCompare(b.n);
    });
    var cities = {}, postals = {};
    INDEX.forEach(function (s) {
      var cn = norm(s.c);
      if (words.every(function (w) { return cn.indexOf(w) > -1; })) (cities[s.cs] = cities[s.cs] || { name: s.c, slug: s.cs, n: 0 }).n++;
      if (s.p && words.length === 1 && s.p.indexOf(words[0]) === 0) (postals[s.p] = postals[s.p] || { code: s.p, city: s.c, slug: s.cs, n: 0 }).n++;
    });
    var out = [];
    shops.slice(0, 6).forEach(function (s) {
      out.push({ group: "Boucheries", url: s.u, html:
        '<span class="sg-thumb">' + (s.i ? '<img src="' + esc(s.i) + '" alt="">' : esc(s.n.charAt(0))) + '</span>' +
        '<span class="sg-text"><b>' + mark(s.n, words) + '</b><small>' + esc(s.k) + ' · ' + mark([s.a, s.p + " " + s.c].filter(Boolean).join(", "), words) + "</small></span>" });
    });
    Object.keys(cities).forEach(function (k) {
      var c = cities[k];
      out.push({ group: "Villes", url: "/boucheries/" + c.slug, html: '<span class="sg-icon">⌖</span><span class="sg-text"><b>Boucheries à ' + mark(c.name, words) + "</b><small>" + c.n + " boucherie" + (c.n > 1 ? "s" : "") + "</small></span>" });
    });
    Object.keys(postals).forEach(function (k) {
      var p = postals[k];
      out.push({ group: "Codes postaux", url: "/boucheries/" + p.slug + "/" + p.code, html: '<span class="sg-icon">#</span><span class="sg-text"><b>' + mark(p.code, words) + " " + esc(p.city) + "</b><small>" + p.n + " boucherie" + (p.n > 1 ? "s" : "") + "</small></span>" });
    });
    CATS.forEach(function (c) {
      if (!words.every(function (w) { return norm(c[1]).indexOf(w) > -1 || c[2].indexOf(w) > -1; })) return;
      var n = INDEX.filter(function (s) { return s.hay.indexOf(c[2]) > -1; }).length;
      if (n) out.push({ group: "Catégories", url: "/boucheries/?categorie=" + c[0], html: '<span class="sg-icon">✦</span><span class="sg-text"><b>' + esc(c[1]) + "</b><small>" + n + " boucherie" + (n > 1 ? "s" : "") + "</small></span>" });
    });
    return out;
  }
  function mark(text, words) {
    var t = esc(text);
    words.forEach(function (w) {
      if (w.length < 2) return;
      var src = norm(text), i = src.indexOf(w);
      if (i < 0 || src.length !== String(text).length) return;
      var raw = String(text).substr(i, w.length);
      t = t.replace(esc(raw), "<mark>" + esc(raw) + "</mark>");
    });
    return t;
  }

  qsa("[data-search]").forEach(function (form) {
    var input = qs("[data-search-input]", form), box = qs("[data-search-suggest]", form), items = [], active = -1;
    function close() { box.hidden = true; active = -1; input.setAttribute("aria-expanded", "false"); }
    function render() {
      var q = input.value.trim();
      items = suggestions(q);
      if (!q) { close(); return; }
      var html = "", last = "";
      items.forEach(function (it, i) {
        if (it.group !== last) { html += '<div class="sg-group">' + it.group + "</div>"; last = it.group; }
        html += '<a class="sg-item" role="option" id="' + input.id + "-o" + i + '" href="' + esc(it.url) + '">' + it.html + "</a>";
      });
      html += '<a class="sg-all" href="/boucheries/?q=' + encodeURIComponent(q) + '">Voir tous les résultats pour « ' + esc(q) + " » →</a>";
      if (!items.length) html = '<div class="sg-empty">Aucune boucherie ne correspond à « ' + esc(q) + " ».</div>" + html;
      box.innerHTML = html;
      box.hidden = false;
      active = -1;
      input.setAttribute("aria-expanded", "true");
    }
    function move(d) {
      var links = qsa(".sg-item,.sg-all", box);
      if (!links.length) return;
      active = (active + d + links.length) % links.length;
      links.forEach(function (l, i) { l.classList.toggle("is-active", i === active); });
      input.setAttribute("aria-activedescendant", links[active].id || "");
      links[active].scrollIntoView({ block: "nearest" });
    }
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-expanded", "false");
    box.setAttribute("role", "listbox");
    input.addEventListener("input", render);
    input.addEventListener("focus", function () { if (input.value.trim()) render(); });
    input.addEventListener("keydown", function (e) {
      if (box.hidden) return;
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Escape") close();
      else if (e.key === "Enter" && active > -1) { e.preventDefault(); location.href = qsa(".sg-item,.sg-all", box)[active].href; }
    });
    form.addEventListener("submit", function (e) {
      var q = input.value.trim();
      if (!q) { e.preventDefault(); input.focus(); return; }
      // exact city or postal code → go straight to its page
      var nq = norm(q), hit = INDEX.filter(function (s) { return norm(s.c) === nq || s.p === q || s.nn === nq; })[0];
      if (hit) { e.preventDefault(); location.href = hit.nn === nq ? hit.u : s2url(hit, q); }
    });
    function s2url(s, q) { return s.p === q ? "/boucheries/" + s.cs + "/" + s.p : "/boucheries/" + s.cs; }
    document.addEventListener("click", function (e) { if (!form.contains(e.target)) close(); });
  });

  /* ---------- city filter on the butcher grid ---------- */
  qsa("[data-city-filter]").forEach(function (b) {
    b.addEventListener("click", function () {
      var city = b.dataset.cityFilter;
      qsa("[data-city-filter]").forEach(function (x) { x.classList.toggle("is-active", x === b); x.setAttribute("aria-selected", String(x === b)); });
      qsa("#shop-grid .shop-card").forEach(function (c) { c.hidden = !!city && c.dataset.city !== city; });
    });
  });

  /* ---------- menu + footer year ---------- */
  var menu = qs(".menu-button");
  if (menu) menu.addEventListener("click", function () {
    var open = document.body.classList.toggle("menu-open");
    menu.setAttribute("aria-expanded", String(open));
  });
  qsa(".mobile-nav a").forEach(function (a) { a.addEventListener("click", function () { document.body.classList.remove("menu-open"); }); });
  var year = qs("#year");
  if (year) year.textContent = new Date().getFullYear();
})();
