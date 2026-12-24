// The service worker for reminders (T24, #79). It shows notifications and nothing else: no cache and
// no fetch handler, so it never sits between the app and the network.
//
// A push arrives empty (PRD D-37). The worker asks the app for this adult's own text, with the
// adult's own session, and always shows something: Safari can take the permission away from a site
// that receives a push and stays silent.

const PENDING_PATH = "/api/reminders/pending";
const HOME = "/home";
const ICON = "/icons/icon-192.png";
const TIMEOUT_MS = 8000;
// The same text as REMINDER_COPY.fallback in src/lib/copy.ts (service-worker.test.ts compares them).
const FALLBACK = { title: "You have an event coming up", tag: "reminder", url: HOME };

self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("push", (event) => event.waitUntil(showReminders()));
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.data && event.notification.data.url));
});

async function loadReminders() {
  // "manual": signed out, the app answers with a redirect to the login page, which is not text.
  const response = await fetch(PENDING_PATH, {
    method: "POST",
    credentials: "same-origin",
    redirect: "manual",
    cache: "no-store",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return [];
  const body = await response.json();
  return body && Array.isArray(body.notifications) ? body.notifications : [];
}

async function showReminders() {
  const reminders = await loadReminders().catch(() => []);
  const list = reminders.length > 0 ? reminders : [FALLBACK];
  await Promise.all(
    list.map(({ title, body, tag, url }) =>
      self.registration.showNotification(title, { body, tag, icon: ICON, data: { url } }),
    ),
  );
}

/** Only pages of this app: anything else opens Home. */
function appUrl(path) {
  try {
    const url = new URL(typeof path === "string" ? path : HOME, self.location.origin);
    if (url.origin === self.location.origin) return url.href;
  } catch {
    // Not a URL: Home.
  }
  return new URL(HOME, self.location.origin).href;
}

async function open(path) {
  const url = appUrl(path);
  const [client] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (client) {
    try {
      await client.focus();
      await client.navigate(url);
      return;
    } catch {
      // The window cannot be moved from here: open a new one.
    }
  }
  await self.clients.openWindow(url);
}
