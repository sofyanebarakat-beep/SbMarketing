// "Envoyer" in E-mail marketing. POST { action: "send_campaign", subject, badge_label, body, audience } by the signed-in shop.
// The database checks the shop, its pack and each customer's agreement; the e-mail is built here, never taken from the browser.
import { createClient } from "npm:@supabase/supabase-js@2";
import { sendBatches } from "../_shared/email-campaign.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Cache-Control": "no-store" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("RESEND_API_KEY"), auth = req.headers.get("Authorization") || "";
  if (!key) return json({ error: "email_not_configured" }, 500);
  const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token || !(await caller.auth.getUser(token)).data.user) return json({ error: "auth_required" }, 401);
  const body = await req.json().catch(() => null);
  if (body?.action !== "send_campaign") return json({ error: "invalid_request" }, 400);
  const text = (v: unknown) => typeof v === "string" ? v : "";
  const { data, error } = await caller.rpc("merchant_email_create", { p_subject: text(body.subject), p_badge: text(body.badge_label), p_body: text(body.body), p_audience: text(body.audience) });
  if (error) { console.error("email campaign", error.code); return json({ error: error.code === "42501" ? "forbidden" : "server_error" }, error.code === "42501" ? 403 : 500); }
  if (data.error) return json(data);
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  try {
    const r = await sendBatches({ key, links: `${url}/functions/v1/loyalty-email-link`, fetch, rpc: async (name, args) => { const x = await db.rpc(name, args); if (x.error) throw new Error(x.error.message); return x.data; } }, data.id);
    return json({ ok: true, recipients: data.recipients, ...r });
  } catch (e) {
    // The campaign is saved: the five-minute job finishes it.
    console.error("email campaign", e instanceof Error ? e.message : "error");
    return json({ ok: true, recipients: data.recipients, sent: 0, waiting: data.recipients, failed: 0 });
  }
});
