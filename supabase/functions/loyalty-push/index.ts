// Loyalty push notifications.
// POST { action: "process" }: sends every due campaign (web push to customers who turned notifications on).
//   Called by the shop dashboard right after "Envoyer" (signed-in shop) and every minute by pg_cron (x-cron-secret).
// GET ?manifest=1&token=…&m=…: web app manifest for one card, so an iPhone can add it to the home screen
//   (iOS only delivers web push to installed web apps). The card opens with its own token.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const SITE = "https://www.sbmarketing.fr";

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };
type Campaign = { id: string; title: string; body: string; business_name: string; public_token: string; subscriptions: Sub[] };

async function sendCampaign(db: ReturnType<typeof createClient>, c: Campaign) {
  const url = `${SITE}/loyalty/card/?token=${encodeURIComponent(c.public_token)}&view=1`;
  const payload = JSON.stringify({ title: c.title, body: c.body, shop: c.business_name, url, tag: `loyalty-${c.id}` });
  const ok: string[] = [], gone: string[] = [];
  let failed = 0;
  for (let i = 0; i < c.subscriptions.length; i += 50) {
    const batch = c.subscriptions.slice(i, i + 50);
    const res = await Promise.allSettled(batch.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "normal" })));
    res.forEach((r, k) => {
      if (r.status === "fulfilled") ok.push(batch[k].id);
      else {
        const code = (r.reason as { statusCode?: number })?.statusCode;
        if (code === 404 || code === 410) gone.push(batch[k].id); else failed++;
        console.error("push failed", code, String((r.reason as Error)?.message || r.reason).slice(0, 200));
      }
    });
  }
  const { error } = await db.rpc("_loyalty_push_done", { p_id: c.id, p_targets: c.subscriptions.length, p_delivered: ok.length, p_failed: failed + gone.length, p_ok: ok, p_gone: gone, p_error: null });
  if (error) throw error;
  return { id: c.id, targets: c.subscriptions.length, delivered: ok.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  try {
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams, token = q.get("token") || "", member = q.get("m") || "";
      if (!q.get("manifest") || !/^[\w-]{8,100}$/.test(token)) return json({ error: "invalid_request" }, 400);
      const { data } = await db.from("loyalty_programs").select("primary_color,establishment_id,butcher_profiles(business_name)").eq("public_token", token).maybeSingle();
      if (!data) return json({ error: "not_found" }, 404);
      // deno-lint-ignore no-explicit-any
      const name = String((data as any).butcher_profiles?.business_name || "Ma carte de fidélité").slice(0, 45);
      const color = /^#[0-9a-f]{6}$/i.test(data.primary_color || "") ? data.primary_color : "#111827";
      const start = `${SITE}/loyalty/card/?token=${encodeURIComponent(token)}&view=1${/^[\w-]{8,200}$/.test(member) ? "&m=" + encodeURIComponent(member) : ""}`;
      const manifest = {
        name, short_name: name.slice(0, 12), start_url: start, scope: `${SITE}/loyalty/card/`, id: `${SITE}/loyalty/card/?token=${token}`,
        display: "standalone", background_color: "#ffffff", theme_color: color, lang: "fr",
        icons: [{ src: `${SITE}/images/sb-favicon.png`, sizes: "192x192", type: "image/png", purpose: "any" }, { src: `${SITE}/images/sb-favicon.png`, sizes: "512x512", type: "image/png", purpose: "any" }],
      };
      return new Response(JSON.stringify(manifest), { headers: { ...cors, "Content-Type": "application/manifest+json", "Cache-Control": "private, max-age=300" } });
    }
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    const body = await req.json().catch(() => ({}));
    if (body.action !== "process") return json({ error: "unknown_action" }, 400);

    // Allowed: the cron job (secret header) or any signed-in shop owner. Only campaigns already validated and due are sent.
    const cron = req.headers.get("x-cron-secret");
    if (!(cron && cron === Deno.env.get("LOYALTY_PUSH_CRON_SECRET"))) {
      const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await db.auth.getUser(jwt);
      if (!u?.user) return json({ error: "unauthorized" }, 401);
      const { data: shop } = await db.from("butcher_profiles").select("id").eq("id", u.user.id).maybeSingle();
      if (!shop) return json({ error: "forbidden" }, 403);
    }

    webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:contact@sbmarketing.fr", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);
    const { data, error } = await db.rpc("_loyalty_push_claim", { p_limit: 5 });
    if (error) throw error;
    const done = [];
    for (const c of (data || []) as Campaign[]) {
      try { done.push(await sendCampaign(db, c)); }
      catch (e) {
        console.error(e);
        await db.rpc("_loyalty_push_done", { p_id: c.id, p_targets: c.subscriptions.length, p_delivered: 0, p_failed: c.subscriptions.length, p_ok: [], p_gone: [], p_error: String((e as Error)?.message || e) });
      }
    }
    return json({ ok: true, processed: done });
  } catch (error) {
    console.error(error);
    return json({ error: "server_error" }, 500);
  }
});
