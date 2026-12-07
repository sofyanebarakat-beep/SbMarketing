const params = new URLSearchParams(window.location.search);
const id = Number(params.get("id"));
const businesses = window.SB_LOCAL_BUSINESSES || [];
const item = businesses[id] || businesses[0];

if (item) {
  document.title = `${item.name} à ${item.city} — SB Local`;
  document.querySelector('meta[name="description"]').content = `${item.name}, ${item.sector.toLocaleLowerCase("fr")} à ${item.city}. Horaires, contact et informations sur SB Local.`;
  const set = (selector, value) => { document.querySelector(selector).textContent = value; };
  set("#crumb-name", item.name); set("#detail-sector", `${item.sector} · ${item.city}`); set("#detail-name", item.name);
  set("#detail-rating", `★ ${item.rating}`); set("#detail-reviews", item.reviews); set("#detail-location", `${item.area}, ${item.city}`);
  set("#detail-avatar", item.name.slice(0, 1)); set("#detail-heading", `${item.name}, une adresse à ${item.city}`); set("#detail-meta", `${item.sector} · ${item.area}`);
  set("#detail-proof", `${item.rating}/5 selon ${item.reviews} avis.`); set("#detail-description", item.description); set("#detail-address", item.address);
  set("#detail-hours", item.hours);
  const mainImage = document.querySelector("#detail-main-image"); mainImage.src = item.image; mainImage.alt = `${item.name} à ${item.city}`;
  const galleryOne = document.querySelector("#detail-gallery-one"); galleryOne.src = item.gallery[0]; galleryOne.alt = `Ambiance chez ${item.name}`;
  const galleryTwo = document.querySelector("#detail-gallery-two"); galleryTwo.src = item.gallery[1]; galleryTwo.alt = `Découvrir ${item.name}`;
  document.querySelector("#detail-tags").innerHTML = item.tags.map(tag => `<span>${tag}</span>`).join("");
  const phone = document.querySelector("#detail-phone"); phone.href = `tel:${item.phone.replace(/\s/g, "")}`; phone.textContent = `Appeler ${item.phone}`;
  const website = document.querySelector("#detail-website"); website.href = item.website;
  const related = businesses.map((business,index) => ({...business,index})).filter(business => business.index !== id).slice(0,3);
  document.querySelector("#related-grid").innerHTML = related.map(business => `<a class="business-card related-card" href="business.html?id=${business.index}"><div class="card-image"><img src="${business.image}" alt="${business.name}" loading="lazy"><span class="card-badge">${business.badge}</span></div><div class="card-body"><div class="card-meta"><span>${business.sector} · ${business.city}</span><span class="card-rating"><i>★</i> ${business.rating}</span></div><h3>${business.name}</h3><p>${business.area} · ${business.hours}</p></div></a>`).join("");
}

document.querySelector("#detail-save").addEventListener("click", event => { event.currentTarget.classList.toggle("is-saved"); event.currentTarget.textContent = event.currentTarget.classList.contains("is-saved") ? "♥ Enregistré" : "♡ Enregistrer"; });
