import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { locales, languageOrder } from "../scripts/loyalty-translations.mjs";

const site = "https://www.sbmarketing.fr";
const read = url => fs.readFileSync(`${url.replace(/^\//, "")}index.html`, "utf8");

test("every English text on the loyalty pages has a Spanish, Italian and German translation", () => {
  // The build exits with an error listing any English text missing from scripts/loyalty-translations.mjs.
  execFileSync("node", ["scripts/build-loyalty-languages.mjs"], { stdio: "pipe" });
});

test("all five loyalty landing and sign-up pages link to each other", () => {
  for (const key of ["path", "signup"]) {
    for (const language of languageOrder) {
      const url = locales[language][key];
      const html = read(url);
      assert.match(html, new RegExp(`<html[^>]*\\blang="${language}"`), url);
      assert.ok(html.includes(`<link rel="canonical" href="${site}${url}">`), `${url}: canonical`);
      for (const code of languageOrder) {
        assert.ok(html.includes(`<link rel="alternate" hreflang="${code}" href="${site}${locales[code][key]}">`), `${url}: hreflang ${code}`);
        assert.ok(html.includes(`<a href="${locales[code][key]}" lang="${code}" hreflang="${code}"`), `${url}: footer link ${code}`);
      }
      assert.ok(html.includes(`<link rel="alternate" hreflang="x-default" href="${site}${locales.en[key]}">`), `${url}: x-default`);
      if (key === "path") {
        assert.ok(html.includes(`content="${locales[language].ogLocale}"`), `${url}: og:locale`);
        assert.ok(html.includes(`href="${locales[language].signup}`), `${url}: sign-up CTA`);
        assert.ok(fs.readFileSync("sitemap.xml", "utf8").includes(`<loc>${site}${url}</loc>`), `${url}: sitemap`);
        const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
        assert.equal(schema["@graph"][0].inLanguage, language, `${url}: schema language`);
      } else {
        assert.ok(html.includes(`<input type="hidden" name="language" value="${language}">`), `${url}: lead language`);
      }
    }
  }
});
