// SB Local — shared shell (top bar, sidebar, listing dialog), same patterns as /loyalty/dashboard/.
const SBL_ICONS = {
  "Restaurants": '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
  "Beauté & bien-être": '<path d="M9.94 14.06 2 22M12 2l2.4 5.6L20 10l-5.6 2.4L12 18l-2.4-5.6L4 10l5.6-2.4z"/>',
  "Maison & travaux": '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>',
  "Santé": '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  "Auto & mobilité": '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  "Shopping": '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>',
  "Services": '<rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  "Loisirs": '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>'
};
const SBL_CATEGORIES = Object.keys(SBL_ICONS);
const sblIcon = name => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${SBL_ICONS[name] || SBL_ICONS.Services}</svg>`;
const sblEsc = value => String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

(function shell() {
  const businesses = window.SB_LOCAL_BUSINESSES || [];
  const onHome = !!document.querySelector("#business-grid");

  // Sidebar categories with counts (dashboard nav style).
  const nav = document.querySelector("#category-nav");
  if (nav) nav.innerHTML = SBL_CATEGORIES.map(name => {
    const count = businesses.filter(b => b.sector === name).length;
    return `<a href="/local/?secteur=${encodeURIComponent(name)}" data-sector="${sblEsc(name)}">${sblIcon(name)}<span>${sblEsc(name)}</span><b class="sbl-count">${count}</b></a>`;
  }).join("");
  const total = document.querySelector("[data-total-count]");
  if (total) total.textContent = businesses.length;

  // Mobile menu.
  document.querySelectorAll("[data-menu]").forEach(el => el.addEventListener("click", () => document.body.classList.toggle("menu-open")));
  document.querySelectorAll(".sbx-sidebar a").forEach(a => a.addEventListener("click", () => document.body.classList.remove("menu-open")));

  // "/" focuses the search, like the dashboard.
  document.addEventListener("keydown", ev => {
    if (ev.key === "Escape") document.body.classList.remove("menu-open");
    if (ev.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      const search = document.querySelector("#search-query");
      if (search && search.offsetParent) { ev.preventDefault(); search.focus(); }
    }
  });

  // Search from a detail page goes back to the directory.
  const topSearch = document.querySelector("#top-search");
  if (topSearch && !onHome) topSearch.addEventListener("submit", ev => {
    ev.preventDefault();
    const q = topSearch.querySelector("input").value.trim();
    location.href = "/local/" + (q ? "?q=" + encodeURIComponent(q) : "") + "#businesses";
  });

  // Listing dialog: opens the visitor's mail app with the request filled in.
  const dialog = document.querySelector("#listing-dialog");
  if (!dialog) return;
  const form = dialog.querySelector("#listing-form");
  const success = dialog.querySelector(".sbl-success");
  const sector = dialog.querySelector("#listing-sector");
  sector.insertAdjacentHTML("beforeend", SBL_CATEGORIES.map(n => `<option>${sblEsc(n)}</option>`).join(""));
  document.querySelectorAll("[data-open-listing]").forEach(btn => btn.addEventListener("click", () => {
    document.body.classList.remove("menu-open");
    form.hidden = false; success.hidden = true; form.reset();
    dialog.showModal();
  }));
  dialog.querySelectorAll(".dialog-close").forEach(btn => btn.addEventListener("click", () => dialog.close()));
  dialog.addEventListener("click", ev => { if (ev.target === dialog) dialog.close(); });
  form.addEventListener("submit", ev => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    const body = `Bonjour SB Marketing,\n\nJe souhaite référencer mon entreprise sur SB Local.\n\nEntreprise : ${d.business}\nSecteur : ${d.sector}\nVille : ${d.city}\nTéléphone : ${d.phone}\nE-mail : ${d.email}\n`;
    location.href = `mailto:contact@sbmarketing.fr?subject=${encodeURIComponent("Référencement SB Local — " + d.business)}&body=${encodeURIComponent(body)}`;
    form.hidden = true; success.hidden = false;
  });
})();
