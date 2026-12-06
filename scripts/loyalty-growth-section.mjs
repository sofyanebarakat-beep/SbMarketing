const copy = {
  original: [
    "Put our A2A strength to work for you",
    "Get payment experiences built for today's digital world that go miles beyond what traditional Pay by Bank can offer.",
    "Offer next-level UX",
    "Our cutting-edge data engine Azura makes every payment 2x faster than the norm and personal—at scale—so you can hit conversion rates of 98%.",
    "Unlock value in data",
    "Enrich payments with data to verify and assess customers in one flow—lightening your operational load and dropping your fraud risk as low as 0.012%.",
    "Own the entire payment journey",
    "We manage the process end-to-end—from initiation to settlement—ensuring fast, secure payments with full transparency and reliability.",
    "Build loyalty",
    "Instant cross-border payouts, automated onboarding, and built-in consumer support—features beyond A2A that elevate your customer care."
  ],
  en: [
    "Give your business the power to grow",
    "Go beyond traditional loyalty cards with an all-in-one digital solution designed to simplify your business, connect with customers and drive lasting growth.",
    "Elevate customer experience",
    "Make every visit rewarding with digital loyalty cards, simple QR code scanning and a seamless customer experience.",
    "Turn data into opportunities",
    "Understand your customers, track their visits and make smarter decisions with meaningful business insights.",
    "Manage everything in one place",
    "Manage your loyalty programmes, customers, promotions and rewards from one intuitive digital dashboard.",
    "Build loyalty. Drive growth.",
    "Give customers a reason to return, encourage repeat purchases and build relationships that help your business thrive."
  ],
  fr: [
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
  ]
};

export function updateLoyaltyGrowthSection(html, from, to) {
  if (!copy[from] || !copy[to]) throw new Error("Unsupported loyalty growth section language.");
  const start = html.indexOf('<section class="section a2a-section">');
  const end = html.indexOf("</section>", start);
  if (start < 0 || end < 0 || html.indexOf('<section class="section a2a-section">', start + 1) !== -1) {
    throw new Error("Expected exactly one loyalty growth section.");
  }
  let section = html.slice(start, end + "</section>".length);
  for (const [index, text] of copy[from].entries()) {
    if (section.split(text).length !== 2) throw new Error(`Expected exactly one growth section text: ${text}`);
    section = section.replace(text, copy[to][index]);
  }
  if (from === "original") {
    const headings = section.match(/<p role="heading" class="heading-style-h6 margin-4xl">[^<]*<\/p>/g);
    if (headings?.length !== 4) throw new Error("Expected four growth card headings.");
    section = section.replace(
      /<p role="heading" class="heading-style-h6 margin-4xl">([^<]*)<\/p>/g,
      '<h3 class="heading-style-h6 margin-4xl">$1</h3>'
    );
  }
  return html.slice(0, start) + section + html.slice(end + "</section>".length);
}
