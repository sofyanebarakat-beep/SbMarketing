// SB Localy — professional space: sign-up, sign-in, password reset, the listing editor ("Ma fiche") and the account page.
// Every business owns one listing (localy_listings). It goes online only after SB Marketing approves it in /admin/.
(function () {
  "use strict";
  const db = sblDb();
  const esc = v => sblEsc(v == null ? "" : v);
  const box = document.querySelector("[data-content]");
  const here = location.origin + location.pathname;
  const S = { session: null, listing: null, photos: { main: "", gallery: [] }, dirty: false, flash: null };

  const svg = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const I = {
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    mail: svg('<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>'),
    image: svg('<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>'),
    x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
    info: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
    alert: svg('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>'),
    clock: svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
    external: svg('<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>')
  };
  const ERR = {
    email_taken: "Un compte existe déjà avec cette adresse. Connectez-vous, ou choisissez « Mot de passe oublié ».",
    weak_password: "Le mot de passe doit contenir au moins 8 caractères.",
    missing_fields: "Indiquez le nom de l’entreprise et votre nom.",
    invalid_email: "Adresse e-mail invalide.",
    too_many_requests: "Trop de demandes pour cette adresse. Réessayez dans une heure.",
    send_failed: "L’e-mail n’a pas pu être envoyé. Réessayez dans un instant.",
    network_error: "Connexion impossible. Vérifiez votre réseau et réessayez."
  };
  const errText = e => {
    const m = (e && e.message) || String(e);
    if (ERR[m]) return ERR[m];
    if (/Invalid login credentials/i.test(m)) return "E-mail ou mot de passe incorrect.";
    if (/Password should be|weak/i.test(m)) return ERR.weak_password;
    if (/same.*password|different from the old/i.test(m)) return "Choisissez un mot de passe différent de l’ancien.";
    return m;
  };

  function toast(text) {
    let t = document.querySelector(".dashboard-toast");
    if (!t) { t = document.createElement("div"); t.className = "dashboard-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = text; t.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || "Patientez…"; btn.classList.add("is-loading"); btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.classList.remove("is-loading"); btn.disabled = false; }
  }
  const field = (label, input, opts = {}) => `<label class="lp-field${opts.wide ? " wide" : ""}"><span><span>${label}${opts.req ? " <b>*</b>" : ""}</span>${opts.hint ? `<small class="hint">${opts.hint}</small>` : ""}</span>${input}</label>`;
  const attr = v => esc(v || "");

  /* ---------- Signed out ---------- */
  const PITCH = `<div class="sbl-auth-pitch">
      <span class="badge active">Gratuit pour les professionnels</span>
      <h1 style="margin-top:12px">Faites connaître votre entreprise près de chez vous</h1>
      <p>Créez votre compte, remplissez votre fiche et envoyez-la : l’équipe SB Marketing la vérifie et la met en ligne sur SB Localy.</p>
      <ol>
        <li><i>1</i><div><strong>Créez votre compte</strong><small>Confirmez votre adresse e-mail en un clic.</small></div></li>
        <li><i>2</i><div><strong>Complétez votre fiche</strong><small>Photos, description, horaires, coordonnées.</small></div></li>
        <li><i>3</i><div><strong>Validation par SB Marketing</strong><small>Votre fiche est en ligne, vous la modifiez quand vous voulez.</small></div></li>
      </ol>
    </div>`;
  const tabs = active => `<nav class="sbl-auth-tabs" aria-label="Connexion ou inscription"><a href="#connexion" class="${active === "login" ? "active" : ""}">Se connecter</a><a href="#inscription" class="${active === "signup" ? "active" : ""}">Créer un compte</a></nav>`;

  function authPage(card) {
    document.body.classList.add("is-auth");
    box.removeAttribute("aria-busy");
    box.innerHTML = `<div class="sbl-auth">${PITCH}<section class="sbl-auth-card">${card}</section></div>`;
  }

  function authView() {
    const h = location.hash.replace("#", "");
    if (h === "inscription") return signupView();
    if (h === "mot-de-passe") return forgotView();
    return loginView();
  }

  function loginView() {
    authPage(`${tabs("login")}<h2>Connexion à votre espace</h2><p>Gérez la fiche de votre entreprise sur SB Localy.</p>
      ${S.flash ? `<div class="notice ${S.flash.error ? "error" : ""}" style="margin:16px 0 0">${esc(S.flash.text)}</div>` : ""}
      <form data-login novalidate>
        ${field("E-mail", '<input type="email" name="email" autocomplete="email" required>')}
        ${field("Mot de passe", '<input type="password" name="password" autocomplete="current-password" required>')}
        <button class="lp-primary" type="submit">Se connecter</button>
        <p class="lp-message" data-msg role="alert"></p>
      </form>
      <div class="sbl-auth-links"><a href="#mot-de-passe">Mot de passe oublié ?</a><a href="#inscription">Créer un compte</a></div>`);
    S.flash = null;
    const f = box.querySelector("[data-login]");
    f.onsubmit = async ev => {
      ev.preventDefault();
      const b = f.querySelector("button"), m = f.querySelector("[data-msg]"), email = f.email.value.trim().toLowerCase();
      m.className = "lp-message"; m.textContent = "";
      if (!email || !f.password.value) { m.textContent = "Indiquez votre e-mail et votre mot de passe."; return; }
      busy(b, true, "Connexion…");
      const { error } = await db.auth.signInWithPassword({ email, password: f.password.value });
      busy(b, false);
      if (!error) { history.replaceState(null, "", location.pathname + "#listing"); return start(); }
      if (/Email not confirmed/i.test(error.message)) {
        m.innerHTML = `Votre adresse n’est pas encore confirmée. Ouvrez l’e-mail de confirmation, ou <button type="button" class="sbl-link" data-resend>recevez un nouveau lien</button>.`;
        m.querySelector("[data-resend]").onclick = async () => {
          try { await sblAuthFn({ action: "resend", email, return_to: here }); m.className = "lp-message ok"; m.textContent = `Un nouveau lien a été envoyé à ${email}.`; }
          catch (x) { m.className = "lp-message"; m.textContent = errText(x); }
        };
      } else m.textContent = errText(error);
    };
  }

  function signupView() {
    authPage(`${tabs("signup")}<h2>Créer mon compte professionnel</h2><p>Gratuit, sans engagement. Votre fiche est publiée après validation.</p>
      <form data-signup novalidate>
        ${field("Nom de l’entreprise", '<input name="business_name" maxlength="120" autocomplete="organization" required>', { req: true })}
        ${field("Votre nom complet", '<input name="contact_name" maxlength="120" autocomplete="name" required>', { req: true })}
        ${field("E-mail", '<input type="email" name="email" autocomplete="email" required>', { req: true })}
        ${field("Téléphone", '<input type="tel" name="phone" maxlength="30" autocomplete="tel" placeholder="06 00 00 00 00">', { hint: "facultatif" })}
        ${field("Mot de passe", '<input type="password" name="password" minlength="8" autocomplete="new-password" required>', { req: true, hint: "8 caractères min." })}
        <label class="sbl-consent"><input type="checkbox" name="consent" required><span>J’accepte que SB Marketing traite ces informations pour créer mon compte et publier ma fiche, selon la <a href="https://www.sbmarketing.fr/politique-de-confidentialite/" target="_blank" rel="noopener">politique de confidentialité</a>.</span></label>
        <button class="lp-primary" type="submit">Créer mon compte</button>
        <p class="lp-message" data-msg role="alert"></p>
      </form>
      <div class="sbl-auth-links"><span></span><a href="#connexion">J’ai déjà un compte</a></div>`);
    const f = box.querySelector("[data-signup]");
    f.onsubmit = async ev => {
      ev.preventDefault();
      const b = f.querySelector("button"), m = f.querySelector("[data-msg]");
      const d = Object.fromEntries(new FormData(f));
      m.textContent = "";
      if (String(d.business_name).trim().length < 2 || String(d.contact_name).trim().length < 2) { m.textContent = ERR.missing_fields; return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(d.email).trim())) { m.textContent = ERR.invalid_email; return; }
      if (String(d.password).length < 8) { m.textContent = ERR.weak_password; return; }
      if (!d.consent) { m.textContent = "Cochez la case pour accepter le traitement de vos informations."; return; }
      busy(b, true, "Création du compte…");
      try {
        const email = String(d.email).trim().toLowerCase();
        await sblAuthFn({ action: "signup", email, password: d.password, business_name: d.business_name, contact_name: d.contact_name, phone: d.phone, return_to: here });
        sentView(email, "Confirmez votre adresse e-mail", "Nous avons envoyé un lien de confirmation à");
      } catch (x) { busy(b, false); m.textContent = errText(x); }
    };
  }

  function forgotView() {
    authPage(`<h2>Mot de passe oublié</h2><p>Indiquez l’e-mail de votre compte : nous vous envoyons un lien pour choisir un nouveau mot de passe.</p>
      <form data-forgot novalidate>
        ${field("E-mail", '<input type="email" name="email" autocomplete="email" required>')}
        <button class="lp-primary" type="submit">Envoyer le lien</button>
        <p class="lp-message" data-msg role="alert"></p>
      </form>
      <div class="sbl-auth-links"><a href="#connexion">Retour à la connexion</a></div>`);
    const f = box.querySelector("[data-forgot]");
    f.onsubmit = async ev => {
      ev.preventDefault();
      const b = f.querySelector("button"), m = f.querySelector("[data-msg]"), email = f.email.value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) { m.textContent = ERR.invalid_email; return; }
      busy(b, true, "Envoi…");
      try { await sblAuthFn({ action: "recover", email, return_to: here }); sentView(email, "Vérifiez votre boîte mail", "Si un compte existe pour cette adresse, un lien a été envoyé à"); }
      catch (x) { busy(b, false); m.textContent = errText(x); }
    };
  }

  function sentView(email, title, text) {
    authPage(`<div class="sbl-sent"><span>${I.mail}</span><h2>${esc(title)}</h2><p>${esc(text)} <strong>${esc(email)}</strong>.</p><p>Pensez à regarder dans les courriers indésirables. Le lien ne sert qu’une fois.</p><a class="lp-secondary" href="#connexion" style="margin-top:8px">Retour à la connexion</a></div>`);
  }

  function resetView() {
    authPage(`<h2>Choisissez un nouveau mot de passe</h2><p>Il remplacera l’ancien pour votre espace SB Localy.</p>
      <form data-reset novalidate>
        ${field("Nouveau mot de passe", '<input type="password" name="password" minlength="8" autocomplete="new-password" required>', { hint: "8 caractères min." })}
        ${field("Confirmer", '<input type="password" name="confirm" autocomplete="new-password" required>')}
        <button class="lp-primary" type="submit">Enregistrer et ouvrir mon espace</button>
        <p class="lp-message" data-msg role="alert"></p>
      </form>`);
    const f = box.querySelector("[data-reset]");
    f.onsubmit = async ev => {
      ev.preventDefault();
      const b = f.querySelector("button"), m = f.querySelector("[data-msg]");
      if (f.password.value.length < 8) { m.textContent = ERR.weak_password; return; }
      if (f.password.value !== f.confirm.value) { m.textContent = "Les deux mots de passe ne correspondent pas."; return; }
      busy(b, true, "Enregistrement…");
      const { error } = await db.auth.updateUser({ password: f.password.value });
      busy(b, false);
      if (error) { m.textContent = errText(error); return; }
      history.replaceState(null, "", location.pathname + "#listing");
      toast("Mot de passe enregistré");
      start();
    };
  }

  /* ---------- Signed in ---------- */
  const REQUIRED = [
    ["business_name", "Nom de l’entreprise", v => v.trim().length >= 2],
    ["sector", "Secteur d’activité", v => !!v],
    ["city", "Ville", v => v.trim().length >= 2],
    ["address", "Adresse", v => v.trim().length >= 5],
    ["phone", "Téléphone", v => v.replace(/\D/g, "").length >= 6],
    ["description", "Description (60 caractères min.)", v => v.trim().length >= 60],
    ["image_url", "Photo principale", v => !!v]
  ];

  async function loadListing() {
    const uid = S.session.user.id;
    let { data, error } = await db.from("localy_listings").select("*").eq("owner_id", uid).maybeSingle();
    if (error) throw error;
    if (!data && (S.session.user.user_metadata || {}).app === "localy") {
      const meta = S.session.user.user_metadata;
      const ins = await db.from("localy_listings").insert({ owner_id: uid, business_name: String(meta.business_name || "").slice(0, 120) }).select("*").single();
      if (ins.error) throw ins.error;
      data = ins.data;
    }
    S.listing = data;
    if (data) S.photos = { main: data.image_url || "", gallery: (data.gallery || []).slice(0, 4) };
  }

  function chrome() {
    document.body.classList.remove("is-auth");
    const l = S.listing || {}, email = S.session.user.email || "";
    const name = l.business_name || "Mon entreprise";
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "SB";
    document.querySelectorAll("[data-user-initials]").forEach(e => { e.textContent = initials; });
    document.querySelectorAll("[data-user-email]").forEach(e => { e.textContent = email; });
    document.querySelectorAll("[data-user-business]").forEach(e => { e.textContent = name; });
    const dot = document.querySelector("[data-status-dot]"), st = SBL_STATUS[l.status];
    if (dot) { dot.hidden = !(l.status === "rejected" || l.status === "draft"); dot.textContent = "!"; dot.title = st ? st.label : ""; }
    const pub = document.querySelector("[data-public-link]");
    if (pub && l.status === "approved") { pub.href = "../business.html?fiche=" + encodeURIComponent(l.id); pub.querySelector("span").textContent = "Voir ma fiche en ligne"; }
  }

  function route() { const h = location.hash.replace("#", ""); return h === "account" || h === "loyalty" ? h : "listing"; }

  function render() {
    if (!S.listing) return notLocaly();
    chrome();
    const r = route();
    document.querySelectorAll("[data-route]").forEach(a => a.classList.toggle("active", a.dataset.route === r));
    document.title = ({ account: "Mon compte", loyalty: "Carte de fidélité digitale" }[r] || "Ma fiche") + " — SB Localy";
    document.body.classList.remove("menu-open");
    box.removeAttribute("aria-busy");
    ({ account: accountView, loyalty: loyaltyView }[r] || listingView)();
    box.classList.remove("is-ready"); void box.offsetWidth; box.classList.add("is-ready");
    window.scrollTo(0, 0);
  }

  async function notLocaly() {
    document.body.classList.remove("is-auth");
    const { data: admin } = await db.rpc("is_platform_admin");
    box.removeAttribute("aria-busy");
    box.innerHTML = `<div class="view-head"><div><h1>Espace professionnel</h1></div></div>
      <section class="panel"><div class="empty-state"><span class="empty-icon">${I.info}</span><strong>Ce compte n’est pas un compte SB Localy</strong>
      <p>${admin ? "Vous êtes connecté avec le compte administrateur." : "Créez un compte professionnel SB Localy pour référencer votre entreprise."}</p>
      <div class="sbl-owner-actions" style="margin-top:16px">${admin ? '<a class="lp-primary" href="../admin/">Ouvrir l’administration</a>' : ""}<button class="lp-secondary" type="button" data-logout-inline>Se déconnecter</button></div></div></section>`;
    box.querySelector("[data-logout-inline]").onclick = logout;
  }

  function banner() {
    const l = S.listing, reason = l.rejection_reason ? `<br><strong style="display:inline">Motif :</strong> ${esc(l.rejection_reason)}` : "";
    const map = {
      draft: ["info", I.info, "Votre fiche n’est pas encore en ligne", "Remplissez les champs marqués d’un astérisque, ajoutez une photo, puis cliquez sur « Envoyer pour validation »."],
      pending: ["warning", I.clock, "Fiche en cours de validation", "SB Marketing vérifie votre fiche, en général sous 48 h. Vous recevrez un e-mail. Vous pouvez encore la modifier."],
      approved: ["success", I.check, "Votre fiche est en ligne", "Les modifications que vous enregistrez sont publiées immédiatement sur SB Localy."],
      rejected: ["critical", I.alert, "Votre fiche est à corriger", "Corrigez les points demandés puis renvoyez-la pour validation." + reason],
      suspended: ["critical", I.alert, "Votre fiche est suspendue", "Elle n’est plus visible sur SB Localy. Contactez contact@sbmarketing.fr pour en parler." + reason]
    };
    const [cls, icon, title, text] = map[l.status] || map.draft;
    return `<div class="sbx-banner ${cls}" role="status">${icon}<div><strong>${title}</strong><p>${text}</p></div></div>`;
  }

  function listingView() {
    const l = S.listing, st = SBL_STATUS[l.status] || SBL_STATUS.draft;
    const sectors = SBL_CATEGORIES.map(c => `<option${l.sector === c ? " selected" : ""}>${esc(c)}</option>`).join("");
    box.innerHTML = `<div class="view-head"><div><h1>Ma fiche</h1><p>Ce que les visiteurs voient sur SB Localy. Les champs marqués <b style="color:var(--error)">*</b> sont obligatoires.</p></div>
        <div class="view-head-actions">${l.status === "approved" ? `<a class="lp-secondary" href="../business.html?fiche=${encodeURIComponent(l.id)}" target="_blank" rel="noopener">${I.external}Voir ma fiche en ligne</a>` : ""}</div></div>
      ${banner()}
      <div class="sbl-editor">
        <form class="sbl-editor-main" data-listing-form novalidate>
          <section class="panel"><div class="panel-head"><div><h2>Informations principales</h2><p>Le nom, le secteur et la présentation de votre entreprise.</p></div></div>
            <div class="form-grid">
              ${field("Nom de l’entreprise", `<input name="business_name" maxlength="120" value="${attr(l.business_name)}">`, { req: true, wide: true })}
              ${field("Secteur d’activité", `<select name="sector"><option value="">Choisir un secteur</option>${sectors}</select>`, { req: true })}
              ${field("Mots-clés", `<input name="tags" maxlength="200" value="${attr((l.tags || []).join(", "))}" placeholder="Pizza, Terrasse, Livraison">`, { hint: "séparés par des virgules, 8 max." })}
              ${field("Phrase d’accroche", `<input name="short_description" maxlength="160" value="${attr(l.short_description)}" placeholder="Ex. Pizzas au feu de bois depuis 1998">`, { wide: true, hint: "160 caractères max." })}
              ${field("Description", `<textarea name="description" maxlength="2000" rows="6" placeholder="Présentez votre activité, vos services, ce qui vous rend unique…">${esc(l.description)}</textarea>`, { req: true, wide: true, hint: `<span data-count>${(l.description || "").length}</span>/2000` })}
            </div></section>
          <section class="panel"><div class="panel-head"><div><h2>Coordonnées</h2><p>Pour que vos clients vous trouvent et vous contactent.</p></div></div>
            <div class="form-grid">
              ${field("Adresse", `<input name="address" maxlength="200" value="${attr(l.address)}" autocomplete="street-address" placeholder="12 rue de France, 06000 Nice">`, { req: true, wide: true })}
              ${field("Ville", `<input name="city" maxlength="80" value="${attr(l.city)}" placeholder="Nice">`, { req: true })}
              ${field("Quartier", `<input name="area" maxlength="80" value="${attr(l.area)}" placeholder="Vieux-Nice">`, { hint: "facultatif" })}
              ${field("Téléphone", `<input type="tel" name="phone" maxlength="30" value="${attr(l.phone)}" placeholder="04 93 00 00 00">`, { req: true })}
              ${field("E-mail de contact", `<input type="email" name="email" maxlength="254" value="${attr(l.email)}" placeholder="bonjour@entreprise.fr">`, { hint: "affiché sur la fiche" })}
              ${field("Site internet", `<input name="website" maxlength="300" value="${attr(l.website)}" placeholder="https://www.entreprise.fr">`, { wide: true })}
            </div></section>
          <section class="panel"><div class="panel-head"><div><h2>Photos</h2><p>Une photo principale obligatoire et jusqu’à 4 photos en plus. JPG, PNG ou WebP.</p></div></div>
            <div class="sbl-photos" data-photos></div><p class="lp-message" data-photo-msg role="alert"></p></section>
          <section class="panel"><div class="panel-head"><div><h2>Horaires</h2><p>Affichés tels quels sur votre fiche.</p></div></div>
            ${field("Horaires d’ouverture", `<textarea name="hours" maxlength="300" rows="3" placeholder="Lun–Ven : 9h–19h · Sam : 10h–18h · Dim : fermé">${esc(l.hours)}</textarea>`)}</section>
          <section class="panel"><div class="panel-head"><div><h2>Réseaux sociaux</h2></div></div>
            <div class="form-grid">
              ${field("Instagram", `<input name="instagram" maxlength="300" value="${attr(l.instagram)}" placeholder="@votrecompte ou lien">`)}
              ${field("Facebook", `<input name="facebook" maxlength="300" value="${attr(l.facebook)}" placeholder="Lien de votre page">`)}
            </div></section>
          <div class="sbl-savebar"><p data-save-state>${l.status === "approved" ? "Vos modifications sont publiées dès l’enregistrement." : "Enregistrez à tout moment, puis envoyez la fiche pour validation."}</p><button class="lp-primary" type="submit">Enregistrer</button></div>
          <p class="lp-message" data-save-msg role="alert"></p>
        </form>
        <aside class="sbl-editor-side">
          <section class="panel"><div class="panel-head"><div><h2>Statut</h2></div><span class="badge ${st.cls}">${esc(st.label)}</span></div>
            <div class="sbx-progress" aria-hidden="true"><i data-progress style="width:0"></i></div>
            <ul class="sbl-check" data-checklist></ul>
            <div class="sbl-side-actions" data-submit-box></div>
            <p class="lp-message" data-submit-msg role="alert"></p></section>
          <section class="panel sbl-preview"><div class="panel-head"><div><h2>Aperçu</h2><p>Votre carte dans l’annuaire.</p></div></div><div data-preview></div></section>
        </aside>
      </div>`;
    const f = box.querySelector("[data-listing-form]");
    renderPhotos(); refresh();
    f.addEventListener("input", ev => {
      setDirty(true);
      if (ev.target.name === "description") box.querySelector("[data-count]").textContent = ev.target.value.length;
      refresh();
    });
    f.addEventListener("change", () => { setDirty(true); refresh(); });
    f.onsubmit = async ev => { ev.preventDefault(); await save(f.querySelector('button[type="submit"]')); };
  }

  function values() {
    const f = box.querySelector("[data-listing-form]");
    const d = Object.fromEntries(new FormData(f));
    Object.keys(d).forEach(k => { d[k] = String(d[k]).trim(); });
    d.image_url = S.photos.main;
    return d;
  }

  function setDirty(on) {
    S.dirty = on;
    const p = box.querySelector("[data-save-state]");
    if (p && on) { p.textContent = "Modifications non enregistrées"; p.classList.add("dirty"); }
  }

  function refresh() {
    const d = values();
    const done = REQUIRED.map(([k, label, ok]) => [label, ok(d[k] || "")]);
    const n = done.filter(x => x[1]).length;
    box.querySelector("[data-progress]").style.width = Math.round(n / done.length * 100) + "%";
    box.querySelector("[data-checklist]").innerHTML = done.map(([label, ok]) => `<li class="${ok ? "done" : ""}"><i>${ok ? I.check : ""}</i>${esc(label)}</li>`).join("");
    const l = S.listing, sb = box.querySelector("[data-submit-box]");
    if (l.status === "draft" || l.status === "rejected") {
      const ready = n === done.length;
      sb.innerHTML = `<button class="lp-primary" type="button" data-submit ${ready ? "" : "disabled"}>${l.status === "rejected" ? "Renvoyer pour validation" : "Envoyer pour validation"}</button><small style="color:var(--text-2);font-size:12px">${ready ? "Votre fiche sera enregistrée puis envoyée à SB Marketing." : `Encore ${done.length - n} élément${done.length - n > 1 ? "s" : ""} à compléter.`}</small>`;
      sb.querySelector("[data-submit]").onclick = submit;
    } else if (l.status === "pending") sb.innerHTML = `<small style="color:var(--text-2);font-size:12px">Envoyée le ${new Date(l.submitted_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}. Nous vous écrivons dès qu’elle est validée.</small>`;
    else if (l.status === "approved") sb.innerHTML = `<a class="lp-secondary" href="../business.html?fiche=${encodeURIComponent(l.id)}" target="_blank" rel="noopener">${I.external}Voir ma fiche en ligne</a>`;
    else sb.innerHTML = `<a class="lp-secondary" href="mailto:contact@sbmarketing.fr?subject=${encodeURIComponent("Fiche SB Localy suspendue — " + (l.business_name || ""))}">Contacter SB Marketing</a>`;
    const sector = d.sector || "Services", photo = S.photos.main;
    box.querySelector("[data-preview]").innerHTML = `<div class="sbl-card"><div class="sbl-card-img">${photo ? `<img src="${esc(photo)}" alt="">` : `<span class="sbl-card-ph">${sblIcon(sector)}</span>`}<span class="badge">${esc(l.badge || "Nouveau")}</span></div>
      <div class="sbl-card-body"><div class="sbl-card-top"><span class="sbl-sector">${sblIcon(sector)}${esc(d.sector || "Secteur")}</span></div>
      <h3>${esc(d.business_name || "Nom de l’entreprise")}</h3><p>${esc([d.area, d.city].filter(Boolean).join(", ") || "Ville")}</p>${d.short_description ? `<p class="sbl-short">${esc(d.short_description)}</p>` : ""}</div></div>`;
  }

  const url = (v, kind) => {
    v = (v || "").trim(); if (!v) return null;
    if (kind === "instagram" && /^@?[\w.]{1,30}$/.test(v)) return "https://www.instagram.com/" + v.replace(/^@/, "") + "/";
    if (!/^https?:\/\//i.test(v)) v = "https://" + v.replace(/^\/+/, "");
    if (kind !== "website") v = v.replace(/^http:/i, "https:");
    try { new URL(v); return v; } catch (x) { return undefined; }
  };

  async function save(btn) {
    const d = values(), m = box.querySelector("[data-save-msg]");
    m.textContent = "";
    const website = url(d.website, "website"), instagram = url(d.instagram, "instagram"), facebook = url(d.facebook, "facebook");
    if (website === undefined) { m.textContent = "Le lien du site internet n’est pas valide."; return false; }
    if (instagram === undefined || facebook === undefined) { m.textContent = "Un lien de réseau social n’est pas valide."; return false; }
    if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(d.email)) { m.textContent = "L’e-mail de contact n’est pas valide."; return false; }
    const row = {
      business_name: d.business_name.slice(0, 120), sector: d.sector || null, short_description: d.short_description || null,
      description: d.description || null, address: d.address || null, city: d.city || null, area: d.area || null,
      phone: d.phone || null, email: d.email || null, website, instagram, facebook, hours: d.hours || null,
      tags: d.tags.split(",").map(t => t.trim()).filter(Boolean).slice(0, 8).map(t => t.slice(0, 40)),
      image_url: S.photos.main || null, gallery: S.photos.gallery.slice(0, 4)
    };
    busy(btn, true, "Enregistrement…");
    const { data, error } = await db.from("localy_listings").update(row).eq("id", S.listing.id).select("*").single();
    busy(btn, false);
    if (error) { m.textContent = "Enregistrement impossible : " + errText(error); return false; }
    S.listing = data; setDirty(false); chrome();
    const p = box.querySelector("[data-save-state]");
    if (p) { p.classList.remove("dirty"); p.textContent = data.status === "approved" ? "Enregistré · publié sur SB Localy" : "Enregistré"; }
    toast("Fiche enregistrée");
    return true;
  }

  async function submit(ev) {
    const btn = ev.currentTarget, m = box.querySelector("[data-submit-msg]");
    m.textContent = "";
    if (!(await save(box.querySelector('[data-listing-form] button[type="submit"]')))) return;
    busy(btn, true, "Envoi…");
    const { data, error } = await db.rpc("localy_submit_listing");
    if (error || (data && data.error)) {
      busy(btn, false);
      m.textContent = error ? errText(error) : "Il manque encore des informations : " + (data.missing || []).map(k => (REQUIRED.find(r => r[0] === k) || [k, k])[1]).join(", ") + ".";
      return;
    }
    sblAuthFn({ action: "submitted" }, S.session.access_token).catch(() => {});
    await loadListing();
    toast("Fiche envoyée pour validation");
    render();
  }

  /* Photos: uploaded at once to the public localy-media bucket, in the account's own folder. */
  function renderPhotos() {
    const wrap = box.querySelector("[data-photos]");
    const slot = (src, i) => {
      const main = i === -1;
      return `<label class="sbl-photo ${src ? "has-img" : ""}" data-slot="${i}">${src ? `<img src="${esc(src)}" alt=""><button type="button" class="remove" data-remove="${i}" aria-label="Retirer la photo">${I.x}</button>${main ? '<span class="tag">Photo principale</span>' : ""}`
        : `<span class="ph">${I.image}<span>${main ? "Photo principale <b style=\"color:var(--error)\">*</b>" : "Ajouter une photo"}</span></span>`}<input type="file" accept="image/jpeg,image/png,image/webp" ${src ? "hidden" : ""} aria-label="${main ? "Choisir la photo principale" : "Ajouter une photo"}"></label>`;
    };
    const g = S.photos.gallery;
    wrap.innerHTML = slot(S.photos.main, -1) + [0, 1, 2, 3].map(i => slot(g[i] || "", i)).filter((h, i) => i <= g.length).join("");
    wrap.querySelectorAll("input[type=file]").forEach(input => input.onchange = async () => {
      const file = input.files[0]; if (!file) return;
      const label = input.closest(".sbl-photo"), i = Number(label.dataset.slot), m = box.querySelector("[data-photo-msg]");
      m.textContent = ""; label.classList.add("is-loading"); label.querySelector(".ph span").textContent = "Envoi…";
      try {
        const src = await upload(file);
        if (i === -1) S.photos.main = src; else S.photos.gallery[i] = src;
        S.photos.gallery = S.photos.gallery.filter(Boolean);
        setDirty(true);
      } catch (x) { m.textContent = errText(x); }
      renderPhotos(); refresh();
    });
    wrap.querySelectorAll("[data-remove]").forEach(b => b.onclick = ev => {
      ev.preventDefault(); ev.stopPropagation();
      const i = Number(b.dataset.remove);
      if (i === -1) S.photos.main = ""; else S.photos.gallery.splice(i, 1);
      setDirty(true); renderPhotos(); refresh();
    });
  }

  async function shrink(file) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
      if (blob && blob.size < Math.max(file.size, 300000)) return { blob, type: "image/jpeg", ext: "jpg" };
    } catch (x) { /* keep the original file */ }
    return { blob: file, type: file.type, ext: file.type.split("/")[1].replace("jpeg", "jpg") };
  }

  async function upload(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Format accepté : JPG, PNG ou WebP.");
    const { blob, type, ext } = await shrink(file);
    if (blob.size > 5 * 1024 * 1024) throw new Error("Image trop lourde : 5 Mo maximum.");
    const path = `${S.session.user.id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await db.storage.from("localy-media").upload(path, blob, { contentType: type, cacheControl: "31536000", upsert: false });
    if (error) throw new Error("Envoi de la photo impossible : " + error.message);
    return db.storage.from("localy-media").getPublicUrl(path).data.publicUrl;
  }

  /* ---------- Account ---------- */
  function accountView() {
    const l = S.listing, u = S.session.user, st = SBL_STATUS[l.status] || SBL_STATUS.draft;
    const date = v => v ? new Date(v).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "—";
    box.innerHTML = `<div class="view-head"><div><h1>Mon compte</h1><p>Vos informations de contact privées et votre mot de passe.</p></div></div>
      <div class="overview-lower" style="margin-top:0">
        <div style="display:grid;gap:16px;min-width:0">
          <section class="panel" style="margin:0"><div class="panel-head"><div><h2>Personne à contacter</h2><p>Visible uniquement par SB Marketing, jamais sur la fiche.</p></div></div>
            <form data-contact-form novalidate><div class="form-grid">
              ${field("Nom complet", `<input name="contact_name" maxlength="120" value="${attr(l.contact_name)}" autocomplete="name">`)}
              ${field("Téléphone", `<input type="tel" name="contact_phone" maxlength="30" value="${attr(l.contact_phone)}" autocomplete="tel">`)}
              ${field("E-mail de connexion", `<input value="${attr(u.email)}" disabled>`, { wide: true, hint: "pour le changer, écrivez-nous" })}
            </div><div class="form-actions"><button class="lp-primary" type="submit">Enregistrer</button></div><p class="lp-message" data-msg role="alert"></p></form></section>
          <section class="panel" style="margin:0"><div class="panel-head"><div><h2>Mot de passe</h2><p>8 caractères minimum.</p></div></div>
            <form data-password-form novalidate><div class="form-grid">
              ${field("Nouveau mot de passe", '<input type="password" name="password" minlength="8" autocomplete="new-password">')}
              ${field("Confirmer", '<input type="password" name="confirm" autocomplete="new-password">')}
            </div><div class="form-actions"><button class="lp-secondary" type="submit">Changer le mot de passe</button></div><p class="lp-message" data-msg role="alert"></p></form></section>
        </div>
        <aside class="overview-side" style="display:grid;gap:16px">
          <section class="panel" style="margin:0"><div class="panel-head"><div><h2>Ma fiche</h2></div><span class="badge ${st.cls}">${esc(st.label)}</span></div>
            <div class="sbl-kv"><div class="health-row"><span>Compte créé</span><b>${date(u.created_at)}</b></div><div class="health-row"><span>Envoyée pour validation</span><b>${date(l.submitted_at)}</b></div><div class="health-row"><span>Mise en ligne</span><b>${date(l.approved_at)}</b></div><div class="health-row"><span>Dernière modification</span><b>${date(l.updated_at)}</b></div></div>
            <div class="sbl-side-actions"><a class="lp-secondary" href="#listing">Modifier ma fiche</a></div></section>
          <section class="panel" style="margin:0"><div class="panel-head"><div><h2>Supprimer mon compte</h2><p>Votre fiche et vos photos seront supprimées sous 7 jours.</p></div></div>
            <a class="lp-secondary danger" href="mailto:contact@sbmarketing.fr?subject=${encodeURIComponent("Suppression de mon compte SB Localy")}&body=${encodeURIComponent("Bonjour,\n\nMerci de supprimer mon compte SB Localy (" + u.email + ") et la fiche " + (l.business_name || "") + ".\n")}">Demander la suppression</a></section>
        </aside>
      </div>`;
    const cf = box.querySelector("[data-contact-form]");
    cf.onsubmit = async ev => {
      ev.preventDefault();
      const b = cf.querySelector("button"), m = cf.querySelector("[data-msg]");
      busy(b, true, "Enregistrement…");
      const { data, error } = await db.from("localy_listings").update({ contact_name: cf.contact_name.value.trim() || null, contact_phone: cf.contact_phone.value.trim() || null }).eq("id", l.id).select("*").single();
      busy(b, false);
      if (error) { m.className = "lp-message"; m.textContent = errText(error); return; }
      S.listing = data; toast("Informations enregistrées");
    };
    const pf = box.querySelector("[data-password-form]");
    pf.onsubmit = async ev => {
      ev.preventDefault();
      const b = pf.querySelector("button"), m = pf.querySelector("[data-msg]");
      m.className = "lp-message";
      if (pf.password.value.length < 8) { m.textContent = ERR.weak_password; return; }
      if (pf.password.value !== pf.confirm.value) { m.textContent = "Les deux mots de passe ne correspondent pas."; return; }
      busy(b, true, "Enregistrement…");
      const { error } = await db.auth.updateUser({ password: pf.password.value });
      busy(b, false);
      if (error) { m.textContent = errText(error); return; }
      pf.reset(); m.className = "lp-message ok"; m.textContent = "Mot de passe modifié.";
    };
  }

  /* ---------- Digital loyalty card (SB Marketing's other product, same login) ---------- */
  const LOYALTY_APP = "https://www.sbmarketing.fr/loyalty/dashboard/";
  const LOYALTY_INFO = "https://www.sbmarketing.fr/loyalty/";

  function loyaltyCard(name) {
    const stamps = Array.from({ length: 10 }, (_, i) => `<i class="${i < 6 ? "on" : ""}">${i < 6 ? I.check : ""}</i>`).join("");
    return `<div class="sbl-loyalty-card" aria-hidden="true"><div class="top"><b>${esc(name || "Votre entreprise")}</b><span>Carte fidélité</span></div>
      <div class="stamps">${stamps}</div><div class="foot"><span>6 / 10 tampons</span><span>🎁 1 offert au 10<sup>e</sup></span></div></div>`;
  }

  async function loyaltyView() {
    const l = S.listing;
    box.innerHTML = `<div class="view-head"><div><h1>Carte de fidélité digitale</h1><p>Une carte à tampons sur le téléphone de vos clients, sans application à installer. Un service SB Marketing, avec le même compte que votre fiche.</p></div></div>
      <div data-loyalty-status><div class="sbx-skeleton" aria-hidden="true"><b style="height:72px"></b></div></div>
      <div class="overview-lower" style="margin-top:16px">
        <section class="panel" style="margin:0"><div class="panel-head"><div><h2>Ce que vous obtenez</h2><p>Faites revenir vos clients, sans carton à imprimer ni appli à télécharger.</p></div></div>
          <div class="sbl-loyalty-grid">
            ${loyaltyCard(l.business_name)}
            <ul class="sbl-checks sbl-loyalty-list">
              <li>${I.check}<div><strong>Sur le téléphone du client</strong><small>Il scanne votre QR code en boutique et sa carte s’ouvre dans son navigateur.</small></div></li>
              <li>${I.check}<div><strong>Tampons validés par vous</strong><small>Chaque passage est vérifié depuis votre tableau de bord, avec protection anti-fraude.</small></div></li>
              <li>${I.check}<div><strong>Récompenses automatiques</strong><small>Au bout de X passages, le cadeau de votre choix est débloqué.</small></div></li>
              <li>${I.check}<div><strong>Affiches prêtes à imprimer</strong><small>QR code et affiches à votre nom, plus un lien vers vos avis Google.</small></div></li>
            </ul>
          </div></section>
        <aside class="overview-side"><section class="panel" style="margin:0"><div class="panel-head"><div><h2>Comment ça marche</h2></div></div>
          <ol class="sbl-steps sbl-steps-compact">
            <li><i>1</i><div><strong>Vous faites la demande</strong><small>En un clic, depuis cette page.</small></div></li>
            <li><i>2</i><div><strong>SB Marketing vous appelle</strong><small>Nous préparons votre carte et votre récompense.</small></div></li>
            <li><i>3</i><div><strong>Vous affichez le QR code</strong><small>Vos clients collectent leurs tampons à chaque visite.</small></div></li>
          </ol>
          <div class="sbl-side-actions"><a class="lp-secondary" href="${LOYALTY_INFO}" target="_blank" rel="noopener">${I.external}Découvrir la carte</a></div></section></aside>
      </div>`;
    const slot = box.querySelector("[data-loyalty-status]");
    const { data, error } = await db.rpc("localy_my_loyalty");
    if (!slot.isConnected) return;
    if (error) { slot.innerHTML = `<div class="notice error">Statut indisponible : ${esc(errText(error))}</div>`; return; }
    const when = v => new Date(v).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
    if (data.has_access) {
      const live = data.program_status === "active";
      slot.innerHTML = `<div class="sbx-banner success">${I.check}<div><strong>${live ? "Votre carte de fidélité est en ligne" : "Votre espace fidélité est ouvert"}</strong><p>${live ? "Gérez vos clients, tampons et récompenses" : "Terminez la configuration de votre carte"} dans le tableau de bord fidélité. Connectez-vous avec le même e-mail et mot de passe que votre espace SB Localy.</p></div><a class="lp-primary" href="${LOYALTY_APP}" target="_blank" rel="noopener" style="margin-left:auto">${I.external}Ouvrir le tableau de bord</a></div>`;
    } else if (data.request) {
      slot.innerHTML = `<div class="sbx-banner warning">${I.clock}<div><strong>Demande envoyée le ${esc(when(data.request.created_at))}</strong><p>SB Marketing vous contacte pour préparer votre carte. Elle apparaîtra ici dès qu’elle sera activée.</p></div></div>`;
    } else {
      slot.innerHTML = `<section class="panel sbl-loyalty-cta"><div><h2>Activez la carte de fidélité pour ${esc(l.business_name || "votre entreprise")}</h2><p>Envoyez votre demande : SB Marketing vous recontacte pour la mettre en place avec vous.</p></div>
        <form data-loyalty-form novalidate>${field("Un message pour nous ?", '<input name="message" maxlength="150" placeholder="Ex. 1 café offert après 10 passages">', { hint: "facultatif" })}
        <button class="lp-primary" type="submit">Demander ma carte de fidélité</button><p class="lp-message" data-msg role="alert"></p></form></section>`;
      const f = slot.querySelector("[data-loyalty-form]");
      f.onsubmit = async ev => {
        ev.preventDefault();
        const b = f.querySelector("button"), m = f.querySelector("[data-msg]");
        busy(b, true, "Envoi…");
        const res = await db.rpc("localy_request_loyalty", { p_message: f.message.value.trim() || null });
        busy(b, false);
        if (res.error) { m.textContent = errText(res.error); return; }
        toast("Demande envoyée à SB Marketing");
        loyaltyView();
      };
    }
  }

  /* ---------- Start ---------- */
  async function logout() {
    if (S.dirty && !confirm("Des modifications ne sont pas enregistrées. Se déconnecter quand même ?")) return;
    S.dirty = false;
    await db.auth.signOut({ scope: "local" });
    S.session = null; S.listing = null;
    history.replaceState(null, "", location.pathname + "#connexion"); authView();
  }

  async function start() {
    const p = new URLSearchParams(location.search), token = p.get("token_hash");
    if (token) {
      const type = ["signup", "recovery", "magiclink", "email"].includes(p.get("type")) ? p.get("type") : "email";
      history.replaceState(null, "", location.pathname + (type === "recovery" ? "" : "#listing"));
      await db.auth.signOut({ scope: "local" }).catch(() => {});
      const { error } = await db.auth.verifyOtp({ token_hash: token, type });
      if (error) S.flash = { error: true, text: "Ce lien a expiré ou a déjà été utilisé. Connectez-vous, ou demandez un nouveau lien avec « Mot de passe oublié »." };
      else if (type === "recovery") { S.session = (await db.auth.getSession()).data.session; return resetView(); }
      else toast("Adresse e-mail confirmée. Bienvenue !");
    }
    S.session = (await db.auth.getSession()).data.session;
    if (!S.session) return authView();
    try { await loadListing(); render(); }
    catch (x) { document.body.classList.remove("is-auth"); box.removeAttribute("aria-busy"); box.innerHTML = `<div class="notice error">Impossible de charger votre espace : ${esc(errText(x))}</div>`; }
  }

  window.addEventListener("hashchange", () => {
    if (!S.session) return authView();
    if (S.dirty && !confirm("Des modifications ne sont pas enregistrées. Quitter cette page ?")) { history.replaceState(null, "", location.pathname + "#listing"); return; }
    S.dirty = false; render();
  });
  window.addEventListener("beforeunload", ev => { if (S.dirty) { ev.preventDefault(); ev.returnValue = ""; } });
  document.querySelectorAll("[data-menu]").forEach(b => b.onclick = () => document.body.classList.toggle("menu-open"));
  document.querySelectorAll("[data-logout]").forEach(b => b.onclick = logout);
  document.addEventListener("click", ev => document.querySelectorAll(".sbx-menu[open]").forEach(d => { if (!d.contains(ev.target) || ev.target.closest("a")) d.open = false; }));
  db.auth.onAuthStateChange((event, session) => { if (event === "SIGNED_OUT" && S.session) { S.session = null; S.listing = null; authView(); } else if (session) S.session = session; });
  start();
})();
