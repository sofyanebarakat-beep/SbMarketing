import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { sectors } from "../scripts/loyalty-sectors-data.mjs";

const site = "https://www.sbmarketing.fr";
const base = { fr: "/carte-fidelite-digitale/", en: "/en/digital-loyalty-card/" };
const pages = sectors.flatMap(s => ["fr", "en"].map(lang => ({ s, lang, href: `${base[lang]}${s[lang].slug}/` })));
const read = href => fs.readFileSync(`${href.slice(1)}index.html`, "utf8");
const sitemap = fs.readFileSync("sitemap.xml", "utf8");

test("sector pages have complete, unique SEO tags", () => {
  const titles = new Set(), descriptions = new Set();
  for (const { s, lang, href } of pages) {
    const html = read(href), c = s[lang];
    assert.ok(html.includes(`<link rel="canonical" href="${site}${href}">`), href);
    for (const l of ["fr", "en"]) assert.ok(html.includes(`hreflang="${l}" href="${site}${base[l]}${s[l].slug}/"`), `${href} ${l}`);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, href);
    assert.ok(c.title.length <= 70, `${href} title ${c.title.length}`);
    assert.ok(c.description.length >= 120 && c.description.length <= 165, `${href} description ${c.description.length}`);
    titles.add(c.title); descriptions.add(c.description);
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])["@graph"];
    assert.deepEqual(graph.map(x => x["@type"]), ["WebPage", "Service", "BreadcrumbList", "FAQPage"], href);
    for (const [q, a] of c.faq) assert.ok(html.includes(`<summary>${q}</summary><p>${a}</p>`), `${href}: ${q}`);
    for (const [n] of c.rewards) assert.ok([5, 8, 10, 12, 15].includes(n), `${href}: ${n} visits`);
    assert.ok(sitemap.includes(`<loc>${site}${href}</loc>`), href);
  }
  assert.equal(titles.size, pages.length);
  assert.equal(descriptions.size, pages.length);
});

test("landing pages link to every sector page and local files exist", () => {
  for (const { lang, href } of pages) {
    assert.equal((read(base[lang]).match(new RegExp(`href="${href}"`, "g")) || []).length, 3, href); // slider, sector list, footer
    for (const [, ref] of read(href).matchAll(/(?:src|href)="(?:https:\/\/www\.sbmarketing\.fr)?(\/[^"/][^"]*)"/g)) {
      const file = decodeURIComponent(ref.split(/[?#]/)[0]).slice(1);
      assert.ok(fs.existsSync(file.endsWith("/") ? `${file}index.html` : file), `${href}: ${ref}`);
    }
    const og = read(href).match(/og:image" content="https:\/\/www\.sbmarketing\.fr\/([^"]+)"/)[1];
    assert.ok(fs.existsSync(og), og);
  }
});
