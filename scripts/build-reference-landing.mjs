import fs from "node:fs";
import path from "node:path";
import { updateLoyaltyLogoShowcase } from "./loyalty-logo-showcase.mjs";
import { updateLoyaltyGrowthSection } from "./loyalty-growth-section.mjs";
import { updateLoyaltyLandingCopy } from "./loyalty-landing-copy.mjs";

const root = process.cwd();
const referenceRoot = process.argv[2];
if (!referenceRoot) throw new Error("Reference export directory is required.");

const trustly = fs.readFileSync(path.join(referenceRoot, "index.html"), "utf8");
const home = fs.readFileSync(path.join(root, "index.html"), "utf8");

function sliceBetween(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error(`Could not find ${start} … ${end}`);
  return source.slice(from, to);
}

function rootPaths(fragment) {
  return fragment
    .replaceAll('src="images/', 'src="/images/')
    .replaceAll('srcset="images/', 'srcset="/images/')
    .replaceAll(', images/', ', /images/')
    .replaceAll('href="images/', 'href="/images/')
    .replaceAll('href="blog/', 'href="/blog/')
    .replaceAll('href="contact/', 'href="/contact/')
    .replaceAll('href="pack-presence-digitale-nice/', 'href="/pack-presence-digitale-nice/');
}

function linkSignupCtas(html, href) {
  return html.replace(/(<a\b[^>]*\bhref=")\/contact\/("[^>]*\bclass="[^"]*\bprimary-big-button\b)/g, `$1${href}$2`);
}

const nav = rootPaths(sliceBetween(home, '<div data-collapse="medium"', '<main class="main-wrapper">'));
const footerStart = home.indexOf('<footer class="footer7_component">');
const footerEnd = home.indexOf('</footer>', footerStart) + '</footer>'.length;
if (footerStart < 0 || footerEnd < 0) throw new Error("Could not find SB Marketing footer.");
const footer = rootPaths(home.slice(footerStart, footerEnd));

let main = sliceBetween(trustly, '<div id="main-wrapper"', '<footer dark="" class="footer-section">');
main = main
  .replace(
    "Smart growth with smarter payments",
    "Smart growth with a digital loyalty card"
  )
  .replace(
    "Raise conversion, drop fraud rates and offer a truly satisfying payment experience—with our intelligent and instant Pay by Bank solutions.",
    "Transformez vos nouveaux visiteurs en clients fidèles, augmentez vos ventes et créez des relations durables grâce à notre solution innovante de carte de fidélité digitale."
  )
  .replace(
    "We are the Pay by Bank leader, connecting top brands and millions of people who instantly transfer, pay and get refunded—with speed, security and zero hassle.",
    "Développez votre activité avec des cartes de fidélité digitales plus intelligentes"
  )
  .replaceAll('src="images/', 'src="images/')
  .replaceAll('srcset="images/', 'srcset="images/')
  .replace(/href="\/(?!contact\/)[^"]*"/g, 'href="/contact/"')
  .replace(/(<img class="b2b-prefooter-image"[^>]*?) style="[^"]*"/, "$1");
main = updateLoyaltyLogoShowcase(main, "fr");
main = updateLoyaltyGrowthSection(main, "original", "fr");

const document = `<!doctype html>
<html data-wf-domain="www.sbmarketing.fr" data-wf-page="67a085b19f2151c9489f1782" data-wf-site="6798a4db9ed2b5ffc8c81f32" lang="fr" class="w-mod-js"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Carte de fidélité digitale gratuite | SB Marketing</title>
<meta name="description" content="Créez gratuitement une carte de fidélité digitale avec QR code pour votre commerce. Sans application, personnalisable et simple à gérer.">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta name="theme-color" content="#070b0a">
<link rel="canonical" href="https://www.sbmarketing.fr/carte-fidelite-digitale/"><link rel="alternate" hreflang="fr" href="https://www.sbmarketing.fr/carte-fidelite-digitale/"><link rel="alternate" hreflang="en" href="https://www.sbmarketing.fr/en/digital-loyalty-card/"><link rel="alternate" hreflang="x-default" href="https://www.sbmarketing.fr/carte-fidelite-digitale/">
<meta property="og:type" content="website"><meta property="og:site_name" content="SB Marketing"><meta property="og:locale" content="fr_FR"><meta property="og:title" content="Carte de fidélité digitale gratuite | SB Marketing"><meta property="og:description" content="Créez une carte de fidélité digitale avec QR code pour fidéliser vos clients et développer les visites dans votre commerce."><meta property="og:url" content="https://www.sbmarketing.fr/carte-fidelite-digitale/"><meta property="og:image" content="https://www.sbmarketing.fr/carte-fidelite-digitale/images/67a0c3856bd476e80265f9b0_Frame%201073715928.webp">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="Carte de fidélité digitale gratuite | SB Marketing"><meta name="twitter:description" content="Créez une carte de fidélité digitale avec QR code pour fidéliser vos clients."><meta name="twitter:image" content="https://www.sbmarketing.fr/carte-fidelite-digitale/images/67a0c3856bd476e80265f9b0_Frame%201073715928.webp"><link rel="preconnect" href="https://images.unsplash.com" crossorigin>
<link rel="icon" href="/images/sb-favicon.png"><link rel="stylesheet" href="/css/tourdubloc-3e0b2f.shared.9a219fb46.css"><link rel="stylesheet" href="css/trustly-x-flow-ninja.shared.31edaeb4f.min.css"><link rel="stylesheet" href="css/splide.min.css"><link rel="stylesheet" href="/css/site-header.css"><link rel="stylesheet" href="/css/home-responsive.css"><link rel="stylesheet" href="css/sb-trustly-fixes.css?v=5">
<style>.navbar2_component{position:relative;z-index:100}.main-wrapper.relative{overflow:hidden}.footer7_component{position:relative;z-index:2}.w-webflow-badge{display:none!important}</style>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage","@id":"https://www.sbmarketing.fr/carte-fidelite-digitale/#webpage","url":"https://www.sbmarketing.fr/carte-fidelite-digitale/","name":"Carte de fidélité digitale gratuite","description":"Une carte de fidélité digitale avec QR code pour récompenser les visites et fidéliser les clients de votre commerce.","inLanguage":"fr"},{"@type":"Service","@id":"https://www.sbmarketing.fr/carte-fidelite-digitale/#service","name":"Carte de fidélité digitale gratuite","serviceType":"Création et configuration de carte de fidélité digitale","provider":{"@type":"Organization","@id":"https://www.sbmarketing.fr/#organization","name":"SB Marketing","url":"https://www.sbmarketing.fr/","email":"contact@sbmarketing.fr"},"areaServed":{"@type":"Country","name":"France"},"audience":{"@type":"BusinessAudience","audienceType":"Commerces et entreprises locales"},"offers":{"@type":"Offer","price":"0","priceCurrency":"EUR","availability":"https://schema.org/InStock"}},{"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Accueil","item":"https://www.sbmarketing.fr/"},{"@type":"ListItem","position":2,"name":"Carte de fidélité digitale","item":"https://www.sbmarketing.fr/carte-fidelite-digitale/"}]}]}</script>
</head><body><div class="page-wrapper">${nav}${main}${footer}</div>
<script src="js/jquery-3.5.1.min.dc5e7f18c8.js"></script><script src="js/trustly-x-flow-ninja.schunk.36b8fb49256177c8.js"></script><script src="js/trustly-x-flow-ninja.schunk.c42549641b7d4501.js"></script><script src="js/trustly-x-flow-ninja.schunk.6a531bf0ed570c74.js"></script><script src="js/trustly-x-flow-ninja.e5501039.b08f69c553c847c5.js"></script><script src="js/gsap.min.js"></script><script src="js/ScrollTrigger.min.js"></script><script src="js/splide.min.js"></script><script src="js/splide-extension-auto-scroll.min.js"></script><script src="js/swiper-bundle.min.js"></script><script src="js/lottie-player.js"></script><script src="js/split-type.js"></script><script src="js/sb-trustly-motion.js?v=3"></script><script defer src="/js/site-header.js"></script>
</body></html>`;

fs.writeFileSync(
  path.join(root, "carte-fidelite-digitale", "index.html"),
  linkSignupCtas(updateLoyaltyLandingCopy(document, "fr"), "/carte-fidelite-digitale/inscription/").replace(/[ \t]+$/gm, "")
);

let englishDocument = updateLoyaltyGrowthSection(document, "fr", "en")
  .replace('lang="fr" class="w-mod-js"', 'lang="en" class="w-mod-js"')
  .replace('<title>Carte de fidélité digitale gratuite | SB Marketing</title>', '<title>Free Digital Loyalty Card for Businesses | SB Marketing</title>')
  .replaceAll('content="fr_FR"', 'content="en_GB"')
  .replaceAll('content="Carte de fidélité digitale gratuite | SB Marketing"', 'content="Free Digital Loyalty Card for Businesses | SB Marketing"')
  .replaceAll('content="Créez une carte de fidélité digitale avec QR code pour fidéliser vos clients et développer les visites dans votre commerce."', 'content="Create a digital loyalty card with a QR code to reward customers and grow repeat visits for your business."')
  .replaceAll('content="Créez une carte de fidélité digitale avec QR code pour fidéliser vos clients."', 'content="Create a digital loyalty card with a QR code to reward your customers."')
  .replaceAll('content="https://www.sbmarketing.fr/carte-fidelite-digitale/"', 'content="https://www.sbmarketing.fr/en/digital-loyalty-card/"')
  .replace(
    "Exemples d'enseignes et de secteurs ; ces logos n'indiquent pas une relation client.",
    "Examples of businesses and sectors; these logos do not imply a customer relationship."
  )
  .replace(
    "Transformez vos nouveaux visiteurs en clients fidèles, augmentez vos ventes et créez des relations durables grâce à notre solution innovante de carte de fidélité digitale.",
    "Turn first-time visitors into loyal customers, increase sales and build lasting relationships—with our innovative digital loyalty card solution."
  )
  .replace(
    "Développez votre activité avec des cartes de fidélité digitales plus intelligentes",
    "Grow your business with smarter digital loyalty cards"
  )
  .replace(
    'Créez gratuitement une carte de fidélité digitale avec QR code pour votre commerce. Sans application, personnalisable et simple à gérer.',
    'Create a free digital loyalty card with a QR code for your business. No app to download and simple to manage.'
  )
  .replace(
    '<link rel="canonical" href="https://www.sbmarketing.fr/carte-fidelite-digitale/">',
    '<link rel="canonical" href="https://www.sbmarketing.fr/en/digital-loyalty-card/">'
  )
  .replaceAll('href="css/', 'href="/carte-fidelite-digitale/css/')
  .replaceAll('src="images/', 'src="/carte-fidelite-digitale/images/')
  .replaceAll('srcset="images/', 'srcset="/carte-fidelite-digitale/images/')
  .replaceAll(', images/', ', /carte-fidelite-digitale/images/')
  .replaceAll('src="js/', 'src="/carte-fidelite-digitale/js/');

const englishSchema = { "@context": "https://schema.org", "@graph": [
  { "@type": "WebPage", "@id": "https://www.sbmarketing.fr/en/digital-loyalty-card/#webpage", url: "https://www.sbmarketing.fr/en/digital-loyalty-card/", name: "Free digital loyalty card for businesses", description: "A digital loyalty card with a QR code that rewards visits and helps local businesses build customer loyalty.", inLanguage: "en" },
  { "@type": "Service", "@id": "https://www.sbmarketing.fr/en/digital-loyalty-card/#service", name: "Free digital loyalty card", serviceType: "Digital loyalty card creation and setup", provider: { "@type": "Organization", "@id": "https://www.sbmarketing.fr/#organization", name: "SB Marketing", url: "https://www.sbmarketing.fr/", email: "contact@sbmarketing.fr" }, areaServed: { "@type": "Country", name: "France" }, audience: { "@type": "BusinessAudience", audienceType: "Local businesses" }, offers: { "@type": "Offer", price: "0", priceCurrency: "EUR", availability: "https://schema.org/InStock" } },
  { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: "https://www.sbmarketing.fr/en/" }, { "@type": "ListItem", position: 2, name: "Digital loyalty card", item: "https://www.sbmarketing.fr/en/digital-loyalty-card/" }] }
] };
englishDocument = englishDocument.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${JSON.stringify(englishSchema)}</script>`);

fs.writeFileSync(
  path.join(root, "en", "digital-loyalty-card", "index.html"),
  linkSignupCtas(updateLoyaltyLandingCopy(englishDocument, "en"), "/en/digital-loyalty-card/signup/").replace(/[ \t]+$/gm, "")
);

await import("./build-loyalty-signup.mjs");
