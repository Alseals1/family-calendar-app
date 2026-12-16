// A made-up school calendar for e2e/calendar-feeds.spec.ts (T23, #78), served on 127.0.0.1 only.
// Playwright starts it as a second webServer; the app opens exactly this origin through the
// test-only CALENDAR_FEED_TEST_ORIGIN (see .env.example), never any other local address.
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 3199);

function day(offset) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
}

function calendar() {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Example Elementary//E2E fixture//EN",
    "X-WR-TIMEZONE:America/Chicago",
    "BEGIN:VEVENT",
    "UID:open-house@example.test",
    `DTSTART:${day(1)}T150000Z`,
    `DTEND:${day(1)}T160000Z`,
    "SUMMARY:Open house",
    "LOCATION:Main hall",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:practice@example.test",
    `DTSTART:${day(2)}T220000Z`,
    `DTEND:${day(2)}T230000Z`,
    "RRULE:FREQ=WEEKLY;COUNT=3",
    "SUMMARY:Robotics practice",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

createServer((req, res) => {
  if (req.url === "/school.ics") {
    res.writeHead(200, { "content-type": "text/calendar; charset=utf-8" }).end(calendar());
    return;
  }
  // The root answers too, so Playwright can tell the server is up.
  res.writeHead(req.url === "/" ? 200 : 404).end();
}).listen(port, "127.0.0.1");
