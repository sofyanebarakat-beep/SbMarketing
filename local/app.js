// SB Localy — directory page. Shared pieces (icons, categories, dialog) lives in shell.js.
(async function directory() {
  const businesses = await sblAllBusinesses();
  sblRenderCats(businesses);
  const $ = s => document.querySelector(s);
  const grid = $("#business-grid"), resultLine = $("#result-line"), empty = $("#empty-state");
  const queryInput = $("#search-query"), citySelect = $("#search-city"), sectorFilter = $("#sector-filter");
  const params = new URLSearchParams(location.search);
  const state = { query: params.get("q") || "", city: params.get("ville") || "", sector: params.get("secteur") || "" };

  const cities = [...new Set(businesses.map(b => b.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  citySelect.insertAdjacentHTML("beforeend", cities.map(c => `<option>${sblEsc(c)}</option>`).join(""));
  sectorFilter.insertAdjacentHTML("beforeend", SBL_CATEGORIES.map(c => `<option>${sblEsc(c)}</option>`).join(""));

  // KPI tiles, computed from the real data.
  const num = v => parseFloat(String(v).replace(",", "."));
  const rated = businesses.filter(b => b.rating);
  const avg = rated.length ? rated.reduce((s, b) => s + num(b.rating), 0) / rated.length : 0;
  const reviews = businesses.reduce((s, b) => s + b.reviews, 0);
  const sectors = new Set(businesses.map(b => b.sector)).size;
  $("#stats").innerHTML = [
    ["Adresses référencées", businesses.length, "Vérifiées par SB Marketing"],
    ["Secteurs d’activité", sectors, `${SBL_CATEGORIES.length} catégories disponibles`],
    ["Villes couvertes", cities.length, cities.join(" · ")],
    ["Note moyenne", avg.toFixed(1).replace(".", ",") + "/5", `${reviews.toLocaleString("fr-FR")} avis clients`]
  ].map(([label, value, sub]) => `<div class="stat-card"><small>${label}</small><strong>${value}</strong><span>${sblEsc(sub)}</span></div>`).join("");

  function syncUrl() {
    const p = new URLSearchParams();
    if (state.query) p.set("q", state.query);
    if (state.city) p.set("ville", state.city);
    if (state.sector) p.set("secteur", state.sector);
    history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : "") + location.hash);
  }

  function render() {
    queryInput.value = state.query; citySelect.value = state.city; sectorFilter.value = state.sector;
    document.querySelectorAll(".sbl-cat").forEach(a => a.classList.toggle("active", a.dataset.sector === state.sector));
    const q = state.query.toLocaleLowerCase("fr");
    const list = businesses.map((b, i) => ({ ...b, i })).filter(b => {
      const text = `${b.name} ${b.sector} ${b.city} ${b.area} ${(b.tags || []).join(" ")}`.toLocaleLowerCase("fr");
      return (!q || text.includes(q)) && (!state.city || b.city === state.city) && (!state.sector || b.sector === state.sector);
    });
    $("#listing-title").textContent = state.sector || "Toutes les adresses";
    resultLine.textContent = `${list.length} adresse${list.length > 1 ? "s" : ""} trouvée${list.length > 1 ? "s" : ""}${state.city ? ` à ${state.city}` : ""}`;
    const chips = [["query", state.query && `« ${state.query} »`], ["city", state.city], ["sector", state.sector]].filter(c => c[1]);
    const chipBox = $("#active-filters");
    chipBox.hidden = !chips.length;
    chipBox.innerHTML = chips.map(([key, label]) => `<button type="button" class="badge" data-clear="${key}">${sblEsc(label)}<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg><span class="sbx-sr">Retirer ce filtre</span></button>`).join("");
    grid.innerHTML = list.map(b => `
      <a class="sbl-card" href="${sblEsc(b.href)}">
        <div class="sbl-card-img">${b.image ? `<img src="${sblEsc(b.image)}" alt="${sblEsc(b.name)}, ${sblEsc(b.sector.toLocaleLowerCase("fr"))}" loading="lazy">` : `<span class="sbl-card-ph">${sblIcon(b.sector)}</span>`}<span class="badge">${sblEsc(b.badge)}</span></div>
        <div class="sbl-card-body">
          <div class="sbl-card-top"><span class="sbl-sector">${sblIcon(b.sector)}${sblEsc(b.sector)}</span>${b.rating ? `<span class="sbl-rating"><span aria-hidden="true">★</span> ${sblEsc(b.rating)} <small>(${b.reviews})</small></span>` : ""}</div>
          <h3>${sblEsc(b.name)}</h3>
          <p>${[b.area, b.city].filter(Boolean).map(sblEsc).join(", ")}</p>
          ${b.hours ? `<div class="sbl-card-foot"><span class="badge ${/^Ouvert|Disponible/.test(b.hours) ? "active" : ""}">${sblEsc(b.hours)}</span></div>` : ""}
        </div>
      </a>`).join("");
    empty.hidden = list.length !== 0;
    grid.hidden = list.length === 0;
  }

  const update = () => { syncUrl(); render(); };
  $("#hero-search").addEventListener("submit", ev => { ev.preventDefault(); state.query = queryInput.value.trim(); update(); $("#businesses").scrollIntoView({ behavior: "smooth" }); });
  queryInput.addEventListener("input", () => { state.query = queryInput.value.trim(); update(); });
  citySelect.addEventListener("change", () => { state.city = citySelect.value; update(); });
  sectorFilter.addEventListener("change", () => { state.sector = sectorFilter.value; update(); });
  $("#active-filters").addEventListener("click", ev => { const c = ev.target.closest("[data-clear]"); if (c) { state[c.dataset.clear] = ""; update(); } });
  $("#clear-filters").addEventListener("click", () => { state.query = state.city = state.sector = ""; update(); });
  $("#category-grid").addEventListener("click", ev => {
    const a = ev.target.closest(".sbl-cat"); if (!a) return;
    ev.preventDefault();
    state.sector = state.sector === a.dataset.sector ? "" : a.dataset.sector; update();
    $("#businesses").scrollIntoView({ behavior: "smooth" });
  });

  render();
})();
