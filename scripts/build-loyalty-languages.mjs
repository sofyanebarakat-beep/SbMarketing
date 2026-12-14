// Builds the Spanish, Italian and German digital loyalty card pages (landing + sign-up)
// from the English pages, and keeps the language links of all five versions in sync:
// <link rel="alternate" hreflang> in the head and the language switcher in the footer.
//
// Run after editing the English (or French) loyalty pages:  node scripts/build-loyalty-languages.mjs
// Copy lives in scripts/loyalty-translations.mjs. The build fails if English text has no translation.
import fs from "node:fs";
import path from "node:path";
import { locales, languageOrder, counterCard, translations } from "./loyalty-translations.mjs";
import { pointHeadAtStamup } from "./stamup-seo.mjs";

const root = process.cwd();
const site = "https://www.sbmarketing.fr";
const kinds = { landing: "path", signup: "signup" };
const file = (language, kind) => path.join(root, locales[language][kinds[kind]].replace(/^\//, ""), "index.html");

// Text that stays the same in every language (brand names, numbers, symbols).
const untranslated = new Set([
  "XAR", "Pitaya", "Blog", "FAQ", "1", "10", "&", "↗", "→", "✓", "SB", "● ● ● ● ○", "0/5", "*",
  "SB Marketing", "Sb Marketing", "SB MARKETING SOLUTIONS LTD", "Stamup", "2026 © Stamup", "contact@sbmarketing.fr", "2026 © SB Marketing", "Cookies",
  "Facebook", "Instagram", "Behance",
  // Example business logos
  "Boucherie de la Gare", "Boucherie Walima", "Intermarché", "Monoprix", "O'Tacos", "Ange", "Feuillette", "La Mie Câline", "BCHEF",
  "Bagel Corner", "Waffle Factory", "Le Kiosque à Pizzas", "Beauty Success", "Citron Vert", "L'Onglerie", "Coiff&Co", "L'Atelier du Chocolat", "Columbus Café",
  ...languageOrder.map(code => locales[code].name)
]);

function decode(text) {
  return text.replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
const encodeText = text => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const encodeAttribute = text => encodeText(text).replace(/"/g, "&quot;");

function translator(language, missing) {
  const map = translations[language];
  const done = new Set(counterCard[language]);
  return function translate(raw, encode) {
    const value = decode(raw);
    const text = value.trim();
    if (!text || !/\p{L}/u.test(text) || untranslated.has(text) || done.has(text)) return raw;
    if (!map.has(text)) {
      missing.add(text);
      return raw;
    }
    const [, before, , after] = value.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return encode(before + map.get(text) + after).replace(/ /g, "&nbsp;");
  };
}

const translatedAttributes = /\b(alt|aria-label|title|placeholder|content|data-detecting|data-detected|data-location-error|data-phone-error|data-submitting|data-submit-error)="([^"]*)"/g;

function translateHtml(html, language, missing) {
  const translate = translator(language, missing);
  // Scripts, styles, inline SVG and comments are copied as they are.
  return html.split(/(<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<svg\b[\s\S]*?<\/svg>|<[^>]+>)/).map(part => {
    if (!part) return part;
    if (/^<(?:!--|script\b|style\b|svg\b)/i.test(part)) return part;
    if (part.startsWith("<")) {
      // Only <meta content> holds copy; other "content" attributes are left alone.
      return part.replace(translatedAttributes, (match, name, value) => {
        if (name === "content" && !/^<meta\b/i.test(part)) return match;
        if (name === "content" && !/\b(?:name="(?:description|twitter:title|twitter:description)"|property="og:(?:title|description|image:alt)")/.test(part)) return match;
        return `${name}="${translate(value, encodeAttribute)}"`;
      });
    }
    return translate(part, encodeText);
  }).join("");
}

function translateSchema(html, language, missing) {
  const map = translations[language];
  return html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (match, open, json, close) => {
    const walk = value => {
      if (Array.isArray(value)) return value.map(walk);
      if (value && typeof value === "object") {
        const result = Object.fromEntries(Object.entries(value).map(([key, item]) => {
          if (key === "inLanguage") return [key, language];
          if (["@context", "@type", "@id", "url", "item", "email", "priceCurrency", "availability", "price"].includes(key) || key === "areaServed") return [key, item];
          return [key, walk(item)];
        }));
        if (value.areaServed) {
          const countries = [].concat(value.areaServed);
          if (!countries.some(country => country.name === locales[language].country)) countries.push({ "@type": "Country", name: locales[language].country });
          result.areaServed = countries;
        }
        return result;
      }
      if (typeof value === "string") {
        if (value === "SB Marketing") return value;
        if (map.has(value)) return map.get(value);
        missing.add(value);
      }
      return value;
    };
    return open + JSON.stringify(walk(JSON.parse(json))) + close;
  });
}

function alternates(kind) {
  const key = kinds[kind];
  return languageOrder.map(code => `<link rel="alternate" hreflang="${code}" href="${site}${locales[code][key]}">`).join("") +
    `<link rel="alternate" hreflang="x-default" href="${site}${locales.en[key]}">`;
}

function footerLanguages(language, kind) {
  const key = kinds[kind];
  const label = language === "fr" ? "Choisir la langue" : language === "en" ? "Choose language" : locales[language].chooseLanguage;
  const links = languageOrder.map(code =>
    `<a href="${locales[code][key]}" lang="${code}" hreflang="${code}"${code === language ? ' aria-current="page"' : ""}>${locales[code].name}</a>`
  ).join("");
  return `<div class="lc-footer__languages" role="group" aria-label="${label}">${links}</div>`;
}

// Head alternates, footer switcher and cache-busting versions shared by all five languages.
function syncLanguageLinks(html, language, kind) {
  const first = html.search(/<link rel="alternate" hreflang=/);
  if (first < 0) throw new Error(`No hreflang links in ${language} ${kind}.`);
  html = html.replace(/<link rel="alternate" hreflang="[^"]+" href="[^"]+">\n?/g, "");
  html = html.slice(0, first) + alternates(kind) + html.slice(first);
  if (!/<div class="lc-footer__languages"[^>]*>[\s\S]*?<\/div>/.test(html)) throw new Error(`No footer language switcher in ${language} ${kind}.`);
  return html
    .replace(/<div class="lc-footer__languages"[^>]*>[\s\S]*?<\/div>/, footerLanguages(language, kind))
    .replace(/\/js\/language-auto\.js(?:\?v=\d+)?/g, "/js/language-auto.js?v=3")
    .replace(/\/js\/site-header\.js(?:\?v=\d+)?/g, "/js/site-header.js?v=7")
    .replace(/\/js\/loyalty-video\.js(?:\?v=\d+)?/g, "/js/loyalty-video.js?v=2")
    .replace(/\/js\/loyalty-analytics\.js(?:\?v=\d+)?/g, "/js/loyalty-analytics.js?v=2")
    .replace(/\/css\/site-header\.css(?:\?v=\d+)?/g, "/css/site-header.css?v=3")
    .replace(/\/carte-fidelite-digitale\/css\/loyalty-shell\.css(?:\?v=\d+)?/g, "/carte-fidelite-digitale/css/loyalty-shell.css?v=4");
}

function localize(html, language, kind, missing) {
  const target = locales[language];
  const [first, second] = counterCard[language];
  html = html.replace(/(>1<span[^>]*>) digital(<\/span>) card(<\/p>)/, `$1 ${first}$2 ${second}$3`);
  html = translateSchema(html, language, missing);
  html = translateHtml(html, language, missing);
  return html
    .replace(/(<html\b[^>]*\blang=")en(")/, `$1${language}$2`)
    .replaceAll('content="en_GB"', `content="${target.ogLocale}"`)
    .replace('<input type="hidden" name="language" value="en">', `<input type="hidden" name="language" value="${language}">`)
    .replaceAll(locales.en.signup, target.signup)
    .replaceAll(locales.en.path, target.path)
    // The pricing page exists in French and English only: other languages link to the English one.
    .replaceAll(`href="${target.path}pricing/"`, `href="${locales.en.path}pricing/" hreflang="en"`);
}

const missing = new Set();
for (const kind of Object.keys(kinds)) {
  const english = fs.readFileSync(file("en", kind), "utf8");
  if (kind === "landing" && !/>1<span[^>]*> digital<\/span> card<\/p>/.test(english)) throw new Error("The “1 digital card” counter changed in the English page.");
  for (const language of languageOrder) {
    const output = file(language, kind);
    const source = ["fr", "en"].includes(language) ? fs.readFileSync(output, "utf8") : localize(english, language, kind, missing);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, pointHeadAtStamup(syncLanguageLinks(source, language, kind)));
  }
}

if (missing.size) {
  console.error(`Missing translations (add them to scripts/loyalty-translations.mjs):\n${[...missing].map(text => `- ${text}`).join("\n")}`);
  process.exit(1);
}
console.log("Loyalty pages built: " + languageOrder.map(code => locales[code].path).join(", "));
