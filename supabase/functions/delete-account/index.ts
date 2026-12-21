// Connects the account deletion to Supabase. The rules are in _shared/delete-account.ts.
import { createClient } from "npm:@supabase/supabase-js@2";
import { deleteAccount, Refused } from "../_shared/delete-account.ts";
import { disconnect } from "../_shared/google-oauth.ts";

const headers = {
  "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS", "Cache-Control": "no-store",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });

async function confirmation(to: string) {
  const key = Deno.env.get("RESEND_API_KEY"); if (!key) throw new Error("no_key");
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:32px 14px;background:#F8F7F2;font-family:Inter,Arial,sans-serif;color:#171717"><div style="max-width:540px;margin:auto;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #E7E4DA"><div style="height:8px;background:#F1CA4B"></div><div style="padding:32px"><h1 style="margin:0 0 16px;font-size:22px;line-height:1.25">Votre compte Stamup est supprimé</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#444440">Votre compte, votre commerce, vos cartes de fidélité et les données de vos clients ont été supprimés définitivement, comme vous l’avez demandé dans Paramètres.</p><p style="margin:0;font-size:15px;line-height:1.6;color:#444440">Vous n’êtes pas à l’origine de cette demande ? Écrivez-nous vite à <a href="mailto:contact@sbmarketing.fr" style="color:#171717">contact@sbmarketing.fr</a>.</p></div></div></body></html>`;
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: "Stamup <admin@partners.sbmarketing.fr>", to: [to], subject: "Votre compte Stamup est supprimé", html }), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`email_${r.status}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, auth = req.headers.get("Authorization") || "";
    const client = (key: string, options = {}) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, ...options });
    const caller = client(anon, { global: { headers: { Authorization: auth } } }), server = client(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token = auth.replace(/^Bearer\s+/i, ""), user = token ? (await caller.auth.getUser(token)).data.user : null;
    const raw = await req.json().catch(() => ({})), body = raw && typeof raw === "object" ? raw : {};
    const isAdmin = async () => { const { data, error } = await caller.rpc("is_platform_admin"); if (error) throw new Error(error.message); return data === true; };
    const has = async (table: string, column: string, id: string) => { const { data, error } = await server.from(table).select(column).eq(column, id).limit(1); if (error) throw new Error(error.message); return data.length > 0; };
    return json(await deleteAccount({
      user: user ? { id: user.id, email: user.email || "", app_metadata: user.app_metadata || {} } : null,
      body, isAdmin,
      checkPassword: async (email, password) => { const { error } = await client(anon).auth.signInWithPassword({ email, password }); return !error ? "ok" : error.status === 429 ? "busy" : "wrong"; },
      ownsShop: (id) => has("butcher_profiles", "id", id),
      ownsOtherBusiness: (id) => has("localy_listings", "owner_id", id),
      // body is empty on purpose: only the shop of this session can be disconnected.
      disconnectGoogle: () => disconnect({
        env: (name) => Deno.env.get(name), fetch: (u, init) => fetch(u, init), userId: user!.id, cronSecret: null, body: {},
        email: async () => false, mayRead: async () => false, isAdmin: async () => false,
        rpc: async (name, args) => { const { data, error } = await server.rpc(name, args); if (error) throw new Error(error.message); return data; },
      }),
      list: async (bucket, folder, offset) => { const { data, error } = await server.storage.from(bucket).list(folder, { limit: 100, offset }); if (error) throw new Error(error.message); return data || []; },
      remove: async (bucket, paths) => { const { error } = await server.storage.from(bucket).remove(paths); if (error) throw new Error(error.message); },
      deleteUser: async (id) => { const { error } = await server.auth.admin.deleteUser(id); if (error) throw new Error(error.message); },
      confirm: confirmation,
      log: (event, detail) => console.log("delete-account", event, detail),
    }));
  } catch (error) {
    if (error instanceof Refused) return json({ error: error.code }, error.status);
    console.error("delete-account", error instanceof Error ? error.message : "");
    return json({ error: "server_error" }, 500);
  }
});
