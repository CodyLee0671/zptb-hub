// ZPTB service worker: Web Push notifications only.
// No caching: the sites are online-first pages served by Workers,
// and stale cached HTML has bitten before (phone cache). This
// worker exists so the browser can receive push messages and show
// them on the phone even when the site is closed.
self.addEventListener('install', function (event) {
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  var title = data.title || 'ZPTB';
  var options = {
    body: data.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: data.tag || 'zptb-notice',
    data: { url: data.url || './' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var client = list[i];
        if (client.url.indexOf(self.location.origin) === 0 && 'focus' in client) {
          if ('navigate' in client && url.indexOf(self.location.origin) === 0) {
            client.navigate(url);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
// The browser may rotate a subscription. Re-subscribe with the
// same VAPID key; the page re-syncs the new endpoint to the server
// (with the account token) next time it opens.
self.addEventListener('pushsubscriptionchange', function (event) {
  var key = event.oldSubscription && event.oldSubscription.options
    ? event.oldSubscription.options.applicationServerKey : null;
  if (!key) return;
  event.waitUntil(
    self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
      .catch(function () {})
  );
});
