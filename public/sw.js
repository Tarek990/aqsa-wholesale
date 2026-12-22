// Shows notifications while the site is closed. It does not cache or intercept anything.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let m = {};
  try {
    m = e.data.json();
  } catch {}
  e.waitUntil(
    self.registration.showNotification(m.title || "الأقصى", {
      body: m.body || "",
      tag: m.id,
      data: { link: typeof m.link === "string" && m.link.startsWith("/") ? m.link : "/" },
      icon: "/icon-192.png",
      dir: "rtl",
      lang: "ar",
    }),
  );
});

// Opens the order or payment the notification is about, in an open window of the site if there is one.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.link || "/", self.location.origin);
  const app = url.pathname.split("/")[1];
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const same = open.find((c) => new URL(c.url).pathname.split("/")[1] === app);
      if (same) {
        try {
          await same.focus();
          return await same.navigate(url.href);
        } catch {}
      }
      return self.clients.openWindow(url.href);
    })(),
  );
});
