// E-mail marketing of a shop: the e-mail, and the sending of the waiting batches. No import of a package: also read by the tests.
import { SENDER, SITE } from "./loyalty-email.ts";
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]);

export type Batch = {
  campaign: string; batch: number; subject: string; badge: string; body: string; shop: string; city?: string | null; logo?: string | null;
  public_token: string; required: number; reward?: string | null; to: { id: string; email: string; member_token: string; points: number }[];
};
// Same look as the preview of the dashboard (buildMarketingEmailHtml in client.js of the website).
export function campaignEmail(c: Batch, to: Batch["to"][number], links: string) {
  const shop = String(c.shop || "Stamup").replace(/[\r\n<>"]+/g, " ").trim().slice(0, 60), logo = /^https:\/\//.test(c.logo ?? "") ? c.logo! : "";
  const card = `${SITE}/loyalty/card/?token=${encodeURIComponent(c.public_token)}&view=1&m=${encodeURIComponent(to.member_token)}`, stop = `${SITE}/loyalty/stop/?e=${to.id}`;
  const text = c.body.trim().split(/\n\s*\n/).filter(Boolean).map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#4A473F">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const mark = logo ? `<img src="${esc(logo)}" width="56" height="56" alt="${esc(shop)}" style="display:block;margin:0 auto 10px;width:56px;height:56px;object-fit:contain;border-radius:12px;background:#ffffff;padding:4px">`
    : `<img src="${SITE}/images/stamup-brand/email/stamup-butterfly-yellow.png" width="44" height="44" alt="" style="display:block;margin:0 auto 10px;width:44px;height:44px;border:0">`;
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.subject)}</title></head><body style="margin:0;padding:0;background:#F8F7F2;font-family:'Plus Jakarta Sans',Inter,Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8F7F2;padding:24px 12px"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #EAE7DE">` +
    `<tr><td align="center" bgcolor="#171717" style="background:#171717;padding:26px 28px 22px">${mark}<p style="margin:0;font-size:20px;line-height:1.2;font-weight:800;color:#FFFFFF">${esc(shop)}</p>${c.city ? `<p style="margin:4px 0 0;font-size:12px;color:#BDB8AA">${esc(c.city)}</p>` : ""}</td></tr><tr><td bgcolor="#F1CA4B" style="background:#F1CA4B;height:4px;line-height:4px;font-size:0">&nbsp;</td></tr>` +
    `<tr><td style="padding:28px 28px 20px"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#FFF5CC;border:1px solid #F1CA4B;color:#634806;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase">${esc(c.badge)}</span><h1 style="margin:14px 0;font-size:23px;line-height:1.25;font-weight:800;color:#171717">${esc(c.subject)}</h1>${text}` +
    `<div style="margin:20px 0;padding:16px 18px;border-radius:14px;background:#FAF9F4;border:1px solid #EAE7DE"><p style="margin:0;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#8A6200">Votre carte de fidélité</p><p style="margin:6px 0 0;font-size:15px;font-weight:700;color:#171717">${esc(c.reward || "Votre récompense fidélité")}</p><p style="margin:4px 0 0;font-size:13px;color:#5C5B55">${Number(to.points) || 0} / ${Number(c.required) || 10} tampons</p></div>` +
    `<p style="margin:22px 0 4px"><a href="${esc(card)}" style="display:inline-block;padding:13px 24px;border-radius:999px;background:#F1CA4B;color:#171717;font-size:14px;font-weight:800;text-decoration:none">Ouvrir ma carte de fidélité →</a></p></td></tr>` +
    `<tr><td align="center" bgcolor="#F8F7F2" style="background:#F8F7F2;padding:22px 28px;border-top:1px solid #EAE7DE"><p style="margin:0 0 10px;font-size:12px;color:#6E6A5E">Envoyé par <strong>${esc(shop)}</strong> · Propulsé par <a href="${SITE}/" style="color:#171717;font-weight:700">Stamup</a></p><p style="margin:0 0 10px"><a href="${SITE}/"><img src="${SITE}/images/stamup-brand/email/stamup-logo-light.png" width="112" height="28" alt="Stamup" style="display:block;margin:0 auto;width:112px;height:auto;border:0"></a></p>` +
    `<p style="margin:0;font-size:11px;color:#6E6A5E">Vous recevez cet e-mail car vous avez accepté les e-mails de ${esc(shop)}. <a href="${stop}" style="color:#5C5B55;text-decoration:underline">Se désabonner</a></p></td></tr></table></td></tr></table></body></html>`;
  const plain = `${c.subject}\n\n${c.body.trim()}\n\nOuvrir ma carte : ${card}\n\nEnvoyé par ${shop}. Se désabonner : ${stop}`;
  return { from: `${shop} <${SENDER}>`, to: [to.email], reply_to: "contact@sbmarketing.fr", subject: c.subject, html, text: plain,
    headers: { "List-Unsubscribe": `<${links}?e=${to.id}&a=stop>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } };
}

export type Deps = { rpc: (name: string, args: Record<string, unknown>) => Promise<unknown>; fetch: typeof fetch; key: string; links: string };
// Up to 100 e-mails per call. The key of the batch makes the e-mail service ignore a repeated call.
export async function sendBatches(d: Deps, campaign: string | null = null, max = 20) {
  let sent = 0, waiting = 0, failed = 0;
  for (let i = 0; i < max; i++) {
    const b = await d.rpc("loyalty_email_batch_claim", { p_campaign: campaign }) as Batch | null;
    if (!b) break;
    if (!b.to.length) continue;
    let result = "sent", error: string | null = null;
    try {
      const r = await d.fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${d.key}`, "Content-Type": "application/json", "Idempotency-Key": `campaign-${b.campaign}-${b.batch}` }, body: JSON.stringify(b.to.map((x) => campaignEmail(b, x, d.links))), signal: AbortSignal.timeout(20000) });
      if (!r.ok) { result = r.status === 429 || r.status >= 500 ? "retry" : "failed"; error = `resend_${r.status}`; }
      await r.body?.cancel();
    } catch { result = "retry"; error = "network"; }
    if (error) console.error("email campaign", b.campaign, b.batch, error);
    await d.rpc("loyalty_email_batch_done", { p_campaign: b.campaign, p_batch: b.batch, p_result: result, p_error: error });
    if (result === "sent") sent += b.to.length; else if (result === "retry") waiting += b.to.length; else failed += b.to.length;
    if (result === "retry") break; // the five-minute job goes on later
  }
  return { sent, waiting, failed };
}
