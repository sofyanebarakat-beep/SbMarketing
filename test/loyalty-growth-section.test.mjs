import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { updateLoyaltyGrowthSection } from "../scripts/loyalty-growth-section.mjs";

const pages = [
  {
    path: "carte-fidelite-digitale/index.html",
    lang: "fr",
    heading: "Donnez à votre entreprise les moyens de grandir",
    cards: ["Améliorez l'expérience client", "Transformez les données en opportunités", "Gérez tout au même endroit", "Fidélisez. Développez votre activité."],
    paragraphs: [
      "Allez au-delà des cartes de fidélité traditionnelles avec une solution digitale tout-en-un conçue pour simplifier votre activité, créer du lien avec vos clients et favoriser une croissance durable.",
      "Rendez chaque visite gratifiante grâce aux cartes de fidélité digitales, au scan facile du QR code et à une expérience client fluide.",
      "Comprenez vos clients, suivez leurs visites et prenez de meilleures décisions grâce à des informations utiles sur votre activité.",
      "Gérez vos programmes de fidélité, clients, promotions et récompenses depuis un tableau de bord digital intuitif.",
      "Donnez à vos clients envie de revenir, encouragez les achats répétés et créez des relations qui font grandir votre entreprise."
    ]
  },
  {
    path: "en/digital-loyalty-card/index.html",
    lang: "en",
    heading: "Give your business the power to grow",
    cards: ["Elevate customer experience", "Turn data into opportunities", "Manage everything in one place", "Build loyalty. Drive growth."],
    paragraphs: [
      "Go beyond traditional loyalty cards with an all-in-one digital solution designed to simplify your business, connect with customers and drive lasting growth.",
      "Make every visit rewarding with digital loyalty cards, simple QR code scanning and a seamless customer experience.",
      "Understand your customers, track their visits and make smarter decisions with meaningful business insights.",
      "Manage your loyalty programmes, customers, promotions and rewards from one intuitive digital dashboard.",
      "Give customers a reason to return, encourage repeat purchases and build relationships that help your business thrive."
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
  const fr = fs.readFileSync(pages[0].path, "utf8");
  const en = fs.readFileSync(pages[1].path, "utf8");
  const translated = updateLoyaltyGrowthSection(fr, "fr", "en");
  const section = html => html.match(/<section class="section a2a-section">[^]*?<\/section>/)?.[0];
  assert.equal(section(translated), section(en));
  assert.equal(translated.replace(section(translated), ""), fr.replace(section(fr), ""));
  assert.throws(() => updateLoyaltyGrowthSection("missing", "original", "fr"), /Expected exactly one/);
  assert.throws(() => updateLoyaltyGrowthSection(fr, "original", "fr"), /Expected exactly one growth section text/);
});
