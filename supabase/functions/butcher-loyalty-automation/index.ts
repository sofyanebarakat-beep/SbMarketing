import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const SITE = "https://butcher.sbmarketing.fr";
const FROM = "Les Artisans Bouchers <admin@partners.sbmarketing.fr>";
const HTML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const h = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => HTML_ENTITIES[c] || c);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!,
    service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    resend = Deno.env.get("RESEND_API_KEY");
  if (!resend) return json({ error: "RESEND_API_KEY not configured" }, 500);
  const db = createClient(url, service, { auth: { persistSession: false } });
  const { data: events, error } = await db.from("loyalty_email_events").select(
    "*",
  ).in("status", ["pending", "failed"]).lte(
    "send_after",
    new Date().toISOString(),
  ).lt("attempts", 4).order("send_after").limit(40);
  if (error) return json({ error: error.message }, 500);
  let sent = 0, failed = 0;
  for (const event of events || []) {
    await db.from("loyalty_email_events").update({
      status: "processing",
      attempts: event.attempts + 1,
      error_message: null,
    }).eq("id", event.id).in("status", ["pending", "failed"]);
    try {
      const [{ data: m }, { data: p }, { data: program }] = await Promise.all([
        db.from("loyalty_memberships").select(
          "email,first_name,points_balance,member_token",
        ).eq("id", event.membership_id).single(),
        db.from("butcher_profiles").select("business_name,google_review_url")
          .eq("id", event.establishment_id).single(),
        db.from("loyalty_programs").select("public_token,id").eq(
          "establishment_id",
          event.establishment_id,
        ).single(),
      ]);
      const { data: consent } = await db.from("loyalty_consents").select(
        "consent_status",
      ).eq("membership_id", event.membership_id).eq(
        "consent_type",
        "email_marketing",
      ).eq("consent_status", true).maybeSingle();
      if (!m?.email || !consent) throw new Error("consent_missing");
      if (!p || !program) throw new Error("loyalty_program_missing");
      const { data: version } = await db.from("loyalty_program_versions")
        .select("points_required,reward_description").eq(
          "program_id",
          program.id,
        ).order("version_number", { ascending: false }).limit(1).single();
      if (!version) throw new Error("loyalty_version_missing");
      const cardUrl =
        `${SITE}/fidelite/${program.public_token}?m=${m.member_token}`;
      const copy: { [key: string]: [string, string, string, string] } = {
        welcome: [
          `Bienvenue ${m.first_name} !`,
          "Votre carte de fidélité est prête",
          `Votre premier point est enregistré chez ${p.business_name}. Ouvrez votre carte puis ajoutez-la à Google Wallet : vos tampons, récompenses et QR code resteront accessibles et se mettront à jour automatiquement.`,
          "Ajouter à Google Wallet",
        ],
        near_reward: [
          `Plus que 2 visites, ${m.first_name} !`,
          "Votre récompense approche",
          `Encore deux passages chez ${p.business_name} avant de débloquer : ${version.reward_description}.`,
          "Voir ma progression",
        ],
        reward_unlocked: [
          `Votre récompense est débloquée 🎁`,
          "Bravo, votre fidélité est récompensée",
          `${version.reward_description} vous attend chez ${p.business_name}. Présentez votre carte lors de votre prochain passage.`,
          "Voir ma récompense",
        ],
        google_review: [
          `Votre avis compte pour ${p.business_name}`,
          "Comment s’est passée votre visite ?",
          `Votre retour aide cet artisan et permet à d’autres clients de le découvrir. Cela ne prend qu’une minute.`,
          "Donner mon avis sur Google",
        ],
      };
      const c = copy[event.event_type],
        cta = event.event_type === "google_review"
          ? p.google_review_url
          : cardUrl;
      if (!c || !cta) throw new Error("message_unavailable");
      const html =
        `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f1ee;font-family:Arial,sans-serif;color:#211a18"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px"><tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:18px"><tr><td style="padding:34px"><small style="color:#9f2030;font-weight:bold">LES ARTISANS BOUCHERS</small><h1 style="font-size:27px">${
          h(c[1])
        }</h1><p style="font-size:16px;line-height:1.6;color:#5f5754">Bonjour ${
          h(m.first_name)
        },<br><br>${h(c[2])}</p><p style="margin:28px 0"><a href="${
          h(cta)
        }" style="display:inline-block;background:#9f2030;color:#fff;text-decoration:none;padding:14px 22px;border-radius:10px;font-weight:bold">${
          h(c[3])
        }</a></p><p style="font-size:12px;color:#8a817d">Message envoyé par ${
          h(p.business_name)
        } via Les Artisans Bouchers. Vous le recevez uniquement parce que vous avez accepté les e-mails lors de votre inscription.</p></td></tr></table></td></tr></table></body></html>`;
      const rr = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resend}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: FROM,
          to: [m.email],
          reply_to: ["contact@sbmarketing.fr"],
          subject: c[0],
          html,
        }),
      });
      const rb = await rr.json().catch(() => ({}));
      if (!rr.ok) throw new Error(rb.message || `Resend ${rr.status}`);
      await db.from("loyalty_email_events").update({
        status: "sent",
        sent_at: new Date().toISOString(),
        resend_id: rb.id,
      }).eq("id", event.id);
      sent++;
    } catch (e) {
      await db.from("loyalty_email_events").update({
        status: "failed",
        error_message: String(e instanceof Error ? e.message : e).slice(0, 500),
      }).eq("id", event.id);
      failed++;
    }
  }
  return json({ ok: true, processed: (events || []).length, sent, failed });
});
