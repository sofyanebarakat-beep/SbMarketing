// Exchanges a private Stamup legacy-access token plus the merchant's known phone
// number for a Supabase magic-link token. No SMS or e-mail is sent.
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set(["https://stamup.app", "https://www.stamup.app"]);
const json = (origin: string, data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://stamup.app",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
    "Vary": "Origin",
  },
});

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function phone(value: unknown) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("0033")) digits = digits.slice(4);
  else if (digits.startsWith("33") && digits.length > 10) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: json(origin, {}).headers });
  if (req.method !== "POST") return json(origin, { error: "method_not_allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const token = String(body.token || "");
    const enteredPhone = phone(body.phone);
    if (!/^[A-Za-z0-9_-]{40,80}$/.test(token) || enteredPhone.length < 9) return json(origin, { error: "invalid_credentials" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: link } = await admin.from("butcher_access_links").select("*").eq("token_hash", await sha256(token)).eq("purpose", "access").maybeSingle();
    if (!link || link.revoked_at || new Date(link.expires_at) <= new Date()) return json(origin, { error: "expired" }, 410);
    const attemptWindow = link.last_used_at && new Date(link.last_used_at).getTime() > Date.now() - 15 * 60 * 1000;
    const recentFailures = attemptWindow ? Number(link.use_count || 0) : 0;
    if (recentFailures >= 5) return json(origin, { error: "locked" }, 429);

    const { data: profile } = await admin.from("butcher_profiles").select("phone,business_name").eq("id", link.butcher_id).maybeSingle();
    const matches = profile?.phone && phone(profile.phone) === enteredPhone;
    if (!matches) {
      const failures = recentFailures + 1;
      await admin.from("butcher_access_links").update({
        use_count: failures,
        last_used_at: new Date().toISOString(),
      }).eq("id", link.id);
      return json(origin, { error: failures >= 5 ? "locked" : "invalid_credentials", attempts_left: Math.max(0, 5 - failures) }, failures >= 5 ? 429 : 401);
    }

    const { data: authUser } = await admin.auth.admin.getUserById(link.butcher_id);
    const email = authUser?.user?.email;
    if (!email || email.toLowerCase() === "sofyanebarakat@gmail.com") return json(origin, { error: "invalid_credentials" }, 400);
    const { data: generated, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (error || !generated?.properties?.hashed_token) throw error || new Error("magic_link_failed");

    await admin.from("butcher_access_links").update({
      use_count: 0,
      last_used_at: new Date().toISOString(),
    }).eq("id", link.id);
    return json(origin, { token_hash: generated.properties.hashed_token, business_name: profile.business_name });
  } catch (error) {
    console.error("loyalty_legacy_access", error);
    return json(origin, { error: "server" }, 500);
  }
});

