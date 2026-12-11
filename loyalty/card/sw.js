// Loyalty card service worker: shows the shop's push notifications and opens the card when one is tapped.
// Scope /loyalty/card/. Nothing is cached: the card always loads fresh.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  var title = d.shop && d.title ? d.shop + ' · ' + d.title : (d.title || d.shop || 'Carte de fidélité');
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: '/images/sb-favicon.png',
    badge: '/images/sb-favicon.png',
    tag: d.tag || undefined,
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
