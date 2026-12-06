import fs from "node:fs";
import path from "node:path";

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

const nav = rootPaths(sliceBetween(home, '<div data-collapse="medium"', '<main class="main-wrapper">'));
const footerStart = home.indexOf('<footer class="footer7_component">');
const footerEnd = home.indexOf('</footer>', footerStart) + '</footer>'.length;
if (footerStart < 0 || footerEnd < 0) throw new Error("Could not find SB Marketing footer.");
const footer = rootPaths(home.slice(footerStart, footerEnd));

let main = sliceBetween(trustly, '<div id="main-wrapper"', '<footer dark="" class="footer-section">');
main = main
  .replaceAll('src="images/', 'src="images/')
  .replaceAll('srcset="images/', 'srcset="images/')
  .replaceAll('href="/get-started"', 'href="/contact/"')
  .replaceAll('href="/contact-sales"', 'href="/contact/"');

const document = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Carte de fidélité digitale gratuite | SB Marketing</title>
<meta name="description" content="Créez gratuitement une carte de fidélité digitale avec QR code pour votre commerce. Sans application, personnalisable et simple à gérer.">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta name="theme-color" content="#070b0a">
<link rel="canonical" href="https://www.sbmarketing.fr/carte-fidelite-digitale/"><link rel="alternate" hreflang="fr" href="https://www.sbmarketing.fr/carte-fidelite-digitale/"><link rel="alternate" hreflang="en" href="https://www.sbmarketing.fr/en/digital-loyalty-card/"><link rel="alternate" hreflang="x-default" href="https://www.sbmarketing.fr/carte-fidelite-digitale/">
<link rel="icon" href="/images/sb-favicon.png"><link rel="stylesheet" href="css/trustly-x-flow-ninja.shared.31edaeb4f.min.css"><link rel="stylesheet" href="css/splide.min.css"><link rel="stylesheet" href="/css/tourdubloc-3e0b2f.shared.9a219fb46.css"><link rel="stylesheet" href="/css/site-header.css"><link rel="stylesheet" href="/css/home-responsive.css"><link rel="stylesheet" href="/css/language-switcher.css">
<style>.navbar2_component{position:relative;z-index:100}.main-wrapper.relative{overflow:hidden}.footer7_component{position:relative;z-index:2}.w-webflow-badge{display:none!important}</style>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Service","name":"Carte de fidélité digitale gratuite","provider":{"@type":"Organization","name":"SB Marketing","url":"https://www.sbmarketing.fr/"},"areaServed":"France","offers":{"@type":"Offer","price":"0","priceCurrency":"EUR"}}</script>
</head><body><div class="page-wrapper">${nav}${main}${footer}</div>
<script src="js/jquery-3.5.1.min.dc5e7f18c8.js"></script><script src="js/trustly-x-flow-ninja.schunk.36b8fb49256177c8.js"></script><script src="js/trustly-x-flow-ninja.schunk.c42549641b7d4501.js"></script><script src="js/trustly-x-flow-ninja.schunk.6a531bf0ed570c74.js"></script><script src="js/trustly-x-flow-ninja.e5501039.b08f69c553c847c5.js"></script><script src="js/gsap.min.js"></script><script src="js/ScrollTrigger.min.js"></script><script src="js/splide.min.js"></script><script src="js/splide-extension-auto-scroll.min.js"></script><script src="js/swiper-bundle.min.js"></script><script src="js/lottie-player.js"></script><script defer src="/js/site-header.js"></script><script defer src="/js/language-switcher.js"></script>
</body></html>`;

fs.writeFileSync(
  path.join(root, "carte-fidelite-digitale", "index.html"),
  document.replace(/[ \t]+$/gm, "")
);
