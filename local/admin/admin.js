// SB Localy — super admin: every business account and its listing. Approve, send back for changes, suspend,
// and edit any field. Access is checked in the database (is_platform_admin) for every read and write.
(function () {
  "use strict";
  const db = sblDb();
  const esc = v => sblEsc(v == null ? "" : v);
  const box = document.querySelector("[data-content]");
  const S = { session: null, rows: [], dirty: false };

  const svg = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const I = {
    check: svg('<path d="M20 6 9 17l-5-5"/>'), x: svg('<path d="M18 6 6 18M6 6l12 12"/>'), back: svg('<path d="m15 18-6-6 6-6"/>'),
    clock: svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'), alert: svg('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>'),
    external: svg('<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'), store: svg('<path d="M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 9l2.45-4.9A2 2 0 0 1 7.24 3h9.52a2 2 0 0 1 1.8 1.1L21 9M12 3v6"/>')
  };
  const FILTERS = {
    all: ["Toutes les fiches", () => true],
    pending: ["À valider", r => r.status === "pending"],
    approved: ["En ligne", r => r.status === "approved"],
    draft: ["Brouillons", r => r.status === "draft"],
    blocked: ["Refusées & suspendues", r => r.status === "rejected" || r.status === "suspended"]
  };
  const date = (v, time) => v ? new Date(v).toLocaleDateString("fr-FR", time ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" }) : "—";
  const ago = v => {
    if (!v) return "—";
    const m = Math.round((Date.now() - new Date(v)) / 60000);
    if (m < 60) return m <= 1 ? "à l’instant" : `il y a ${m} min`;
    if (m < 1440) return `il y a ${Math.round(m / 60)} h`;
    if (m < 43200) return `il y a ${Math.round(m / 1440)} j`;
    return date(v);
  };
  const badge = s => { const st = SBL_STATUS[s] || SBL_STATUS.draft; return `<span class="badge ${st.cls}">${esc(st.label)}</span>`; };
  const editedAfter = r => r.status === "approved" && r.approved_at && new Date(r.updated_at) - new Date(r.approved_at) > 120000;
  const field = (label, input, opts = {}) => `<label class="lp-field${opts.wide ? " wide" : ""}"><span><span>${label}</span>${opts.hint ? `<small class="hint">${opts.hint}</small>` : ""}</span>${input}</label>`;

  function toast(text) {
    let t = document.querySelector(".dashboard-toast");
    if (!t) { t = document.createElement("div"); t.className = "dashboard-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = text; t.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.textContent = label || "Patientez…"; btn.disabled = true; }
    else { btn.innerHTML = btn.dataset.label || btn.innerHTML; btn.disabled = false; }
  }

  /* ---------- Sign-in ---------- */
  function loginView(msg) {
    document.body.classList.add("is-auth");
    box.removeAttribute("aria-busy");
    box.innerHTML = `<div class="sbl-auth" style="grid-template-columns:minmax(0,400px);justify-content:center"><section class="sbl-auth-card">
      <h2>Administration SB Localy</h2><p>Accès réservé à SB Marketing.</p>
      ${msg ? `<div class="notice error" style="margin:16px 0 0">${esc(msg)}</div>` : ""}
      <form data-login novalidate>
        ${field("E-mail", '<input type="email" name="email" autocomplete="email" required>')}
        ${field("Mot de passe", '<input type="password" name="password" autocomplete="current-password" required>')}
        <button class="lp-primary" type="submit">Se connecter</button>
        <p class="lp-message" data-msg role="alert"></p>
      </form></section></div>`;
    const f = box.querySelector("[data-login]");
    f.onsubmit = async ev => {
      ev.preventDefault();
      const b = f.querySelector("button"), m = f.querySelector("[data-msg]");
      busy(b, true, "Connexion…");
      const { error } = await db.auth.signInWithPassword({ email: f.email.value.trim().toLowerCase(), password: f.password.value });
      busy(b, false);
      if (error) { m.textContent = /Invalid login/i.test(error.message) ? "E-mail ou mot de passe incorrect." : error.message; return; }
      start();
    };
  }

  /* ---------- Data ---------- */
  async function load() {
    const { data, error } = await db.rpc("localy_admin_listings");
    if (error) throw error;
    S.rows = data || [];
    const pending = S.rows.filter(FILTERS.pending[1]).length, c = document.querySelector('[data-count="pending"]');
    c.textContent = pending; c.hidden = !pending;
  }

  function route() {
    const h = location.hash.replace("#", "");
    if (h.startsWith("fiche/")) return { view: "detail", id: h.slice(6) };
    if (h.startsWith("list/")) return { view: "list", filter: FILTERS[h.slice(5)] ? h.slice(5) : "all" };
    return { view: "overview" };
  }

  function render() {
    const r = route();
    document.body.classList.remove("is-auth", "menu-open");
    const key = r.view === "list" ? r.filter : r.view === "overview" ? "overview" : "";
    document.querySelectorAll("[data-route]").forEach(a => a.classList.toggle("active", a.dataset.route === key));
    box.removeAttribute("aria-busy");
    if (r.view === "detail") detailView(r.id); else if (r.view === "list") listView(r.filter); else overview();
    document.title = (r.view === "detail" ? "Fiche" : r.view === "list" ? FILTERS[r.filter][0] : "Vue d’ensemble") + " · Admin SB Localy";
    box.classList.remove("is-ready"); void box.offsetWidth; box.classList.add("is-ready");
    const s = document.querySelector("[data-search]"); if (s && r.view !== "list") s.value = "";
  }

  /* ---------- Views ---------- */
  const thumb = r => `<div class="sbl-thumb">${r.image_url ? `<img src="${esc(r.image_url)}" alt="" loading="lazy">` : `<span>${sblIcon(r.sector || "Services")}</span>`}<div style="min-width:0"><strong>${esc(r.business_name || "Sans nom")}</strong><small>${esc(r.sector || "Secteur non renseigné")}</small></div></div>`;
  const account = r => `<strong style="font-weight:400">${esc(r.account_email)}</strong><small class="sbl-mini ${r.email_confirmed_at ? "ok" : "warn"}">${r.email_confirmed_at ? "E-mail confirmé" : "E-mail non confirmé"}</small>`;
  const rowsHtml = (rows, cols) => rows.map(r => `<tr class="is-link" data-href="#fiche/${esc(r.id)}" tabindex="0">${cols.map(c => `<td>${c(r)}</td>`).join("")}</tr>`).join("");
  function bindRows() {
    box.querySelectorAll("tr[data-href]").forEach(tr => {
      tr.onclick = () => { location.hash = tr.dataset.href; };
      tr.onkeydown = ev => { if (ev.key === "Enter") location.hash = tr.dataset.href; };
    });
  }

  function overview() {
    const rows = S.rows, n = f => rows.filter(FILTERS[f][1]).length;
    const unconfirmed = rows.filter(r => !r.email_confirmed_at).length, edited = rows.filter(editedAfter);
    const week = rows.filter(r => Date.now() - new Date(r.account_created_at) < 7 * 864e5).length;
    const pending = rows.filter(FILTERS.pending[1]).sort((a, b) => new Date(a.submitted_at) - new Date(b.submitted_at));
    const recent = rows.slice().sort((a, b) => new Date(b.account_created_at) - new Date(a.account_created_at)).slice(0, 8);
    box.innerHTML = `<div class="view-head"><div><h1>Vue d’ensemble</h1><p>Les comptes professionnels SB Localy et leurs fiches.</p></div><div class="view-head-actions"><button class="lp-secondary" type="button" data-reload>Actualiser</button></div></div>
      ${pending.length ? `<div class="sbx-banner warning">${I.clock}<div><strong>${pending.length} fiche${pending.length > 1 ? "s" : ""} à valider</strong><p>La plus ancienne attend depuis ${esc(ago(pending[0].submitted_at).replace("il y a ", ""))}.</p></div><a class="lp-secondary" href="#list/pending" style="margin-left:auto">Voir</a></div>` : ""}
      <section class="stats-grid">
        <a class="stat-card" href="#list/all"><small>Comptes créés</small><strong>${rows.length}</strong><span>${week} cette semaine</span></a>
        <a class="stat-card" href="#list/pending"><small>À valider</small><strong>${n("pending")}</strong><span>Envoyées par les entreprises</span></a>
        <a class="stat-card" href="#list/approved"><small>En ligne</small><strong>${n("approved")}</strong><span>${edited.length} modifiée${edited.length > 1 ? "s" : ""} après validation</span></a>
        <a class="stat-card" href="#list/draft"><small>Brouillons</small><strong>${n("draft")}</strong><span>${unconfirmed} e-mail${unconfirmed > 1 ? "s" : ""} non confirmé${unconfirmed > 1 ? "s" : ""}</span></a>
      </section>
      <div class="overview-lower">
        <div style="display:grid;gap:16px;min-width:0">
          <section class="panel" style="margin:0"><div class="panel-head"><div><h2>À valider</h2><p>Du plus ancien au plus récent.</p></div><a class="lp-secondary" href="#list/pending">Tout voir</a></div>
            ${pending.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Entreprise</th><th>Ville</th><th>Envoyée</th><th></th></tr></thead><tbody>${rowsHtml(pending.slice(0, 6), [thumb, r => esc(r.city || "—"), r => ago(r.submitted_at), () => '<span class="small-btn">Examiner</span>'])}</tbody></table></div>`
              : `<div class="empty-state"><span class="empty-icon">${I.check}</span><strong>Rien à valider</strong><p>Les nouvelles fiches envoyées apparaîtront ici.</p></div>`}
          </section>
          <section class="panel" style="margin:0"><div class="panel-head"><div><h2>Dernières inscriptions</h2><p>Qui a créé un compte récemment.</p></div><a class="lp-secondary" href="#list/all">Tous les comptes</a></div>
            ${recent.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Entreprise</th><th>Compte</th><th>Inscription</th><th>Statut</th></tr></thead><tbody>${rowsHtml(recent, [thumb, account, r => ago(r.account_created_at), r => badge(r.status)])}</tbody></table></div>`
              : `<div class="empty-state"><span class="empty-icon">${I.store}</span><strong>Aucun compte pour l’instant</strong><p>Les entreprises s’inscrivent depuis « Ajouter mon entreprise » sur SB Localy.</p></div>`}
          </section>
        </div>
        <aside class="overview-side" style="display:grid;gap:16px">
          <section class="panel" style="margin:0"><div class="panel-head"><div><h2>Répartition</h2></div></div>
            ${["approved", "pending", "draft", "rejected", "suspended"].map(s => `<a class="health-row" href="#list/${s === "rejected" || s === "suspended" ? "blocked" : s}"><span>${esc(SBL_STATUS[s].label)}</span><b>${rows.filter(r => r.status === s).length}</b></a>`).join("")}</section>
          ${edited.length ? `<section class="panel" style="margin:0"><div class="panel-head"><div><h2>Modifiées après validation</h2><p>Fiches en ligne changées par l’entreprise depuis leur validation.</p></div></div>${edited.slice(0, 6).map(r => `<a class="health-row" href="#fiche/${esc(r.id)}"><span>${esc(r.business_name)}</span><b>${esc(ago(r.updated_at))}</b></a>`).join("")}</section>` : ""}
        </aside>
      </div>`;
    bindRows();
    box.querySelector("[data-reload]").onclick = async () => { await load(); render(); toast("Données actualisées"); };
  }

  function listView(filter) {
    const [title, test] = FILTERS[filter];
    const rows = S.rows.filter(test);
    const chips = Object.entries(FILTERS).map(([k, [label, t]]) => `<a href="#list/${k}" class="${k === filter ? "active" : ""}">${esc(label)} <b>${S.rows.filter(t).length}</b></a>`).join("");
    box.innerHTML = `<div class="view-head"><div><h1>${esc(title)}</h1><p>${rows.length} fiche${rows.length > 1 ? "s" : ""}. Cliquez sur une ligne pour l’examiner ou la modifier.</p></div></div>
      <nav class="sbl-admin-filters" aria-label="Filtrer par statut">${chips}</nav>
      <section class="panel" style="padding:0;overflow:hidden">
        ${rows.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Entreprise</th><th>Compte</th><th>Ville</th><th>Statut</th><th>Inscription</th><th>Mise à jour</th></tr></thead><tbody>${rowsHtml(rows, [thumb, account, r => esc(r.city || "—"), r => badge(r.status) + (editedAfter(r) ? '<small class="sbl-mini warn">Modifiée depuis</small>' : ""), r => date(r.account_created_at), r => ago(r.updated_at)])}</tbody></table></div>`
          : `<div class="empty-state"><span class="empty-icon">${I.store}</span><strong>Aucune fiche ici</strong><p>Changez de filtre pour voir les autres fiches.</p></div>`}
      </section>`;
    bindRows();
    const s = document.querySelector("[data-search]"); if (s.value) s.dispatchEvent(new Event("input"));
  }

  function detailView(id) {
    const r = S.rows.find(x => x.id === id);
    if (!r) { box.innerHTML = `<div class="notice error">Fiche introuvable. <a href="#list/all">Retour aux fiches</a></div>`; return; }
    const sectors = SBL_CATEGORIES.map(c => `<option${r.sector === c ? " selected" : ""}>${esc(c)}</option>`).join("");
    const photos = [r.image_url, ...(r.gallery || [])].filter(Boolean);
    const a = v => esc(v || "");
    box.innerHTML = `<a class="sbl-link" href="#list/all" style="display:inline-flex;align-items:center;gap:4px;margin-bottom:8px">${I.back}Toutes les fiches</a>
      <div class="view-head"><div><h1>${esc(r.business_name || "Sans nom")}</h1><p class="sbl-status">${badge(r.status)}${r.featured ? '<span class="badge in_progress">Mise en avant</span>' : ""}${editedAfter(r) ? '<span class="badge pending">Modifiée après validation</span>' : ""}<span>${esc(r.sector || "")}${r.city ? " · " + esc(r.city) : ""}</span></p></div>
        <div class="view-head-actions">${r.status === "approved" ? `<a class="lp-secondary" href="../business.html?fiche=${encodeURIComponent(r.id)}" target="_blank" rel="noopener">${I.external}Voir en ligne</a>` : ""}</div></div>
      ${r.status === "pending" ? `<div class="sbx-banner warning">${I.clock}<div><strong>Envoyée pour validation ${esc(ago(r.submitted_at))}</strong><p>Vérifiez les informations et les photos, puis approuvez ou demandez des corrections.</p></div></div>` : ""}
      ${r.rejection_reason && (r.status === "rejected" || r.status === "suspended") ? `<div class="sbx-banner critical">${I.alert}<div><strong>Motif envoyé à l’entreprise</strong><p>${esc(r.rejection_reason)}</p></div></div>` : ""}
      <div class="sbl-editor">
        <form class="sbl-editor-main" data-admin-form novalidate>
          <section class="panel"><div class="panel-head"><div><h2>Informations principales</h2></div></div><div class="form-grid">
            ${field("Nom de l’entreprise", `<input name="business_name" maxlength="120" value="${a(r.business_name)}">`, { wide: true })}
            ${field("Secteur", `<select name="sector"><option value="">—</option>${sectors}</select>`)}
            ${field("Mots-clés", `<input name="tags" value="${a((r.tags || []).join(", "))}">`, { hint: "virgules, 8 max." })}
            ${field("Phrase d’accroche", `<input name="short_description" maxlength="160" value="${a(r.short_description)}">`, { wide: true })}
            ${field("Description", `<textarea name="description" maxlength="2000" rows="6">${esc(r.description)}</textarea>`, { wide: true })}
          </div></section>
          <section class="panel"><div class="panel-head"><div><h2>Coordonnées publiques</h2></div></div><div class="form-grid">
            ${field("Adresse", `<input name="address" maxlength="200" value="${a(r.address)}">`, { wide: true })}
            ${field("Ville", `<input name="city" maxlength="80" value="${a(r.city)}">`)}
            ${field("Quartier", `<input name="area" maxlength="80" value="${a(r.area)}">`)}
            ${field("Téléphone", `<input name="phone" maxlength="30" value="${a(r.phone)}">`)}
            ${field("E-mail de contact", `<input type="email" name="email" maxlength="254" value="${a(r.email)}">`)}
            ${field("Site internet", `<input name="website" value="${a(r.website)}" placeholder="https://">`, { wide: true })}
            ${field("Instagram", `<input name="instagram" value="${a(r.instagram)}" placeholder="https://">`)}
            ${field("Facebook", `<input name="facebook" value="${a(r.facebook)}" placeholder="https://">`)}
            ${field("Horaires", `<textarea name="hours" maxlength="300" rows="3">${esc(r.hours)}</textarea>`, { wide: true })}
          </div></section>
          <section class="panel"><div class="panel-head"><div><h2>Photos</h2><p>${photos.length} photo${photos.length > 1 ? "s" : ""}. Retirez une photo qui ne convient pas puis enregistrez.</p></div></div>
            ${photos.length ? `<div class="sbl-photos" data-admin-photos>${photos.map((p, i) => `<div class="sbl-photo has-img" data-photo="${esc(p)}"><img src="${esc(p)}" alt=""><button type="button" class="remove" aria-label="Retirer la photo">${I.x}</button>${i === 0 ? '<span class="tag">Photo principale</span>' : ""}</div>`).join("")}</div>` : '<p style="color:var(--text-2);font-size:13px">Aucune photo.</p>'}</section>
          <section class="panel"><div class="panel-head"><div><h2>Réglages SB Marketing</h2><p>Jamais modifiables par l’entreprise.</p></div></div><div class="form-grid">
            <label class="switch-field"><input type="checkbox" name="featured" ${r.featured ? "checked" : ""}><span></span><b>Mettre en avant</b><small>Affichée en premier dans l’annuaire.</small></label>
            ${field("Badge affiché", `<input name="badge" maxlength="40" value="${a(r.badge)}" placeholder="Nouveau, Vérifié, Coup de cœur…">`)}
            ${field("Contact (nom)", `<input name="contact_name" maxlength="120" value="${a(r.contact_name)}">`)}
            ${field("Contact (téléphone)", `<input name="contact_phone" maxlength="30" value="${a(r.contact_phone)}">`)}
            ${field("Note interne", `<textarea name="admin_note" maxlength="2000" rows="3" placeholder="Visible uniquement ici">${esc(r.admin_note)}</textarea>`, { wide: true })}
          </div></section>
          <div class="sbl-savebar"><p data-save-state>${r.status === "approved" ? "Fiche en ligne : les changements sont publiés dès l’enregistrement." : "Les changements ne publient pas la fiche."}</p><button class="lp-primary" type="submit">Enregistrer</button></div>
          <p class="lp-message" data-save-msg role="alert"></p>
        </form>
        <aside class="sbl-editor-side">
          <section class="panel"><div class="panel-head"><div><h2>Décision</h2><p>Statut actuel : ${esc((SBL_STATUS[r.status] || SBL_STATUS.draft).label)}</p></div></div>
            <div class="sbl-decision">
              ${field("Motif pour l’entreprise", `<textarea data-reason maxlength="500" rows="3" placeholder="Ex. Ajoutez une vraie photo de votre établissement.">${esc(r.rejection_reason)}</textarea>`, { hint: "si refus ou suspension" })}
              <label class="sbl-consent"><input type="checkbox" data-notify checked><span>Prévenir l’entreprise par e-mail (${esc(r.account_email)})</span></label>
              <div class="sbl-decision-actions">
                ${r.status !== "approved" ? `<button class="lp-primary success" type="button" data-status="approved">${I.check}Approuver et publier</button>` : ""}
                ${r.status !== "rejected" && r.status !== "approved" ? '<button class="lp-secondary" type="button" data-status="rejected">Demander des corrections</button>' : ""}
                ${r.status === "approved" ? '<button class="lp-secondary danger" type="button" data-status="suspended">Suspendre</button>' : ""}
                ${r.status !== "draft" ? '<button class="small-btn" type="button" data-status="draft">Remettre en brouillon</button>' : ""}
              </div>
              <p class="lp-message" data-decision-msg role="alert"></p>
            </div></section>
          <section class="panel"><div class="panel-head"><div><h2>Compte</h2></div></div><div class="sbl-kv">
            <div class="health-row"><span>E-mail</span><b><a href="mailto:${esc(r.account_email)}">${esc(r.account_email)}</a></b></div>
            <div class="health-row"><span>E-mail confirmé</span><b>${r.email_confirmed_at ? date(r.email_confirmed_at) : '<span class="sbl-mini warn">Non</span>'}</b></div>
            <div class="health-row"><span>Contact</span><b>${esc(r.contact_name || "—")}</b></div>
            <div class="health-row"><span>Téléphone</span><b>${r.contact_phone ? `<a href="tel:${esc(r.contact_phone.replace(/[^\d+]/g, ""))}">${esc(r.contact_phone)}</a>` : "—"}</b></div>
            <div class="health-row"><span>Inscription</span><b>${date(r.account_created_at, true)}</b></div>
            <div class="health-row"><span>Dernière connexion</span><b>${esc(ago(r.last_sign_in_at))}</b></div>
            <div class="health-row"><span>Envoyée</span><b>${date(r.submitted_at, true)}</b></div>
            <div class="health-row"><span>Validée</span><b>${date(r.approved_at, true)}</b></div>
            <div class="health-row"><span>Mise à jour</span><b>${date(r.updated_at, true)}</b></div>
          </div></section>
        </aside>
      </div>`;

    const f = box.querySelector("[data-admin-form]");
    let photoList = photos.slice();
    f.addEventListener("input", () => setDirty(true));
    f.addEventListener("change", () => setDirty(true));
    box.querySelectorAll("[data-admin-photos] .remove").forEach(b => b.onclick = () => {
      const el = b.closest("[data-photo]"); photoList = photoList.filter(p => p !== el.dataset.photo); el.remove(); setDirty(true);
    });
    f.onsubmit = async ev => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(f)), m = box.querySelector("[data-save-msg]"), b = f.querySelector('button[type="submit"]');
      Object.keys(d).forEach(k => { d[k] = String(d[k]).trim(); });
      const link = v => !v ? null : /^https?:\/\//i.test(v) ? v : "https://" + v;
      const row = {
        business_name: d.business_name, sector: d.sector || null, short_description: d.short_description || null, description: d.description || null,
        address: d.address || null, city: d.city || null, area: d.area || null, phone: d.phone || null, email: d.email || null,
        website: link(d.website), instagram: link(d.instagram) && link(d.instagram).replace(/^http:/i, "https:"), facebook: link(d.facebook) && link(d.facebook).replace(/^http:/i, "https:"),
        hours: d.hours || null, tags: d.tags.split(",").map(t => t.trim()).filter(Boolean).slice(0, 8),
        image_url: photoList[0] || null, gallery: photoList.slice(1, 5),
        featured: !!d.featured, badge: d.badge || null, contact_name: d.contact_name || null, contact_phone: d.contact_phone || null, admin_note: d.admin_note || null
      };
      m.textContent = ""; busy(b, true, "Enregistrement…");
      const { error } = await db.from("localy_listings").update(row).eq("id", r.id);
      busy(b, false);
      if (error) { m.textContent = "Enregistrement impossible : " + error.message; return; }
      setDirty(false); await load(); render(); toast("Fiche enregistrée");
    };
    box.querySelectorAll("[data-status]").forEach(b => b.onclick = async () => {
      const status = b.dataset.status, reason = box.querySelector("[data-reason]").value.trim(), m = box.querySelector("[data-decision-msg]");
      m.className = "lp-message"; m.textContent = "";
      if ((status === "rejected" || status === "suspended") && !reason) { m.textContent = "Indiquez un motif : il est envoyé à l’entreprise."; box.querySelector("[data-reason]").focus(); return; }
      if (S.dirty && !confirm("Les modifications du formulaire ne sont pas enregistrées et seront perdues. Continuer ?")) return;
      busy(b, true, "…");
      const { error } = await db.rpc("localy_admin_set_status", { p_id: r.id, p_status: status, p_reason: reason || null });
      if (error) { busy(b, false); m.textContent = error.message; return; }
      let note = "";
      if (box.querySelector("[data-notify]").checked && status !== "draft" && status !== "pending") {
        try { await sblAuthFn({ action: "status_notice", listing_id: r.id }, S.session.access_token); note = " · e-mail envoyé"; }
        catch (x) { note = " · l’e-mail n’a pas pu être envoyé"; }
      }
      setDirty(false); await load(); render();
      toast({ approved: "Fiche approuvée et publiée", rejected: "Corrections demandées", suspended: "Fiche suspendue", draft: "Fiche remise en brouillon" }[status] + note);
    });
  }

  function setDirty(on) {
    S.dirty = on;
    const p = box.querySelector("[data-save-state]");
    if (p && on) { p.textContent = "Modifications non enregistrées"; p.classList.add("dirty"); }
  }

  /* ---------- Start ---------- */
  async function logout() { S.dirty = false; await db.auth.signOut({ scope: "local" }); S.session = null; loginView(); }

  async function start() {
    S.session = (await db.auth.getSession()).data.session;
    if (!S.session) return loginView();
    const { data: admin } = await db.rpc("is_platform_admin");
    if (admin !== true) { await db.auth.signOut({ scope: "local" }); S.session = null; return loginView("Ce compte n’a pas accès à l’administration."); }
    document.querySelectorAll("[data-user-email]").forEach(e => { e.textContent = S.session.user.email; });
    try { await load(); render(); }
    catch (x) { document.body.classList.remove("is-auth"); box.removeAttribute("aria-busy"); box.innerHTML = `<div class="notice error">Chargement impossible : ${esc(x.message)}</div>`; }
  }

  window.addEventListener("hashchange", () => {
    if (!S.session) return;
    if (S.dirty && !confirm("Des modifications ne sont pas enregistrées. Quitter cette fiche ?")) return;
    S.dirty = false; render();
  });
  window.addEventListener("beforeunload", ev => { if (S.dirty) { ev.preventDefault(); ev.returnValue = ""; } });
  const search = document.querySelector("[data-search]");
  search.addEventListener("input", () => {
    const q = search.value.trim().toLocaleLowerCase("fr");
    if (q && route().view !== "list") { location.hash = "#list/all"; return; }
    box.querySelectorAll("tbody tr").forEach(tr => { tr.hidden = !!q && !tr.textContent.toLocaleLowerCase("fr").includes(q); });
  });
  document.addEventListener("keydown", ev => {
    if (ev.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && search.offsetParent) { ev.preventDefault(); search.focus(); }
    if (ev.key === "Escape") document.querySelectorAll(".sbx-menu[open]").forEach(d => { d.open = false; });
  });
  document.querySelectorAll("[data-menu]").forEach(b => b.onclick = () => document.body.classList.toggle("menu-open"));
  document.querySelectorAll("[data-logout]").forEach(b => b.onclick = logout);
  document.addEventListener("click", ev => document.querySelectorAll(".sbx-menu[open]").forEach(d => { if (!d.contains(ev.target) || ev.target.closest("a")) d.open = false; }));
  start();
})();
