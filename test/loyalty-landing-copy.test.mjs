import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { updateLoyaltyLandingCopy } from "../scripts/loyalty-landing-copy.mjs";

test("landing sections use localized digital loyalty copy", () => {
  for (const [file, language, heading, product, sector, portal] of [
    ["carte-fidelite-digitale/index.html", "fr", "Fidélisez avec votre carte de fidélité digitale", "Accès par QR code", "Boulangeries", "Parler à un conseiller fidélité"],
    ["en/digital-loyalty-card/index.html", "en", "Grow with your digital loyalty card", "QR code access", "Bakeries", "Talk to a loyalty advisor"]
  ]) {
    const html = fs.readFileSync(file, "utf8");
    const main = html.slice(html.indexOf('<div id="main-wrapper"'), html.indexOf("<footer"));
    const sections = [...main.matchAll(/<section\b[^>]*>[\s\S]*?<\/section>/g)].map(match => match[0]);
    assert.equal(sections.length, 14, file);
    assert.ok(sections[0].includes(`>${heading}</h1>`), file);
    assert.ok(sections[6].includes(`aria-label="${product}"`), file);
    assert.ok(sections[9].includes(`>${sector}<`), file);
    assert.equal((sections[9].match(/class="swiper-slide industry-swiper-slide/g) || []).length, 19, file);
    assert.ok(sections[9].includes(language === "fr" ? ">Fleuristes<" : ">Florists<"), file);
    assert.ok(sections[9].includes(language === "fr" ? ">Opticiens<" : ">Opticians<"), file);
    assert.equal((sections[9].match(/images\.unsplash\.com/g) || []).length, 12, file);
    assert.ok(sections[11].includes(`>${portal}<`), file);
    assert.ok(sections[11].includes('href="/contact/"'), file);
    assert.ok(sections[5].includes(language === "fr" ? "Chaque visite" : "Every visit"), file);
    assert.ok(sections[8].includes(language === "fr" ? "Commerçant indépendant" : "Local business owner"), file);
    assert.ok(sections[10].includes(language === "fr" ? "Vos données de fidélité digitale protégées" : "Your digital loyalty data, protected"), file);
    assert.ok(sections[12].includes(language === "fr" ? "Conseils en fidélité digitale" : "Digital loyalty ideas"), file);
    for (const oldCopy of ["Dagfinn Misund", "TÜV Saarland", "Latest articles", "Pay by Bank", "commercial variable recurring payments", "Bank-grade security"]) {
      assert.ok(!main.includes(oldCopy), `${file}: ${oldCopy}`);
    }
    assert.ok(!sections[6].includes(">Trustly Azura<"), file);
    assert.ok(!sections[7].includes(">Payments built for speed<"), file);
    assert.throws(() => updateLoyaltyLandingCopy(html, language), /Missing text/);
  }
  assert.throws(() => updateLoyaltyLandingCopy("", "de"), /Unsupported/);
});
