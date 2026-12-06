const businesses = [
  ["Boucherie de la Gare", "boucherie-de-la-gare.svg"],
  ["XAR", null],
  ["Boucherie Walima", "boucherie-walima.png"],
  ["Intermarché", "intermarche.png"],
  ["Monoprix", "monoprix.png"],
  ["O'Tacos", "o-tacos.svg"],
  ["Ange", "ange.png"],
  ["Feuillette", "feuillette.svg"],
  ["La Mie Câline", "la-mie-caline.svg"],
  ["BCHEF", "bchef.png"],
  ["Pitaya", null],
  ["Bagel Corner", "bagel-corner.png"],
  ["Waffle Factory", "waffle-factory.svg"],
  ["Le Kiosque à Pizzas", "le-kiosque-a-pizzas.svg"],
  ["Beauty Success", "beauty-success.svg"],
  ["Citron Vert", "citron-vert.png"],
  ["L'Onglerie", "longlerie.png"],
  ["Coiff&Co", "coiffandco.svg"],
  ["L'Atelier du Chocolat", "atelier-du-chocolat.svg"],
  ["Columbus Café", "columbus-cafe.svg"]
];

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function updateLoyaltyLogoShowcase(html, language) {
  const heading = "Join leading companies already using Trustly";
  const headingAt = html.indexOf(heading);
  if (headingAt < 0 || html.indexOf(heading, headingAt + heading.length) !== -1) {
    throw new Error("Expected exactly one original loyalty logo showcase.");
  }
  const start = html.lastIndexOf("<section", headingAt);
  const end = html.indexOf("</section>", headingAt) + "</section>".length;
  if (start < 0 || end < "</section>".length) throw new Error("Could not find logo showcase section.");
  let section = html.slice(start, end)
    .replace(heading, "Built for businesses that value customer loyalty.")
    .replace("margin-3xl hide-on-mobile text-gray-60", "margin-3xl text-gray-60");

  const listStart = '<div role="list" class="splide__list w-dyn-items">';
  const listEnd = '</div></div></div><div class="logo-splide-blur">';
  const from = section.indexOf(listStart);
  const to = section.indexOf(listEnd, from);
  if (from < 0 || to < 0) throw new Error("Could not find logo showcase slides.");

  const slides = businesses.map(([name, asset]) => {
    const label = escapeHtml(name);
    const content = asset
      ? `<img src="/carte-fidelite-digitale/images/business-logos/${asset}" loading="eager" decoding="async" alt="${label}" class="contain-image logo-splide-image">`
      : `<span class="logo-showcase-text">${label}</span>`;
    return `<div role="listitem" class="splide__slide logo-slide w-dyn-item">${content}</div>`;
  }).join("");
  section = section.slice(0, from + listStart.length) + slides + section.slice(to);
  const note = language === "fr"
    ? "Exemples d'enseignes et de secteurs ; ces logos n'indiquent pas une relation client."
    : "Examples of businesses and sectors; these logos do not imply a customer relationship.";
  section = section.replace("</div></section>", `<p class="logo-showcase-note">${escapeHtml(note)}</p></div></section>`);
  return html.slice(0, start) + section + html.slice(end);
}
