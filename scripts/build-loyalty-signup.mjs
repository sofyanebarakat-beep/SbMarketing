import fs from "node:fs";
import path from "node:path";
import { pointHeadAtStamup } from "./stamup-seo.mjs";

const root = process.cwd();

const languages = {
  fr: {
    source: "carte-fidelite-digitale/index.html",
    output: "carte-fidelite-digitale/inscription/index.html",
    canonical: "https://www.sbmarketing.fr/carte-fidelite-digitale/inscription/",
    alternate: "https://www.sbmarketing.fr/en/digital-loyalty-card/signup/",
    title: "Créer votre carte de fidélité digitale | SB Marketing",
    description: "Envoyez les informations de votre commerce et SB Marketing configure votre carte de fidélité digitale, votre QR code et vos premières récompenses.",
    eyebrow: "Configuration accompagnée",
    heading: "Votre carte de fidélité digitale commence ici.",
    lead: "Donnez-nous les informations essentielles. Notre équipe s'occupe de préparer votre carte, votre QR code et votre parcours de fidélité.",
    benefits: ["Configuration prise en charge", "Carte adaptée à votre commerce", "Accompagnement par notre équipe"],
    formTitle: "Parlez-nous de votre commerce",
    formNote: "5 informations · moins de 2 minutes",
    business: "Nom du commerce",
    fullName: "Nom et prénom",
    email: "E-mail professionnel",
    phone: "Numéro de téléphone",
    location: "Localisation",
    locationPlaceholder: "Ville ou adresse du commerce",
    detect: "Détecter ma position",
    detecting: "Détection en cours…",
    detected: "Position détectée",
    locationError: "Position indisponible. Saisissez votre ville ou adresse.",
    privacy: "J'accepte que SB Marketing utilise ces informations pour me contacter et préparer ma carte, conformément à la politique de confidentialité.",
    submit: "Envoyer ma demande",
    submitting: "Envoi en cours…",
    reassurance: "Sans engagement · Données confidentielles · Réponse personnalisée",
    successTitle: "Merci, votre demande est bien partie.",
    successText: "Notre équipe va examiner les informations de votre commerce et vous contacter pour préparer votre carte de fidélité digitale.",
    back: "Retour à la carte de fidélité digitale",
    subject: "Nouvelle demande — Carte de fidélité digitale",
    schemaName: "Demande de carte de fidélité digitale",
    ogLocale: "fr_FR"
  },
  en: {
    source: "en/digital-loyalty-card/index.html",
    output: "en/digital-loyalty-card/signup/index.html",
    canonical: "https://www.sbmarketing.fr/en/digital-loyalty-card/signup/",
    alternate: "https://www.sbmarketing.fr/carte-fidelite-digitale/inscription/",
    title: "Create Your Digital Loyalty Card | SB Marketing",
    description: "Share your business details and SB Marketing will configure your digital loyalty card, QR code and first customer rewards.",
    eyebrow: "Guided setup",
    heading: "Your digital loyalty card starts here.",
    lead: "Share the essentials with us. Our team will prepare your card, QR code and customer loyalty journey for you.",
    benefits: ["Setup handled for you", "A card tailored to your business", "Support from our team"],
    formTitle: "Tell us about your business",
    formNote: "5 details · less than 2 minutes",
    business: "Business name",
    fullName: "Full name",
    email: "Work email",
    phone: "Phone number",
    location: "Location",
    locationPlaceholder: "Business city or address",
    detect: "Detect my location",
    detecting: "Detecting…",
    detected: "Location detected",
    locationError: "Location unavailable. Enter your city or address.",
    privacy: "I agree that SB Marketing may use this information to contact me and prepare my card, in accordance with the privacy policy.",
    submit: "Let SB Marketing handle my setup",
    submitting: "Sending…",
    reassurance: "No commitment · Confidential data · Personal response",
    successTitle: "Thank you, your request is on its way.",
    successText: "Our team will review your business details and contact you to prepare your digital loyalty card.",
    back: "Back to the digital loyalty card",
    subject: "New request — Digital loyalty card",
    schemaName: "Digital loyalty card request",
    ogLocale: "en_GB"
  }
};

function shell(source) {
  const html = fs.readFileSync(path.join(root, source), "utf8");
  const wrapper = '<body><div class="page-wrapper">';
  const wrapperStart = html.indexOf(wrapper);
  const mainStart = html.indexOf('<div id="main-wrapper"', wrapperStart);
  const footerStart = html.indexOf('<footer class="footer7_component">', mainStart);
  const footerEnd = html.indexOf("</footer>", footerStart) + "</footer>".length;
  if ([wrapperStart, mainStart, footerStart].some(index => index < 0) || footerEnd < 0) throw new Error(`Could not extract shell from ${source}.`);
  return {
    nav: html.slice(wrapperStart + wrapper.length, mainStart),
    footer: html.slice(footerStart, footerEnd)
  };
}

function page(language, copy) {
  const { nav, footer } = shell(copy.source);
  const base = language === "fr" ? "/carte-fidelite-digitale/" : "/en/digital-loyalty-card/";
  const success = `${copy.canonical}?submitted=1`;
  const benefits = copy.benefits.map(item => `<li><span>✓</span>${item}</li>`).join("");
  const schema = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebPage", "@id": `${copy.canonical}#webpage`, url: copy.canonical, name: copy.title, description: copy.description, inLanguage: language },
      { "@type": "Service", "@id": `${copy.canonical}#service`, name: copy.schemaName, serviceType: "Digital loyalty card setup", provider: { "@type": "Organization", "@id": "https://www.sbmarketing.fr/#organization", name: "SB Marketing", url: "https://www.sbmarketing.fr/" }, areaServed: { "@type": "Country", name: "France" } }
    ]
  });
  return `<!doctype html>
<html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${copy.title}</title><meta name="description" content="${copy.description}"><meta name="robots" content="noindex,follow"><meta name="theme-color" content="#07110d">
<link rel="canonical" href="${copy.canonical}"><link rel="alternate" hreflang="fr" href="https://www.sbmarketing.fr/carte-fidelite-digitale/inscription/"><link rel="alternate" hreflang="en" href="https://www.sbmarketing.fr/en/digital-loyalty-card/signup/"><link rel="alternate" hreflang="x-default" href="https://www.sbmarketing.fr/carte-fidelite-digitale/inscription/">
<meta property="og:type" content="website"><meta property="og:site_name" content="SB Marketing"><meta property="og:locale" content="${copy.ogLocale}"><meta property="og:title" content="${copy.title}"><meta property="og:description" content="${copy.description}"><meta property="og:url" content="${copy.canonical}"><meta property="og:image" content="https://www.sbmarketing.fr/carte-fidelite-digitale/images/67a0c3856bd476e80265f9b0_Frame%201073715928.webp">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${copy.title}"><meta name="twitter:description" content="${copy.description}"><meta name="twitter:image" content="https://www.sbmarketing.fr/carte-fidelite-digitale/images/67a0c3856bd476e80265f9b0_Frame%201073715928.webp">
<link rel="icon" href="/images/sb-favicon.png"><link rel="stylesheet" href="/css/tourdubloc-3e0b2f.shared.9a219fb46.css"><link rel="stylesheet" href="/css/site-header.css"><link rel="stylesheet" href="/css/home-responsive.css"><link rel="stylesheet" href="/carte-fidelite-digitale/signup.css?v=1"><script type="application/ld+json">${schema}</script></head>
<body><div class="page-wrapper">${nav}<main class="loyalty-signup"><div class="signup-orb signup-orb--one"></div><div class="signup-orb signup-orb--two"></div><section class="signup-shell"><div class="signup-copy" data-signup-reveal><a class="signup-back" href="${base}">← ${copy.back}</a><p class="signup-eyebrow">${copy.eyebrow}</p><h1>${copy.heading}</h1><p class="signup-lead">${copy.lead}</p><ul>${benefits}</ul><div class="signup-mini-card"><span>SB</span><div><b>${language === "fr" ? "Votre commerce" : "Your business"}</b><small>${language === "fr" ? "Carte digitale personnalisée" : "Personalised digital card"}</small></div><i>● ● ● ● ○</i></div></div>
<div class="signup-panel" data-signup-reveal><div class="signup-progress"><span data-progress-bar></span></div><div class="signup-panel__head"><div><p>${copy.formNote}</p><h2>${copy.formTitle}</h2></div><span class="signup-step" data-progress-label>0/5</span></div>
<form action="https://formsubmit.co/sofyanebarakat@gmail.com" method="POST" data-loyalty-signup data-detecting="${copy.detecting}" data-detected="${copy.detected}" data-location-error="${copy.locationError}" data-submitting="${copy.submitting}"><input type="hidden" name="_subject" value="${copy.subject}"><input type="hidden" name="_next" value="${success}"><input type="hidden" name="_captcha" value="false"><input type="hidden" name="language" value="${language}"><input type="hidden" name="latitude"><input type="hidden" name="longitude"><input type="hidden" name="location_accuracy">
<div class="signup-fields"><label><span>${copy.business} *</span><input name="business_name" autocomplete="organization" required></label><label><span>${copy.fullName} *</span><input name="full_name" autocomplete="name" required></label><label><span>${copy.email} *</span><input name="email" type="email" autocomplete="email" inputmode="email" required></label><label><span>${copy.phone} *</span><input name="phone" type="tel" autocomplete="tel" inputmode="tel" required></label><label class="signup-location"><span>${copy.location} *</span><div><input name="location" autocomplete="street-address" placeholder="${copy.locationPlaceholder}" required><button type="button" data-detect-location><i></i>${copy.detect}</button></div><small data-location-status aria-live="polite"></small></label></div>
<label class="signup-consent"><input type="checkbox" name="privacy_consent" required><span>${copy.privacy}</span></label><button class="signup-submit" type="submit"><span>${copy.submit}</span><i>→</i></button><p class="signup-reassurance">${copy.reassurance}</p></form>
<div class="signup-success" data-signup-success hidden><span>✓</span><h2>${copy.successTitle}</h2><p>${copy.successText}</p><a href="${base}">${copy.back}</a></div></div></section></main>${footer}</div><script src="/carte-fidelite-digitale/signup.js?v=1"></script><script defer src="/js/site-header.js"></script></body></html>`;
}

for (const [language, copy] of Object.entries(languages)) {
  const output = path.join(root, copy.output);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, pointHeadAtStamup(page(language, copy)).replace(/[ \t]+$/gm, ""));
}
