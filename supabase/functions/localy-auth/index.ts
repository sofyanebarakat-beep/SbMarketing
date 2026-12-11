// SB Localy business accounts: sign-up confirmation and password reset e-mails, sent in French through Resend.
// Public (no sign-in). Links lead back to /espace/ with a one-time token_hash, checked there with verifyOtp.
// Signed-in calls: tells SB Marketing when a business sends its listing for review, and (admin only)
// tells a business that its listing was approved, sent back for changes or suspended.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\r\n<>]+/g, " ").trim().slice(0, max);
const SENDER = "SB Localy <admin@partners.sbmarketing.fr>";
const NOTIFY = "contact@sbmarketing.fr";
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
const DEFAULT_RETURN = "https://sblocaly.sbmarketing.fr/espace/";
const RETURNS = [/^https:\/\/sblocaly\.sbmarketing\.fr\/espace\/$/, /^https:\/\/www\.sbmarketing\.fr\/local\/espace\/$/, /^http:\/\/localhost:\d+\/local\/espace\/$/];
const MAX_PER_HOUR = 3;

function mail(title: string, intro: string, button: string, link: string, note: string) {
  return `<!doctype html><html><body style="margin:0;padding:32px 14px;background:#F6F6F7;font-family:Inter,Arial,Helvetica,sans-serif;color:#111827">
<div style="max-width:520px;margin:auto;background:#fff;border:1px solid #E5E7EB;border-radius:12px;overflow:hidden">
<div style="height:6px;background:#F1CA4B"></div>
<div style="padding:32px">
<p style="margin:0 0 6px;font-size:12px;font-weight:bold;letter-spacing:.12em;color:#6B7280;text-transform:uppercase">SB Localy</p>
<h1 style="margin:0 0 18px;font-size:22px">${esc(title)}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#374151">${esc(intro)}</p>
<p style="margin:0 0 24px"><a href="${esc(link)}" style="display:inline-block;padding:12px 20px;border-radius:6px;background:#111827;color:#fff;font-weight:bold;text-decoration:none">${esc(button)}</a></p>
<p style="margin:0 0 8px;font-size:13px;color:#6B7280">${esc(note)}</p>
<p style="margin:0;font-size:12px;color:#9CA3AF;word-break:break-all">${esc(link)}</p>
</div>
<p style="margin:0;padding:16px 32px;border-top:1px solid #F3F4F6;font-size:12px;color:#6B7280">SB Localy, l’annuaire des commerces locaux par SB Marketing.</p>
</div></body></html>`;
}

async function send(resend: string, to: string, subject: string, html: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: SENDER, to: [to], subject, html }),
  });
  if (!r.ok) throw new Error(`resend_failed_${r.status}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const resend = Deno.env.get("RESEND_API_KEY");
    if (!resend) throw new Error("RESEND_API_KEY not configured");
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    if (action === "submitted") {
      const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await db.auth.getUser(jwt);
      if (!u?.user) return json({ error: "unauthorized" }, 401);
      const { data: l } = await db.from("localy_listings").select("business_name,city,sector,status,submitted_at,account_email").eq("owner_id", u.user.id).maybeSingle();
      // Only right after a real submission, so the call cannot be used to spam.
      if (!l || l.status !== "pending" || !l.submitted_at || Date.now() - new Date(l.submitted_at).getTime() > 10 * 60 * 1000) return json({ ok: true });
      const html = mail("Nouvelle fiche à valider", `${clean(l.business_name, 120)} (${clean(l.sector, 40)}, ${clean(l.city, 80)}) attend votre validation. Compte : ${clean(l.account_email, 254)}.`,
        "Ouvrir l’administration", "https://sblocaly.sbmarketing.fr/admin/", "Vous recevez cet e-mail car une entreprise a envoyé sa fiche SB Localy.");
      await send(resend, NOTIFY, `Fiche à valider : ${clean(l.business_name, 80)}`, html);
      return json({ ok: true });
    }

    if (action === "status_notice") {
      const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${jwt}` } } });
      const { data: isAdmin } = await asUser.rpc("is_platform_admin");
      if (isAdmin !== true) return json({ error: "forbidden" }, 403);
      const { data: l } = await db.from("localy_listings").select("id,business_name,status,rejection_reason,account_email,contact_name").eq("id", String(body.listing_id || "")).maybeSingle();
      if (!l || !l.account_email) return json({ error: "listing_not_found" }, 404);
      const name = clean(l.business_name, 120) || "votre entreprise", hello = l.contact_name ? `Bonjour ${clean(l.contact_name, 120)}, ` : "Bonjour, ";
      const reason = clean(l.rejection_reason, 500);
      const space = "https://sblocaly.sbmarketing.fr/espace/";
      const copy: Record<string, [string, string, string, string, string]> = {
        approved: [`${name} est en ligne sur SB Localy`, "Votre fiche est en ligne", `${hello}bonne nouvelle : la fiche de ${name} a été validée et elle est maintenant visible sur SB Localy.`, "Voir ma fiche", `https://sblocaly.sbmarketing.fr/business.html?fiche=${l.id}`],
        rejected: [`Votre fiche ${name} est à corriger`, "Quelques corrections avant la mise en ligne", `${hello}la fiche de ${name} n’a pas encore pu être validée.${reason ? " Motif : " + reason : ""} Corrigez-la dans votre espace puis renvoyez-la.`, "Corriger ma fiche", space],
        suspended: [`Votre fiche ${name} est suspendue`, "Fiche suspendue", `${hello}la fiche de ${name} n’est plus visible sur SB Localy.${reason ? " Motif : " + reason : ""} Répondez à cet e-mail ou contactez contact@sbmarketing.fr pour en parler.`, "Ouvrir mon espace", space],
      };
      const c = copy[l.status];
      if (!c) return json({ ok: true, sent: false });
      await send(resend, l.account_email, c[0], mail(c[1], c[2], c[3], c[4], "Une question ? Écrivez-nous à contact@sbmarketing.fr."));
      return json({ ok: true, sent: true });
    }

    const email = String(body.email || "").trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 254) return json({ error: "invalid_email" }, 400);
    const ret = RETURNS.some((r) => r.test(String(body.return_to || ""))) ? String(body.return_to) : DEFAULT_RETURN;

    const since = new Date(Date.now() - 3600 * 1000).toISOString();
    const { count } = await db.from("localy_auth_emails").select("id", { count: "exact", head: true }).eq("email", email).gte("created_at", since);
    if ((count ?? 0) >= MAX_PER_HOUR) return json({ error: "too_many_requests" }, 429);

    if (action === "signup") {
      const password = String(body.password || "");
      const business = clean(body.business_name, 120), contact = clean(body.contact_name, 120), phone = clean(body.phone, 30);
      if (password.length < 8 || password.length > 72) return json({ error: "weak_password" }, 400);
      if (business.length < 2 || contact.length < 2) return json({ error: "missing_fields" }, 400);
      const { data, error } = await db.auth.admin.generateLink({ type: "signup", email, password, options: { data: { app: "localy", business_name: business, contact_name: contact, phone } } });
      if (error) {
        if (/already|registered|exists/i.test(error.message)) return json({ error: "email_taken" }, 409);
        throw error;
      }
      await db.from("localy_auth_emails").insert({ email, kind: "signup" });
      const link = `${ret}?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=signup`;
      await send(resend, email, "Confirmez votre compte SB Localy", mail("Bienvenue sur SB Localy", `Bonjour ${contact}, confirmez votre adresse e-mail pour accéder à votre espace et créer la fiche de ${business}.`,
        "Confirmer mon adresse", link, "Ce lien ne sert qu’une fois. Vous n’avez rien demandé ? Ignorez cet e-mail."));
      return json({ ok: true });
    }

    if (action === "recover") {
      // Same answer whether or not the account exists.
      const { data, error } = await db.auth.admin.generateLink({ type: "recovery", email });
      if (!error && data?.user?.user_metadata?.app === "localy") {
        await db.from("localy_auth_emails").insert({ email, kind: "recover" });
        const link = `${ret}?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=recovery`;
        await send(resend, email, "Réinitialisez votre mot de passe SB Localy", mail("Nouveau mot de passe", "Cliquez sur le bouton pour choisir un nouveau mot de passe pour votre espace SB Localy.",
          "Choisir un mot de passe", link, "Ce lien expire rapidement et ne sert qu’une fois. Vous n’avez rien demandé ? Ignorez cet e-mail."));
      }
      return json({ ok: true });
    }

    if (action === "resend") {
      // A new link for an account whose e-mail is not confirmed yet. Same answer in every case.
      const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
      if (!error && data?.user?.user_metadata?.app === "localy" && !data.user.email_confirmed_at) {
        await db.from("localy_auth_emails").insert({ email, kind: "resend" });
        const link = `${ret}?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=magiclink`;
        await send(resend, email, "Confirmez votre compte SB Localy", mail("Confirmez votre adresse", "Cliquez sur le bouton pour confirmer votre adresse e-mail et ouvrir votre espace SB Localy.",
          "Confirmer mon adresse", link, "Ce lien ne sert qu’une fois. Vous n’avez rien demandé ? Ignorez cet e-mail."));
      }
      return json({ ok: true });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (error) {
    console.error(error);
    return json({ error: "send_failed" }, 500);
  }
});
