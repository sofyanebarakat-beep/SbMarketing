// Loyalty card service worker: shows the shop's push notifications and opens the card when one is tapped.
// Scope /loyalty/card/. Nothing is cached: the card always loads fresh.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

// iPhone already shows the shop's name and icon above the message (the card is the shop's app on the home screen),
// so the title is the offer alone. Elsewhere the shop's name leads the title and its icon is shown.
var IOS = /iPhone|iPad|iPod/.test(self.navigator.userAgent) || (/Macintosh/.test(self.navigator.userAgent) && self.navigator.maxTouchPoints > 1);
// Tells the shop's tracking that this phone showed or opened a message (recognised by its push address).
var API = 'https://juoyoqcmpqkcwsdtanhv.supabase.co/rest/v1/rpc/public_loyalty_push_track', KEY = 'sb_publishable_Wn1V8FZCZ1C05UdtYopqvA_K5PpKPEN';
function track(cid, event) {
  if (!cid) return Promise.resolve();
  return self.registration.pushManager.getSubscription().then(function (s) {
    if (!s) return;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY }, body: JSON.stringify({ p_endpoint: s.endpoint, p_campaign: cid, p_event: event }) });
  }).catch(function () {});
}
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  var title = IOS ? (d.title || d.shop || 'Carte de fidélité') : (d.shop && d.title ? d.shop + ' · ' + d.title : (d.title || d.shop || 'Carte de fidélité'));
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: d.icon || '/images/stamup-touch-icon.png',
    badge: d.badge || '/images/loyalty-badge.png',
    image: d.image || undefined,
    tag: d.tag || undefined,
    timestamp: Date.now(),
    vibrate: [80, 40, 80],
    actions: [{ action: 'open', title: 'Voir ma carte' }],
    data: { url: d.url || '/loyalty/card/', cid: d.cid || null }
  }).then(function () { return track(d.cid, 'shown'); }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/loyalty/card/';
  var opened = track(e.notification.data && e.notification.data.cid, 'opened');
  e.waitUntil(Promise.all([opened, self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf('/loyalty/card/') > -1 && 'focus' in c) { if ('navigate' in c) c.navigate(url); return c.focus(); }
    }
    return self.clients.openWindow(url);
  })]));
});
