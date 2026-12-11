// Loyalty push notifications.
// POST { action: "process" }: sends every due campaign (web push to customers who turned notifications on).
//   Called by the shop dashboard right after "Envoyer" (signed-in shop) and every minute by pg_cron (x-cron-secret).
// GET ?manifest=1&token=…&m=…: web app manifest for one card, so an iPhone can add it to the home screen
//   (iOS only delivers web push to installed web apps). The card opens with its own token.
// GET ?icon=1&token=…&s=180|192|512[&mask=1]: the shop's app icon (its logo, or a star in its colours), PNG.
//   Used for the home-screen icon, the app name on iPhone notifications and the Android notification picture.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const SITE = "https://www.sbmarketing.fr";
const FN = "https://juoyoqcmpqkcwsdtanhv.supabase.co/functions/v1/loyalty-push";
const iconUrl = (token: string, size: number, v = "", mask = false) => `${FN}?icon=1&token=${encodeURIComponent(token)}&s=${size}${mask ? "&mask=1" : ""}${v ? "&v=" + v : ""}`;
const hex = (v: unknown, d: string) => (/^#[0-9a-f]{6}$/i.test(String(v || "")) ? String(v) : d);
const rgba = (h: string) => ((parseInt(h.slice(1), 16) << 8) | 0xff) >>> 0;
function luminance(h: string) { return [1, 3, 5].map((i) => { const c = parseInt(h.substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0); }
function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
// Short version tag so a new logo or colour gives a new icon address (phones cache icons).
function versionOf(...parts: unknown[]) { let h = 0; for (const c of parts.map(String).join("|")) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); }

async function shopOf(db: ReturnType<typeof createClient>, token: string) {
  const { data } = await db.from("loyalty_programs").select("primary_color,card_design,establishment_id,butcher_profiles(business_name,logo_url)").eq("public_token", token).maybeSingle();
  if (!data) return null;
  // deno-lint-ignore no-explicit-any
  const p = (data as any).butcher_profiles || {};
  // deno-lint-ignore no-explicit-any
  const color = hex(data.primary_color, "#111827"), accent0 = hex((data.card_design as any)?.accent_color, "#F1CA4B");
  const accent = contrast(accent0, color) < 1.8 ? (luminance(color) > 0.4 ? "#111827" : "#ffffff") : accent0;
  const name = String(p.business_name || "Ma carte de fidélité").slice(0, 45), logo = /^https:\/\//.test(p.logo_url || "") ? String(p.logo_url) : "";
  return { name, color, accent, logo, v: versionOf(color, accent, logo) };
}

// App icon: the logo on white, or a star in the card's colours (like an app). mask=1 keeps it inside Android's safe zone.
async function drawIcon(shop: { color: string; accent: string; logo: string }, size: number, mask: boolean) {
  if (shop.logo) {
    try {
      const res = await fetch(shop.logo);
      const buf = new Uint8Array(await res.arrayBuffer());
      if (res.ok && buf.length < 4_000_000) {
        let logo = await Image.decode(buf);
        // Trim the empty margins, then measure how light the logo is.
        const bm = logo.bitmap, W = logo.width, H = logo.height;
        let x0 = W, y0 = H, x1 = -1, y1 = -1, lum = 0, n = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4, a = bm[i + 3], l = (0.2126 * bm[i] + 0.7152 * bm[i + 1] + 0.0722 * bm[i + 2]) / 255;
          if (a > 24 && !(a > 240 && l > 0.97)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; lum += l; n++; }
        }
        if (x1 > x0 && y1 > y0) logo = logo.crop(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
        const light = n > 0 && lum / n > 0.62, bg = light && luminance(shop.color) < 0.4 ? rgba(shop.color) : 0xffffffff;
        const img = new Image(size, size).fill(bg), box = Math.round(size * (mask ? 0.62 : 0.74));
        logo.contain(box, box);
        img.composite(logo, Math.round((size - logo.width) / 2), Math.round((size - logo.height) / 2));
        return await img.encode(1);
      }
    } catch (e) { console.error("logo", String(e).slice(0, 120)); }
  }
  const img = new Image(size, size).fill(rgba(shop.color)), fill = parseInt(shop.accent.slice(1), 16);
  const R = size * (mask ? 0.27 : 0.34), cx = size / 2, cy = size * 0.52, pts: number[][] = [];
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? R * 0.47 : R; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  const inside = (x: number, y: number) => { let c = false; for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const bg = parseInt(shop.color.slice(1), 16), mix = (t: number) => { const ch = (s: number) => Math.round(((bg >> s) & 255) * (1 - t) + ((fill >> s) & 255) * t); return ((ch(16) << 24) | (ch(8) << 16) | (ch(0) << 8) | 0xff) >>> 0; };
  for (let y = Math.floor(cy - R - 2); y <= cy + R + 2; y++) for (let x = Math.floor(cx - R - 2); x <= cx + R + 2; x++) {
    let n = 0; for (const dy of [0.25, 0.75]) for (const dx of [0.25, 0.75]) if (inside(x + dx, y + dy)) n++;
    if (n && x >= 0 && y >= 0 && x < size && y < size) img.setPixelAt(x + 1, y + 1, mix(n / 4));
  }
  return await img.encode(1);
}

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };
type Campaign = { id: string; title: string; body: string; business_name: string; public_token: string; subscriptions: Sub[] };

async function sendCampaign(db: ReturnType<typeof createClient>, c: Campaign) {
  const url = `${SITE}/loyalty/card/?token=${encodeURIComponent(c.public_token)}&view=1&open=inbox`;
  const payload = JSON.stringify({ cid: c.id, title: c.title, body: c.body, shop: c.business_name, url, tag: `loyalty-${c.id}`, icon: iconUrl(c.public_token, 192), badge: `${SITE}/images/loyalty-badge.png` });
  const ok: string[] = [], gone: string[] = [];
  let failed = 0;
  for (let i = 0; i < c.subscriptions.length; i += 50) {
    const batch = c.subscriptions.slice(i, i + 50);
    const res = await Promise.allSettled(batch.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "high" })));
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
      if (!/^[\w-]{8,100}$/.test(token) || !(q.get("manifest") || q.get("icon"))) return json({ error: "invalid_request" }, 400);
      const shop = await shopOf(db, token);
      if (!shop) return json({ error: "not_found" }, 404);
      if (q.get("icon")) {
        const size = [180, 192, 512].includes(Number(q.get("s"))) ? Number(q.get("s")) : 192;
        const png = await drawIcon(shop, size, q.get("mask") === "1");
        return new Response(png, { headers: { ...cors, "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
      }
      const start = `${SITE}/loyalty/card/?token=${encodeURIComponent(token)}&view=1${/^[\w-]{8,200}$/.test(member) ? "&m=" + encodeURIComponent(member) : ""}`;
      // Short name under the icon: whole words, 12 characters at most.
      const short = shop.name.length <= 12 ? shop.name : (shop.name.split(/\s+/).reduce((a, w) => (a && (a + " " + w).length > 12 ? a : (a ? a + " " + w : w)), "") || shop.name).slice(0, 12);
      const manifest = {
        name: shop.name, short_name: short, description: `Carte de fidélité ${shop.name}`, start_url: start, scope: `${SITE}/loyalty/card/`, id: `${SITE}/loyalty/card/?token=${token}`,
        display: "standalone", background_color: shop.color, theme_color: shop.color, lang: "fr",
        icons: [
          { src: iconUrl(token, 192, shop.v), sizes: "192x192", type: "image/png", purpose: "any" },
          { src: iconUrl(token, 512, shop.v), sizes: "512x512", type: "image/png", purpose: "any" },
          { src: iconUrl(token, 512, shop.v, true), sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      };
      return new Response(JSON.stringify(manifest), { headers: { ...cors, "Content-Type": "application/manifest+json", "Cache-Control": "private, max-age=300" } });
    }
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    const body = await req.json().catch(() => ({}));
    // A customer checks that notifications reach this phone: one test per card every 30 seconds.
    if (body.action === "test") {
      const token = String(body.token || ""), member = String(body.m || "");
      if (!/^[\w-]{8,100}$/.test(token) || !/^[\w-]{8,200}$/.test(member)) return json({ error: "invalid_request" }, 400);
      const { data: prog } = await db.from("loyalty_programs").select("establishment_id,butcher_profiles(business_name)").eq("public_token", token).maybeSingle();
      if (!prog) return json({ error: "not_found" }, 404);
      const { data: mem } = await db.from("loyalty_memberships").select("id").eq("establishment_id", prog.establishment_id).eq("member_token", member).maybeSingle();
      if (!mem) return json({ error: "not_found" }, 404);
      const { data: subs } = await db.from("loyalty_push_subscriptions").select("id,endpoint,p256dh,auth,last_test_at").eq("membership_id", mem.id);
      if (!subs?.length) return json({ error: "no_subscription" }, 404);
      if (subs.some((s) => s.last_test_at && Date.now() - new Date(s.last_test_at).getTime() < 30000)) return json({ error: "too_soon" }, 429);
      await db.from("loyalty_push_subscriptions").update({ last_test_at: new Date().toISOString() }).eq("membership_id", mem.id);
      webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:contact@sbmarketing.fr", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);
      // deno-lint-ignore no-explicit-any
      const shop = String((prog as any).butcher_profiles?.business_name || "Votre commerce");
      const payload = JSON.stringify({ title: "Test réussi ✓", body: `Les notifications de ${shop} arrivent bien sur ce téléphone.`, shop, url: `${SITE}/loyalty/card/?token=${encodeURIComponent(token)}&view=1`, tag: "loyalty-test", icon: iconUrl(token, 192), badge: `${SITE}/images/loyalty-badge.png` });
      let delivered = 0; const errors: number[] = [];
      for (const s of subs) {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 300, urgency: "high" }); delivered++; }
        catch (e) { const code = (e as { statusCode?: number })?.statusCode || 0; errors.push(code); if (code === 404 || code === 410) await db.from("loyalty_push_subscriptions").delete().eq("id", s.id); }
      }
      return json({ ok: true, delivered, errors });
    }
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
