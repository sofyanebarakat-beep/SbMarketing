// Builds the loyalty-card sector pages (FR + EN), links them from both landing pages and updates the sitemap.
// Run from the repo root: node scripts/build-loyalty-sectors.mjs   (safe to run again)
import fs from "node:fs";
import path from "node:path";
import { sectors } from "./loyalty-sectors-data.mjs";

const site = "https://www.sbmarketing.fr";
const base = { fr: "/carte-fidelite-digitale/", en: "/en/digital-loyalty-card/" };
const signup = { fr: "/carte-fidelite-digitale/inscription/", en: "/en/digital-loyalty-card/signup/" };
const assets = "/carte-fidelite-digitale/images/sectors/";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
const esc = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const url = (sector, lang) => `${base[lang]}${sector[lang].slug}/`;

const ui = {
  fr: {
    home: "Accueil", homeUrl: "/", hub: "Carte de fidélité digitale", cta: "Demander ma carte gratuite", ctaNote: "Création gratuite · Sans engagement · Sans application",
    visits: "visites", cardLabel: "Exemple de carte", cardLeft: "Encore 2 visites avant votre récompense", rewardsTitle: "Trois idées de récompenses", rewardsLead: "Vous choisissez 5, 8, 10, 12 ou 15 visites, puis une remise, un produit offert ou un avantage sur mesure.",
    mathTitle: "Combien coûte la récompense ?", mathIntro: t => `Prenons un exemple avec ${t}.`, spent: "Achats du client", cost: "Coût de la récompense", share: "Part des achats", mathNote: "Ces chiffres sont un exemple, pas une moyenne du secteur. Remplacez-les par les vôtres avant de choisir.",
    stepsTitle: "Comment mettre la carte en place", steps: [["Envoyez votre demande", "Le formulaire demande cinq informations et prend moins de deux minutes."], ["Nous préparons votre carte", "Notre équipe configure la récompense et votre QR code, puis vous contacte pour ouvrir votre accès."], ["Vos clients scannent", "Ils indiquent leur prénom et leur e-mail. Leur carte s’ouvre dans le navigateur."], ["Vous suivez l’activité", "Inscriptions, visites et récompenses sont réunies dans votre tableau de bord."]],
    faqTitle: "Questions fréquentes", relatedTitle: "La carte de fidélité pour d’autres commerces", back: "Tout savoir sur la carte de fidélité digitale", endTitle: "Prêt à lancer votre carte de fidélité ?", crumbs: "Fil d’Ariane",
    hubTitle: "Une carte de fidélité adaptée à votre métier", hubLead: "Le bon nombre de visites n’est pas le même pour une boulangerie et un salon de coiffure. Consultez les conseils, les idées de récompenses et un exemple de coût pour votre activité.",
    serviceType: "Création et configuration de carte de fidélité digitale", locale: "fr_FR", numberLocale: "fr-FR"
  },
  en: {
    home: "Home", homeUrl: "/en/", hub: "Digital loyalty card", cta: "Request my free card", ctaNote: "Free to create · No commitment · No app",
    visits: "visits", cardLabel: "Example card", cardLeft: "2 more visits until your reward", rewardsTitle: "Three reward ideas", rewardsLead: "Choose 5, 8, 10, 12 or 15 visits, then a discount, a free product or a custom reward.",
    mathTitle: "What does the reward cost?", mathIntro: t => `Here’s an example with ${t}.`, spent: "Customer spend", cost: "Cost of the reward", share: "Share of spend", mathNote: "These figures are an example, not an industry average. Use your own before you decide.",
    stepsTitle: "How to set up your card", steps: [["Send your request", "The form asks for five details and takes less than two minutes."], ["We prepare your card", "Our team sets up the reward and your QR code, then contacts you to open your access."], ["Your customers scan", "They enter a first name and email address. Their card opens in the browser."], ["You follow the activity", "Sign-ups, visits and rewards are all in your dashboard."]],
    faqTitle: "Frequently asked questions", relatedTitle: "Loyalty cards for other businesses", back: "All about the digital loyalty card", endTitle: "Ready to launch your loyalty card?", crumbs: "Breadcrumb",
    hubTitle: "A loyalty card that suits your trade", hubLead: "A bakery and a hair salon don’t need the same number of visits. Find advice, reward ideas and a cost example for your business.",
    serviceType: "Digital loyalty card creation and setup", locale: "en_GB", numberLocale: "en-GB"
  }
};

function between(source, start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error(`Could not find ${start} … ${end}`);
  return source.slice(from, to);
}

function chrome(lang) {
  const html = fs.readFileSync(`${signup[lang].slice(1)}index.html`, "utf8");
  const nav = between(html, '<div data-collapse="medium"', "<main").replaceAll(' aria-current="page"', "");
  const footer = between(html, '<footer class="footer7_component">', '<div class="uroboro-qa_component">').replaceAll(' aria-current="page"', "") + "</footer>";
  return { nav, footer };
}

const money = (n, lang) => new Intl.NumberFormat(ui[lang].numberLocale, { style: "currency", currency: "EUR", minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);

function page(sector, lang, { nav, footer }) {
  const t = ui[lang], c = sector[lang], href = url(sector, lang), full = site + href;
  const cta = place => `${signup[lang]}?source=${c.source}${place ? `-${place}` : ""}`;
  const og = `${site}${assets}og-${sector.id}-${lang}.jpg`, photo = `${assets}${sector.photo}`;
  const [spend, visits, cost] = c.math, total = spend * visits;
  const share = new Intl.NumberFormat(t.numberLocale, { style: "percent", maximumFractionDigits: 1 }).format(cost / total);
  const [stampCount, stampReward] = c.rewards[0];
  const graph = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebPage", "@id": `${full}#webpage`, url: full, name: c.h1, description: c.description, inLanguage: lang, dateModified: today, isPartOf: { "@type": "WebSite", name: "SB Marketing", url: `${site}/` }, primaryImageOfPage: { "@type": "ImageObject", url: `${site}${photo}.webp`, width: 1200, height: 900 }, breadcrumb: { "@id": `${full}#breadcrumb` }, about: { "@id": `${full}#service` } },
    { "@type": "Service", "@id": `${full}#service`, name: c.anchor, description: c.description, serviceType: t.serviceType, url: full, image: og, provider: { "@type": "Organization", name: "SB Marketing", url: `${site}/`, email: "contact@sbmarketing.fr", telephone: "+33745115391" }, areaServed: { "@type": "Country", name: "France" }, audience: { "@type": "BusinessAudience", audienceType: c.name }, offers: { "@type": "Offer", price: "0", priceCurrency: "EUR", url: `${site}${signup[lang]}`, availability: "https://schema.org/InStock" } },
    { "@type": "BreadcrumbList", "@id": `${full}#breadcrumb`, itemListElement: [[t.home, site + t.homeUrl], [t.hub, site + base[lang]], [c.name, full]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) },
    { "@type": "FAQPage", "@id": `${full}#faq`, inLanguage: lang, mainEntity: c.faq.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) }
  ] };
  const others = sectors.filter(s => s !== sector);
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(c.title)}</title>
<meta name="description" content="${esc(c.description)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta name="theme-color" content="#041021">
<link rel="canonical" href="${full}"><link rel="alternate" hreflang="fr" href="${site}${url(sector, "fr")}"><link rel="alternate" hreflang="en" href="${site}${url(sector, "en")}"><link rel="alternate" hreflang="x-default" href="${site}${url(sector, "fr")}">
<meta property="og:type" content="website"><meta property="og:site_name" content="SB Marketing"><meta property="og:locale" content="${t.locale}"><meta property="og:title" content="${esc(c.title)}"><meta property="og:description" content="${esc(c.description)}"><meta property="og:url" content="${full}"><meta property="og:image" content="${og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(c.h1)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(c.title)}"><meta name="twitter:description" content="${esc(c.description)}"><meta name="twitter:image" content="${og}">
<link rel="icon" href="/images/sb-favicon.png"><link rel="preload" as="image" href="${photo}.webp" imagesrcset="${photo}-640.webp 640w, ${photo}.webp 1200w" imagesizes="(max-width: 900px) 100vw, 45vw" fetchpriority="high">
<link rel="stylesheet" href="/css/tourdubloc-3e0b2f.shared.9a219fb46.css"><link rel="stylesheet" href="/css/site-header.css"><link rel="stylesheet" href="/css/home-responsive.css"><link rel="stylesheet" href="/carte-fidelite-digitale/css/sector.css?v=1">
<script type="application/ld+json">${JSON.stringify(graph).replace(/</g, "\\u003c")}</script>
</head><body><div class="page-wrapper">${nav}<main class="ls">
<section class="ls-hero"><div class="ls-wrap ls-hero__grid"><div>
<nav class="ls-crumbs" aria-label="${t.crumbs}"><ol><li><a href="${t.homeUrl}">${t.home}</a></li><li><a href="${base[lang]}">${t.hub}</a></li><li aria-current="page">${c.name}</li></ol></nav>
<h1>${c.h1}</h1><p class="ls-intro">${c.intro}</p><a class="ls-button" href="${cta("")}">${t.cta}</a><p class="ls-note">${t.ctaNote}</p></div>
<div class="ls-visual"><img src="${photo}.webp" srcset="${photo}-640.webp 640w, ${photo}.webp 1200w" sizes="(max-width: 900px) 100vw, 45vw" width="1200" height="900" alt="${esc(c.alt)}" fetchpriority="high"><div class="ls-card"><small>${t.cardLabel}</small><strong>${stampReward}</strong><div class="ls-stamps" aria-hidden="true">${Array.from({ length: stampCount }, (_, i) => `<i${i < stampCount - 2 ? ' class="on"' : ""}></i>`).join("")}</div><span>${t.cardLeft}</span></div></div></div></section>
<section class="ls-section"><div class="ls-wrap ls-split"><h2>${c.whyTitle}</h2><div class="ls-prose">${c.why.map(p => `<p>${p}</p>`).join("")}</div></div></section>
<section class="ls-section ls-section--tint"><div class="ls-wrap"><h2>${t.rewardsTitle}</h2><p class="ls-lead">${t.rewardsLead}</p><ul class="ls-rewards">${c.rewards.map(([n, name, why]) => `<li><span>${n} ${t.visits}</span><h3>${name}</h3><p>${why}</p></li>`).join("")}</ul></div></section>
<section class="ls-section"><div class="ls-wrap ls-split"><div><h2>${t.mathTitle}</h2><p class="ls-lead">${t.mathIntro(c.mathText)}</p></div><div><dl class="ls-math"><div><dt>${t.spent}</dt><dd>${visits} × ${money(spend, lang)} = ${money(total, lang)}</dd></div><div><dt>${t.cost}</dt><dd>${money(cost, lang)}</dd></div><div><dt>${t.share}</dt><dd><b>${share}</b></dd></div></dl><p class="ls-small">${t.mathNote}</p></div></div></section>
<section class="ls-section ls-section--tint"><div class="ls-wrap ls-split"><h2>${c.placesTitle}</h2><ul class="ls-places">${c.places.map(([h, p]) => `<li><h3>${h}</h3><p>${p}</p></li>`).join("")}</ul></div></section>
<section class="ls-section"><div class="ls-wrap"><h2>${t.stepsTitle}</h2><ol class="ls-steps">${t.steps.map(([h, p]) => `<li><h3>${h}</h3><p>${p}</p></li>`).join("")}</ol></div></section>
<section class="ls-section ls-section--tint" id="faq"><div class="ls-wrap ls-split"><h2>${t.faqTitle}</h2><div class="ls-faq">${c.faq.map(([q, a], i) => `<details${i ? "" : " open"}><summary>${q}</summary><p>${a}</p></details>`).join("")}${c.extra ? `<p class="ls-extra"><a href="${c.extra[0]}">${c.extra[1]}</a></p>` : ""}</div></div></section>
<section class="ls-end"><div class="ls-wrap"><h2>${t.endTitle}</h2><a class="ls-button" href="${cta("bas")}">${t.cta}</a><p class="ls-note">${t.ctaNote}</p></div></section>
<section class="ls-section"><div class="ls-wrap"><h2 class="ls-h2-small">${t.relatedTitle}</h2><ul class="ls-links">${others.map(s => `<li><a href="${url(s, lang)}">${s[lang].anchor}</a></li>`).join("")}<li><a href="${base[lang]}">${t.back}</a></li></ul></div></section>
</main>${footer}</div><script defer src="/js/site-header.js"></script></body></html>
`.replace(/[ \t]+$/gm, "");
}

const hubSection = lang => `<section class="lc-section" id="${lang === "fr" ? "metiers" : "sectors"}"><div class="lc-inner"><h2>${ui[lang].hubTitle}</h2><p class="lc-lead">${ui[lang].hubLead}</p><ul class="lc-sectors">${sectors.map(s => `<li><a href="${url(s, lang)}">${s[lang].anchor}</a></li>`).join("")}</ul></div></section>`;

// Old card pictures → pictures that show the trade.
const cardPhotos = { "67eff3105bed5e5a5919cd0e_Travel.jpg": "restaurant", "67eff2ec2c7052d624703336_image.jpg": "boulangerie", "67eff31f8cb5e3c7792733ab_image%20%281%29.jpg": "boucherie", "67f3a922a600774827f83aaf_image.jpg": "cafe", "67eff330a6c6ef469582044d_image%20%283%29.jpg": "beaute", "67eff33752d909a4fde26116_image%20%284%29.jpg": "coiffure", "67f3c1bfa0363a934c233b40_image%20%281%29.jpg": "proximite" };

function updateLanding(lang) {
  const file = `${base[lang].slice(1)}index.html`;
  let html = fs.readFileSync(file, "utf8");
  for (const s of sectors) html = html.replace(`href="${signup[lang]}?source=${s[lang].source}" class="industry-swiper-card`, `href="${url(s, lang)}" class="industry-swiper-card`);
  for (const [old, id] of Object.entries(cardPhotos)) html = html.replace(new RegExp(`src="[^"]*${old.replace(/[.()]/g, "\\$&")}"`, "g"), `src="${assets}${id}-640.webp"`);
  html = html.replace(/<section class="lc-section" id="(?:metiers|sectors)">[\s\S]*?<\/section>/, "").replace('<section class="lc-section lc-section--grey" id="faq">', `${hubSection(lang)}$&`);
  const og = `${site}${assets}og-landing-${lang}.jpg`, alt = esc(html.match(/<h1\b[^>]*>([^<]+)</)[1]);
  html = html.replace(/<meta property="og:image:[^>]*>/g, "")
    .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${alt}">`)
    .replace(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${og}">`)
    .replace(/sb-trustly-fixes\.css\?v=\d+/, "sb-trustly-fixes.css?v=7");
  fs.writeFileSync(file, html);

  const signupFile = `${signup[lang].slice(1)}index.html`;
  fs.writeFileSync(signupFile, fs.readFileSync(signupFile, "utf8").replace(/(<meta (?:property="og|name="twitter):image" content=")[^"]*"/g, `$1${og}"`));
}

for (const lang of ["fr", "en"]) {
  const parts = chrome(lang);
  for (const sector of sectors) {
    const dir = url(sector, lang).slice(1);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), page(sector, lang, parts));
  }
  updateLanding(lang);
}

let sitemap = fs.readFileSync("sitemap.xml", "utf8");
for (const lang of ["fr", "en"]) for (const sector of sectors) {
  const loc = site + url(sector, lang);
  if (!sitemap.includes(`<loc>${loc}</loc>`)) sitemap = sitemap.replace("</urlset>", `  <url><loc>${loc}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>${lang === "fr" ? "0.8" : "0.7"}</priority></url>\n</urlset>`);
}
fs.writeFileSync("sitemap.xml", sitemap);
