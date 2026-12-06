import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { updateLoyaltyLogoShowcase } from "../scripts/loyalty-logo-showcase.mjs";

const paths = ["carte-fidelite-digitale/index.html", "en/digital-loyalty-card/index.html"];
const expectedNames = [
  "Boucherie de la Gare", "XAR", "Boucherie Walima", "Intermarché", "Monoprix",
  "O'Tacos", "Ange", "Feuillette", "La Mie Câline", "BCHEF", "Pitaya",
  "Bagel Corner", "Waffle Factory", "Le Kiosque à Pizzas", "Beauty Success",
  "Citron Vert", "L'Onglerie", "Coiff&Co", "L'Atelier du Chocolat", "Columbus Café"
];

test("both pages contain the complete showcase with local logos", () => {
  for (const [index, path] of paths.entries()) {
    const html = fs.readFileSync(path, "utf8");
    const headingAt = html.indexOf(index === 0 ? "Pensé pour les commerces qui cultivent la fidélité" : "Made for businesses that value customer loyalty");
    assert.notEqual(headingAt, -1, `${path}: missing showcase`);
    const section = html.slice(html.lastIndexOf("<section", headingAt), html.indexOf("</section>", headingAt) + 10);
    const carousel = section.match(/<div role="list" class="splide__list w-dyn-items">([^]*?)<\/div><\/div><\/div><div class="logo-splide-blur">/)?.[1];
    assert.ok(carousel, `${path}: missing carousel`);
    const slides = [...carousel.matchAll(/<div role="listitem" class="splide__slide logo-slide w-dyn-item">([^]*?)<\/div>/g)];
    assert.equal(slides.length, 20, path);
    for (const [slideIndex, content] of slides.map(match => match[1]).entries()) {
      const expected = expectedNames[slideIndex];
      if (expected === "XAR" || expected === "Pitaya") {
        assert.ok(content.includes(`>${expected}</span>`));
      } else {
        const src = content.match(/src="([^"]+)"/)?.[1];
        assert.ok(src?.startsWith("/carte-fidelite-digitale/images/business-logos/"), `${path}: ${expected} is not local`);
        assert.ok(fs.existsSync(`.${src}`), `${path}: missing ${src}`);
        assert.equal(content.match(/alt="([^"]+)"/)?.[1].replaceAll("&amp;", "&"), expected);
        assert.match(content, /loading="eager"/);
      }
    }
    assert.ok(section.includes(index === 0 ? "ces logos ne signifient pas qu'elles sont clientes" : "these logos do not imply a customer relationship"));
    assert.ok(!section.includes("using Trustly"));
  }
});

test("generator updates the showcase and preserves surrounding content", () => {
  const source = 'before<section><h2 class="margin-3xl hide-on-mobile text-gray-60">Join leading companies already using Trustly</h2><div role="list" class="splide__list w-dyn-items"><div role="listitem">old</div></div></div></div><div class="logo-splide-blur"></div></div></section>after';
  const result = updateLoyaltyLogoShowcase(source, "en");
  assert.ok(result.startsWith("before<section>"));
  assert.ok(result.endsWith("</section>after"));
  assert.ok(!result.includes('role="listitem">old'));
  assert.ok(result.includes("Built for businesses that value customer loyalty."));
  assert.throws(() => updateLoyaltyLogoShowcase("missing", "en"), /Expected exactly one/);
});
