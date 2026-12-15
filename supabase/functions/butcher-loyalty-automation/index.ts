// Every 5 minutes: sends the loyalty e-mails that are due (welcome, reward close, reward ready, Magic Avis).
// Each e-mail needs the customer's agreement at the moment it leaves, not only when it was planned.
import { createClient } from "npm:@supabase/supabase-js@2";
import { loyaltyEmail } from "../_shared/loyalty-email.ts";

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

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
        db.from("loyalty_automation_settings").select("google_review_enabled,review_email_enabled,review_message").eq("establishment_id", event.establishment_id).maybeSingle(),
      ]);
      if (!m || !shop || !program) throw new Error("card_not_read");
      const review = event.event_type === "google_review";
      if (!m.email || m.status !== "active" || !consent?.consent_status || (review && (m.review_clicked_at || !shop.google_review_url || !settings?.google_review_enabled || !settings.review_email_enabled))) {
        await done({ status: "cancelled" }); cancelled++; continue;
      }
      const { data: version } = await db.from("loyalty_program_versions").select("points_required,reward_description").eq("program_id", program.id).order("version_number", { ascending: false }).limit(1).single();
      if (!version) throw new Error("loyalty_version_missing");
      const mail = loyaltyEmail({ event: event.id, type: event.event_type, shop: shop.business_name, color: program.primary_color, firstName: m.first_name, points: m.points_balance, required: version.points_required, reward: version.reward_description, publicToken: program.public_token, memberToken: m.member_token, message: settings?.review_message, links: `${url}/functions/v1/loyalty-email-link` });
      if (!mail) throw new Error("message_unavailable");
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json", "Idempotency-Key": `loyalty-${event.id}` }, body: JSON.stringify({ ...mail, to: [m.email], reply_to: ["contact@sbmarketing.fr"] }), signal: AbortSignal.timeout(10000) });
      const answer = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`resend_${r.status}`);
      await done({ status: "sent", sent_at: new Date().toISOString(), resend_id: answer.id }); sent++;
    } catch (e) {
      await done({ status: "failed", error_message: String(e instanceof Error ? e.message : e).slice(0, 200) }); failed++;
    }
  }
  return json({ ok: true, processed: (events ?? []).length, sent, failed, cancelled });
});
