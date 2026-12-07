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

const businesses = window.SB_LOCAL_BUSINESSES;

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

businessGrid.addEventListener("click", event => {
  const save = event.target.closest("[data-save]");
  if (save) { event.stopPropagation(); save.classList.toggle("is-saved"); save.textContent = save.classList.contains("is-saved") ? "♥" : "♡"; return; }
  const card = event.target.closest("[data-business]"); if (card) openBusiness(Number(card.dataset.business));
});
businessGrid.addEventListener("keydown", event => { if ((event.key === "Enter" || event.key === " ") && !event.target.matches("button")) { event.preventDefault(); openBusiness(Number(event.target.closest("[data-business]").dataset.business)); } });

function openBusiness(index) { window.location.href = `business.html?id=${index}`; }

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
