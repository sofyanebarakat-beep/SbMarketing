import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const pages = [
  {
    landing: "carte-fidelite-digitale/index.html",
    signup: "carte-fidelite-digitale/inscription/index.html",
    href: "/carte-fidelite-digitale/inscription/",
    canonical: "https://www.sbmarketing.fr/carte-fidelite-digitale/inscription/",
    heading: "Votre carte de fidélité digitale commence ici.",
    language: "fr"
  },
  {
    landing: "en/digital-loyalty-card/index.html",
    signup: "en/digital-loyalty-card/signup/index.html",
    href: "/en/digital-loyalty-card/signup/",
    canonical: "https://www.sbmarketing.fr/en/digital-loyalty-card/signup/",
    heading: "Your digital loyalty card starts here.",
    language: "en"
  }
];

test("landing CTAs open the localized loyalty signup page", () => {
  for (const page of pages) {
    const landing = fs.readFileSync(page.landing, "utf8");
    const primaryCtas = [...landing.matchAll(/<a\b[^>]*class="[^"]*primary-big-button[^"]*"[^>]*>|<a\b[^>]*href="[^"]*"[^>]*class="[^"]*primary-big-button[^"]*"[^>]*>/g)].map(match => match[0]);
    assert.ok(primaryCtas.length >= 2, page.landing);
    for (const cta of primaryCtas) assert.ok(cta.includes(`href="${page.href}"`), `${page.landing}: ${cta}`);
  }
});

test("localized signup pages contain SEO, lead fields and submission wiring", () => {
  for (const page of pages) {
    const html = fs.readFileSync(page.signup, "utf8");
    assert.ok(html.includes(`<html lang="${page.language}">`), page.signup);
    assert.ok(html.includes(`<link rel="canonical" href="${page.canonical}">`), page.signup);
    assert.ok(html.includes(`>${page.heading}</h1>`), page.signup);
    assert.ok(html.includes('action="https://formsubmit.co/sofyanebarakat@gmail.com"'), page.signup);
    for (const field of ["business_name", "full_name", "email", "phone", "location", "latitude", "longitude"]) {
      assert.ok(html.includes(`name="${field}"`), `${page.signup}: ${field}`);
    }
    assert.ok(html.includes("data-detect-location"), page.signup);
    assert.ok(html.includes('type="application/ld+json"'), page.signup);
  }
});
