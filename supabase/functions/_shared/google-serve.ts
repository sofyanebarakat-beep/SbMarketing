// Connects the google-* functions to Supabase. The rules are in google-oauth.ts.
import { createClient } from "npm:@supabase/supabase-js@2";
import { type Deps, refusal } from "./google-oauth.ts";

const headers = {
  "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS", "Cache-Control": "no-store",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });

// Only fixed sentences written in google-oauth.ts go in here: no text from Google.
async function email(to: string, subject: string, heading: string, text: string): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY"); if (!key) return false;
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:32px 14px;background:#F8F7F2;font-family:Inter,Arial,sans-serif;color:#171717"><div style="max-width:540px;margin:auto;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #E7E4DA"><div style="height:8px;background:#F1CA4B"></div><div style="padding:32px"><h1 style="margin:0 0 16px;font-size:22px;line-height:1.25">${heading}</h1><p style="margin:0;font-size:15px;line-height:1.6;color:#444440">${text}</p><p style="margin:24px 0 0"><a href="https://stamup.app/loyalty/dashboard/#reviews" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#171717;color:#fff;text-decoration:none;font-weight:700;font-size:14px">Voir mes avis</a></p></div><p style="margin:0;padding:16px 32px;border-top:1px solid #ECEAE2;font-size:12px;color:#7A776E">Pour ne plus recevoir ces e-mails : Stamup → Avis Google → Alertes et réponses.</p></div></body></html>`;
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: "Stamup <admin@partners.sbmarketing.fr>", to: [to], subject, html }), signal: AbortSignal.timeout(10000) });
  if (!r.ok) console.error("google email", r.status);
  return r.ok;
}

export function serve(action: (d: Deps) => Promise<unknown>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers });
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    try {
      const url = Deno.env.get("SUPABASE_URL")!, auth = req.headers.get("Authorization") || "";
      const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
      const server = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
      const token = auth.replace(/^Bearer\s+/i, ""), user = token ? (await caller.auth.getUser(token)).data.user : null;
      const body = await req.json().catch(() => ({}));
      return json(await action({
        env: (name) => Deno.env.get(name), fetch: (u, init) => fetch(u, init), userId: user?.id ?? null, cronSecret: req.headers.get("x-cron-secret"),
        body: body && typeof body === "object" ? body : {},
        email,
        mayRead: async () => (await caller.rpc("_google_may_read")).data === true,
        isAdmin: async () => (await caller.rpc("is_platform_admin")).data === true,
        rpc: async (name, args) => { const { data, error } = await server.rpc(name, args); if (error) throw new Error(error.message); return data; },
      }));
    } catch (error) {
      const { code, status } = refusal(error);
      if (status >= 500) console.error("google", code, status === 500 && error instanceof Error ? error.message : "");
      return json({ error: code }, status);
    }
  });
}
