// Every 5 minutes: sends the loyalty e-mails that are due (welcome, reward close, reward ready, Magic Avis), and tells shops
// that customers wrote to them. Magic Avis goes to the phone when the customer turned notifications on, otherwise by e-mail.
// Each e-mail needs the customer's agreement at the moment it leaves, not only when it was planned.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { sendBatches } from "../_shared/email-campaign.ts";
import { loyaltyEmail, messageAlert, reviewPush } from "../_shared/loyalty-email.ts";

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

type Db = ReturnType<typeof createClient>;
// deno-lint-ignore no-explicit-any
async function toPhone(db: Db, url: string, event: any, shop: string, publicToken: string): Promise<boolean> {
  const { data: subs } = await db.from("loyalty_push_subscriptions").select("id,endpoint,p256dh,auth").eq("membership_id", event.membership_id);
  const pub = Deno.env.get("VAPID_PUBLIC_KEY"), key = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!subs?.length || !pub || !key) return false;
  webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:contact@sbmarketing.fr", pub, key);
  const payload = JSON.stringify(reviewPush({ shop, publicToken, event: event.id, icons: `${url}/functions/v1/loyalty-push` }));
  let delivered = 0;
  for (const s of subs) {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "normal", timeout: 10000 }); delivered++; }
    catch (e) { const code = (e as { statusCode?: number })?.statusCode; if (code === 404 || code === 410) await db.from("loyalty_push_subscriptions").delete().eq("id", s.id); else console.error("review push", code ?? "error"); }
  }
  return delivered > 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, resend = Deno.env.get("RESEND_API_KEY");
  if (!resend) return json({ error: "RESEND_API_KEY not configured" }, 500);
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: events, error } = await db.from("loyalty_email_events").select("*").in("status", ["pending", "failed"]).lte("send_after", new Date().toISOString()).lt("attempts", 4).order("send_after").limit(40);
  if (error) { console.error("loyalty email", error.message); return json({ error: "read_failed" }, 500); }
  let sent = 0, failed = 0, cancelled = 0;
  for (const event of events ?? []) {
    // Two runs at the same time: only the one that takes the line sends it.
    const { data: taken } = await db.from("loyalty_email_events").update({ status: "processing", attempts: event.attempts + 1, error_message: null }).eq("id", event.id).eq("attempts", event.attempts).in("status", ["pending", "failed"]).select("id");
    if (!taken?.length) continue;
    const done = (values: Record<string, unknown>) => db.from("loyalty_email_events").update(values).eq("id", event.id);
    try {
      const [{ data: m }, { data: shop }, { data: program }, { data: consent }, { data: settings }] = await Promise.all([
        db.from("loyalty_memberships").select("email,first_name,points_balance,member_token,review_clicked_at,status").eq("id", event.membership_id).single(),
        db.from("butcher_profiles").select("business_name,google_review_url").eq("id", event.establishment_id).single(),
        db.from("loyalty_programs").select("id,public_token,primary_color,status").eq("establishment_id", event.establishment_id).single(),
        db.from("loyalty_consents").select("consent_status").eq("membership_id", event.membership_id).eq("consent_type", "email_marketing").order("recorded_at", { ascending: false }).limit(1).maybeSingle(),
        db.from("loyalty_automation_settings").select("google_review_enabled,review_email_enabled,review_push_enabled,review_message").eq("establishment_id", event.establishment_id).maybeSingle(),
      ]);
      if (!m || !shop || !program) throw new Error("card_not_read");
      const review = event.event_type === "google_review";
      if (m.status !== "active" || (review && (m.review_clicked_at || !shop.google_review_url || !settings?.google_review_enabled))) { await done({ status: "cancelled" }); cancelled++; continue; }
      if (review && settings?.review_push_enabled && await toPhone(db, url, event, shop.business_name, program.public_token)) { await done({ status: "sent", channel: "push", sent_at: new Date().toISOString() }); sent++; continue; }
      if (!m.email || !consent?.consent_status || (review && !settings?.review_email_enabled)) {
        // Nobody to reach today. Magic Avis is forgotten so that the next visit can plan it again.
        if (review) await db.from("loyalty_email_events").delete().eq("id", event.id); else await done({ status: "cancelled" });
        cancelled++; continue;
      }
      const { data: version } = await db.from("loyalty_program_versions").select("points_required,reward_description").eq("program_id", program.id).order("version_number", { ascending: false }).limit(1).single();
      if (!version) throw new Error("loyalty_version_missing");
      const mail = loyaltyEmail({ event: event.id, type: event.event_type, shop: shop.business_name, color: program.primary_color, firstName: m.first_name, points: m.points_balance, required: version.points_required, reward: version.reward_description, publicToken: program.public_token, memberToken: m.member_token, message: settings?.review_message, links: `${url}/functions/v1/loyalty-email-link` });
      if (!mail) throw new Error("message_unavailable");
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json", "Idempotency-Key": `loyalty-${event.id}` }, body: JSON.stringify({ ...mail, to: [m.email], reply_to: ["contact@sbmarketing.fr"] }), signal: AbortSignal.timeout(10000) });
      const answer = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`resend_${r.status}`);
      await done({ status: "sent", channel: "email", sent_at: new Date().toISOString(), resend_id: answer.id }); sent++;
    } catch (e) {
      await done({ status: "failed", error_message: String(e instanceof Error ? e.message : e).slice(0, 200) }); failed++;
    }
  }
  const { data: alerts, error: alertError } = await db.rpc("loyalty_message_alerts");
  if (alertError) console.error("message alerts", alertError.message);
  for (const a of alerts ?? []) {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" }, body: JSON.stringify({ ...messageAlert(a.business_name, Number(a.total)), to: [a.email] }), signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (!r?.ok) console.error("message alert", r?.status ?? "network"); // the alert in Stamup stays
  }
  // E-mail campaigns of the shops that could not leave at once.
  const campaigns = await sendBatches({ key: resend, links: `${url}/functions/v1/loyalty-email-link`, fetch, rpc: async (name, args) => { const x = await db.rpc(name, args); if (x.error) throw new Error(x.error.message); return x.data; } }, null, 5)
    .catch((e) => { console.error("email campaigns", e instanceof Error ? e.message : "error"); return null; });
  return json({ ok: true, processed: (events ?? []).length, sent, failed, cancelled, campaigns });
});
