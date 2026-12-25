// Loaded by the Wallete service worker. Pending purchases never write to Firestore.
const inbox = "wallete-review-v1";
const entry = (id) => new URL("/_review/" + id, self.location.origin).href;
const lifetime = 86400000;
async function keepReview(item) {
  const cache = await caches.open(inbox);
  const keys = await cache.keys();
  await Promise.all(
    keys.map(async (request, i) => {
      const row = await (await cache.match(request))?.json();
      if (!row || row.created < Date.now() - lifetime || i < keys.length - 49)
        await cache.delete(request);
    }),
  );
  await cache.put(entry(item.id), new Response(JSON.stringify(item)));
}
async function windowsForApp() {
  return (
    await self.clients.matchAll({ type: "window", includeUncontrolled: true })
  ).filter(
    (client) =>
      new URL(client.url).pathname === "/" &&
      !client.url.includes("guia=apple-pay"),
  );
}
self.addEventListener("push", (event) => {
  if (!event.data) return;
  const item = event.data.json();
  if (!item.uid || !item.id || typeof item.text !== "string") return;
  const summary = item.text
    .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(";", " · ")
    .slice(0, 100);
  event.waitUntil(
    (async () => {
      await keepReview(item).catch(() => {});
      await self.registration.showNotification(
        item.test ? "Wallete · Teste" : "Wallete · Nova compra",
        {
          body: item.details
            ? summary + " — Toque para revisar."
            : "Toque para conferir a compra do Apple Pay.",
          tag: "wallete-" + item.id,
          icon: "/icon-192.png",
          data: { id: item.id },
        },
      );
      for (const client of await windowsForApp())
        client.postMessage({ type: "wallete-inbox" });
    })(),
  );
});
self.addEventListener("notificationclick", (event) => {
  const id = event.notification.data?.id;
  if (!id) return;
  event.notification.close();
  event.waitUntil(
    (async () => {
      const clients = await windowsForApp();
      for (const client of clients) {
        try {
          const active = await client.focus();
          active.postMessage({ type: "wallete-open", id });
          return;
        } catch {
          /* The window may have been discarded. */
        }
      }
      await self.clients.openWindow("/?push=" + encodeURIComponent(id));
    })(),
  );
});
