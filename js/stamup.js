// Stamup lives at https://stamup.app (its own project, github.com/sofyanebarakat-beep/stamup). The old Stamup
// pages on www.sbmarketing.fr are now small redirect pages that load this script: it sends visitors to the same
// page on stamup.app, so printed QR codes, installed home-screen cards and old e-mails keep working.
// A customer's card is saved in this site's storage: its member code goes along (&m=) so the card opens signed in.
// On stamup.app itself it does nothing.
(function () {
  "use strict";
  var HOME = "https://stamup.app";
  var SB = "https://juoyoqcmpqkcwsdtanhv.supabase.co", PK = "sb_publishable_Wn1V8FZCZ1C05UdtYopqvA_K5PpKPEN";
  if (!/^(www\.)?sbmarketing\.fr$/.test(location.hostname)) return;

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function member(token) {
    var key = "sb_loyalty_member_" + token, m = get(key);
    if (!m) { var c = document.cookie.split("; ").find(function (x) { return x.indexOf(key + "=") === 0; }); m = c ? c.slice(key.length + 1) : null; }
    return m && /^[\w-]+$/.test(m) ? m : null;
  }
  function path() {
    var p = location.pathname.replace(/index\.html$/, "");
    if (p === "/carte-fidelite-digitale/") return "/";
    if (p === "/carte-fidelite-digitale/tarifs/") return "/tarifs/";
    if (p === "/carte-fidelite-digitale/inscription/") return "/inscription/";
    if (p === "/en/carte-fidelite-digitale/") return "/en/digital-loyalty-card/";
    return p;
  }
  function go(params) {
    var q = params.toString();
    location.replace(HOME + path() + (q ? "?" + q : "") + location.hash);
  }

  var params = new URLSearchParams(location.search), token = params.get("token"), shop = params.get("shop");
  if (location.pathname.indexOf("/loyalty/card/") === 0 && !params.get("m")) {
    if (token) {
      var m = member(token);
      if (m) params.set("m", m);
    } else if (shop) {
      // Short link /carte/<shop>: find the card's token first, to bring the saved customer along.
      document.documentElement.style.visibility = "hidden";
      var done = false, finish = function () { if (!done) { done = true; go(params); } };
      setTimeout(finish, 2500);
      fetch(SB + "/rest/v1/rpc/public_loyalty_resolve", { method: "POST", headers: { "Content-Type": "application/json", apikey: PK, Authorization: "Bearer " + PK }, body: JSON.stringify({ p_slug: shop.toLowerCase() }) })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          var row = Array.isArray(d) ? d[0] : d, t = row && row.public_token;
          if (t) { params.delete("shop"); params.set("token", t); var m2 = member(t); if (m2) params.set("m", m2); }
        })
        .catch(function () {})
        .then(finish);
      return;
    }
  }
  go(params);
})();
