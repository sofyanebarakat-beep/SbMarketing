// Tells the platform admin that a shop has asked for its loyalty card.
// Called by the signed-in shop after saving its request; at most one e-mail every 10 minutes per shop.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const FROM = "SB Marketing <admin@partners.sbmarketing.fr>";
const ADMIN = "sofyanebarakat@gmail.com";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return json({ error: "Accès refusé" }, 403);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    const limit = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: claimed, error } = await admin.from("loyalty_card_design_requests").update({ notified_at: new Date().toISOString() })
      .eq("establishment_id", user.id).eq("status", "submitted").or(`notified_at.is.null,notified_at.lt.${limit}`).select("id,notes,asset_name");
    if (error) throw error;
    if (!claimed?.length) return json({ ok: true, sent: false });

    const { data: shop } = await admin.from("butcher_profiles").select("business_name,contact_name,phone,city").eq("id", user.id).maybeSingle();
    const rows = [["Contact", shop?.contact_name], ["E-mail", user.email], ["Téléphone", shop?.phone], ["Ville", shop?.city], ["Fichier envoyé", claimed[0].asset_name], ["Message", claimed[0].notes]]
      .filter(([, v]) => v).map(([k, v]) => `<p style="margin:6px 0"><strong>${k} :</strong> ${esc(v)}</p>`).join("");
    const link = `https://www.sbmarketing.fr/loyalty/admin/#edit/${user.id}`;
    const html = `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#f3f5f9;font-family:Arial,sans-serif;color:#041021"><div style="max-width:560px;margin:auto;padding:32px;border-radius:18px;background:#fff"><h1 style="margin-top:0;font-size:24px">${esc(shop?.business_name || "Un commerce")} demande sa carte de fidélité</h1>${rows}<p style="margin:28px 0 0"><a href="${link}" style="display:inline-block;padding:14px 20px;border-radius:10px;background:#041021;color:#fff;text-decoration:none;font-weight:bold">Préparer la carte</a></p></div></body></html>`;
    const subject = `Carte de fidélité à préparer : ${String(shop?.business_name || "commerce").replace(/[\r\n]+/g, " ")}`;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [ADMIN], reply_to: user.email ? [user.email] : undefined, subject, html }),
    });
    if (!r.ok) {
      await admin.from("loyalty_card_design_requests").update({ notified_at: null }).eq("id", claimed[0].id);
      throw new Error(`Envoi impossible (${r.status})`);
    }
    return json({ ok: true, sent: true });
  } catch (error) {
    console.error(error);
    return json({ error: "Notification impossible" }, 500);
  }
});
