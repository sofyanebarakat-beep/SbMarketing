// The four e-mails of a loyalty card. No import, no network: also read by the tests.
export const SITE = "https://stamup.app";
export const SENDER = "admin@partners.sbmarketing.fr";
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]);

export type Mail = {
  event: string; type: string; shop: string; color?: string | null; firstName?: string | null;
  points: number; required: number; reward: string; publicToken: string; memberToken: string; message?: string | null; links: string;
};
// "links" is the address of the loyalty-email-link function: it counts the click, then opens Google's review page.
export function loyaltyEmail(x: Mail) {
  const shop = String(x.shop || "Stamup").replace(/[\r\n<>"]+/g, " ").trim().slice(0, 60), name = String(x.firstName ?? "").trim();
  const card = `${SITE}/loyalty/card/?token=${encodeURIComponent(x.publicToken)}&view=1&m=${encodeURIComponent(x.memberToken)}`, stop = `${SITE}/loyalty/stop/?e=${x.event}`;
  const required = Math.max(1, Number(x.required) || 1), points = Math.max(0, Number(x.points) || 0), left = Math.max(0, required - points);
  const review = `${x.links}?e=${x.event}`, color = /^#[0-9a-f]{6}$/i.test(x.color ?? "") ? x.color! : "#F1CA4B";
  const copy: Record<string, [string, string, string, string, string]> = {
    welcome: [`Bienvenue chez ${shop}`, "Votre carte de fidélité est prête", `Votre carte ${shop} est enregistrée. Ouvrez-la à tout moment pour suivre vos visites et vos récompenses.`, "Voir ma carte", card],
    near_reward: [`Plus que 2 visites chez ${shop}`, "Votre récompense approche", `Encore deux passages chez ${shop} et vous débloquez : ${x.reward}.`, "Voir ma carte", card],
    reward_unlocked: [`Votre récompense vous attend chez ${shop}`, "Bravo, votre récompense est débloquée", `${x.reward} vous attend chez ${shop}. Présentez votre carte lors de votre prochain passage.`, "Voir ma récompense", card],
    google_review: [`Merci pour votre fidélité chez ${shop}`, "Merci pour votre fidélité !", x.message || defaultMessage(shop), "Donner mon avis sur Google", review],
  };
  const c = copy[x.type];
  if (!c) return null;
  const text = c[2].replace(/ ?\{pr[ée]nom\}/gi, (m) => name ? (m[0] === " " ? " " : "") + name : "");
  const stamps = x.type === "google_review" || x.type === "near_reward"
    ? `<div style="margin:0 0 22px;padding:18px;border-radius:14px;background:#F8F7F2"><p style="margin:0 0 10px;font-size:13px;color:#7A776E">Votre carte de fidélité</p><p style="margin:0 0 10px;font-size:24px;font-weight:bold">${points} / ${required} tampons</p><div style="height:10px;border-radius:5px;background:#E7E4DA"><div style="width:${Math.min(100, Math.round(points / required * 100))}%;height:10px;border-radius:5px;background:${color}"></div></div><p style="margin:10px 0 0;font-size:14px;color:#444440">${left ? `Encore ${left} pour recevoir : <b>${esc(x.reward)}</b>` : `Votre récompense vous attend : <b>${esc(x.reward)}</b>`}</p></div>` : "";
  const html = `<!doctype html><html lang="fr"><head><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:32px 14px;background:#F8F7F2;font-family:Inter,Arial,sans-serif;color:#171717"><div style="max-width:540px;margin:auto;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #E7E4DA"><div style="height:8px;background:${color}"></div><div style="padding:32px"><p style="margin:0 0 6px;font-size:13px;font-weight:bold;color:#7A776E">${esc(shop)}</p><h1 style="margin:0 0 18px;font-size:24px;line-height:1.25">${esc(c[1])}</h1><p style="margin:0 0 22px;font-size:16px;line-height:1.6;color:#444440">Bonjour${name ? ` ${esc(name)}` : ""},<br><br>${esc(text).replace(/\n/g, "<br>")}</p>${stamps}<p style="margin:0"><a href="${esc(c[4])}" style="display:inline-block;padding:14px 24px;border-radius:999px;background:#171717;color:#fff;text-decoration:none;font-weight:bold;font-size:15px">${esc(c[3])}</a></p>${x.type === "google_review" ? `<p style="margin:18px 0 0;font-size:14px"><a href="${esc(card)}" style="color:#444440">Voir ma carte de fidélité</a></p>` : ""}</div><p style="margin:0;padding:16px 32px;border-top:1px solid #ECEAE2;font-size:12px;line-height:1.6;color:#7A776E">Vous recevez cet e-mail car vous avez accepté les e-mails de ${esc(shop)} en créant votre carte, gérée par Stamup. <a href="${stop}" style="color:#7A776E">Ne plus recevoir ces e-mails</a></p></div></body></html>`;
  return { from: `${shop} <${SENDER}>`, subject: c[0], html, headers: { "List-Unsubscribe": `<${review}&a=stop>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } };
}
export const defaultMessage = (shop: string) => `Merci pour votre visite chez ${shop}. Votre avis compte beaucoup pour nous et aide les prochains clients. Il ne prend qu’une minute.`;

// Magic Avis on the phone: opens the review page of the card.
export function reviewPush(x: { shop: string; publicToken: string; event: string; icons: string }) {
  const token = encodeURIComponent(x.publicToken);
  return { title: "Merci pour votre visite !", body: "Votre avis compte pour nous. Une minute sur Google suffit.", shop: x.shop, tag: `review-${x.event}`,
    url: `${SITE}/loyalty/card/?token=${token}&view=1&open=review`, icon: `${x.icons}?icon=1&token=${token}&s=192`, badge: `${SITE}/images/loyalty-badge.png` };
}
// To the shop: customers wrote from their card. The messages themselves stay in Stamup.
export function messageAlert(shop: string, total: number) {
  const title = total > 1 ? `${total} nouveaux messages de vos clients` : "Nouveau message d’un client";
  return { from: `Stamup <${SENDER}>`, subject: `${title} | Stamup`, html: `<!doctype html><html lang="fr"><body style="margin:0;padding:32px 14px;background:#F8F7F2;font-family:Inter,Arial,sans-serif;color:#171717"><div style="max-width:540px;margin:auto;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #E7E4DA"><div style="height:8px;background:#F1CA4B"></div><div style="padding:32px"><h1 style="margin:0 0 16px;font-size:22px">${title}</h1><p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#444440">Bonjour ${esc(shop)}, ${total > 1 ? "des clients vous ont écrit" : "un client vous a écrit"} depuis sa carte de fidélité. Répondez vite : c’est souvent une question simple.</p><a href="${SITE}/loyalty/dashboard/#magic" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#171717;color:#fff;text-decoration:none;font-weight:700;font-size:14px">Lire dans Stamup</a></div></div></body></html>`.replace("vous ont écrit depuis sa", "vous ont écrit depuis leur") };
}
