// SB Localy — business detail page. ?id=N for the SB Marketing selection (data.js), ?fiche=<uuid> for an approved business account.
(async function detail() {
  const businesses = await sblAllBusinesses();
  const params = new URLSearchParams(location.search);
  const fiche = params.get("fiche"), id = params.get("id");
  const item = (fiche && businesses.find(b => b.id === fiche)) || businesses.find(b => b.href === "business.html?id=" + id) || businesses[0];
  if (!item) return;
  const $ = s => document.querySelector(s);
  const set = (s, v) => { $(s).textContent = v; };
  const place = [item.area, item.city].filter(Boolean).join(", ");

  document.title = `${item.name}${item.city ? " à " + item.city : ""} — SB Localy`;
  document.querySelector('meta[name="description"]').content = `${item.name}, ${item.sector.toLocaleLowerCase("fr")}${item.city ? " à " + item.city : ""}. Horaires, contact et informations sur SB Localy.`;

  const crumb = $("#crumb-sector"); crumb.textContent = item.sector; crumb.href = `./?secteur=${encodeURIComponent(item.sector)}`;
  set("#crumb-name", item.name); set("#detail-name", item.name); set("#detail-avatar", item.name.slice(0, 1));
  if (item.rating) { set("#detail-rating", item.rating); set("#detail-reviews", item.reviews); }
  else $("#detail-rating-line").innerHTML = `<span class="badge active">Nouveau sur SB Localy</span>`;
  set("#detail-location", `${item.sector}${place ? " · " + place : ""}`);
  set("#detail-badge", item.badge); set("#detail-description", item.description);
  set("#detail-proof", item.rating ? `${item.rating}/5 selon ${item.reviews} avis clients.` : "Fiche vérifiée et validée par l’équipe SB Marketing.");
  set("#detail-hours", item.hours || "Contactez l’entreprise"); set("#detail-phone-text", item.phone || "—"); set("#detail-address", item.address || place || "—");
  $("#detail-tags").innerHTML = (item.tags || []).map(t => `<span class="badge">${sblEsc(t)}</span>`).join("");

  const photos = [item.image, ...(item.gallery || [])].filter(Boolean);
  const gallery = $(".sbl-gallery");
  [["#detail-main-image", photos[0], `${item.name}${item.city ? " à " + item.city : ""}`], ["#detail-gallery-one", photos[1], `Ambiance chez ${item.name}`], ["#detail-gallery-two", photos[2], `Découvrir ${item.name}`]]
    .forEach(([s, src, alt]) => { const img = $(s); if (src) { img.src = src; img.alt = alt; } else img.remove(); });
  gallery.dataset.count = String(Math.min(photos.length, 3));
  if (!photos.length) gallery.hidden = true;

  const tel = item.phone ? `tel:${item.phone.replace(/[^\d+]/g, "")}` : "";
  if (tel) { $("#detail-call").href = tel; $("#detail-phone").href = tel; } else { $("#detail-call").hidden = true; $("#detail-phone").hidden = true; }
  $("#detail-map").href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.name + " " + (item.address || item.city))}`;
  const site = $("#detail-website");
  if (item.website && /^https?:\/\//.test(item.website)) site.href = item.website; else site.hidden = true;
  const links = $(".sbl-contact-actions");
  if (item.instagram) links.insertAdjacentHTML("beforeend", `<a class="lp-secondary" href="${sblEsc(item.instagram)}" target="_blank" rel="noopener">Instagram</a>`);
  if (item.facebook) links.insertAdjacentHTML("beforeend", `<a class="lp-secondary" href="${sblEsc(item.facebook)}" target="_blank" rel="noopener">Facebook</a>`);

  const save = $("#detail-save");
  save.addEventListener("click", () => {
    const on = save.getAttribute("aria-pressed") !== "true";
    save.setAttribute("aria-pressed", String(on));
    save.querySelector("span").textContent = on ? "Enregistré" : "Enregistrer";
  });

  const related = businesses.filter(b => b !== item)
    .sort((a, b) => (b.sector === item.sector) - (a.sector === item.sector) || (b.city === item.city) - (a.city === item.city)).slice(0, 3);
  $("#related-grid").innerHTML = related.map(b => `
    <a class="sbl-card" href="${sblEsc(b.href)}">
      <div class="sbl-card-img">${b.image ? `<img src="${sblEsc(b.image)}" alt="${sblEsc(b.name)}" loading="lazy">` : `<span class="sbl-card-ph">${sblIcon(b.sector)}</span>`}<span class="badge">${sblEsc(b.badge)}</span></div>
      <div class="sbl-card-body">
        <div class="sbl-card-top"><span class="sbl-sector">${sblIcon(b.sector)}${sblEsc(b.sector)}</span>${b.rating ? `<span class="sbl-rating"><span aria-hidden="true">★</span> ${sblEsc(b.rating)}</span>` : ""}</div>
        <h3>${sblEsc(b.name)}</h3><p>${[b.area, b.city].filter(Boolean).map(sblEsc).join(", ")}</p>
      </div>
    </a>`).join("");
})();
