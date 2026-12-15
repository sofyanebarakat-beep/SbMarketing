// Connects the google-* functions to Supabase. The rules are in google-oauth.ts.
import { createClient } from "npm:@supabase/supabase-js@2";
import { type Deps, refusal } from "./google-oauth.ts";

const headers = {
  "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS", "Cache-Control": "no-store",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });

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
