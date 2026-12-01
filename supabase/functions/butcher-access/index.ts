// La Bonne Boucherie — exchanges a one-click e-mail access token for a Supabase
// magic-link token hash. The /acces/ page then calls auth.verifyOtp() itself, so
// no redirect URL configuration is needed. Public (verify_jwt: false); the token
// is 256-bit random, stored hashed, expires after 7 days and can be revoked.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://butcher.sbmarketing.fr",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  try {
    const { t } = await req.json().catch(() => ({}));
    if (typeof t !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(t)) return json({ error: "invalid" }, 400);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: link } = await admin.from("butcher_access_links").select("*").eq("token_hash", await sha256(t)).maybeSingle();
    if (!link || link.revoked_at || new Date(link.expires_at) < new Date()) return json({ error: "expired" }, 410);
    const { data: u } = await admin.auth.admin.getUserById(link.butcher_id);
    const email = u?.user?.email;
    if (!email || email.toLowerCase() === "sofyanebarakat@gmail.com") return json({ error: "invalid" }, 400);
    const { data: gen, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (error || !gen?.properties?.hashed_token) throw error || new Error("generateLink failed");
    await admin.from("butcher_access_links").update({ use_count: link.use_count + 1, last_used_at: new Date().toISOString() }).eq("id", link.id);
    return json({ token_hash: gen.properties.hashed_token, redirect: link.redirect_path });
  } catch (_e) {
    return json({ error: "server" }, 500);
  }
});
