const headers = { "Content-Type": "text/html; charset=utf-8" };

Deno.serve(async (req) => {
  const id = new URL(req.url).searchParams.get("c");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return new Response("Lien invalide", { status: 400, headers });
  const base = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  await fetch(`${base}/rest/v1/butcher_marketing_contacts?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ unsubscribed_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
  });
  return new Response('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Désinscription</title><body style="font:16px/1.6 Arial;text-align:center;padding:64px 20px;color:#151515"><h1>Vous êtes désinscrit(e)</h1><p>Vous ne recevrez plus les campagnes Les Artisans Bouchers.</p></body></html>', { headers });
});
