// Sends a 6-digit code so a customer can restore their loyalty card on a new phone.
// Public (no sign-in). It always answers { ok: true }, so nobody can test whether an e-mail has a card.
// The code itself is created and checked in the database (loyalty_issue_recovery_code / public_loyalty_recover).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const SENDER = "admin@partners.sbmarketing.fr";
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

const COPY = {
  fr: {
    subject: (code: string, shop: string) => `${code} est votre code pour retrouver votre carte ${shop}`,
    title: "Votre code de récupération",
    hello: (name: string) => `Bonjour ${name},`,
    intro: (shop: string) => `Voici le code pour retrouver votre carte de fidélité ${shop} sur ce téléphone :`,
    expiry: "Ce code est valable 15 minutes et ne peut servir qu’une fois.",
    ignore: "Vous n’avez rien demandé ? Ignorez simplement cet e-mail : votre carte reste protégée.",
    footer: "Carte de fidélité digitale propulsée par SB Marketing.",
  },
  en: {
    subject: (code: string, shop: string) => `${code} is your code to restore your ${shop} card`,
    title: "Your recovery code",
    hello: (name: string) => `Hello ${name},`,
    intro: (shop: string) => `Here is the code to restore your ${shop} loyalty card on this phone:`,
    expiry: "This code is valid for 15 minutes and can only be used once.",
    ignore: "Didn’t ask for this? Just ignore this e-mail: your card stays protected.",
    footer: "Digital loyalty card powered by SB Marketing.",
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const token = String(body.public_token || ""), email = String(body.email || "").trim().toLowerCase();
    const t = body.lang === "en" ? COPY.en : COPY.fr;
    if (!/^[a-f0-9]{32,}$/i.test(token) || !EMAIL.test(email) || email.length > 254) return json({ error: "invalid_request" }, 400);

    const resend = Deno.env.get("RESEND_API_KEY");
    if (!resend) throw new Error("RESEND_API_KEY not configured");
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("loyalty_issue_recovery_code", { p_public_token: token, p_email: email });
    if (error) throw error;
    // No card, or too many codes this hour: same answer as a success.
    if (!data || !data.code) return json({ ok: true });

    const shop = String(data.business_name || "SB Marketing").replace(/[\r\n<>"]+/g, " ").slice(0, 60);
    const color = /^#[0-9a-f]{6}$/i.test(data.primary_color || "") ? data.primary_color : "#041021";
    const code = String(data.code);
    const html = `<!doctype html><html><body style="margin:0;padding:32px 14px;background:#f3f5f9;font-family:Arial,Helvetica,sans-serif;color:#041021">
<div style="max-width:520px;margin:auto;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 10px 30px rgba(4,16,33,.08)">
<div style="height:8px;background:${color}"></div>
<div style="padding:34px 32px">
<p style="margin:0 0 6px;font-size:12px;font-weight:bold;letter-spacing:.12em;color:#8a90a2;text-transform:uppercase">${esc(shop)}</p>
<h1 style="margin:0 0 22px;font-size:24px">${esc(t.title)}</h1>
<p style="margin:0 0 8px;font-size:16px;line-height:1.55;color:#444b5c">${esc(t.hello(data.first_name || ""))}</p>
<p style="margin:0 0 22px;font-size:16px;line-height:1.55;color:#444b5c">${esc(t.intro(shop))}</p>
<div style="margin:0 0 22px;padding:18px;border-radius:14px;background:#f3f5f9;text-align:center;font-size:36px;font-weight:bold;letter-spacing:.35em;font-family:'Courier New',monospace">${esc(code)}</div>
<p style="margin:0 0 10px;font-size:14px;color:#444b5c">${esc(t.expiry)}</p>
<p style="margin:0;font-size:13px;color:#8a90a2">${esc(t.ignore)}</p>
</div>
<p style="margin:0;padding:16px 32px;border-top:1px solid #eef0f5;font-size:12px;color:#8a90a2">${esc(t.footer)}</p>
</div></body></html>`;

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `${shop} <${SENDER}>`, to: [data.email], subject: t.subject(code, shop), html }),
    });
    if (!r.ok) throw new Error(`resend_failed_${r.status}`);
    return json({ ok: true });
  } catch (error) {
    console.error(error);
    return json({ error: "send_failed" }, 500);
  }
});
