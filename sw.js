/* منصة م. عبدالناصر حنفي — service worker للإشعارات */
self.addEventListener("install", function (e) {
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(self.clients.claim());
});

/* وجود مستمع fetch بيخلّي الموقع قابل للتثبيت كتطبيق على أندرويد.
   مش بنعترض أي طلب: الصفحة بتشتغل زي ما هي بالنت. */
self.addEventListener("fetch", function () {});

self.addEventListener("push", function (event) {
  var data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (err) {
    try { data = { body: event.data ? event.data.text() : "" }; } catch (e2) { data = {}; }
  }
  var title = data.title || "منصة عبدالناصر حنفي";
  var options = {
    body: data.body || "",
    icon: "/assets/icon-192.png",
    badge: "/assets/badge-96.png",
    dir: "rtl",
    lang: "ar",
    tag: data.tag || "abnh",
    renotify: false,
    requireInteraction: false,
    data: { url: data.url || "/" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil((function () {
    return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      var base = url.split("?")[0];
      for (var i = 0; i < list.length; i++) {
        if (list[i].url && list[i].url.indexOf(base) >= 0) {
          return list[i].focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    });
  })());
});
