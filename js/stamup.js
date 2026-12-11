// Stamup moved the loyalty card to https://stamup.sbmarketing.fr. Loaded first in <head> of every loyalty page.
// On www.sbmarketing.fr it sends visitors to the same page on Stamup, once Stamup answers (checked in the
// background and remembered). Printed QR codes, installed home-screen cards and old e-mails keep working.
// A customer's card is saved in this site's storage: its member code goes along (&m=) so the card opens signed in.
// On stamup.sbmarketing.fr itself it does nothing.
(function () {
  "use strict";
  var HOME = "https://stamup.sbmarketing.fr", KEY = "stamup-live", DAY = 864e5;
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
    return p;
  }
  function go(params) {
    var q = params.toString();
    location.replace(HOME + path() + (q ? "?" + q : "") + location.hash);
  }

  var state = null;
  try { state = JSON.parse(get(KEY) || "null"); } catch (e) {}
  var live = state && state.ok && Date.now() - state.at < 7 * DAY;

  if (live) {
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
    return;
  }

  // Not known to be live yet: ask Stamup in the background, at most once an hour.
  if (state && !state.ok && Date.now() - state.at < DAY / 24) return;
  fetch(HOME + "/stamup.json", { cache: "no-store" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { try { localStorage.setItem(KEY, JSON.stringify({ ok: !!(j && j.stamup), at: Date.now() })); } catch (e) {} })
    .catch(function () { try { localStorage.setItem(KEY, JSON.stringify({ ok: false, at: Date.now() })); } catch (e) {} });
})();
