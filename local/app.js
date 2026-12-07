const categories = [
  { name: "Restaurants", icon: "☕", text: "Tables, cafés & saveurs" },
  { name: "Beauté & bien-être", icon: "✦", text: "Coiffeurs, soins & beauté" },
  { name: "Maison & travaux", icon: "⌂", text: "Artisans & dépannage" },
  { name: "Santé", icon: "+", text: "Praticiens & spécialistes" },
  { name: "Auto & mobilité", icon: "◉", text: "Garages & transport" },
  { name: "Shopping", icon: "◇", text: "Boutiques & créateurs" },
  { name: "Services", icon: "◌", text: "Experts du quotidien" },
  { name: "Loisirs", icon: "△", text: "Sport, sorties & culture" }
];

const businesses = [
  { name:"Maison Léon", sector:"Restaurants", city:"Nice", area:"Vieux-Nice", rating:"4,9", reviews:124, badge:"Coup de cœur", image:"https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=900&q=82", tags:["Cuisine française","Terrasse"], description:"Une table de quartier généreuse où les produits frais et les recettes de saison sont à l’honneur.", phone:"04 93 00 12 24", hours:"Ouvert · ferme à 23h", website:"#" },
  { name:"Atelier June", sector:"Beauté & bien-être", city:"Cannes", area:"Centre-ville", rating:"4,8", reviews:89, badge:"Vérifié", image:"https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&w=900&q=82", tags:["Coiffure","Coloration"], description:"Un salon lumineux et chaleureux spécialisé dans les coupes naturelles et la coloration sur mesure.", phone:"04 92 98 44 10", hours:"Ouvert · ferme à 19h", website:"#" },
  { name:"Riviera Plomberie", sector:"Maison & travaux", city:"Nice", area:"Libération", rating:"4,9", reviews:57, badge:"Réponse rapide", image:"https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=900&q=82", tags:["Dépannage","Rénovation"], description:"Dépannage, installation et rénovation par une équipe locale disponible dans toute la métropole niçoise.", phone:"06 14 22 38 90", hours:"Disponible 7j/7", website:"#" },
  { name:"Cabinet Azur", sector:"Santé", city:"Antibes", area:"Juan-les-Pins", rating:"4,7", reviews:42, badge:"Vérifié", image:"https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=900&q=82", tags:["Dentaire","Sur rendez-vous"], description:"Un cabinet moderne qui place l’écoute, la prévention et le confort du patient au centre de chaque visite.", phone:"04 93 61 04 18", hours:"Ouvert · ferme à 18h", website:"#" },
  { name:"Garage Masséna", sector:"Auto & mobilité", city:"Nice", area:"Riquier", rating:"4,8", reviews:103, badge:"Recommandé", image:"https://images.unsplash.com/photo-1486006920555-c77dcf18193c?auto=format&fit=crop&w=900&q=82", tags:["Entretien","Diagnostic"], description:"Entretien multimarque, diagnostic et réparations avec des conseils clairs et un devis avant intervention.", phone:"04 93 55 31 77", hours:"Ouvert · ferme à 18h30", website:"#" },
  { name:"L'Échoppe Verte", sector:"Shopping", city:"Grasse", area:"Centre historique", rating:"4,9", reviews:76, badge:"Local & engagé", image:"https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=82", tags:["Épicerie","Produits locaux"], description:"Une épicerie indépendante qui sélectionne des produits locaux, responsables et pleins de goût.", phone:"04 93 70 08 52", hours:"Ouvert · ferme à 19h", website:"#" },
  { name:"Studio Pixel", sector:"Services", city:"Cannes", area:"Carnot", rating:"4,8", reviews:35, badge:"Pro SB", image:"https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=900&q=82", tags:["Design","Site internet"], description:"Identité visuelle, création web et contenu digital pour faire grandir les entreprises de la Côte d’Azur.", phone:"06 82 40 17 09", hours:"Sur rendez-vous", website:"https://www.sbmarketing.fr/" },
  { name:"Flow Yoga", sector:"Loisirs", city:"Antibes", area:"Vieil Antibes", rating:"4,9", reviews:68, badge:"Nouveau", image:"https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=900&q=82", tags:["Yoga","Pilates"], description:"Des cours en petits groupes pour respirer, bouger et retrouver son énergie dans un studio apaisant.", phone:"06 19 74 28 60", hours:"Cours aujourd’hui à 18h", website:"#" }
];

const categoryGrid = document.querySelector("#category-grid");
const businessGrid = document.querySelector("#business-grid");
const sectorFilter = document.querySelector("#sector-filter");
const resultLine = document.querySelector("#result-line");
const emptyState = document.querySelector("#empty-state");
const queryInput = document.querySelector("#search-query");
const citySelect = document.querySelector("#search-city");
let state = { query:"", city:"", sector:"" };

categories.forEach(category => {
  const count = businesses.filter(item => item.sector === category.name).length;
  categoryGrid.insertAdjacentHTML("beforeend", `<button class="category-card" type="button" data-sector="${category.name}"><span class="cat-icon">${category.icon}</span><h3>${category.name}</h3><p>${category.text}</p><b>${count}</b></button>`);
  sectorFilter.insertAdjacentHTML("beforeend", `<option value="${category.name}">${category.name}</option>`);
});

function renderBusinesses() {
  const normalized = state.query.toLocaleLowerCase("fr");
  const filtered = businesses.filter(item => {
    const text = `${item.name} ${item.sector} ${item.city} ${item.area} ${item.tags.join(" ")}`.toLocaleLowerCase("fr");
    return (!normalized || text.includes(normalized)) && (!state.city || item.city === state.city) && (!state.sector || item.sector === state.sector);
  });
  businessGrid.innerHTML = filtered.map((item, index) => `<article class="business-card" tabindex="0" role="button" data-business="${businesses.indexOf(item)}" aria-label="Voir la fiche de ${item.name}"><div class="card-image"><img src="${item.image}" alt="${item.name}, ${item.sector.toLocaleLowerCase("fr")}" loading="lazy"><span class="card-badge">${item.badge}</span><button class="card-heart" type="button" aria-label="Enregistrer ${item.name}" data-save>♡</button></div><div class="card-body"><div class="card-meta"><span>${item.sector} · ${item.city}</span><span class="card-rating"><i>★</i> ${item.rating} (${item.reviews})</span></div><h3>${item.name}</h3><p>${item.area} · ${item.hours}</p><div class="card-tags">${item.tags.map(tag => `<span>${tag}</span>`).join("")}</div></div></article>`).join("");
  resultLine.textContent = `${filtered.length} adresse${filtered.length > 1 ? "s" : ""} trouvée${filtered.length > 1 ? "s" : ""}${state.city ? ` à ${state.city}` : ""}`;
  emptyState.hidden = filtered.length !== 0;
  businessGrid.hidden = filtered.length === 0;
}

function applySearch() {
  state.query = queryInput.value.trim(); state.city = citySelect.value;
  renderBusinesses(); document.querySelector("#businesses").scrollIntoView({ behavior:"smooth" });
}

document.querySelector("#hero-search").addEventListener("submit", event => { event.preventDefault(); applySearch(); });
sectorFilter.addEventListener("change", () => { state.sector = sectorFilter.value; renderBusinesses(); });
categoryGrid.addEventListener("click", event => { const card = event.target.closest("[data-sector]"); if (!card) return; state.sector = card.dataset.sector; sectorFilter.value = state.sector; renderBusinesses(); document.querySelector("#businesses").scrollIntoView({behavior:"smooth"}); });
document.querySelector("#clear-filters").addEventListener("click", () => { state={query:"",city:"",sector:""}; queryInput.value=""; citySelect.value=""; sectorFilter.value=""; renderBusinesses(); });

const businessDialog = document.querySelector("#business-dialog");
businessGrid.addEventListener("click", event => {
  const save = event.target.closest("[data-save]");
  if (save) { event.stopPropagation(); save.classList.toggle("is-saved"); save.textContent = save.classList.contains("is-saved") ? "♥" : "♡"; return; }
  const card = event.target.closest("[data-business]"); if (card) openBusiness(Number(card.dataset.business));
});
businessGrid.addEventListener("keydown", event => { if ((event.key === "Enter" || event.key === " ") && !event.target.matches("button")) { event.preventDefault(); openBusiness(Number(event.target.closest("[data-business]").dataset.business)); } });

function openBusiness(index) {
  const item = businesses[index];
  document.querySelector("#dialog-content").innerHTML = `<div class="dialog-business-header"><img src="${item.image}" alt="${item.name}"><span>${item.badge}</span></div><div class="dialog-title-row"><div><span class="overline">${item.sector} · ${item.city}</span><h2>${item.name}</h2></div><b>★ ${item.rating}</b></div><p class="dialog-description">${item.description}</p><div class="dialog-details"><div><small>Adresse</small><b>${item.area}, ${item.city}</b></div><div><small>Horaires</small><b>${item.hours}</b></div></div><div class="dialog-actions"><a href="tel:${item.phone.replace(/\s/g,"")}">Appeler ${item.phone}</a><a class="secondary" href="${item.website}">Voir le site</a></div>`;
  businessDialog.showModal();
}

document.querySelectorAll("dialog .dialog-close").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));
document.querySelectorAll("dialog").forEach(dialog => dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); }));

const listingDialog = document.querySelector("#listing-dialog");
document.querySelectorAll("[data-open-listing]").forEach(button => button.addEventListener("click", () => { document.querySelector(".mobile-nav").hidden = true; listingDialog.showModal(); }));
document.querySelector("#listing-form").addEventListener("submit", event => { event.preventDefault(); event.currentTarget.hidden = true; listingDialog.querySelector(".form-success").hidden = false; });

const menuButton = document.querySelector(".menu-button");
const mobileNav = document.querySelector(".mobile-nav");
menuButton.addEventListener("click", () => { const open = menuButton.getAttribute("aria-expanded") === "true"; menuButton.setAttribute("aria-expanded", String(!open)); mobileNav.hidden = open; mobileNav.classList.toggle("is-open", !open); });
mobileNav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => { mobileNav.hidden = true; mobileNav.classList.remove("is-open"); menuButton.setAttribute("aria-expanded","false"); }));

renderBusinesses();
