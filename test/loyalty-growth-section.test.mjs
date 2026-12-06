import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { updateLoyaltyGrowthSection } from "../scripts/loyalty-growth-section.mjs";

const pages = [
  {
    path: "carte-fidelite-digitale/index.html",
    lang: "fr",
    heading: "Faites de la fidélité un atout pour votre commerce",
    cards: ["Récompensez chaque visite", "Apprenez à connaître vos clients", "Gérez votre fidélité simplement", "Donnez envie de revenir"],
    paragraphs: [
      "Passez à la fidélité digitale avec une solution simple qui récompense les visites, rapproche vos clients et accompagne votre croissance.",
      "Offrez à vos clients une carte de fidélité digitale accessible simplement avec un QR code.",
      "Suivez les visites et l'activité de fidélité pour prendre des décisions éclairées pour votre commerce.",
      "Gérez votre programme de fidélité, vos clients et leurs récompenses dans un même espace digital.",
      "Récompensez les visites régulières et créez des relations qui font grandir votre commerce."
    ]
  },
  {
    path: "en/digital-loyalty-card/index.html",
    lang: "en",
    heading: "Make loyalty work for your business",
    cards: ["Make visits rewarding", "Get to know your customers", "Keep loyalty organised", "Bring customers back"],
    paragraphs: [
      "Bring your loyalty programme online with a simple digital solution that rewards visits, connects with customers and supports lasting growth.",
      "Give customers a convenient digital loyalty card they can access with a simple QR code scan.",
      "Follow visits and understand loyalty activity to make more informed decisions for your business.",
      "Manage your loyalty programme, customers and rewards from one convenient digital space.",
      "Reward repeat visits and build the customer relationships that help your business grow."
    ]
  }
];

test("growth section is localized and retains heading and card structure", () => {
  for (const { path, heading, cards, paragraphs } of pages) {
    const html = fs.readFileSync(path, "utf8");
    const section = html.match(/<section class="section a2a-section">[^]*?<\/section>/)?.[0];
    assert.ok(section, path);
    assert.match(section, new RegExp(`<h2[^>]*>${heading}</h2>`));
    const headings = [...section.matchAll(/<h3 class="heading-style-h6 margin-4xl">([^<]+)<\/h3>/g)].map(match => match[1]);
    assert.deepEqual(headings, cards);
    assert.deepEqual([...section.matchAll(/<p(?: class="text-l max-width-70")?>([^<]+)<\/p>/g)].map(match => match[1]), paragraphs);
    assert.equal((section.match(/class="a2a-card"/g) || []).length, 4);
    assert.ok(!section.includes("Pay by Bank"));
  }
});

test("growth section translation is scoped and validates its input", () => {
  const fr = [
    "Donnez à votre entreprise les moyens de grandir",
    "Allez au-delà des cartes de fidélité traditionnelles avec une solution digitale tout-en-un conçue pour simplifier votre activité, créer du lien avec vos clients et favoriser une croissance durable.",
    "Améliorez l'expérience client",
    "Rendez chaque visite gratifiante grâce aux cartes de fidélité digitales, au scan facile du QR code et à une expérience client fluide.",
    "Transformez les données en opportunités",
    "Comprenez vos clients, suivez leurs visites et prenez de meilleures décisions grâce à des informations utiles sur votre activité.",
    "Gérez tout au même endroit",
    "Gérez vos programmes de fidélité, clients, promotions et récompenses depuis un tableau de bord digital intuitif.",
    "Fidélisez. Développez votre activité.",
    "Donnez à vos clients envie de revenir, encouragez les achats répétés et créez des relations qui font grandir votre entreprise."
  ];
  const fixture = `before<section class="section a2a-section">${fr.map(text => `<p>${text}</p>`).join("")}</section>after`;
  const translated = updateLoyaltyGrowthSection(fixture, "fr", "en");
  assert.ok(translated.startsWith("before<section"));
  assert.ok(translated.endsWith("</section>after"));
  assert.ok(translated.includes("Give your business the power to grow"));
  assert.throws(() => updateLoyaltyGrowthSection("missing", "original", "fr"), /Expected exactly one/);
  assert.throws(() => updateLoyaltyGrowthSection(fixture, "original", "fr"), /Expected exactly one growth section text/);
});
