// Les Artisans Bouchers — marketing e-mail tracking (public, verify_jwt: false).
//   GET ?s=<send id>&e=o              → records an open, returns a 1x1 GIF
//   GET ?s=<send id>&e=c&u=<url>      → records a click, redirects to <url>
// Only our own domains are allowed as redirect targets. Sign-up links get ?mk=<send id>
// so an account created from the e-mail is attributed to it.
const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
const ALLOWED = new Set(["butcher.sbmarketing.fr", "www.sbmarketing.fr", "sbmarketing.fr"]);
const FALLBACK = "https://butcher.sbmarketing.fr/";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function track(send: string, event: "open" | "click", url?: string) {
  const base = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  await fetch(`${base}/rest/v1/rpc/track_butcher_marketing`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_send: send, p_event: event, p_url: url ?? null }),
  }).catch(() => {});
}

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const send = u.searchParams.get("s") || "";
  const event = u.searchParams.get("e");
  const valid = UUID.test(send);
  if (event === "c") {
    let target: URL;
    try { target = new URL(u.searchParams.get("u") || FALLBACK); } catch { target = new URL(FALLBACK); }
    if (target.protocol !== "https:" || !ALLOWED.has(target.hostname)) target = new URL(FALLBACK);
    if (valid) {
      if (target.hostname === "butcher.sbmarketing.fr") target.searchParams.set("mk", send);
      await track(send, "click", target.toString());
    }
    return new Response(null, { status: 302, headers: { Location: target.toString(), "Cache-Control": "no-store" } });
  }
  if (valid) await track(send, "open");
  return new Response(GIF, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } });
});
