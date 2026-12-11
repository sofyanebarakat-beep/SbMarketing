// Loyalty card service worker: shows the shop's push notifications and opens the card when one is tapped.
// Scope /loyalty/card/. Nothing is cached: the card always loads fresh.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

// iPhone already shows the shop's name and icon above the message (the card is the shop's app on the home screen),
// so the title is the offer alone. Elsewhere the shop's name leads the title and its icon is shown.
var IOS = /iPhone|iPad|iPod/.test(self.navigator.userAgent) || (/Macintosh/.test(self.navigator.userAgent) && self.navigator.maxTouchPoints > 1);
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  var title = IOS ? (d.title || d.shop || 'Carte de fidélité') : (d.shop && d.title ? d.shop + ' · ' + d.title : (d.title || d.shop || 'Carte de fidélité'));
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: d.icon || '/images/sb-favicon.png',
    badge: d.badge || '/images/loyalty-badge.png',
    image: d.image || undefined,
    tag: d.tag || undefined,
    timestamp: Date.now(),
    vibrate: [80, 40, 80],
    actions: [{ action: 'open', title: 'Voir ma carte' }],
    data: { url: d.url || '/loyalty/card/' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/loyalty/card/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf('/loyalty/card/') > -1 && 'focus' in c) { if ('navigate' in c) c.navigate(url); return c.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
