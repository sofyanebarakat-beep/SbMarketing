// Notifications for the Stamup Content Calendar approval workflow:
//   - submitted_for_review (Super Admin): creates unread client notification + emails client with direct link
//   - decision_made (Client): notifies Super Admin by email when client approves, requests changes, or rejects
//   - remind_due (Super Admin only): sends one-time reminder for items approaching approval_deadline
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const FROM = "Stamup <admin@partners.sbmarketing.fr>";
const ADMIN_EMAIL = "sofyanebarakat@gmail.com";
const SITE = "https://stamup.app";

async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !to) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html }),
  });
  return r.ok;
}

function renderEmail(kicker: string, heading: string, bodyHtml: string, ctaLabel: string, ctaUrl: string): string {
  return `<!doctype html><html><body style="margin:0;padding:32px 14px;background:#F8F7F2;font-family:Inter,Arial,sans-serif;color:#171717">
<div style="max-width:540px;margin:auto;background:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E7E4DA">
<div style="height:8px;background:#F1CA4B"></div>
<div style="padding:32px">
<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:.1em;color:#C79D18;text-transform:uppercase">${esc(kicker)}</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25">${esc(heading)}</h1>
<div style="font-size:15px;line-height:1.6;color:#444440">${bodyHtml}</div>
<p style="margin:24px 0 0"><a href="${esc(ctaUrl)}" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#171717;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px">${esc(ctaLabel)}</a></p>
</div>
<p style="margin:0;padding:16px 32px;border-top:1px solid #ECEAE2;font-size:12px;color:#7A776E">stamup. · SB Marketing</p>
</div></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, service, { auth: { persistSession: false } });
  const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  try {
    if (action === "feature_activation_requested") {
      const { data: { user } } = await caller.auth.getUser();
      if (!user) return json({ error: "unauthorized" }, 401);
      if (user.app_metadata?.created_by_admin !== true) return json({ error: "not_available" }, 403);

      const feature = String(body.feature || "");
      const featureLabels: Record<string, string> = {
        analytics: "Analytics",
        seo_geo: "SEO / GEO",
        social_media: "Social Media",
        content_calendar: "Content Calendar",
        credits: "Crédits",
        google_reviews: "Avis Google",
        ads: "Publicité (Ads)",
        team: "Équipe",
        support_chat: "Messagerie",
      };
      if (!featureLabels[feature]) return json({ error: "invalid_feature" }, 400);

      const { data: access } = await db.from("client_feature_access").select(feature).eq("client_id", user.id).maybeSingle();
      if (access?.[feature] === true) return json({ ok: true, active: true, emailed: false });

      const { data: existing } = await db.from("client_feature_activation_requests")
        .select("id,status").eq("client_id", user.id).eq("feature", feature).maybeSingle();
      if (existing?.status === "pending") return json({ ok: true, pending: true, emailed: false });

      const { error: requestError } = await db.from("client_feature_activation_requests").upsert({
        client_id: user.id,
        feature,
        status: "pending",
        requested_at: new Date().toISOString(),
        resolved_at: null,
      }, { onConflict: "client_id,feature" });
      if (requestError) throw requestError;

      const { data: shop } = await db.from("butcher_profiles").select("business_name").eq("id", user.id).maybeSingle();
      const business = shop?.business_name || user.email || "Client Stamup";
      const adminEmail = Deno.env.get("ADMIN_NOTIFICATION_EMAIL") || ADMIN_EMAIL;
      const html = renderEmail(
        "Demande d’activation",
        `${business} souhaite activer ${featureLabels[feature]}`,
        `<p>Le client <strong>${esc(business)}</strong> (${esc(user.email || "e-mail inconnu")}) demande l’activation du module <strong>${esc(featureLabels[feature])}</strong>.</p><p>Ouvrez les fonctionnalités clients dans l’administration Stamup pour l’activer.</p>`,
        "Gérer les fonctionnalités",
        `${SITE}/loyalty/admin/#features`,
      );
      const emailed = await sendEmail(adminEmail, `Activation ${featureLabels[feature]} demandée par ${business} | Stamup`, html);
      return json({ ok: true, pending: true, emailed });
    }

    if (action === "submitted_for_review") {
      const { data: { user } } = await caller.auth.getUser();
      if (!user) return json({ error: "unauthorized" }, 401);
      const { data: isAdmin } = await caller.rpc("is_platform_admin");
      if (isAdmin !== true) return json({ error: "forbidden" }, 403);

      const contentId = String(body.content_id || "");
      const { data: item } = await db.from("content_calendar_items").select("*").eq("id", contentId).maybeSingle();
      if (!item) return json({ error: "content_not_found" }, 404);

      const route = `#content-calendar?item=${item.id}`;
      const link = `${SITE}/loyalty/dashboard/${route}`;
      const { data: authUser } = await db.auth.admin.getUserById(item.client_id);
      const clientEmail = authUser?.user?.email || "";
      const { data: shop } = await db.from("butcher_profiles").select("business_name").eq("id", item.client_id).maybeSingle();

      const notifTitle = `Contenu à valider : ${item.title}`;
      const notifBody = `Version ${item.version_number} (${item.platform}) prête pour votre validation.`;
      const { data: notif } = await db
        .from("client_notifications")
        .insert({ client_id: item.client_id, content_id: item.id, title: notifTitle, body: notifBody, route })
        .select("id")
        .single();

      let emailed = false;
      if (clientEmail) {
        const html = renderEmail(
          shop?.business_name || "Stamup",
          `Nouveau contenu à valider`,
          `<p>Un nouveau contenu <strong>« ${esc(item.title)} »</strong> (v${item.version_number}) est prêt pour votre validation sur votre espace Stamup.</p>${item.approval_deadline ? `<p>Date limite de validation : <strong>${esc(new Date(item.approval_deadline).toLocaleString("fr-FR"))}</strong></p>` : ""}`,
          "Voir et valider le contenu",
          link,
        );
        emailed = await sendEmail(clientEmail, `Contenu à valider : ${item.title} | Stamup`, html);
        if (emailed && notif?.id) {
          await db.from("client_notifications").update({ email_sent_at: new Date().toISOString() }).eq("id", notif.id);
        }
      }
      return json({ ok: true, emailed });
    }

    if (action === "decision_made") {
      const { data: { user } } = await caller.auth.getUser();
      if (!user) return json({ error: "unauthorized" }, 401);
      const contentId = String(body.content_id || "");
      const { data: item } = await db
        .from("content_calendar_items")
        .select("*")
        .eq("id", contentId)
        .eq("client_id", user.id)
        .maybeSingle();
      if (!item) return json({ error: "content_not_found" }, 404);

      const { data: shop } = await db.from("butcher_profiles").select("business_name").eq("id", user.id).maybeSingle();
      const decisionLabel: Record<string, string> = {
        approved: "Approuvé",
        changes_requested: "Modifications demandées",
        rejected: "Refusé",
      };
      const label = decisionLabel[item.status] || item.status;
      const comment = String(body.comment || item.client_notes || "").trim();
      const html = renderEmail(
        "Super Admin · Content Calendar",
        `${shop?.business_name || "Un client"} : ${label}`,
        `<p><strong>Contenu :</strong> ${esc(item.title)} (v${item.version_number})</p><p><strong>Décision :</strong> ${esc(label)}</p>${comment ? `<p><strong>Commentaire :</strong><br>${esc(comment).replace(/\n/g, "<br>")}</p>` : ""}`,
        "Ouvrir le calendrier Super Admin",
        `${SITE}/admin/#calendar`,
      );
      const emailed = await sendEmail(ADMIN_EMAIL, `[Stamup] ${label} — ${item.title}`, html);
      return json({ ok: true, emailed });
    }

    if (action === "remind_due") {
      const { data: { user } } = await caller.auth.getUser();
      if (!user) return json({ error: "unauthorized" }, 401);
      const { data: isAdmin } = await caller.rpc("is_platform_admin");
      if (isAdmin !== true) return json({ error: "forbidden" }, 403);
      const in24h = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      const { data: due } = await db
        .from("content_calendar_items")
        .select("*")
        .eq("status", "ready_for_review")
        .not("approval_deadline", "is", null)
        .lte("approval_deadline", in24h);
      let reminded = 0;
      for (const item of due || []) {
        const key = `due:${item.id}:v${item.version_number}`;
        const route = `#content-calendar?item=${item.id}`;
        const { data: inserted, error: insErr } = await db
          .from("client_notifications")
          .insert({
            client_id: item.client_id,
            content_id: item.id,
            title: `Rappel : ${item.title}`,
            body: `En attente de votre validation avant l’échéance.`,
            route,
            reminder_key: key,
          })
          .select("id")
          .single();
        if (insErr || !inserted) continue; // duplicate reminder skipped cleanly
        const { data: authUser } = await db.auth.admin.getUserById(item.client_id);
        const email = authUser?.user?.email || "";
        if (email) {
          const ok = await sendEmail(
            email,
            `Rappel : contenu à valider — ${item.title}`,
            renderEmail(
              "Rappel · Stamup",
              `Votre validation est attendue`,
              `<p>Le contenu <strong>« ${esc(item.title)} »</strong> attend toujours votre réponse.</p>`,
              "Ouvrir le contenu",
              `${SITE}/loyalty/dashboard/${route}`,
            ),
          );
          if (ok) {
            await db.from("client_notifications").update({ email_sent_at: new Date().toISOString() }).eq("id", inserted.id);
            reminded++;
          }
        }
      }
      return json({ ok: true, reminded });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (err) {
    console.error(err);
    return json({ error: "notification_failed" }, 500);
  }
});
