// The Stamup (loyalty card) pages exist twice: here on www.sbmarketing.fr and on https://stamup.app
// (copied by scripts/sync-stamup.py). stamup.app is the one Google should index, so the <head> of every copy
// (canonical, hreflang, og:url, og:image, twitter:image, JSON-LD) points at stamup.app, with the short French
// paths (/, /tarifs/, /inscription/). Links in the page body are left alone.
//
// The loyalty build scripts call this; run it by hand after editing a Stamup page:  node scripts/stamup-seo.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const STAMUP = "https://stamup.app";
const SHORT = {
  "/carte-fidelite-digitale/": "/",
  "/carte-fidelite-digitale/tarifs/": "/tarifs/",
  "/carte-fidelite-digitale/inscription/": "/inscription/"
};
// Path prefixes served by stamup.app (same list as LOCAL in scripts/sync-stamup.py).
const LOCAL = ["/loyalty/", "/carte-fidelite-digitale/", "/en/digital-loyalty-card/", "/es/tarjeta-fidelizacion-digital/",
  "/it/carta-fedelta-digitale/", "/de/digitale-kundenkarte/", "/images/", "/css/", "/js/", "/fonts/"];

export const STAMUP_PAGES = [
  "carte-fidelite-digitale", "carte-fidelite-digitale/tarifs", "carte-fidelite-digitale/inscription",
  "en/digital-loyalty-card", "en/digital-loyalty-card/pricing", "en/digital-loyalty-card/signup",
  "es/tarjeta-fidelizacion-digital", "es/tarjeta-fidelizacion-digital/registro",
  "it/carta-fedelta-digitale", "it/carta-fedelta-digitale/iscrizione",
  "de/digitale-kundenkarte", "de/digitale-kundenkarte/anmeldung"
].map(page => `${page}/index.html`);

export function stamupUrl(pagePath) {
  const [, base, rest] = pagePath.match(/^([^?#]*)(.*)$/);
  return STAMUP + (SHORT[base] ?? base) + rest;
}

export function pointHeadAtStamup(html) {
  const end = html.indexOf("</head>");
  if (end < 0) return html;
  const head = html.slice(0, end).replace(/https:\/\/www\.sbmarketing\.fr(\/[^"'\s<>)\\]*)/g, (match, pagePath) =>
    LOCAL.some(prefix => pagePath.startsWith(prefix)) ? stamupUrl(pagePath) : match);
  return head + html.slice(end);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  for (const page of STAMUP_PAGES) {
    const file = path.join(root, page);
    if (!fs.existsSync(file)) continue;
    const html = fs.readFileSync(file, "utf8");
    const updated = pointHeadAtStamup(html);
    if (updated !== html) {
      fs.writeFileSync(file, updated);
      console.log("Pointed at stamup.app:", page);
    }
  }
}
