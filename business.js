// SB Local — business detail page.
(function detail() {
  const businesses = window.SB_LOCAL_BUSINESSES || [];
  const id = Number(new URLSearchParams(location.search).get("id"));
  const index = businesses[id] ? id : 0;
  const item = businesses[index];
  if (!item) return;
  const $ = s => document.querySelector(s);
  const set = (s, v) => { $(s).textContent = v; };

  document.title = `${item.name} à ${item.city} — SB Local`;
  document.querySelector('meta[name="description"]').content = `${item.name}, ${item.sector.toLocaleLowerCase("fr")} à ${item.city}. Horaires, contact et informations sur SB Local.`;
  document.querySelectorAll(".sbx-nav a[data-sector]").forEach(a => a.classList.toggle("active", a.dataset.sector === item.sector));

  const crumb = $("#crumb-sector"); crumb.textContent = item.sector; crumb.href = `/local/?secteur=${encodeURIComponent(item.sector)}`;
  set("#crumb-name", item.name); set("#detail-name", item.name); set("#detail-avatar", item.name.slice(0, 1));
  set("#detail-rating", item.rating); set("#detail-reviews", item.reviews); set("#detail-location", `${item.sector} · ${item.area}, ${item.city}`);
  set("#detail-badge", item.badge); set("#detail-description", item.description); set("#detail-proof", `${item.rating}/5 selon ${item.reviews} avis clients.`);
  set("#detail-hours", item.hours); set("#detail-phone-text", item.phone); set("#detail-address", item.address);
  $("#detail-tags").innerHTML = item.tags.map(t => `<span class="badge">${sblEsc(t)}</span>`).join("");

  [["#detail-main-image", item.image, `${item.name} à ${item.city}`], ["#detail-gallery-one", item.gallery[0], `Ambiance chez ${item.name}`], ["#detail-gallery-two", item.gallery[1], `Découvrir ${item.name}`]]
    .forEach(([s, src, alt]) => { const img = $(s); img.src = src; img.alt = alt; });

  const tel = `tel:${item.phone.replace(/\s/g, "")}`;
  $("#detail-call").href = tel; $("#detail-phone").href = tel;
  $("#detail-map").href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.name + " " + item.address)}`;
  const site = $("#detail-website");
  if (item.website && item.website !== "#") site.href = item.website; else site.hidden = true;

  const save = $("#detail-save");
  save.addEventListener("click", () => {
    const on = save.getAttribute("aria-pressed") !== "true";
    save.setAttribute("aria-pressed", String(on));
    save.querySelector("span").textContent = on ? "Enregistré" : "Enregistrer";
  });

  const related = businesses.map((b, i) => ({ ...b, i })).filter(b => b.i !== index)
    .sort((a, b) => (b.sector === item.sector) - (a.sector === item.sector) || (b.city === item.city) - (a.city === item.city)).slice(0, 3);
  $("#related-grid").innerHTML = related.map(b => `
    <a class="sbl-card" href="/local/business.html?id=${b.i}">
      <div class="sbl-card-img"><img src="${b.image}" alt="${sblEsc(b.name)}" loading="lazy"><span class="badge">${sblEsc(b.badge)}</span></div>
      <div class="sbl-card-body">
        <div class="sbl-card-top"><span class="sbl-sector">${sblIcon(b.sector)}${sblEsc(b.sector)}</span><span class="sbl-rating"><span aria-hidden="true">★</span> ${b.rating}</span></div>
        <h3>${sblEsc(b.name)}</h3><p>${sblEsc(b.area)}, ${sblEsc(b.city)}</p>
      </div>
    </a>`).join("");
})();
