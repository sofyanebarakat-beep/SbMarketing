import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { test } from "node:test";

const ORGANIZATION = "https://www.sbmarketing.fr/#organization";
const pages = execFileSync("git", ["ls-files", "*.html"], { encoding: "utf8" })
  .split("\n").filter(file => file && !file.startsWith("butcher/") && fs.existsSync(file));

function nodes(file) {
  const found = [];
  const visit = value => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== "object") return;
    found.push(value);
    Object.values(value).forEach(visit);
  };
  for (const [, json] of fs.readFileSync(file, "utf8").matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) visit(JSON.parse(json));
  return found;
}

test("SB Marketing always uses the same organisation ID", () => {
  for (const file of pages) {
    for (const node of nodes(file)) {
      if (!/^sb marketing$/i.test(node.name || "") || [node["@type"]].flat().includes("WebSite")) continue;
      assert.equal(node["@id"], ORGANIZATION, file);
      assert.equal(node.url, "https://www.sbmarketing.fr/", file);
    }
  }
});

test("both homepages define the organisation they refer to", () => {
  for (const file of ["index.html", "en/index.html"]) {
    assert.equal(nodes(file).filter(node => node["@id"] === ORGANIZATION && node.legalName).length, 1, file);
  }
});

test("old Stamup pages send visitors and Google to stamup.app and stay out of the sitemap", () => {
  const sitemap = fs.readFileSync("sitemap.xml", "utf8");
  for (const route of ["carte-fidelite-digitale/", "carte-fidelite-digitale/tarifs/", "carte-fidelite-digitale/inscription/",
    "en/digital-loyalty-card/", "en/digital-loyalty-card/pricing/", "es/tarjeta-fidelizacion-digital/", "it/carta-fedelta-digitale/",
    "de/digitale-kundenkarte/", "loyalty/", "loyalty/card/", "loyalty/dashboard/"]) {
    const html = fs.readFileSync(`${route}index.html`, "utf8");
    assert.match(html, /<link rel="canonical" href="https:\/\/stamup\.app\//, route);
    assert.match(html, /<script src="\/js\/stamup\.js"><\/script>/, route);
    assert.ok(!sitemap.includes(`https://www.sbmarketing.fr/${route}<`), route);
  }
});
