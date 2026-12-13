/* Central price list. Every price is 0 for now: the site shows "Su preventivo" and REVIVE sends the exact
   price on WhatsApp. Enter approved amounts here to show them; null means the extra is not offered for that size. */
window.REVIVE_PRICING = {
  currency: "EUR",
  approvalRequired: true,
  customers: {
    private: { label: "Privato", sizes: ["S", "M", "L", "XL"] },
    dealer: { label: "Autorivenditore", sizes: ["S", "M", "L", "XL"] },
    heavy: { label: "Mezzi pesanti", sizes: ["Corta", "Lunga", "Tetto alto"] }
  },
  sizeDescriptions: {
    S: "City car e compatte", M: "Berline e crossover compatti", L: "SUV e berline grandi", XL: "Supercar, luxury SUV e veicoli speciali",
    Corta: "Cabina senza cuccetta", Lunga: "Cabina con cuccetta e tetto standard", "Tetto alto": "Cabina lunga con tetto rialzato"
  },
  carPackages: [
    { id: "interior-base", title: "Interno Base", tag: "Abitacolo", description: "Aspirazione completa, bagagliaio, sedili, tappetini e pulizia delle superfici principali.", includes: ["Aspirazione tecnica", "Superfici principali", "Vetri interni"], image: "images/revive-interior.webp", private: [0,0,0,0], dealer: [0,0,0,0] },
    { id: "interior-premium", title: "Interno Premium", tag: "Consigliato", recommended: true, description: "Pulizia profonda fino ai punti nascosti, con prodotti e strumenti dedicati a ogni materiale.", includes: ["Fessure, cuciture e guide", "Protezione anti-UV", "Report fotografico"], image: "images/revive-interior.webp", private: [0,0,0,0], dealer: [0,0,0,0] },
    { id: "polish-one-step", title: "Lucidatura One Step", tag: "Carrozzeria", description: "Decontaminazione e lucidatura per correggere opacità e micrograffi, restituendo profondità al colore.", includes: ["Decontaminazione clay bar", "Correzione one step", "Report fotografico"], image: "images/revive-polishing.webp", private: [0,0,0,0], dealer: [0,0,0,0] }
  ],
  heavyPackages: [
    { id: "cabin-base", title: "Cabina Base", tag: "Cabina", description: "Pulizia ordinaria di cabina, sedili, vani, cruscotto, comandi e vetri interni.", includes: ["Aspirazione completa", "Comandi e pannelli", "Tappetini e vetri"], image: "images/revive-interior.webp", heavy: [0,0,0] },
    { id: "cabin-premium", title: "Cabina Premium", tag: "Consigliato", recommended: true, description: "Tutto il Base, più pulizia profonda e igienizzazione delle superfici più utilizzate.", includes: ["Dettagli e fessure", "Protezione anti-UV", "Trattamento ozono"], image: "images/revive-interior.webp", heavy: [0,0,0] },
    { id: "cabin-complete", title: "Cabina Completa", tag: "Top di gamma", description: "Trattamento completo dell'ambiente di guida e riposo, configurato sulla cabina.", includes: ["Tutto il Premium", "Sedili e cuccetta", "Vani e frigorifero"], image: "images/revive-ceramic.webp", heavy: [0,0,0] }
  ],
  extras: {
    interior: { label: "Abitacolo", subtitle: "Pelle, tessuti, odori e protezione", image: "images/revive-interior.webp", items: [
      { id: "leather", title: "Pulizia pelle", description: "Detersione a pH neutro e trattamento nutriente.", private: [0,0,0,0], dealer: [0,0,0,0] },
      { id: "fabric", title: "Pulizia tessuti", description: "Iniezione-estrazione dal fondo delle fibre.", private: [0,0,0,0], dealer: [0,0,0,0] },
      { id: "headliner", title: "Cielo abitacolo", description: "Pulizia controllata a bassa umidità.", private: [0,0,0,0], dealer: [0,0,0,0] },
      { id: "pet-hair", title: "Rimozione peli animali", description: "Rimozione profonda da tessuti e moquette.", private: [0,0,0,0], dealer: [0,0,0,0] },
      { id: "ozone", title: "Trattamento ozono", description: "Trattamento di abitacolo e condotti.", private: [0,0,0,0], dealer: [0,0,0,0] },
      { id: "mats", title: "Protezione tappetini", description: "Protettivo idrorepellente per acqua e fango.", private: [0,0,0,0], dealer: [0,0,0,0] }
    ]},
    exterior: { label: "Carrozzeria", subtitle: "Motore, fari, capote e cerchi", image: "images/revive-ceramic.webp", items: [
      { id: "engine", title: "Vano motore", description: "Pulizia protetta a motore freddo.", private: [0,0,0,0], dealer: [0,0,0,0] },
      { id: "headlights", title: "Ripristino fari", description: "Lucidatura e protezione anti-UV.", private: [0,0,0,0], dealer: [0,0,0,0] },
      { id: "roof", title: "Cura capote", description: "Pulizia e protezione idrorepellente.", private: [0,0,0,0], dealer: [0,0,0,0] },
      { id: "wheels", title: "Protezione ceramica cerchi", description: "Decontaminazione e coating dedicato. Prezzo maggiorato dai 20\".", private: [0,0,0,0], dealer: [0,0,0,0] }
    ]},
    cabin: { label: "Extra cabina", subtitle: "Sedili, cuccetta, vani e igienizzazione", image: "images/revive-interior.webp", items: [
      { id: "cabin-fabric", title: "Sedili in tessuto", description: "Iniezione-estrazione e igienizzazione.", heavy: [0,0,0] },
      { id: "mattress", title: "Materasso cuccetta", description: "Pulizia profonda della zona riposo (cabine con cuccetta).", heavy: [null,0,0] },
      { id: "cabin-leather", title: "Sedili in pelle", description: "Detersione e trattamento nutriente.", heavy: [0,0,0] },
      { id: "storage", title: "Frigorifero e vani", description: "Svuotamento, pulizia e igienizzazione.", heavy: [0,0,0] },
      { id: "cabin-ozone", title: "Trattamento ozono", description: "Trattamento cabina e condotti.", heavy: [0,0,0] }
    ]}
  },
  experience: { title: "Esperienza REVIVE", image: "images/revive-ceramic.webp", includedExtras: 4, private: [0,0,0,0], dealer: [0,0,0,0] },
  business: {
    /* Per-intervention price of scheduled fleet maintenance, by cabin size (heavy) or car size. */
    maintenance: { heavy: [0,0,0], dealer: null, private: null },
    /* Volume discount by vehicles per month: the highest matching tier applies. "custom" means a dedicated quote. */
    volumeDiscounts: [
      { from: 1, discount: 0, label: "1–2 veicoli" },
      { from: 3, discount: 10, label: "3–5 veicoli" },
      { from: 6, discount: 20, label: "6 veicoli" },
      { from: 7, custom: true, label: "Oltre 6" }
    ]
  },
  /* Booking channel. Leave whatsapp empty to route every request through the REVIVE booking form. */
  contact: {
    whatsapp: "393757397246",
    phone: "+39 375 739 7246",
    instagram: "https://www.instagram.com/revive.cardetailing/",
    address: "Via G. Rossini 64, Vignola (MO)"
  }
};
