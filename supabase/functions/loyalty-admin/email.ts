// The Stamup e-mail that carries a one-time login link to the dashboard (no password asked).
const IMG="https://stamup.app/images/stamup-brand/email/",TO="contact@sbmarketing.fr";
const FONT="font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;";
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const row=(pad:string,html:string)=>`<tr><td style="padding:${pad};${FONT}">${html}</td></tr>`;
const p=(html:string,x="")=>`<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#4A473F;${x}">${html}</p>`;
const STEPS=[
  ["Personnalisez votre carte","Ajoutez votre logo, vos couleurs et la récompense de votre choix."],
  ["Demandez la mise en ligne","Notre équipe vérifie votre carte, la finalise et la publie."],
  ["Affichez votre QR code","Placez-le là où vos clients paient ou récupèrent leur commande."],
];
const SOURCES=["Google","Instagram","Facebook","TikTok","Recommandation","Autre"];

// welcome: first steps and "how did you find us?". Shops whose card is already online get the short version.
export function accessEmail(o:{business:string;contact?:string;url:string;welcome:boolean}){
  const business=o.business.trim(),who=(o.contact||"").trim()||business,shop=esc(business);
  const subject=(o.welcome?`Bienvenue sur Stamup, ${who} 🦋`:`Votre accès Stamup, ${who}`).replace(/[\r\n]+/g," ");
  const preheader=o.welcome?"Votre carte de fidélité digitale en 3 étapes":"Ouvrez votre tableau de bord sans mot de passe";
  const steps=STEPS.map((s,i)=>`<tr><td width="52" valign="top" style="padding:0 0 18px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="36" height="36" align="center" valign="middle" bgcolor="#F1CA4B" style="width:36px;height:36px;background:#F1CA4B;border-radius:18px;font-size:16px;font-weight:800;color:#171717;${FONT}">${i+1}</td></tr></table></td><td valign="top" style="padding:0 0 18px;font-size:15px;line-height:1.55;color:#4A473F;${FONT}"><strong style="color:#171717;">${s[0]}</strong><br>${s[1]}</td></tr>`).join("");
  const chips=SOURCES.map(s=>`<a href="mailto:${TO}?subject=${esc(encodeURIComponent(`Je vous ai connus via : ${s} (${business})`))}" style="display:inline-block;margin:0 4px 10px 0;padding:10px 16px;border-radius:48px;background:#ffffff;border:1px solid #E3CF8A;color:#171717;font-size:14px;font-weight:700;text-decoration:none;">${s}</a>`).join(" ");
  const intro=o.welcome
    ?p(`Merci d’avoir inscrit <strong>${shop}</strong> sur Stamup. Vos clients vont pouvoir garder leur carte de fidélité sur leur téléphone, sans application à installer.`)+p("Pour bien démarrer :","font-weight:700;color:#171717;")
    :p(`Retrouvez la carte de fidélité de <strong>${shop}</strong>, vos clients, leurs visites et leurs récompenses dans votre tableau de bord.`);
  const html=`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title><!--[if !mso]><!--><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet"><!--<![endif]--></head><body style="margin:0;padding:0;background:#F8F7F2;"><div style="display:none;max-height:0;overflow:hidden;">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8F7F2" style="background:#F8F7F2;"><tr><td align="center" style="padding:28px 12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:600px;background:#ffffff;border:1px solid #EAE7DE;border-radius:24px;overflow:hidden;text-align:left;${FONT}">
<tr><td align="center" bgcolor="#171717" style="background:#171717;padding:30px 32px 28px;border-bottom:4px solid #F1CA4B;"><a href="https://stamup.app"><!--[if mso]><img src="${IMG}stamup-logo-dark.png" width="188" height="44" alt="Stamup" border="0"><![endif]--><!--[if !mso]><!--><img src="${IMG}stamup-logo-animated-dark.gif" width="188" height="44" alt="Stamup" style="display:block;margin:0 auto;border:0;color:#ffffff;font-size:22px;font-weight:bold;"><!--<![endif]--></a></td></tr>
${row("36px 32px 14px",`<h1 style="margin:0;font-size:28px;line-height:1.25;font-weight:800;color:#171717;text-align:center;">${o.welcome?"Bienvenue":"Bonjour"} ${esc(who)}&nbsp;!</h1>`)}
${row("0 32px 6px",intro)}
${o.welcome?row("0 32px 10px",`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${steps}</table>`):""}
<tr><td align="center" style="padding:6px 32px 12px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#F1CA4B" style="background:#F1CA4B;border-radius:48px;"><a href="${esc(o.url)}" style="display:inline-block;padding:15px 28px;color:#171717;font-size:15px;font-weight:700;line-height:1.2;text-decoration:none;${FONT}">Ouvrir mon tableau de bord</a></td></tr></table></td></tr>
${row("0 32px 28px",`<p style="margin:0;font-size:13px;line-height:1.6;color:#6B675C;text-align:center;">Ce bouton vous connecte directement, sans mot de passe. Il est personnel et valable peu de temps : ne transférez pas cet e-mail.<br><a href="https://stamup.app/loyalty/?lang=fr" style="color:#171717;">Lien expiré ? Recevez-en un nouveau</a></p>`)}
${o.welcome?`<tr><td style="padding:0 32px 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#FFF8DF" style="background:#FFF8DF;border-radius:16px;padding:22px 20px 14px;${FONT}"><p style="margin:0 0 6px;font-size:17px;line-height:1.4;font-weight:800;color:#171717;">Comment nous avez-vous connus ?</p>${p("Choisissez une réponse et envoyez le message, ou répondez simplement à cet e-mail.")}${chips}</td></tr></table></td></tr>`:""}
${row("0 32px 30px",p(`Une question ? Répondez à cet e-mail, nous vous aidons${o.welcome?" à créer votre première carte":""}.`)+p(`À bientôt,<br><strong style="color:#171717;">L’équipe Stamup</strong>`,"margin:0;"))}
<tr><td align="center" bgcolor="#171717" style="background:#171717;padding:30px 24px;${FONT}"><img src="${IMG}stamup-butterfly-yellow.png" width="40" height="40" alt="" style="display:block;margin:0 auto 10px;border:0;"><p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#BDB8AA;">Chaque tampon fait grandir votre commerce.</p><p style="margin:0;font-size:13px;line-height:1.8;"><a href="https://stamup.app" style="color:#ffffff;text-decoration:none;font-weight:600;">stamup.app</a> <span style="color:#8E897D;">&nbsp;·&nbsp;</span> <a href="https://stamup.app/aide/" style="color:#ffffff;text-decoration:none;font-weight:600;">Centre d’aide</a> <span style="color:#8E897D;">&nbsp;·&nbsp;</span> <a href="mailto:${TO}" style="color:#ffffff;text-decoration:none;font-weight:600;">Contact</a></p></td></tr>
<tr><td align="center" bgcolor="#F8F7F2" style="background:#F8F7F2;padding:18px 24px;font-size:12px;line-height:1.6;color:#6B675C;${FONT}">Vous recevez cet e-mail car vous avez un espace commerçant sur Stamup.</td></tr>
</table></td></tr></table></body></html>`;
  return {subject,html};
}
