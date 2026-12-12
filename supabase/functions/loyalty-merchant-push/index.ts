// Sends native Android & iOS push alerts (via Firebase Cloud Messaging HTTP v1) to Stamup merchants.
// Two modes:
//   - { action: "test" } (with merchant Bearer token): sends a test lock-screen alert to the merchant's phones.
//   - POST (database webhook or scheduler): drains pending rows in loyalty_merchant_push_queue.
// Requires Supabase secret FCM_SERVICE_ACCOUNT_JSON (Firebase service account JSON).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function getFcmAccessToken(sa: { client_email: string; private_key: string; token_uri?: string }): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = b64url(
    new TextEncoder().encode(
      JSON.stringify({
        iss: sa.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: sa.token_uri || "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3500,
      }),
    ),
  );
  const pem = sa.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s+/g, "");
  const keyBuf = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", keyBuf, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${payload}`)));
  const jwt = `${header}.${payload}.${b64url(sig)}`;

  const r = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!r.ok) throw new Error(`fcm_oauth_${r.status}`);
  const d = await r.json();
  return d.access_token;
}

async function sendFcm(
  projectId: string,
  accessToken: string,
  deviceToken: string,
  title: string,
  body: string,
  route: string,
): Promise<{ ok: boolean; remove?: boolean; error?: string }> {
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        token: deviceToken,
        notification: { title, body },
        data: { route },
        android: { priority: "HIGH", notification: { sound: "default", channel_id: "stamup_alerts" } },
        apns: { payload: { aps: { sound: "default", badge: 1 } } },
      },
    }),
  });
  if (r.ok) return { ok: true };
  const errText = await r.text().catch(() => "");
  const remove = r.status === 404 || errText.includes("UNREGISTERED");
  return { ok: false, remove, error: `fcm_${r.status}` };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const saRaw = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
  if (!saRaw) return json({ error: "FCM_SERVICE_ACCOUNT_JSON not configured" }, 503);

  const sa = JSON.parse(saRaw);
  const db = createClient(url, service, { auth: { persistSession: false } });
  const body = await req.json().catch(() => ({}));

  // 0. Super Admin broadcast to merchants (all / inactive_14d / missing_setup / single)
  if (body && body.action === "broadcast") {
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);
    const { data: isAdmin } = await caller.rpc("is_platform_admin");
    if (isAdmin !== true) return json({ error: "forbidden" }, 403);

    const audience = String(body.audience || "all");
    const title = String(body.title || "").trim().slice(0, 120);
    const message = String(body.body || "").trim().slice(0, 300);
    const route = /^#[a-z-]+$/i.test(String(body.route || "")) ? String(body.route) : "#overview";
    const targetShop = body.target_establishment_id ? String(body.target_establishment_id) : null;
    if (!["all", "inactive_14d", "missing_setup", "single"].includes(audience)) return json({ error: "invalid_audience" }, 400);
    if (title.length < 2 || message.length < 2) return json({ error: "title_and_body_required" }, 400);
    if (audience === "single" && !targetShop) return json({ error: "shop_required" }, 400);

    const { data: allDevices } = await db
      .from("loyalty_merchant_devices")
      .select("id,establishment_id,device_token")
      .eq("enabled", true);
    let devices = allDevices || [];
    if (audience === "single") {
      devices = devices.filter((d) => d.establishment_id === targetShop);
    } else if (audience === "missing_setup") {
      const { data: shops } = await db.from("butcher_profiles").select("id,latitude,logo_url");
      const missing = new Set((shops || []).filter((s) => s.latitude == null || !s.logo_url).map((s) => s.id));
      devices = devices.filter((d) => missing.has(d.establishment_id));
    } else if (audience === "inactive_14d") {
      const since = new Date(Date.now() - 14 * 86400 * 1000).toISOString();
      const { data: recent } = await db.from("loyalty_visits").select("establishment_id").eq("is_test", false).gte("requested_at", since);
      const active = new Set((recent || []).map((v) => v.establishment_id));
      devices = devices.filter((d) => !active.has(d.establishment_id));
    }

    const shopIds = new Set(devices.map((d) => d.establishment_id));
    let sent = 0, failed = 0;
    if (devices.length) {
      const accessToken = await getFcmAccessToken(sa);
      for (const d of devices) {
        const res = await sendFcm(sa.project_id, accessToken, d.device_token, title, message, route);
        if (res.ok) sent++;
        else {
          failed++;
          if (res.remove) await db.from("loyalty_merchant_devices").delete().eq("id", d.id);
        }
      }
    }

    await db.from("loyalty_merchant_broadcasts").insert({
      sent_by: user.id,
      audience,
      target_establishment_id: audience === "single" ? targetShop : null,
      title,
      body: message,
      route,
      targeted_shops: shopIds.size,
      targeted_devices: devices.length,
      sent_count: sent,
      failed_count: failed,
    });

    return json({ ok: true, targeted_shops: shopIds.size, targeted_devices: devices.length, sent, failed });
  }

  // 1. Authenticated merchant test alert
  if (body && body.action === "test") {
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);
    const { data: devices } = await db
      .from("loyalty_merchant_devices")
      .select("id,device_token")
      .eq("establishment_id", user.id)
      .eq("enabled", true);
    if (!devices?.length) return json({ ok: false, error: "no_device_registered" }, 400);
    const accessToken = await getFcmAccessToken(sa);
    let sent = 0;
    for (const d of devices) {
      const res = await sendFcm(sa.project_id, accessToken, d.device_token, "Stamup Business", "Vos alertes téléphone sont bien actives !", "#overview");
      if (res.ok) sent++;
      else if (res.remove) await db.from("loyalty_merchant_devices").delete().eq("id", d.id);
    }
    return json({ ok: sent > 0, sent });
  }

  // 2. Drain pending merchant alerts from queue
  const { data: items, error } = await db
    .from("loyalty_merchant_push_queue")
    .select("*")
    .in("status", ["pending", "failed"])
    .lt("attempts", 3)
    .order("created_at")
    .limit(40);
  if (error) return json({ error: error.message }, 500);
  if (!items?.length) return json({ ok: true, sent: 0, failed: 0 });

  const accessToken = await getFcmAccessToken(sa);
  let sent = 0, failed = 0;
  for (const item of items) {
    await db
      .from("loyalty_merchant_push_queue")
      .update({ status: "processing", attempts: item.attempts + 1, error_message: null })
      .eq("id", item.id);
    const { data: devices } = await db
      .from("loyalty_merchant_devices")
      .select("id,device_token")
      .eq("establishment_id", item.establishment_id)
      .eq("enabled", true);
    if (!devices?.length) {
      await db.from("loyalty_merchant_push_queue").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", item.id);
      continue;
    }
    let okCount = 0;
    let lastErr = "";
    for (const d of devices) {
      const res = await sendFcm(sa.project_id, accessToken, d.device_token, item.title, item.body, item.route || "#overview");
      if (res.ok) okCount++;
      else {
        lastErr = res.error || "send_failed";
        if (res.remove) await db.from("loyalty_merchant_devices").delete().eq("id", d.id);
      }
    }
    if (okCount > 0) {
      sent++;
      await db.from("loyalty_merchant_push_queue").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", item.id);
    } else {
      failed++;
      await db.from("loyalty_merchant_push_queue").update({ status: "failed", error_message: lastErr }).eq("id", item.id);
    }
  }
  return json({ ok: true, sent, failed });
});
