// SB Localy — shared Supabase config: public listings, business accounts and the e-mail function.
// Works both on sblocaly.sbmarketing.fr and on www.sbmarketing.fr/local/ (relative links only).
window.SBL_CFG = { url: "https://juoyoqcmpqkcwsdtanhv.supabase.co", key: "sb_publishable_Wn1V8FZCZ1C05UdtYopqvA_K5PpKPEN" };

window.SBL_STATUS = {
  draft: { label: "Brouillon", cls: "", help: "Complétez votre fiche puis envoyez-la pour validation." },
  pending: { label: "En attente de validation", cls: "pending", help: "SB Marketing vérifie votre fiche, en général sous 48 h." },
  approved: { label: "En ligne", cls: "approved", help: "Votre fiche est visible sur SB Localy." },
  rejected: { label: "À corriger", cls: "rejected", help: "Corrigez votre fiche puis renvoyez-la." },
  suspended: { label: "Suspendue", cls: "suspended", help: "Votre fiche n’est plus visible. Contactez SB Marketing." }
};

// Signed-in client for the business space and the admin. Its own storage key, so it never mixes with the loyalty dashboard session.
window.sblDb = () => window.supabase.createClient(SBL_CFG.url, SBL_CFG.key, { auth: { storageKey: "sb-localy-auth", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

window.sblAuthFn = async (body, token) => {
  const r = await fetch(SBL_CFG.url + "/functions/v1/localy-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SBL_CFG.key, Authorization: "Bearer " + (token || SBL_CFG.key) },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw new Error(data.error || "network_error");
  return data;
};

// Approved listings, in the same shape as data.js. No sign-in, no SDK: one small request.
window.sblPublicListings = () => fetch(SBL_CFG.url + "/rest/v1/rpc/localy_public_listings", {
  method: "POST", headers: { apikey: SBL_CFG.key, Authorization: "Bearer " + SBL_CFG.key, "Content-Type": "application/json" }, body: "{}",
  signal: window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined
}).then(r => r.ok ? r.json() : []).catch(() => []).then(list => (Array.isArray(list) ? list : []).map(b => ({
  id: b.id, name: b.name, sector: b.sector || "Services", city: b.city || "", area: b.area || "", address: b.address || "",
  rating: null, reviews: 0, badge: b.badge || (b.featured ? "Coup de cœur" : "Nouveau"), image: b.image || "", gallery: b.gallery || [],
  tags: b.tags || [], description: b.description || b.short_description || "", phone: b.phone || "", hours: b.hours || "",
  website: b.website || "", instagram: b.instagram || "", facebook: b.facebook || "", email: b.email || "", featured: !!b.featured,
  href: "business.html?fiche=" + encodeURIComponent(b.id)
})));

// All listings for the public pages: approved accounts first (featured on top), then the SB Marketing selection.
window.sblAllBusinesses = async () => {
  const own = (window.SB_LOCAL_BUSINESSES || []).map((b, i) => ({ ...b, href: "business.html?id=" + i }));
  const live = await window.sblPublicListings();
  return [...live.filter(b => b.featured), ...live.filter(b => !b.featured), ...own];
};
