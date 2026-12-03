// Les Artisans Bouchers — super admin actions that need the service role:
//   create_client  : create a butcher account (no password) + profile, optionally e-mail the access link
//   delete_client  : permanently delete a butcher account, its linked data and uploaded files
//   send_access    : e-mail a one-click dashboard access link
//   send_report    : e-mail the monthly analytics report with a one-click link to the dashboard
//   open_dashboard : one-time magic-link token so the admin can open a client's dashboard as that client
//   send_custom    : free-text e-mail in the standard template; the button opens the client's dashboard (one-click access link)
//   preview/test/send_marketing: compliant outreach campaign workflow for butcher prospects
// Callable only by a signed-in platform admin (checked with public.is_platform_admin()).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { renderCustomEmail, renderReportEmail, renderContentApprovalEmail, type MetricGroup, type Branding } from "../_shared/email-template.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const FROM = "Les Artisans Bouchers <admin@partners.sbmarketing.fr>";
const REPLY_TO = ["contact@sbmarketing.fr"];
const MARKETING_REPLY_TO = ["sofyanebarakat@gmail.com"]; // replies to marketing campaigns go to the founder's inbox
const SITE = "https://butcher.sbmarketing.fr";
const FUNCTIONS = `${Deno.env.get("SUPABASE_URL") || ""}/functions/v1`;
const LINK_DAYS = 7;
const ADMIN_EMAIL = "sofyanebarakat@gmail.com";
const CATEGORIES = ["Boucherie halal", "Boucherie traditionnelle", "Charcuterie", "Volailles"];
const BRANDING: Branding = { companyName: "Les Artisans Bouchers · SB Marketing", websiteUrl: SITE, footerTaglineFr: "Votre espace boucherie : fidélité, catalogue, site internet et analytics", headerTheme: "artisans", headerTagline: "Le réseau des boucheries artisanales", logoUrl: "" };

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const clean = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function accessLink(admin: SupabaseClient, butcherId: string, purpose: string, redirectPath: string, createdBy: string) {
  const token = randomToken();
  const { error } = await admin.from("butcher_access_links").insert({
    butcher_id: butcherId, token_hash: await sha256(token), purpose, redirect_path: redirectPath,
    expires_at: new Date(Date.now() + LINK_DAYS * 864e5).toISOString(), created_by: createdBy,
  });
  if (error) throw error;
  return `${SITE}/acces/?t=${token}`;
}

async function sendEmail(to: string, subject: string, html: string, messageHeaders?: Record<string, string>, replyTo: string[] = REPLY_TO) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY not configured");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], reply_to: replyTo, subject, html, ...(messageHeaders ? { headers: messageHeaders } : {}) }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body?.message || `Resend failed (${r.status})`);
  return body?.id as string | undefined;
}

async function loadButcher(admin: SupabaseClient, id: string) {
  const { data: profile, error } = await admin.from("butcher_profiles").select("id,business_name,contact_name,city").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!profile) throw new Error("Boucherie introuvable");
  const { data: u, error: uerr } = await admin.auth.admin.getUserById(id);
  if (uerr || !u?.user?.email) throw new Error("Compte introuvable");
  if (u.user.email.toLowerCase() === ADMIN_EMAIL) throw new Error("Impossible d’envoyer un lien d’accès au compte administrateur");
  return { ...profile, email: u.user.email };
}

async function listStorageFiles(admin: SupabaseClient, folder: string): Promise<string[]> {
  const paths: string[] = [];
  for (let offset = 0;; offset += 100) {
    const { data, error } = await admin.storage.from("butcher-media").list(folder, { limit: 100, offset });
    if (error) throw error;
    const entries = data || [];
    for (const entry of entries) {
      const path = `${folder}/${entry.name}`;
      if (entry.id) paths.push(path);
      else paths.push(...await listStorageFiles(admin, path));
    }
    if (entries.length < 100) break;
  }
  return paths;
}

function accessEmail(b: { business_name: string; contact_name?: string | null }, url: string, welcome: boolean) {
  const body = welcome
    ? `Votre espace Les Artisans Bouchers est prêt.\n\nVous y retrouverez votre carte de fidélité digitale, votre catalogue, votre site internet, vos demandes et vos statistiques mensuelles.\n\nCliquez sur le bouton ci-dessous pour y accéder directement, sans mot de passe. Ce lien est valable ${LINK_DAYS} jours. Vous pourrez ensuite définir un mot de passe depuis la page de connexion (« Mot de passe oublié »).`
    : `Voici votre lien d’accès direct à votre espace Les Artisans Bouchers.\n\nIl est valable ${LINK_DAYS} jours et vous connecte sans mot de passe.`;
  return renderCustomEmail({
    businessName: b.business_name, contactName: b.contact_name || undefined, language: "fr",
    subject: welcome ? `Bienvenue — votre espace ${b.business_name} est prêt` : `Votre accès à votre espace ${b.business_name}`,
    body, ctaLabel: "Accéder à mon tableau de bord", ctaUrl: url, branding: BRANDING,
  });
}

const fmt = (n: unknown, suffix = "") => (n === undefined || n === null || n === "" ? undefined : `${Number(n).toLocaleString("fr-FR")}${suffix}`);
function metric(cur: Record<string, unknown>, prev: Record<string, unknown>, key: string, suffix = "") {
  const value = fmt(cur[key], suffix);
  return value ? { value, previous: fmt(prev[key], suffix) } : undefined;
}
function monthLabel(month: string) {
  return new Date(month + "T12:00:00Z").toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
}

type ReportTexts = { subject: string; intro: string; cta_label: string; closing: string };
const DEFAULT_TEXTS: ReportTexts = {
  subject: "{boucherie} — Votre rapport de {mois}",
  intro: "Voici les résultats de votre site internet pour {mois}, comparés au mois précédent.",
  cta_label: "Voir mon rapport complet",
  closing: "Une question sur ces chiffres ? Répondez simplement à cet e-mail, nous vous répondrons rapidement.",
};
const DEFAULT_CONTENT_TEXTS: ReportTexts = {
  subject: "{boucherie} — Vos contenus à valider",
  intro: "Nous avons préparé vos prochaines publications. Vous pouvez les valider, demander une modification ou les refuser en un clic.",
  cta_label: "Voir et valider mes contenus",
  closing: "Sans retour de votre part, nous vous relancerons avant la date de publication.",
};
async function loadTexts(admin: SupabaseClient, key = "report"): Promise<ReportTexts> {
  const { data } = await admin.from("butcher_email_templates").select("subject,intro,cta_label,closing").eq("key", key).maybeSingle();
  return { ...(key === "content" ? DEFAULT_CONTENT_TEXTS : DEFAULT_TEXTS), ...(data || {}) };
}
const FORMAT_LABEL: Record<string, string> = { post: "Post", carousel: "Carrousel", reel: "Reel", story: "Story", article: "Article", promotion: "Promotion", email: "E-mail", google_business: "Google Business" };
function postWhen(iso: string | null) {
  if (!iso) return "Date à définir";
  const d = new Date(iso);
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }) + " · " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
}
function cleanTexts(t: Partial<ReportTexts> | undefined, base: ReportTexts): ReportTexts {
  return {
    subject: clean(t?.subject, 200) || base.subject,
    intro: clean(t?.intro, 2000),
    cta_label: clean(t?.cta_label, 60) || base.cta_label,
    closing: clean(t?.closing, 1000),
  };
}
function fill(text: string, b: { business_name: string; contact_name?: string | null }, month: string) {
  return text.replace(/\{boucherie\}/g, b.business_name).replace(/\{contact\}/g, b.contact_name || b.business_name).replace(/\{mois\}/g, monthLabel(month));
}

async function reportEmail(admin: SupabaseClient, b: { id: string; business_name: string; contact_name?: string | null }, month: string, url: string | undefined, texts: ReportTexts) {
  const prevDate = new Date(month + "T12:00:00Z"); prevDate.setUTCMonth(prevDate.getUTCMonth() - 1);
  const prevMonth = prevDate.toISOString().slice(0, 8) + "01";
  const { data: rows, error } = await admin.from("butcher_analytics_monthly").select("*").eq("butcher_id", b.id).in("month", [month, prevMonth]);
  if (error) throw error;
  const get = (m: string, s: string) => rows?.find((r) => r.month === m && r.section === s);
  const web = get(month, "website"), mail = get(month, "email");
  if (!web && !mail) throw new Error("Aucune donnée Analytics saisie pour ce mois");
  const w = web?.metrics || {}, wp = get(prevMonth, "website")?.metrics || {};
  const e = mail?.metrics || {}, ep = get(prevMonth, "email")?.metrics || {};
  const groups: MetricGroup[] = [
    { title: "Fréquentation du site", metrics: [
      { label: "Visites", metric: metric(w, wp, "visits") },
      { label: "Pages vues", metric: metric(w, wp, "page_views") },
    ] },
    { title: "D’où viennent les visiteurs", metrics: [
      { label: "Google", metric: metric(w, wp, "source_google") },
      { label: "Direct", metric: metric(w, wp, "source_direct") },
      { label: "Facebook", metric: metric(w, wp, "source_facebook") },
    ] },
    { title: "Appareils", metrics: [
      { label: "Mobile", metric: metric(w, wp, "device_mobile") },
      { label: "Ordinateur", metric: metric(w, wp, "device_desktop") },
      { label: "Tablette", metric: metric(w, wp, "device_tablet") },
    ] },
    { title: "Google (résultats de recherche)", metrics: [
      { label: "Clics", metric: metric(w, wp, "google_clicks") },
      { label: "Affichages", metric: metric(w, wp, "google_impressions") },
      { label: "Taux de clic", metric: metric(w, wp, "google_ctr", " %") },
      { label: "Position moyenne", metric: metric(w, wp, "average_position"), lowerIsBetter: true },
    ] },
    { title: "E-mailing", metrics: [
      { label: "Abonnés", metric: metric(e, ep, "subscribers") },
      { label: "Taux d’ouverture", metric: metric(e, ep, "open_rate", " %") },
      { label: "Taux de clic", metric: metric(e, ep, "click_rate", " %") },
    ] },
  ];
  const tips = String(web?.recommendations || "").split("\n").map((t: string) => t.replace(/^[-•*\d.)\s]+/, "").trim()).filter(Boolean);
  const summary = [web?.summary, mail?.summary].filter(Boolean).join("\n\n")
    + (tips.length ? `\n\nCe qu’il faut améliorer :\n${tips.map((t: string, i: number) => `${i + 1}. ${t}`).join("\n")}` : "");
  const label = monthLabel(month);
  const r = renderReportEmail({
    businessName: b.business_name, contactName: b.contact_name || undefined, language: "fr", monthLabel: label,
    groups, summary: summary.trim() || undefined, reportUrl: url || `${SITE}/dashboard/analytics`, branding: BRANDING,
    subject: fill(texts.subject, b, month), introText: fill(texts.intro, b, month), ctaLabel: fill(texts.cta_label, b, month), closingText: fill(texts.closing, b, month),
  });
  return r;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: who } = await caller.auth.getUser();
    const { data: isAdmin } = await caller.rpc("is_platform_admin");
    if (!who?.user || isAdmin !== true) return json({ error: "Accès refusé" }, 403);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));

    if (body.action === "create_client") {
      const email = clean(body.email, 254).toLowerCase();
      const business = clean(body.business_name, 120);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Adresse e-mail invalide" }, 400);
      if (business.length < 2) return json({ error: "Nom de la boucherie requis" }, 400);
      if (email === ADMIN_EMAIL) return json({ error: "Cette adresse est celle de l’administrateur" }, 400);
      const category = CATEGORIES.includes(body.category) ? body.category : "Boucherie traditionnelle";
      const city = clean(body.city, 100) || "À compléter";
      const { data: created, error } = await admin.auth.admin.createUser({
        email, email_confirm: true, user_metadata: { business_name: business, category, city, created_by_admin: true },
      });
      if (error) return json({ error: /already/i.test(error.message) ? "Un compte existe déjà avec cette adresse e-mail" : error.message }, 400);
      const id = created.user.id;
      const profile = {
        id, business_name: business, category, city,
        contact_name: clean(body.contact_name, 120) || null, phone: clean(body.phone, 40) || null,
        address: clean(body.address, 200) || null, postal_code: clean(body.postal_code, 10) || null,
        website: clean(body.website, 300) || null, description: clean(body.description, 2000) || null,
      };
      const { error: perr } = await admin.from("butcher_profiles").upsert(profile, { onConflict: "id" });
      if (perr) { await admin.auth.admin.deleteUser(id); throw perr; }
      let sent = false;
      if (body.send_email !== false) {
        const link = await accessLink(admin, id, "welcome", "/dashboard/", who.user.id);
        const m = accessEmail(profile, link, true);
        const rid = await sendEmail(email, m.subject, m.html);
        await admin.from("butcher_email_log").insert({ butcher_id: id, kind: "welcome", recipient: email, subject: m.subject, resend_id: rid, sent_by: who.user.id });
        sent = true;
      }
      return json({ ok: true, id, email_sent: sent });
    }

    if (body.action === "open_dashboard") {
      const b = await loadButcher(admin, clean(body.butcher_id, 40));
      const { data: gen, error: gerr } = await admin.auth.admin.generateLink({ type: "magiclink", email: b.email });
      if (gerr || !gen?.properties?.hashed_token) throw gerr || new Error("Lien de connexion impossible");
      console.log(JSON.stringify({ event: "admin_open_dashboard", admin: who.user.email, butcher_id: b.id, at: new Date().toISOString() }));
      return json({ ok: true, token_hash: gen.properties.hashed_token, business_name: b.business_name });
    }

    if (body.action === "delete_client") {
      const b = await loadButcher(admin, clean(body.butcher_id, 40));
      if (b.email.toLowerCase() === ADMIN_EMAIL) return json({ error: "Impossible de supprimer le compte administrateur" }, 400);
      const files = await listStorageFiles(admin, b.id);
      for (let i = 0; i < files.length; i += 100) {
        const { error: storageError } = await admin.storage.from("butcher-media").remove(files.slice(i, i + 100));
        if (storageError) throw storageError;
      }
      const { error } = await admin.auth.admin.deleteUser(b.id);
      if (error) throw error;
      console.log(JSON.stringify({ event: "admin_delete_client", admin: who.user.email, butcher_id: b.id, files_deleted: files.length, at: new Date().toISOString() }));
      return json({ ok: true, files_deleted: files.length });
    }

    if (body.action === "send_custom") {
      const b = await loadButcher(admin, clean(body.butcher_id, 40));
      const to = (clean(body.to, 254) || b.email).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return json({ error: "Adresse e-mail invalide" }, 400);
      const subject = clean(body.subject, 200), text = clean(body.body, 8000), cta = clean(body.cta_label, 60) || "Accéder à mon tableau de bord";
      const PATHS = ["/dashboard/", "/dashboard/mes-credits", "/dashboard/calendrier", "/dashboard/analytics", "/dashboard/carte-fidelite", "/dashboard/catalogue"];
      const path = PATHS.includes(body.path) ? body.path : "/dashboard/";
      const fill2 = (t: string) => t.replaceAll("{boucherie}", b.business_name).replaceAll("{contact}", b.contact_name || b.business_name);
      const render = (url: string) => renderCustomEmail({ businessName: b.business_name, contactName: b.contact_name || undefined, language: "fr", subject: fill2(subject || "Un message de l’équipe Les Artisans Bouchers"), body: fill2(text || " "), ctaLabel: cta, ctaUrl: url, branding: BRANDING });
      if (body.preview) return json({ ok: true, to, account_email: b.email, ...render(`${SITE}${path}`) });
      if (subject.length < 2 || text.length < 2) return json({ error: "Objet et message requis" }, 400);
      const link = await accessLink(admin, b.id, "access", path, who.user.id);
      const m = render(link);
      const rid = await sendEmail(to, m.subject, m.html);
      await admin.from("butcher_email_log").insert({ butcher_id: b.id, kind: "custom", recipient: to, subject: m.subject, resend_id: rid, sent_by: who.user.id });
      return json({ ok: true, to });
    }

    if (body.action === "preview_marketing" || body.action === "test_marketing" || body.action === "send_marketing") {
      const subject = clean(body.subject, 200);
      const preheader = clean(body.preheader, 200);
      const text = clean(body.body, 8000);
      const ctaLabel = clean(body.cta_label, 80);
      const ctaUrl = clean(body.cta_url, 500);
      const footerImage = clean(body.footer_image_url, 1000);
      const footerImageLink = clean(body.footer_image_link, 1000);
      if (subject.length < 2 || text.length < 2) return json({ error: "Objet et message requis" }, 400);
      if (ctaUrl && !/^https:\/\//i.test(ctaUrl)) return json({ error: "Le lien du bouton doit commencer par https://" }, 400);
      if (footerImage && !/^https:\/\//i.test(footerImage)) return json({ error: "L’image doit utiliser une adresse https://" }, 400);
      if (footerImageLink && !/^https:\/\//i.test(footerImageLink)) return json({ error: "Le lien de l’image doit commencer par https://" }, 400);
      // Tracking: links go through butcher-marketing-track (click), plus a 1x1 pixel (open).
      const tracked = (url: string, send?: string) => send ? `${FUNCTIONS}/butcher-marketing-track?s=${send}&e=c&u=${encodeURIComponent(url)}` : url;
      const withPixel = (m: { subject: string; html: string }, send?: string) => send
        ? { ...m, html: m.html.replace("</body>", `<img src="${FUNCTIONS}/butcher-marketing-track?s=${send}&e=o" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;opacity:0;"></body>`) }
        : m;
      const renderMarketing = (contact: { id: string; business_name: string }, send?: string) => withPixel(renderCustomEmail({
        businessName: contact.business_name,
        language: "fr",
        subject: subject.replaceAll("{boucherie}", contact.business_name),
        preheader: preheader.replaceAll("{boucherie}", contact.business_name),
        body: text.replaceAll("{boucherie}", contact.business_name),
        ctaLabel,
        ctaUrl: tracked(ctaUrl || SITE, send),
        unsubscribeUrl: `${FUNCTIONS}/butcher-marketing-unsubscribe?c=${contact.id}`,
        branding: { ...BRANDING, logoUrl: "", logoPart1: "LES ARTISANS ", logoPart2: "BOUCHERS", instagramUrl: "", facebookUrl: "" },
        extras: footerImage ? { image: { url: footerImage, linkUrl: tracked(footerImageLink || `${SITE}/auth/?mode=register`, send), alt: "Créer mon espace Les Artisans Bouchers" } } : undefined,
      }), send);
      if (body.action === "preview_marketing") {
        const m = renderMarketing({ id: "00000000-0000-0000-0000-000000000000", business_name: clean(body.preview_business, 120) || "Boucherie Démo" });
        return json({ ok: true, ...m });
      }
      if (body.action === "test_marketing") {
        const testEmail = clean(body.test_email, 254).toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(testEmail)) return json({ error: "Adresse e-mail de test invalide" }, 400);
        const m = renderMarketing({ id: "00000000-0000-0000-0000-000000000000", business_name: clean(body.preview_business, 120) || "Boucherie Démo" });
        const rid = await sendEmail(testEmail, `[TEST] ${m.subject}`, m.html, { "X-Entity-Ref-ID": crypto.randomUUID() }, MARKETING_REPLY_TO);
        return json({ ok: true, to: testEmail, resend_id: rid });
      }
      const ids = Array.isArray(body.contact_ids) ? body.contact_ids.filter((id: unknown) => typeof id === "string").slice(0, 100) : [];
      if (!ids.length) return json({ error: "Sélectionnez au moins un destinataire" }, 400);
      const { data: contacts, error: cerr } = await admin.from("butcher_marketing_contacts").select("id,business_name,email,unsubscribed_at").in("id", ids);
      if (cerr) throw cerr;
      const eligible = (contacts || []).filter((c) => !c.unsubscribed_at);
      let sent = 0;
      const failures: { email: string; error: string }[] = [];
      for (const contact of eligible) {
        try {
          const sendId = crypto.randomUUID();
          const m = renderMarketing(contact, sendId);
          const unsubscribeUrl = `${FUNCTIONS}/butcher-marketing-unsubscribe?c=${contact.id}`;
          const rid = await sendEmail(contact.email, m.subject, m.html, {
            "List-Unsubscribe": `<${unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            "X-Entity-Ref-ID": crypto.randomUUID(),
          }, MARKETING_REPLY_TO);
          await admin.from("butcher_marketing_sends").insert({ id: sendId, contact_id: contact.id, recipient: contact.email, subject: m.subject, resend_id: rid, status: "sent", sent_by: who.user.id });
          await admin.from("butcher_marketing_contacts").update({ last_sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", contact.id);
          sent++;
        } catch (sendError) {
          const message = (sendError as Error).message || String(sendError);
          failures.push({ email: contact.email, error: message });
          await admin.from("butcher_marketing_sends").insert({ contact_id: contact.id, recipient: contact.email, subject, status: "failed", error_message: message.slice(0, 1000), sent_by: who.user.id });
        }
      }
      return json({ ok: failures.length === 0, sent, skipped: ids.length - eligible.length, failed: failures.length, failures });
    }

    if (body.action === "send_access") {
      const b = await loadButcher(admin, clean(body.butcher_id, 40));
      const link = await accessLink(admin, b.id, "access", "/dashboard/", who.user.id);
      const m = accessEmail(b, link, false);
      const rid = await sendEmail(b.email, m.subject, m.html);
      await admin.from("butcher_email_log").insert({ butcher_id: b.id, kind: "access", recipient: b.email, subject: m.subject, resend_id: rid, sent_by: who.user.id });
      return json({ ok: true, to: b.email });
    }

    if (body.action === "send_report") {
      const month = clean(body.month, 10);
      if (!/^\d{4}-\d{2}-01$/.test(month)) return json({ error: "Mois invalide" }, 400);
      const b = await loadButcher(admin, clean(body.butcher_id, 40));
      const stored = await loadTexts(admin);
      const texts = body.texts ? cleanTexts(body.texts, stored) : stored;
      if (body.save_default) {
        const { error: terr } = await admin.from("butcher_email_templates").upsert({ key: "report", ...texts, updated_at: new Date().toISOString() }, { onConflict: "key" });
        if (terr) throw terr;
      }
      if (body.preview) { const m = await reportEmail(admin, b, month, `${SITE}/dashboard/analytics?mois=${month.slice(0, 7)}`, texts); return json({ ok: true, to: b.email, texts: stored, defaults: DEFAULT_TEXTS, ...m }); }
      const link = await accessLink(admin, b.id, "report", `/dashboard/analytics?mois=${month.slice(0, 7)}`, who.user.id);
      const m = await reportEmail(admin, b, month, link, texts);
      const rid = await sendEmail(b.email, m.subject, m.html);
      await admin.from("butcher_email_log").insert({ butcher_id: b.id, kind: "report", recipient: b.email, subject: m.subject, month, resend_id: rid, sent_by: who.user.id });
      await admin.from("butcher_notifications").insert({ butcher_id: b.id, type: "report", title: `Rapport ${monthLabel(month)} disponible`, body: "Vos statistiques du mois sont en ligne.", link: "/dashboard/analytics" });
      return json({ ok: true, to: b.email });
    }

    if (body.action === "send_content") {
      const b = await loadButcher(admin, clean(body.butcher_id, 40));
      const ids: string[] = Array.isArray(body.content_ids) ? body.content_ids.filter((x: unknown) => typeof x === "string").slice(0, 50) : [];
      if (!ids.length) return json({ error: "Choisissez au moins un contenu" }, 400);
      const { data: items, error: ierr } = await admin.from("butcher_content_items").select("*").eq("butcher_id", b.id).in("id", ids).order("publish_at", { ascending: true, nullsFirst: false });
      if (ierr) throw ierr;
      if (!items?.length) return json({ error: "Contenus introuvables" }, 404);
      const stored = await loadTexts(admin, "content");
      const texts = body.texts ? cleanTexts(body.texts, stored) : stored;
      if (body.save_default) {
        const { error: terr } = await admin.from("butcher_email_templates").upsert({ key: "content", ...texts, updated_at: new Date().toISOString() }, { onConflict: "key" });
        if (terr) throw terr;
      }
      const month = new Date().toISOString().slice(0, 8) + "01";
      const posts = items.map((i) => ({
        title: i.title, when: postWhen(i.publish_at), platforms: (i.platforms || [i.platform]).filter(Boolean).join(", "),
        format: FORMAT_LABEL[i.content_type] || i.content_type, caption: i.caption || "",
        imageUrl: (i.media || []).find((m: { type?: string; url?: string }) => m?.url && !String(m.type || "").startsWith("video"))?.url,
        isVideo: (i.media || []).some((m: { type?: string; url?: string }) => m?.url && (String(m.type || "").startsWith("video") || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(m.url))),
      }));
      const path = `/dashboard/calendrier?contenu=${items[0].id}`;
      const render = (url: string) => renderContentApprovalEmail({
        businessName: b.business_name, contactName: b.contact_name || undefined, posts, branding: BRANDING, ctaUrl: url,
        subject: fill(texts.subject, b, month), introText: fill(texts.intro, b, month), ctaLabel: fill(texts.cta_label, b, month), closingText: fill(texts.closing, b, month),
      });
      if (body.preview) { const m = render(`${SITE}${path}`); return json({ ok: true, to: b.email, texts: stored, defaults: DEFAULT_CONTENT_TEXTS, count: items.length, ...m }); }
      const link = await accessLink(admin, b.id, "content", path, who.user.id);
      const m = render(link);
      const rid = await sendEmail(b.email, m.subject, m.html);
      const now = new Date().toISOString();
      await admin.from("butcher_content_items").update({ status: "awaiting_approval", client_visible: true, sent_for_approval_at: now, decided_at: null, updated_at: now })
        .in("id", items.filter((i) => !["published", "scheduled"].includes(i.status)).map((i) => i.id));
      await admin.from("butcher_email_log").insert({ butcher_id: b.id, kind: "content", recipient: b.email, subject: m.subject, resend_id: rid, sent_by: who.user.id });
      await admin.from("butcher_notifications").insert({ butcher_id: b.id, type: "content_approval", title: items.length > 1 ? `${items.length} contenus attendent votre validation` : "Un contenu attend votre validation", body: items.map((i) => i.title).join(", ").slice(0, 300), link: path });
      return json({ ok: true, to: b.email, count: items.length });
    }

    return json({ error: "Action inconnue" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message || String(e) }, 500);
  }
});
