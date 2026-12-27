// Shows shop notifications sent by the store, also while the shop is closed. It never touches page loading.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch (error) {
    console.warn("A notification could not be read:", error);
  }
  const show = self.registration.showNotification(message.title || "ReeVibes", {
    body: message.body || "",
    icon: "/favicon.png",
    image: message.image || undefined,
    tag: message.id,
    data: { link: message.link || "/" },
  });
  const tellOpenPages = self.clients
    .matchAll({ type: "window" })
    .then((pages) => pages.forEach((page) => page.postMessage({ type: "shop-notification" })));
  event.waitUntil(Promise.all([show, tellOpenPages]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.link || "/", self.location.origin);
  // Only this shop's own pages are ever opened.
  const address = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((pages) => {
      const page = pages.find((open) => !new URL(open.url).pathname.startsWith("/admin"));
      if (!page) return self.clients.openWindow(address);
      return page
        .focus()
        .then((focused) => focused.navigate(address))
        .catch(() => self.clients.openWindow(address));
    }),
  );
});
