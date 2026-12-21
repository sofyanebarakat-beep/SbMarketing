// Connects the guard of admin-email.ts to Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";
import type { Guard } from "./admin-email.ts";

export function guard(req: Request, functionName: string): Guard {
  const url = Deno.env.get("SUPABASE_URL")!, auth = req.headers.get("Authorization") || "";
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { ...options, global: { headers: { Authorization: auth } } });
  return {
    token: auth.replace(/^Bearer\s+/i, "").trim(),
    userId: async (token) => (await caller.auth.getUser(token)).data.user?.id ?? null,
    isAdmin: async () => (await caller.rpc("is_platform_admin")).data === true,
    quota: async (userId) => {
      const { data, error } = await createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options).rpc("admin_email_quota", { p_admin: userId, p_function: functionName });
      if (error) throw new Error(error.message);
      return data;
    },
  };
}
