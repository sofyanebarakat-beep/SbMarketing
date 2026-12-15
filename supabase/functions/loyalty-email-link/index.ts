// Links of a loyalty e-mail. GET ?e=<id>: counts the click, then opens the shop's Google review page. POST ?e=<id>: stops the
// e-mails (button of stamup.app/loyalty/stop/ and one-click unsubscribe of the mail app). A GET never unsubscribes: mail
// programs open links by themselves to check them.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Cache-Control": "no-store" };
const GOOGLE = /^https:\/\/(([a-z0-9-]+\.)*google\.[a-z.]{2,6}|g\.page|maps\.app\.goo\.gl)\//;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const params = new URL(req.url).searchParams, id = params.get("e") ?? "", known = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  if (req.method === "POST") {
    const { data, error } = known ? await db.rpc("loyalty_email_stop", { p_event: id }) : { data: false, error: null };
    return new Response(JSON.stringify({ ok: !error && data === true }), { status: error ? 500 : data ? 200 : 404, headers: { ...cors, "Content-Type": "application/json" } });
  }
  if (req.method !== "GET") return new Response(null, { status: 405, headers: cors });
  if (params.get("a") === "stop") return new Response(null, { status: 302, headers: { ...cors, Location: `https://stamup.app/loyalty/stop/?e=${known ? id : ""}` } });
  const { data } = known ? await db.rpc("loyalty_email_click", { p_event: id }) : { data: null };
  return new Response(null, { status: 302, headers: { ...cors, Location: typeof data === "string" && GOOGLE.test(data) ? data : "https://stamup.app/" } });
});
